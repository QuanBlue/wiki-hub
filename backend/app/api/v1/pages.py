"""Page endpoints nested under spaces."""

from __future__ import annotations

import asyncio
import json
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import ACCESS_COOKIE_NAME, CurrentUser, DbSession
from app.core.exceptions import (
    AuthenticationError,
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
)
from app.core.redis import get_redis
from app.core.security import decode_token_identity
from app.db.session import get_session_factory
from app.models.permission import Permission
from app.models.restriction import PageRestrictionPermission
from app.models.user_page_label import UserPageLabel
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import SessionService
from app.modules.pages.export_service import ExportFormat, ExportService
from app.modules.pages.service import PageService
from app.modules.presence import (
    PresenceHeartbeatRequest,
    PresenceHeartbeatResponse,
    PresenceService,
    PresenceUser,
)
from app.modules.spaces.service import SpaceService
from app.modules.stats.recorder import record_view
from app.schemas.draft import PageDraftRead, PageDraftUpsert
from app.schemas.page import (
    LikerRead,
    PageCreate,
    PageLikeRead,
    PageMove,
    PageProperties,
    PageRead,
    PageRecentItem,
    PageRestoreResult,
    PageTrashResult,
    PageUpdate,
    PageWatchRead,
    PageWatchUpdate,
    TrashedPageDetail,
    TrashListRead,
)
from app.schemas.page_label import PageLabelCreate, PageLabelRead
from app.schemas.permission import (
    PageAccessRosterGroup,
    PageAccessRosterUser,
    PageInheritanceUpdate,
    PageRestrictionGroupOption,
    PageRestrictionRead,
    PageRestrictionUserOption,
    PageViewModeUpdate,
)
from app.schemas.space import AudienceRead

router = APIRouter(prefix="/spaces/{key}/pages", tags=["pages"])
standalone_router = APIRouter(prefix="/pages", tags=["pages"])
trash_router = APIRouter(prefix="/spaces/{key}/trash", tags=["pages"])


def get_page_service(session: DbSession) -> PageService:
    return PageService(session)


def get_space_service(session: DbSession) -> SpaceService:
    return SpaceService(session)


def get_export_service() -> ExportService:
    return ExportService()


PageServiceDep = Annotated[PageService, Depends(get_page_service)]
SpaceServiceDep = Annotated[SpaceService, Depends(get_space_service)]
ExportServiceDep = Annotated[ExportService, Depends(get_export_service)]


@router.get(
    "/{slug}/labels", response_model=list[PageLabelRead], summary="List your private page labels"
)
async def list_page_labels(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
    session: DbSession,
) -> list[PageLabelRead]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    return list(
        await session.scalars(
            select(UserPageLabel)
            .where(UserPageLabel.user_id == user.id, UserPageLabel.page_id == page.id)
            .order_by(UserPageLabel.created_at)
        )
    )


@router.post(
    "/{slug}/labels",
    response_model=PageLabelRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add a private page label",
)
async def add_page_label(
    key: str,
    slug: str,
    payload: PageLabelCreate,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
    session: DbSession,
) -> UserPageLabel:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    name = payload.name.strip()
    existing = await session.scalar(
        select(UserPageLabel).where(
            UserPageLabel.user_id == user.id,
            UserPageLabel.page_id == page.id,
            UserPageLabel.name.ilike(name),
        )
    )
    if existing is not None:
        raise ConflictError("You already added this label to the page.", code="page_label_exists")
    label = UserPageLabel(user_id=user.id, page_id=page.id, name=name)
    session.add(label)
    await session.flush()
    return label


@router.delete(
    "/{slug}/labels/{label_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a private page label",
)
async def remove_page_label(
    key: str,
    slug: str,
    label_id: uuid.UUID,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
    session: DbSession,
) -> None:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    label = await session.scalar(
        select(UserPageLabel).where(
            UserPageLabel.id == label_id,
            UserPageLabel.user_id == user.id,
            UserPageLabel.page_id == page.id,
        )
    )
    if label is not None:
        await session.delete(label)


@router.get("", response_model=list[PageRead], summary="List pages in a space")
async def list_pages(
    key: str,
    _user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
    limit: int = Query(default=10000, ge=1, le=10000),
    offset: int = Query(default=0, ge=0),
) -> list[PageRead]:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, _user)
    return await page_service.list_for_space(space, _user, limit=limit, offset=offset)


@router.post(
    "",
    response_model=PageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a page in a space",
)
async def create_page(
    key: str,
    payload: PageCreate,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageRead:
    space = await space_service.get_by_key(key)
    page = await page_service.create(space, payload, user)
    return await page_service.to_read_for_user(page, user)


@router.post("/{slug}/move", response_model=PageRead, summary="Move a page and its children")
async def move_page(
    key: str,
    slug: str,
    payload: PageMove,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageRead:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    moved = await page_service.move(space, page, payload, user)
    return await page_service.to_read_for_user(moved, user)


@router.get(
    "/{slug}/export/{fmt}",
    response_class=Response,
    summary="Download a page as PDF or HTML, rendered exactly as it looks on screen",
)
async def export_page(
    key: str,
    slug: str,
    fmt: ExportFormat,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
    export_service: ExportServiceDep,
    session: DbSession,
) -> Response:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    await space_service.permissions.require(space, user, Permission.export)

    result = await export_service.export(
        page=page, space=space, user=user, fmt=fmt, session=session
    )
    return Response(
        content=result.content,
        media_type=result.media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{result.filename}"',
            "Cache-Control": "no-store",
        },
    )


class SlidePdfExportBody(BaseModel):
    html: str = Field(..., min_length=1, max_length=8_000_000)
    title: str | None = Field(default=None, max_length=255)


@router.post(
    "/{slug}/export/slides-pdf",
    response_class=Response,
    summary="Render a 16:9 presentation HTML deck (with drawings) directly to a downloadable PDF",
)
async def export_slides_pdf(
    key: str,
    slug: str,
    body: SlidePdfExportBody,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
    export_service: ExportServiceDep,
) -> Response:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    await space_service.permissions.require(space, user, Permission.export)

    result = await export_service.export_slides_pdf(
        html=body.html,
        title=body.title or page.title,
    )
    return Response(
        content=result.content,
        media_type=result.media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{result.filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/{slug}", response_model=PageRead, summary="Get one page")
async def get_page(
    key: str,
    slug: str,
    _user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageRead:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, _user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, _user)
    await record_view("page", page.id)
    return await page_service.to_read_for_user(page, _user)


@router.get("/{slug}/like", response_model=PageLikeRead, summary="Get page like status")
async def get_page_like(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageLikeRead:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    return await page_service.like_status(page, user)


@router.get(
    "/{slug}/audience", response_model=AudienceRead, summary="How many users and groups can read it"
)
async def get_page_audience(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> AudienceRead:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    users, groups, everyone = await space_service.permissions.page_audience(page, space)
    return AudienceRead(users=users, groups=groups, everyone=everyone)


@router.get("/{slug}/likes", response_model=list[LikerRead], summary="Who liked a page")
async def get_page_likers(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[LikerRead]:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    return await page_service.likers(page)


@router.put("/{slug}/like", response_model=PageLikeRead, summary="Like a page")
async def like_page(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageLikeRead:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    return await page_service.set_like(page, user, True)


@router.delete("/{slug}/like", response_model=PageLikeRead, summary="Remove page like")
async def unlike_page(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageLikeRead:
    space = await space_service.get_by_key(key)
    await space_service.require_view(space, user)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    return await page_service.set_like(page, user, False)


@router.patch("/{slug}", response_model=PageRead, summary="Update a page")
async def update_page(
    key: str,
    slug: str,
    payload: PageUpdate,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageRead:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    updated = await page_service.update(space, page, payload, user)
    return await page_service.to_read_for_user(updated, user)


@router.patch(
    "/{slug}/properties",
    response_model=PageRead,
    summary="Update a page's shared properties (status, owner, version, custom fields)",
)
async def update_page_properties(
    key: str,
    slug: str,
    payload: PageProperties,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageRead:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    updated = await page_service.update_properties(space, page, payload, user)
    return await page_service.to_read_for_user(updated, user)


@router.get(
    "/{slug}/draft",
    response_model=PageDraftRead | None,
    summary="Get the current user's page draft",
)
async def get_page_draft(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageDraftRead | None:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    return await page_service.get_draft(page, user)


@router.put(
    "/{slug}/draft", response_model=PageDraftRead, summary="Save the current user's page draft"
)
async def save_page_draft(
    key: str,
    slug: str,
    payload: PageDraftUpsert,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageDraftRead:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    return await page_service.save_draft(page, user, payload)


@router.delete(
    "/{slug}/draft",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Discard the current user's page draft",
)
async def delete_page_draft(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await page_service.discard_draft(page, user)


@router.get("/{slug}/watch", response_model=PageWatchRead, summary="Get page watch status")
async def get_page_watch(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageWatchRead:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    return await page_service.get_watch(page, user)


@router.put("/{slug}/watch", response_model=PageWatchRead, summary="Update page watch status")
async def update_page_watch(
    key: str,
    slug: str,
    payload: PageWatchUpdate,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageWatchRead:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    return await page_service.set_watch(page, user, payload)


@router.get("/{slug}/presence", response_model=list[PresenceUser], summary="Get active users on a page")
async def get_page_presence(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[PresenceUser]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    return await PresenceService.get_active_users(page.id)


@router.post(
    "/{slug}/presence/heartbeat",
    response_model=PresenceHeartbeatResponse,
    summary="Send presence heartbeat and retrieve active users",
)
async def page_presence_heartbeat(
    key: str,
    slug: str,
    payload: PresenceHeartbeatRequest,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PresenceHeartbeatResponse:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await page_service.require_page_view(page, user)
    active_users = await PresenceService.heartbeat(page.id, user, editing=payload.editing)
    return PresenceHeartbeatResponse(
        users=active_users,
        page_updated_at=page.updated_at,
    )


@router.post(
    "/{slug}/presence/leave",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Say you have left the page",
)
async def page_presence_leave(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    """For clients that heartbeat over plain HTTP (no WebSocket to close).

    Without this a person who navigates away stays listed until their last
    heartbeat expires. No view permission is required: someone whose access was
    just withdrawn must still be able to take themselves off the list.
    """
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await PresenceService.leave(page.id, user.id)


#: How often an open presence socket checks that its viewer may still be there.
_PRESENCE_REVALIDATE_SECONDS = 30.0


@router.websocket("/{slug}/presence/ws")
async def page_presence_websocket(
    websocket: WebSocket,
    key: str,
    slug: str,
):
    token = websocket.cookies.get(ACCESS_COOKIE_NAME) or websocket.query_params.get("token")
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    async with get_session_factory()() as session:
        try:
            identity = decode_token_identity(token)
            await SessionService(session).require_active(
                user_id=identity.subject, token_jti=identity.jti
            )
            auth_service = AuthService(session)
            user = await auth_service.get_active_user(identity.subject)
            space_service = SpaceService(session)
            space = await space_service.get_by_key(key)
            page_service = PageService(session)
            page = await page_service.get_by_slug(space, slug)
            if not await space_service.permissions.can_view_page(page, user):
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                return
        except Exception:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    await websocket.accept()

    page_id = page.id
    user_id = user.id
    editing = websocket.query_params.get("editing", "false").lower() in ("true", "1")

    # Initial registration
    initial_users = await PresenceService.heartbeat(page_id, user, editing=editing)
    await websocket.send_json({
        "type": "sync",
        "users": [u.model_dump(mode="json") for u in initial_users],
        "page_updated_at": page.updated_at.isoformat(),
    })

    channel_name = f"wikihub:events:page:{page_id}"
    pubsub_task: asyncio.Task | None = None
    stop_event = asyncio.Event()

    async def _listen_redis():
        try:
            redis = get_redis()
            pubsub = redis.pubsub()
            await pubsub.subscribe(channel_name)
            try:
                while not stop_event.is_set():
                    msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                    if msg and msg.get("type") == "message":
                        data = msg["data"]
                        if isinstance(data, bytes):
                            data = data.decode("utf-8")
                        await websocket.send_text(data)
                    await asyncio.sleep(0.05)
            finally:
                await pubsub.unsubscribe(channel_name)
                await pubsub.aclose()
        except Exception:
            pass

    pubsub_task = asyncio.create_task(_listen_redis())

    async def _revalidate() -> None:
        """Close the socket once the session or the access behind it is gone."""
        while True:
            await asyncio.sleep(_PRESENCE_REVALIDATE_SECONDS)
            try:
                async with get_session_factory()() as db:
                    await SessionService(db).require_active(
                        user_id=user_id, token_jti=identity.jti
                    )
                    current = await AuthService(db).get_active_user(user_id)
                    spaces = SpaceService(db)
                    current_page = await PageService(db).get_by_slug(
                        await spaces.get_by_key(key), slug
                    )
                    allowed = await spaces.permissions.can_view_page(current_page, current)
            except (AuthenticationError, NotFoundError, PermissionDeniedError):
                allowed = False
            except Exception:  # noqa: BLE001, S112 - a database blip is not a revocation
                continue
            if not allowed:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                return

    revalidate_task = asyncio.create_task(_revalidate())

    try:
        while True:
            text = await websocket.receive_text()
            try:
                data = json.loads(text)
                action = data.get("action")
                if action == "heartbeat":
                    is_editing = bool(data.get("editing", False))
                    active_users = await PresenceService.heartbeat(page_id, user, editing=is_editing)
                    await websocket.send_json({
                        "type": "sync",
                        "users": [u.model_dump(mode="json") for u in active_users],
                        "page_updated_at": page.updated_at.isoformat(),
                    })
                elif action == "set_state":
                    state = data.get("state", "viewing")
                    is_editing = (state == "editing")
                    active_users = await PresenceService.heartbeat(page_id, user, editing=is_editing)
                    await websocket.send_json({
                        "type": "sync",
                        "users": [u.model_dump(mode="json") for u in active_users],
                        "page_updated_at": page.updated_at.isoformat(),
                    })
            except Exception:
                pass
    except (WebSocketDisconnect, Exception):
        pass
    finally:
        stop_event.set()
        revalidate_task.cancel()
        if pubsub_task and not pubsub_task.done():
            pubsub_task.cancel()
        await PresenceService.leave(page_id, user_id)


@router.delete(
    "/{slug}",
    response_model=PageTrashResult,
    summary="Move a page to the space's Trash and move its child pages up one level",
)
async def delete_page(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageTrashResult:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    return await page_service.trash(space, page, user)


@trash_router.get("", response_model=TrashListRead, summary="List the pages in a space's Trash")
async def list_trash(
    key: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> TrashListRead:
    space = await space_service.get_by_key(key)
    return await page_service.list_trash(space, user)


@trash_router.get(
    "/{page_id}",
    response_model=TrashedPageDetail,
    summary="Read a page in the Trash, for a preview",
)
async def preview_trashed_page(
    key: str,
    page_id: uuid.UUID,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> TrashedPageDetail:
    space = await space_service.get_by_key(key)
    return await page_service.preview_trashed(space, page_id, user)


@trash_router.post(
    "/{page_id}/restore",
    response_model=PageRestoreResult,
    summary="Restore a page from the Trash",
)
async def restore_page(
    key: str,
    page_id: uuid.UUID,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> PageRestoreResult:
    space = await space_service.get_by_key(key)
    return await page_service.restore(space, page_id, user)


@trash_router.delete(
    "/{page_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a page in the Trash for good (space admins)",
)
async def purge_page(
    key: str,
    page_id: uuid.UUID,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    space = await space_service.get_by_key(key)
    await page_service.purge(space, page_id, user)


@trash_router.delete(
    "",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Empty a space's Trash (space admins)",
)
async def empty_trash(
    key: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    space = await space_service.get_by_key(key)
    await page_service.empty_trash(space, user)


@router.get(
    "/{slug}/restrictions",
    response_model=list[PageRestrictionRead],
    summary="List page restrictions",
)
async def list_page_restrictions(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[PageRestrictionRead]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    rows = await space_service.permissions.list_page_restrictions(page, user)
    return [PageRestrictionRead.model_validate(row) for row in rows]


@router.get(
    "/{slug}/restrictions/principals/users",
    response_model=list[PageRestrictionUserOption],
    summary="List users available for page restrictions",
)
async def list_page_restriction_users(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[PageRestrictionUserOption]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await space_service.permissions.require_page_restriction_admin(page, user)
    options = await space_service.permissions.list_users_for_page_restriction_picker(space)
    return [
        PageRestrictionUserOption(
            id=item.id,
            username=item.username,
            full_name=item.full_name,
            has_space_access=has_space_access,
        )
        for item, has_space_access in options
    ]


@router.get(
    "/{slug}/restrictions/principals/groups",
    response_model=list[PageRestrictionGroupOption],
    summary="List groups available for page restrictions",
)
async def list_page_restriction_groups(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[PageRestrictionGroupOption]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await space_service.permissions.require_page_restriction_admin(page, user)
    options = await space_service.permissions.list_groups_for_page_restriction_picker(space)
    return [
        PageRestrictionGroupOption(id=item.id, name=item.name, has_space_access=has_space_access)
        for item, has_space_access in options
    ]


@router.put(
    "/{slug}/restrictions/users/{user_id}/{permission}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Grant a user a page restriction permission",
)
async def grant_user_page_restriction(
    key: str,
    slug: str,
    user_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_restriction(
        page, user_id, permission, actor, group=False, present=True
    )


@router.delete(
    "/{slug}/restrictions/users/{user_id}/{permission}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke a user page restriction permission",
)
async def revoke_user_page_restriction(
    key: str,
    slug: str,
    user_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_restriction(
        page, user_id, permission, actor, group=False, present=False
    )


@router.put(
    "/{slug}/restrictions/groups/{group_id}/{permission}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Grant a group a page restriction permission",
)
async def grant_group_page_restriction(
    key: str,
    slug: str,
    group_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_restriction(
        page, group_id, permission, actor, group=True, present=True
    )


@router.delete(
    "/{slug}/restrictions/groups/{group_id}/{permission}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke a group page restriction permission",
)
async def revoke_group_page_restriction(
    key: str,
    slug: str,
    group_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_restriction(
        page, group_id, permission, actor, group=True, present=False
    )


@router.put(
    "/{slug}/restrictions/users/{user_id}/{permission}/block",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Block a user from a permission on this page, overriding their space access",
)
async def block_user_page_permission(
    key: str,
    slug: str,
    user_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_permission_denial(
        page, user_id, permission, actor, group=False, denied=True
    )


@router.delete(
    "/{slug}/restrictions/users/{user_id}/{permission}/block",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Clear a user's block, falling back to whatever they'd otherwise have",
)
async def unblock_user_page_permission(
    key: str,
    slug: str,
    user_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_permission_denial(
        page, user_id, permission, actor, group=False, denied=False
    )


@router.put(
    "/{slug}/restrictions/groups/{group_id}/{permission}/block",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Block a group from a permission on this page, overriding its space access",
)
async def block_group_page_permission(
    key: str,
    slug: str,
    group_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_permission_denial(
        page, group_id, permission, actor, group=True, denied=True
    )


@router.delete(
    "/{slug}/restrictions/groups/{group_id}/{permission}/block",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Clear a group's block, falling back to whatever it'd otherwise have",
)
async def unblock_group_page_permission(
    key: str,
    slug: str,
    group_id: uuid.UUID,
    permission: PageRestrictionPermission,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_permission_denial(
        page, group_id, permission, actor, group=True, denied=False
    )


@router.get(
    "/{slug}/restrictions/roster/users",
    response_model=list[PageAccessRosterUser],
    summary="List users with space access to this page, and their current View/Edit state on it",
)
async def list_page_access_roster_users(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[PageAccessRosterUser]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await space_service.permissions.require_page_restriction_admin(page, user)
    roster = await space_service.permissions.list_page_access_roster_users(page, space)
    return [
        PageAccessRosterUser(
            id=item.id,
            username=item.username,
            full_name=item.full_name,
            view=view,
            edit=edit,
            view_locked=view_locked,
            edit_locked=edit_locked,
            inherited=inherited,
        )
        for item, view, edit, view_locked, edit_locked, inherited in roster
    ]


@router.get(
    "/{slug}/restrictions/roster/groups",
    response_model=list[PageAccessRosterGroup],
    summary="List groups with space access to this page, and their current View/Edit state on it",
)
async def list_page_access_roster_groups(
    key: str,
    slug: str,
    user: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> list[PageAccessRosterGroup]:
    space = await space_service.get_by_key(key)
    page = await page_service.get_by_slug(space, slug)
    await space_service.permissions.require_page_restriction_admin(page, user)
    roster = await space_service.permissions.list_page_access_roster_groups(page, space)
    return [
        PageAccessRosterGroup(
            id=item.id,
            name=item.name,
            view=view,
            edit=edit,
            view_locked=view_locked,
            edit_locked=edit_locked,
            inherited=inherited,
        )
        for item, view, edit, view_locked, edit_locked, inherited in roster
    ]


@router.patch(
    "/{slug}/restrictions/mode",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Switch this page's General access between Open and Restricted",
)
async def set_page_view_mode(
    key: str,
    slug: str,
    payload: PageViewModeUpdate,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_view_mode(page, actor, restricted=payload.restricted)


@router.patch(
    "/{slug}/restrictions/inherit",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Turn inheriting the parent page's access on or off for a child page",
)
async def set_page_inheritance(
    key: str,
    slug: str,
    payload: PageInheritanceUpdate,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.set_page_inheritance(page, actor, inherit=payload.inherit)


@router.post(
    "/{slug}/restrictions/reset",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Reset this page's current access mode back to its default",
)
async def reset_page_access(
    key: str,
    slug: str,
    actor: CurrentUser,
    page_service: PageServiceDep,
    space_service: SpaceServiceDep,
) -> None:
    page = await page_service.get_by_slug(await space_service.get_by_key(key), slug)
    await space_service.permissions.reset_page_access(page, actor)


@standalone_router.get(
    "/recent",
    response_model=list[PageRecentItem],
    summary="Recently updated pages across all active spaces",
)
async def list_recent_pages_global(
    _user: CurrentUser,
    page_service: PageServiceDep,
    limit: int = Query(default=50, ge=1, le=100),
) -> list[PageRecentItem]:
    return await page_service.list_recent_pages(_user, limit=limit)
