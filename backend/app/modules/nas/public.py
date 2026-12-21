"""Opening a NAS share through a public "anyone with the link" URL.

No account is involved, so the link's token *is* the credential. A password, if
set, is checked once and exchanged for a short-lived signed key; file and
folder requests then carry that key (a plain ``<a href>`` or ``<video src>``
cannot send a password header).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import AuthenticationError, NotFoundError
from app.core.security import verify_password
from app.models.nas import NasSharedItem as _Item
from app.models.nas import NasShareGrant
from app.modules.nas.client import NasEntry, NasTarget
from app.modules.nas.content import guess_content_type
from app.modules.nas.settings import NasSettingsService
from app.modules.nas.sharing import (
    NasAccessResolver,
    describe,
    display_name,
    is_active_grant,
    open_for_reading,
    owner_read,
)
from app.schemas.nas import NasItemRead, PublicNasView
from app.services.audit import AuditService

_KEY_TYPE = "nas_public"
_KEY_TTL = timedelta(hours=4)

_GONE = "This link does not exist, has expired or was turned off."


def _issue_key(grant: NasShareGrant) -> str:
    now = datetime.now(UTC)
    payload = {
        "type": _KEY_TYPE,
        "gid": str(grant.id),
        # Changing or removing the password must invalidate keys already handed out.
        "pwh": (grant.password_hash or "")[-16:],
        "iat": int(now.timestamp()),
        "exp": int((now + _KEY_TTL).timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def _key_valid(grant: NasShareGrant, key: str | None) -> bool:
    if not key:
        return False
    try:
        claims = jwt.decode(key, settings.secret_key, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return False
    return (
        claims.get("type") == _KEY_TYPE
        and claims.get("gid") == str(grant.id)
        and claims.get("pwh") == (grant.password_hash or "")[-16:]
    )


class PublicNasService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.access = NasAccessResolver(session)

    async def _grant(self, token: str) -> NasShareGrant:
        current = await NasSettingsService(self.session).get()
        if not current.enabled or not current.public_links_enabled:
            raise NotFoundError(_GONE, code="nas_link_unavailable")
        grant = (
            await self.session.scalars(
                select(NasShareGrant).where(
                    NasShareGrant.token == token, NasShareGrant.kind == "public"
                )
            )
        ).first()
        if grant is None or not is_active_grant(grant):
            raise NotFoundError(_GONE, code="nas_link_unavailable")
        return grant

    async def view(
        self,
        token: str,
        sub_path: str | None,
        *,
        password: str | None = None,
        key: str | None = None,
    ) -> PublicNasView:
        grant = await self._grant(token)
        item = await self.session.get(_Item, grant.item_id)
        if item is None:
            raise NotFoundError(_GONE, code="nas_link_unavailable")
        usable = await self.access.usable(item)
        locked = PublicNasView(
            name=item.name,
            is_dir=item.is_dir,
            owner_name=display_name(usable.owner),
            permission=grant.permission,
            has_password=bool(grant.password_hash),
            is_password_verified=False,
            expires_at=grant.expires_at,
        )
        access_key: str | None = None
        if grant.password_hash:
            if password:
                if not verify_password(password, grant.password_hash):
                    raise AuthenticationError(
                        "That password is not right.", code="nas_link_password_wrong"
                    )
                access_key = _issue_key(grant)
            elif _key_valid(grant, key):
                access_key = key
            else:
                return locked
        else:
            access_key = _issue_key(grant)

        if not sub_path:
            grant.view_count += 1
        item_read = NasItemRead(
            id=item.id,
            name=item.name,
            path="",
            is_dir=item.is_dir,
            size_bytes=item.size_bytes,
            modified_at=item.modified_at,
            content_type=None if item.is_dir else guess_content_type(item.name),
            owner=owner_read(usable.owner),
            created_at=item.created_at,
        )
        state = await describe(
            self.session, usable, item_read, grant.permission, sub_path, is_owner=False
        )
        await self.session.flush()
        return locked.model_copy(
            update={
                "is_password_verified": True,
                "access_key": access_key,
                "available": state.available,
                "unavailable_reason": state.unavailable_reason,
                "entry": state.entry,
                "listing": state.listing,
            }
        )

    async def open_content(
        self,
        token: str,
        sub_path: str | None,
        *,
        key: str | None,
        download: bool,
        audit: AuditService,
    ) -> tuple[NasTarget, NasEntry, bool]:
        grant = await self._grant(token)
        if not _key_valid(grant, key):
            raise AuthenticationError("Open the link again to continue.", code="nas_link_locked")
        item = await self.session.get(_Item, grant.item_id)
        if item is None:
            raise NotFoundError(_GONE, code="nas_link_unavailable")
        usable = await self.access.usable(item)
        target, entry, inline = await open_for_reading(
            self.session, usable, grant.permission, sub_path, download=download
        )
        if download:
            await audit.record(
                "nas_file_downloaded",
                entity_type="nas_shared_item",
                entity_id=item.id,
                entity_label=entry.name,
                details={"path": entry.path, "via": "public_link", "grant": str(grant.id)},
            )
        return target, entry, inline

    async def open_media(
        self,
        token: str,
        sub_path: str | None,
        *,
        key: str | None,
    ) -> tuple[NasTarget, NasEntry, bool]:
        """Resolve a publicly shared video for subtitle/audio track inspection."""
        grant = await self._grant(token)
        if not _key_valid(grant, key):
            raise AuthenticationError("Open the link again to continue.", code="nas_link_locked")
        item = await self.session.get(_Item, grant.item_id)
        if item is None:
            raise NotFoundError(_GONE, code="nas_link_unavailable")
        usable = await self.access.usable(item)
        target, entry, _inline = await open_for_reading(
            self.session, usable, grant.permission, sub_path, download=False
        )
        return target, entry, bool(item.is_dir)
