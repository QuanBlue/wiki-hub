"""NAS connections, NAS file sharing, and public NAS links."""

from __future__ import annotations

import urllib.parse
import uuid
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import StreamingResponse

from app.api.deps import (
    ClientInfoDep,
    CurrentSuperuser,
    CurrentUser,
    DbSession,
    Impersonator,
)
from app.core import rate_limit
from app.core.exceptions import BadRequestError, NotFoundError
from app.modules.attachments.byte_ranges import UnsatisfiableRange, parse_byte_range
from app.modules.messages.service import MessageService
from app.modules.nas.client import NasEntry, NasError, NasTarget, get_backend
from app.modules.nas.connections import NasConnectionService
from app.modules.nas.content import (
    content_disposition,
    is_matroska,
    needs_browser_remux,
    response_type,
    security_headers,
)
from app.modules.nas.public import PublicNasService
from app.modules.nas.settings import NasSettingsService
from app.modules.nas.sharing import NasSharingService
from app.modules.nas.subtitles import (
    NasMediaTracksRead,
    extract_nas_embedded_subtitle,
    list_nas_media_tracks,
    read_sibling_subtitle,
)
from app.modules.nas.transcode import ffmpeg_available, mkv_needs_remux, stream_compat_mp4
from app.schemas.message import ChatMessageRead
from app.schemas.nas import (
    NasChatShareCreate,
    NasCheckResult,
    NasConnectionCreate,
    NasConnectionRead,
    NasConnectionUpdate,
    NasGrantUpdate,
    NasItemAccessRead,
    NasLinkCreate,
    NasListingRead,
    NasRecipientCandidate,
    NasSettingsRead,
    NasSettingsUpdate,
    NasShareCreate,
    NasSharedWithMeRead,
    NasShareResult,
    NasStatusRead,
    NasViewRead,
    PublicNasUnlock,
    PublicNasView,
)
from app.services.audit import AuditService

router = APIRouter(prefix="/nas", tags=["nas"])
admin_router = APIRouter(prefix="/admin/nas", tags=["nas-admin"])
public_router = APIRouter(prefix="/public/nas", tags=["nas-public"])

PathQuery = Annotated[str | None, Query(max_length=2048)]


def get_audit(
    session: DbSession, user: CurrentUser, client: ClientInfoDep, impersonator: Impersonator
) -> AuditService:
    return AuditService(session, actor=user, client=client, impersonator=impersonator)


AuditDep = Annotated[AuditService, Depends(get_audit)]


def get_connections(session: DbSession, user: CurrentUser, audit: AuditDep) -> NasConnectionService:
    return NasConnectionService(session, user, audit)


def get_sharing(session: DbSession, user: CurrentUser, audit: AuditDep) -> NasSharingService:
    return NasSharingService(session, user, audit)


ConnectionsDep = Annotated[NasConnectionService, Depends(get_connections)]
SharingDep = Annotated[NasSharingService, Depends(get_sharing)]


#: Cap open-ended ``Range: bytes=N-`` responses on large files so a browser's
#: initial probe/seek does not saturate the NAS link streaming gigabytes.
_OPEN_RANGE_WINDOW = 4 * 1024 * 1024


def _is_open_ended_range(header: str | None) -> bool:
    if not header:
        return False
    value = header.strip().lower()
    if not value.startswith("bytes="):
        return False
    spec = value[6:].strip()
    return "," not in spec and spec.endswith("-") and not spec.startswith("-")


async def stream_file(
    request: Request,
    target: NasTarget,
    entry: NasEntry,
    *,
    inline: bool,
    compat: bool = False,
) -> Response:
    """Stream one NAS file, honouring a single ``Range`` like the attachment reader."""
    backend = get_backend()
    if inline and ffmpeg_available():
        if compat or needs_browser_remux(entry.name):
            return await stream_compat_mp4(backend, target, entry)
        if is_matroska(entry.name) and await mkv_needs_remux(backend, target, entry):
            return await stream_compat_mp4(backend, target, entry)

    headers = {
        **security_headers(entry.name, inline=inline),
        "Content-Disposition": content_disposition(entry.name, inline=inline),
    }
    media_type = response_type(entry.name, inline=inline)
    size = entry.size
    range_header = request.headers.get("range")
    requested = parse_byte_range(range_header, size)
    if isinstance(requested, UnsatisfiableRange):
        return Response(
            status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE,
            headers={**headers, "Content-Range": f"bytes */{size}"},
        )
    if requested is not None:
        start = requested.start
        end = requested.end
        if _is_open_ended_range(range_header) and end - start + 1 > _OPEN_RANGE_WINDOW:
            end = start + _OPEN_RANGE_WINDOW - 1
    else:
        start, end = 0, max(size - 1, 0)

    # Open the file before answering: a NAS that went away should produce a
    # proper error response, not a 200 with a truncated body.
    chunks = backend.read(target, entry.path, start, end if size else None)
    try:
        first = await anext(chunks, b"")
    except NasError as exc:
        from app.modules.nas.connections import nas_error

        raise nas_error(exc) from exc

    async def body() -> AsyncIterator[bytes]:
        try:
            if first:
                yield first
            async for chunk in chunks:
                yield chunk
        except NasError:
            # Headers are already sent; all that is left is to stop.
            return
        finally:
            await chunks.aclose()  # type: ignore[attr-defined]

    if requested is not None:
        return StreamingResponse(
            body(),
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            media_type=media_type,
            headers={
                **headers,
                "Content-Range": f"bytes {start}-{end}/{size}",
                "Content-Length": str(end - start + 1),
            },
        )
    return StreamingResponse(
        body(), media_type=media_type, headers={**headers, "Content-Length": str(size)}
    )


def _vtt_response(body: bytes) -> Response:
    return Response(
        content=body,
        media_type="text/vtt; charset=utf-8",
        headers={
            "Cache-Control": "private, no-cache",
            "X-Content-Type-Options": "nosniff",
        },
    )


def _build_subtitle_url(
    base_path: str, base_params: dict[str, str | None], extra: dict[str, str]
) -> str:
    params = {k: v for k, v in base_params.items() if v}
    params.update(extra)
    query = urllib.parse.urlencode(params)
    return f"{base_path}?{query}" if query else base_path


async def _serve_subtitle_track(
    target: NasTarget,
    entry: NasEntry,
    *,
    allow_siblings: bool,
    stream: int | None,
    file: str | None,
) -> Response:
    backend = get_backend()
    if stream is not None:
        return _vtt_response(await extract_nas_embedded_subtitle(backend, target, entry, stream))
    if file is not None:
        if not allow_siblings:
            raise NotFoundError("Subtitle file not found.")
        return _vtt_response(await read_sibling_subtitle(backend, target, entry, file))
    raise BadRequestError("Specify either a subtitle stream or filename.")


# --- status and administration ----------------------------------------------


@router.get("/status", response_model=NasStatusRead, summary="Whether I may use NAS sharing")
async def nas_status(session: DbSession, user: CurrentUser) -> NasStatusRead:
    return await NasSettingsService(session).status(user)


@admin_router.get("/settings", response_model=NasSettingsRead, summary="NAS sharing settings")
async def admin_get_settings(session: DbSession, _admin: CurrentSuperuser) -> NasSettingsRead:
    return await NasSettingsService(session).get()


@admin_router.put("/settings", response_model=NasSettingsRead, summary="Change NAS settings")
async def admin_update_settings(
    payload: NasSettingsUpdate,
    session: DbSession,
    admin: CurrentSuperuser,
    client: ClientInfoDep,
    impersonator: Impersonator,
) -> NasSettingsRead:
    audit = AuditService(session, actor=admin, client=client, impersonator=impersonator)
    return await NasSettingsService(session).update(payload, audit)


# --- my connections ----------------------------------------------------------


@router.get("/connections", response_model=list[NasConnectionRead], summary="My NAS connections")
async def list_connections(service: ConnectionsDep) -> list[NasConnectionRead]:
    return await service.list()


@router.post(
    "/connections",
    response_model=NasConnectionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add a NAS connection (it is checked before it is saved)",
)
async def create_connection(
    payload: NasConnectionCreate, service: ConnectionsDep, user: CurrentUser
) -> NasConnectionRead:
    await rate_limit.enforce(f"nas-connect:{user.id}", "20/minute")
    return await service.create(payload)


@router.patch(
    "/connections/{connection_id}",
    response_model=NasConnectionRead,
    summary="Change a NAS connection",
)
async def update_connection(
    connection_id: uuid.UUID,
    payload: NasConnectionUpdate,
    service: ConnectionsDep,
    user: CurrentUser,
) -> NasConnectionRead:
    await rate_limit.enforce(f"nas-connect:{user.id}", "20/minute")
    return await service.update(connection_id, payload)


@router.delete(
    "/connections/{connection_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a NAS connection and every share made from it",
)
async def delete_connection(connection_id: uuid.UUID, service: ConnectionsDep) -> Response:
    await service.delete(connection_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/connections/{connection_id}/check",
    response_model=NasCheckResult,
    summary="Try to reach the NAS now",
)
async def check_connection(
    connection_id: uuid.UUID, service: ConnectionsDep, user: CurrentUser
) -> NasCheckResult:
    await rate_limit.enforce(f"nas-connect:{user.id}", "20/minute")
    return await service.check(connection_id)


@router.get(
    "/connections/{connection_id}/browse",
    response_model=NasListingRead,
    summary="List a folder on my NAS",
)
async def browse_connection(
    connection_id: uuid.UUID, service: ConnectionsDep, path: PathQuery = None
) -> NasListingRead:
    return await service.browse(connection_id, path)


@router.get(
    "/connections/{connection_id}/content",
    response_class=Response,
    summary="Preview or download a file directly from my NAS",
)
async def connection_content(
    connection_id: uuid.UUID,
    request: Request,
    service: ConnectionsDep,
    user: CurrentUser,
    path: PathQuery = None,
    download: bool = False,
    compat: bool = False,
) -> Response:
    await rate_limit.enforce(f"nas-read:{user.id}", "600/minute")
    target, entry, inline = await service.open_content(connection_id, path, download=download)
    return await stream_file(request, target, entry, inline=inline, compat=compat)


@router.get(
    "/connections/{connection_id}/media-tracks",
    response_model=NasMediaTracksRead,
    summary="List subtitle and audio tracks for a video on my NAS",
)
async def connection_media_tracks(
    connection_id: uuid.UUID,
    service: ConnectionsDep,
    user: CurrentUser,
    path: PathQuery = None,
) -> NasMediaTracksRead:
    await rate_limit.enforce(f"nas-read:{user.id}", "600/minute")
    target, entry, _inline = await service.open_content(connection_id, path, download=False)
    base_url = f"/api/v1/nas/connections/{connection_id}/subtitle-track"
    return await list_nas_media_tracks(
        get_backend(),
        target,
        entry,
        allow_siblings=True,
        subtitle_url_for=lambda extra: _build_subtitle_url(base_url, {"path": path}, extra),
    )


@router.get(
    "/connections/{connection_id}/subtitle-track",
    response_class=Response,
    summary="Read a subtitle track from my NAS as WebVTT",
)
async def connection_subtitle_track(
    connection_id: uuid.UUID,
    service: ConnectionsDep,
    user: CurrentUser,
    path: PathQuery = None,
    stream: int | None = None,
    file: Annotated[str | None, Query(max_length=255)] = None,
) -> Response:
    await rate_limit.enforce(f"nas-read:{user.id}", "600/minute")
    target, entry, _inline = await service.open_content(connection_id, path, download=False)
    return await _serve_subtitle_track(
        target, entry, allow_siblings=True, stream=stream, file=file
    )


# --- sharing (owner) -----------------------------------------------------------


@router.get(
    "/share-candidates",
    response_model=list[NasRecipientCandidate],
    summary="People, groups and chats to share with",
)
async def share_candidates(
    service: SharingDep, q: Annotated[str, Query(max_length=64)] = ""
) -> list[NasRecipientCandidate]:
    return await service.candidates(q)


@router.get(
    "/items/lookup",
    response_model=NasItemAccessRead | None,
    summary="The shares already on a path of mine, if any",
)
async def lookup_item(
    service: SharingDep,
    connection_id: uuid.UUID,
    path: Annotated[str, Query(max_length=2048)] = "",
) -> NasItemAccessRead | None:
    return await service.lookup(connection_id, path)


@router.post("/shares", response_model=NasShareResult, summary="Share with people, groups, chats")
async def create_share(payload: NasShareCreate, service: SharingDep) -> NasShareResult:
    return await service.share(payload)


@router.post(
    "/links",
    response_model=NasItemAccessRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create an organisation or public link",
)
async def create_link(payload: NasLinkCreate, service: SharingDep) -> NasItemAccessRead:
    return await service.create_link(payload)


@router.get("/shared-by-me", response_model=list[NasItemAccessRead], summary="What I share")
async def shared_by_me(service: SharingDep) -> list[NasItemAccessRead]:
    return await service.shared_by_me()


@router.get("/shared-with-me", response_model=list[NasSharedWithMeRead], summary="Shared with me")
async def shared_with_me(service: SharingDep) -> list[NasSharedWithMeRead]:
    return await service.shared_with_me()


@router.get(
    "/items/{item_id}/access",
    response_model=NasItemAccessRead,
    summary="Manage access: everyone and every link with access",
)
async def item_access(item_id: uuid.UUID, service: SharingDep) -> NasItemAccessRead:
    return await service.access_of(item_id)


@router.delete(
    "/items/{item_id}/access",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Stop sharing an item with everyone",
)
async def stop_sharing(item_id: uuid.UUID, service: SharingDep) -> Response:
    await service.stop_sharing(item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/grants/{grant_id}", response_model=NasItemAccessRead, summary="Change a share")
async def update_grant(
    grant_id: uuid.UUID, payload: NasGrantUpdate, service: SharingDep
) -> NasItemAccessRead:
    return await service.update_grant(grant_id, payload)


@router.delete("/grants/{grant_id}", response_model=NasItemAccessRead, summary="Remove a share")
async def revoke_grant(grant_id: uuid.UUID, service: SharingDep) -> NasItemAccessRead:
    return await service.revoke_grant(grant_id)


# --- opening a shared item (owner and recipients) ----------------------------


@router.get("/items/{item_id}", response_model=NasViewRead, summary="Open a shared item")
async def view_item(
    item_id: uuid.UUID,
    service: SharingDep,
    path: PathQuery = None,
    link: Annotated[str | None, Query(max_length=64)] = None,
) -> NasViewRead:
    return await service.view(item_id, path, link_token=link)


@router.get("/links/{token}", response_model=NasViewRead, summary="Open an organisation link")
async def view_organization_link(
    token: str, service: SharingDep, path: PathQuery = None
) -> NasViewRead:
    return await service.view_link(token, path)


@router.get(
    "/items/{item_id}/content",
    response_class=Response,
    summary="Preview or download a shared file",
)
async def item_content(
    item_id: uuid.UUID,
    request: Request,
    service: SharingDep,
    user: CurrentUser,
    path: PathQuery = None,
    link: Annotated[str | None, Query(max_length=64)] = None,
    download: bool = False,
    compat: bool = False,
) -> Response:
    await rate_limit.enforce(f"nas-read:{user.id}", "600/minute")
    target, entry, inline = await service.open_content(
        item_id, path, download=download, link_token=link
    )
    return await stream_file(request, target, entry, inline=inline, compat=compat)


@router.get(
    "/items/{item_id}/media-tracks",
    response_model=NasMediaTracksRead,
    summary="List subtitle and audio tracks for a shared NAS video",
)
async def item_media_tracks(
    item_id: uuid.UUID,
    service: SharingDep,
    user: CurrentUser,
    path: PathQuery = None,
    link: Annotated[str | None, Query(max_length=64)] = None,
) -> NasMediaTracksRead:
    await rate_limit.enforce(f"nas-read:{user.id}", "600/minute")
    target, entry, allow_siblings = await service.open_media(item_id, path, link_token=link)
    base_url = f"/api/v1/nas/items/{item_id}/subtitle-track"
    return await list_nas_media_tracks(
        get_backend(),
        target,
        entry,
        allow_siblings=allow_siblings,
        subtitle_url_for=lambda extra: _build_subtitle_url(
            base_url, {"path": path, "link": link}, extra
        ),
    )


@router.get(
    "/items/{item_id}/subtitle-track",
    response_class=Response,
    summary="Read a subtitle track for a shared NAS video as WebVTT",
)
async def item_subtitle_track(
    item_id: uuid.UUID,
    service: SharingDep,
    user: CurrentUser,
    path: PathQuery = None,
    link: Annotated[str | None, Query(max_length=64)] = None,
    stream: int | None = None,
    file: Annotated[str | None, Query(max_length=255)] = None,
) -> Response:
    await rate_limit.enforce(f"nas-read:{user.id}", "600/minute")
    target, entry, allow_siblings = await service.open_media(item_id, path, link_token=link)
    return await _serve_subtitle_track(
        target, entry, allow_siblings=allow_siblings, stream=stream, file=file
    )


# --- public links ----------------------------------------------------------------


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@public_router.get("/{token}", response_model=PublicNasView, summary="Open a public NAS link")
async def public_view(
    token: str,
    request: Request,
    session: DbSession,
    path: PathQuery = None,
    key: Annotated[str | None, Query(max_length=1024)] = None,
) -> PublicNasView:
    await rate_limit.enforce(f"nas-public:{_client_key(request)}", "120/minute")
    return await PublicNasService(session).view(token, path, key=key)


@public_router.post(
    "/{token}/unlock", response_model=PublicNasView, summary="Enter a public link's password"
)
async def public_unlock(
    token: str, payload: PublicNasUnlock, request: Request, session: DbSession
) -> PublicNasView:
    await rate_limit.enforce(f"nas-public-unlock:{_client_key(request)}:{token}", "10/minute")
    return await PublicNasService(session).view(token, None, password=payload.password)


@public_router.get(
    "/{token}/content", response_class=Response, summary="Preview or download via a public link"
)
async def public_content(
    token: str,
    request: Request,
    session: DbSession,
    client: ClientInfoDep,
    path: PathQuery = None,
    key: Annotated[str | None, Query(max_length=1024)] = None,
    download: bool = False,
    compat: bool = False,
) -> Response:
    await rate_limit.enforce(f"nas-public:{_client_key(request)}", "600/minute")
    audit = AuditService(session, actor=None, client=client)
    target, entry, inline = await PublicNasService(session).open_content(
        token, path, key=key, download=download, audit=audit
    )
    return await stream_file(request, target, entry, inline=inline, compat=compat)


@public_router.get(
    "/{token}/media-tracks",
    response_model=NasMediaTracksRead,
    summary="List subtitle and audio tracks for a public NAS video",
)
async def public_media_tracks(
    token: str,
    request: Request,
    session: DbSession,
    path: PathQuery = None,
    key: Annotated[str | None, Query(max_length=1024)] = None,
) -> NasMediaTracksRead:
    await rate_limit.enforce(f"nas-public:{_client_key(request)}", "600/minute")
    target, entry, allow_siblings = await PublicNasService(session).open_media(
        token, path, key=key
    )
    base_url = f"/api/v1/public/nas/{token}/subtitle-track"
    return await list_nas_media_tracks(
        get_backend(),
        target,
        entry,
        allow_siblings=allow_siblings,
        subtitle_url_for=lambda extra: _build_subtitle_url(
            base_url, {"path": path, "key": key}, extra
        ),
    )


@public_router.get(
    "/{token}/subtitle-track",
    response_class=Response,
    summary="Read a subtitle track for a public NAS video as WebVTT",
)
async def public_subtitle_track(
    token: str,
    request: Request,
    session: DbSession,
    path: PathQuery = None,
    key: Annotated[str | None, Query(max_length=1024)] = None,
    stream: int | None = None,
    file: Annotated[str | None, Query(max_length=255)] = None,
) -> Response:
    await rate_limit.enforce(f"nas-public:{_client_key(request)}", "600/minute")
    target, entry, allow_siblings = await PublicNasService(session).open_media(
        token, path, key=key
    )
    return await _serve_subtitle_track(
        target, entry, allow_siblings=allow_siblings, stream=stream, file=file
    )


# --- Messenger -------------------------------------------------------------------


@router.post(
    "/conversations/{conversation_id}/share",
    response_model=ChatMessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Post a NAS file or folder into a conversation",
)
async def share_into_conversation(
    conversation_id: uuid.UUID,
    payload: NasChatShareCreate,
    session: DbSession,
    user: CurrentUser,
    service: SharingDep,
) -> ChatMessageRead:
    messages = MessageService(session)
    await messages.require_enabled()
    # Membership first: nobody learns anything about a NAS path by naming a
    # conversation they are not in.
    await messages.require_participant(conversation_id, user)
    grant = await service.share_to_conversation(
        conversation_id,
        payload,
        permission=payload.permission,
        expires_in_days=payload.expires_in_days,
    )
    return await messages.send_message(
        user, conversation_id, body=payload.body, nas_share_grant_id=grant.id
    )
