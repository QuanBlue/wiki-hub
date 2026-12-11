"""REST and WebSocket endpoints for real-time collaborative page editing."""

from __future__ import annotations

import asyncio
import contextlib
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from app.api.deps import ACCESS_COOKIE_NAME, CurrentUser, DbSession, Impersonator
from app.core.exceptions import PermissionDeniedError
from app.core.logging import get_logger
from app.core.security import decode_token_identity
from app.db.session import get_session_factory
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import SessionService
from app.modules.collab.protocol import encode_control
from app.modules.collab.room import (
    MAX_COLLAB_FRAME_BYTES,
    CollabConnection,
    collab_hub,
)
from app.modules.collab.service import CollabService
from app.modules.pages.service import PageService
from app.modules.spaces.service import SpaceService
from app.schemas.collab import CollabDiscardResult, CollabStatusRead
from app.services.site_settings import SiteSettingsService

logger = get_logger(__name__)

router = APIRouter(prefix="/spaces/{key}/pages/{slug}/collab", tags=["collab"])

_KEEPALIVE_INTERVAL_SECONDS = 30.0
_WS_CLOSE_AUTH = 4401
_WS_CLOSE_FORBIDDEN = 4403
_WS_CLOSE_DISABLED = 4409
_WS_CLOSE_RATE_LIMIT = 4429


def _require_not_impersonating(impersonator: Impersonator) -> None:
    if impersonator is not None:
        raise PermissionDeniedError(
            "Collaborative editing is unavailable while acting as another user.",
            code="impersonation_not_allowed",
        )


@router.get(
    "/status",
    response_model=CollabStatusRead,
    summary="Read collaborative live-draft status for a page",
)
async def collab_status(
    key: str,
    slug: str,
    user: CurrentUser,
    session: DbSession,
) -> CollabStatusRead:
    space = await SpaceService(session).get_by_key(key)
    page = await PageService(session).get_by_slug(space, slug)
    return await CollabService(session).get_status(space, page, user)


@router.post(
    "/discard",
    response_model=CollabDiscardResult,
    summary="Discard unpublished collaborative live-draft changes",
)
async def discard_collab_draft(
    key: str,
    slug: str,
    user: CurrentUser,
    session: DbSession,
    impersonator: Impersonator,
) -> CollabDiscardResult:
    _require_not_impersonating(impersonator)
    space = await SpaceService(session).get_by_key(key)
    page = await PageService(session).get_by_slug(space, slug)
    return await CollabService(session).discard_shared_draft(space, page, user)


async def _reject_ws(websocket: WebSocket, code: int, reason: str) -> None:
    """Close an unaccepted or newly accepted socket with a terminal reason."""
    with contextlib.suppress(Exception):
        await websocket.close(code=code, reason=reason)


@router.websocket("/ws")
async def collab_websocket(
    websocket: WebSocket,
    key: str,
    slug: str,
) -> None:
    token = websocket.cookies.get(ACCESS_COOKIE_NAME) or websocket.query_params.get("token")
    if not token:
        await _reject_ws(websocket, _WS_CLOSE_AUTH, "authentication_required")
        return

    async with get_session_factory()() as session:
        try:
            identity = decode_token_identity(token)
        except Exception:  # noqa: BLE001 - invalid token must close cleanly
            await _reject_ws(websocket, _WS_CLOSE_AUTH, "invalid_token")
            return

        if identity.impersonator is not None:
            await _reject_ws(websocket, _WS_CLOSE_FORBIDDEN, "impersonation_not_allowed")
            return

        try:
            await SessionService(session).require_active(
                user_id=identity.subject, token_jti=identity.jti
            )
            user = await AuthService(session).get_active_user(identity.subject)
        except Exception:  # noqa: BLE001 - session revoked or user inactive
            await _reject_ws(websocket, _WS_CLOSE_AUTH, "session_expired")
            return

        effective = await SiteSettingsService(session).get_effective()
        if not effective.collab_enabled:
            await _reject_ws(websocket, _WS_CLOSE_DISABLED, "collab_disabled")
            return

        try:
            space_service = SpaceService(session)
            space = await space_service.get_by_key(key)
            page = await PageService(session).get_by_slug(space, slug)
            if space.status.value != "active":
                await _reject_ws(websocket, _WS_CLOSE_FORBIDDEN, "space_not_active")
                return
            if not await space_service.permissions.can_edit_page(page, user):
                await _reject_ws(websocket, _WS_CLOSE_FORBIDDEN, "permission_denied")
                return
        except Exception:  # noqa: BLE001 - missing page/space or permission denied
            await _reject_ws(websocket, _WS_CLOSE_FORBIDDEN, "permission_denied")
            return

        page_id = page.id
        user_id = user.id
        username = user.username
        full_name = (user.full_name or "").strip() or user.username
        avatar_url = user.avatar_url
        initial_title = page.title
        initial_content = page.content
        content_format = page.content_format
        page_updated_at = page.updated_at
        token_jti = identity.jti
        subject = identity.subject

    try:
        collab_hub.acquire_slot(user_id, page_id)
    except Exception:  # noqa: BLE001 - slot ceiling exceeded
        await _reject_ws(websocket, _WS_CLOSE_RATE_LIMIT, "too_many_connections")
        return

    await websocket.accept()

    conn = CollabConnection(
        conn_id=uuid.uuid4().hex,
        user_id=user_id,
        username=username,
        full_name=full_name,
        avatar_url=avatar_url,
        send_bytes=websocket.send_bytes,
        close=lambda code, reason: websocket.close(code=code, reason=reason),
    )
    room = collab_hub.get_room(page_id)

    async def _keepalive_revalidate() -> None:
        while True:
            await asyncio.sleep(_KEEPALIVE_INTERVAL_SECONDS)
            revocation: tuple[int, str] | None = None
            async with get_session_factory()() as db:
                try:
                    await SessionService(db).require_active(
                        user_id=subject, token_jti=token_jti
                    )
                    active_user = await AuthService(db).get_active_user(subject)
                    eff = await SiteSettingsService(db).get_effective()
                    if not eff.collab_enabled:
                        revocation = (_WS_CLOSE_DISABLED, "collab_disabled")
                    else:
                        sp = await SpaceService(db).get_by_key(key)
                        pg = await PageService(db).get_by_slug(sp, slug)
                        if sp.status.value != "active" or not await SpaceService(
                            db
                        ).permissions.can_edit_page(pg, active_user):
                            revocation = (_WS_CLOSE_FORBIDDEN, "permission_revoked")
                except Exception:  # noqa: BLE001 - revoked session / deleted page / missing rights
                    revocation = (_WS_CLOSE_AUTH, "session_expired")

            if revocation is not None:
                code, reason = revocation
                with contextlib.suppress(Exception):
                    await websocket.send_bytes(
                        encode_control({"type": "revoked", "reason": reason})
                    )
                    await websocket.close(code=code, reason=reason)
                return

    keepalive_task = asyncio.create_task(_keepalive_revalidate())

    try:
        await collab_hub.join(
            room,
            conn,
            initial_title=initial_title,
            initial_content=initial_content,
            content_format=content_format,
            page_updated_at=page_updated_at,
        )
        while True:
            message = await websocket.receive()
            msg_type = message.get("type")
            if msg_type == "websocket.disconnect":
                break
            raw = message.get("bytes")
            if raw is None:
                continue
            if len(raw) > MAX_COLLAB_FRAME_BYTES:
                await websocket.close(
                    code=status.WS_1009_MESSAGE_TOO_BIG,
                    reason="frame_too_large",
                )
                break
            try:
                await collab_hub.handle_frame(room, conn, raw)
            except ValueError as exc:
                logger.debug("collab_malformed_frame", conn_id=conn.conn_id, error=str(exc))
    except WebSocketDisconnect:
        pass
    except Exception as exc:  # noqa: BLE001 - clean disconnect on network drop
        logger.debug("collab_ws_closed", conn_id=conn.conn_id, error=str(exc))
    finally:
        keepalive_task.cancel()
        with contextlib.suppress(asyncio.CancelledError, Exception):
            await keepalive_task
        await collab_hub.leave(room, conn)
        collab_hub.release_slot(user_id, page_id)
