"""A person's own NAS connections: save, check, browse."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, ConflictError, NotFoundError, ValidationError
from app.models.nas import NasConnection, NasSharedItem, NasShareGrant
from app.models.user import User
from app.modules.nas.client import NasEntry, NasError, NasTarget, get_backend
from app.modules.nas.content import guess_content_type, is_previewable
from app.modules.nas.crypto import CredentialUnreadableError, decrypt_password, encrypt_password
from app.modules.nas.hosts import resolve_allowed, validate_host
from app.modules.nas.paths import normalize, validate_share_name
from app.modules.nas.settings import NasSettingsService
from app.schemas.nas import (
    NasCheckResult,
    NasConnectionCreate,
    NasConnectionRead,
    NasConnectionUpdate,
    NasEntryRead,
    NasListingRead,
)
from app.services.audit import AuditService


def nas_error(exc: NasError) -> BadRequestError:
    """A NAS failure as the API's standard error envelope (``nas_<code>``)."""
    return BadRequestError(exc.message, code=f"nas_{exc.code}")


async def target_for(
    session: AsyncSession, connection: NasConnection, *, password: str | None = None
) -> NasTarget:
    """Vet the connection's address against today's allow-list and build a target.

    Called on *every* use, not only when saving: an administrator who removes a
    range from the list must cut off connections that already point into it.
    """
    allowlist = await NasSettingsService(session).allowlist()
    server = await resolve_allowed(connection.host, allowlist)
    if password is None:
        try:
            password = decrypt_password(connection.password_encrypted)
        except CredentialUnreadableError as exc:
            raise BadRequestError(str(exc), code="nas_credentials_unreadable") from exc
    return NasTarget(
        key=str(connection.id),
        server=server,
        port=connection.port,
        share=connection.share_name,
        base_path=connection.base_path,
        username=connection.username,
        password=password,
        domain=connection.domain,
        encrypt=connection.require_encryption,
    )


def _read(connection: NasConnection, shared: int = 0) -> NasConnectionRead:
    return NasConnectionRead(
        id=connection.id,
        name=connection.name,
        host=connection.host,
        port=connection.port,
        share_name=connection.share_name,
        base_path=connection.base_path,
        domain=connection.domain,
        username=connection.username,
        require_encryption=connection.require_encryption,
        is_active=connection.is_active,
        last_checked_at=connection.last_checked_at,
        last_error=connection.last_error,
        shared_item_count=shared,
        created_at=connection.created_at,
        updated_at=connection.updated_at,
    )


class NasConnectionService:
    def __init__(self, session: AsyncSession, user: User, audit: AuditService) -> None:
        self.session = session
        self.user = user
        self.audit = audit
        self.settings = NasSettingsService(session)

    async def get_owned(self, connection_id: uuid.UUID) -> NasConnection:
        connection = await self.session.get(NasConnection, connection_id)
        if connection is None or connection.owner_id != self.user.id:
            raise NotFoundError("NAS connection not found.")
        return connection

    async def list(self) -> list[NasConnectionRead]:
        await self.settings.require_use(self.user)
        rows = (
            await self.session.scalars(
                select(NasConnection)
                .where(NasConnection.owner_id == self.user.id)
                .order_by(func.lower(NasConnection.name))
            )
        ).all()
        counts: dict = dict(
            (
                await self.session.execute(
                    select(NasSharedItem.connection_id, func.count(func.distinct(NasSharedItem.id)))
                    .join(NasShareGrant, NasShareGrant.item_id == NasSharedItem.id)
                    .where(
                        NasSharedItem.owner_id == self.user.id,
                        NasShareGrant.revoked_at.is_(None),
                    )
                    .group_by(NasSharedItem.connection_id)
                )
            )
            .tuples()
            .all()
        )
        return [_read(row, int(counts.get(row.id, 0))) for row in rows]

    async def _check(self, connection: NasConnection, *, password: str | None = None) -> None:
        """Reach the NAS, record the outcome on the row, raise if it failed."""
        try:
            target = await target_for(self.session, connection, password=password)
            await get_backend().check(target)
        except NasError as exc:
            connection.last_checked_at = datetime.now(UTC)
            connection.last_error = exc.message[:500]
            raise nas_error(exc) from exc
        connection.last_checked_at = datetime.now(UTC)
        connection.last_error = None

    async def create(self, payload: NasConnectionCreate) -> NasConnectionRead:
        await self.settings.require_use(self.user)
        connection = NasConnection(
            id=uuid.uuid4(),
            owner_id=self.user.id,
            name=payload.name.strip(),
            host=validate_host(payload.host),
            port=payload.port,
            share_name=validate_share_name(payload.share_name),
            base_path=normalize(payload.base_path),
            domain=payload.domain.strip(),
            username=payload.username.strip(),
            password_encrypted=encrypt_password(payload.password),
            require_encryption=payload.require_encryption,
        )
        if not connection.name:
            raise ValidationError("Give the connection a name.", code="nas_name_required")
        # A connection that has never worked is not saved: it would only fail
        # later, in front of the people it was shared with.
        await self._check(connection, password=payload.password)
        self.session.add(connection)
        try:
            await self.session.flush()
        except IntegrityError as exc:
            raise ConflictError(
                "You already have a NAS connection with this name.", code="nas_name_taken"
            ) from exc
        await self.audit.record(
            "nas_connection_created",
            entity_type="nas_connection",
            entity_id=connection.id,
            entity_label=connection.name,
            details={
                "host": connection.host,
                "share": connection.share_name,
                "username": connection.username,
            },
        )
        return _read(connection)

    async def update(
        self, connection_id: uuid.UUID, payload: NasConnectionUpdate
    ) -> NasConnectionRead:
        await self.settings.require_use(self.user)
        connection = await self.get_owned(connection_id)
        changed: list[str] = []
        reach_changed = False
        if payload.name is not None and payload.name.strip() != connection.name:
            if not payload.name.strip():
                raise ValidationError("Give the connection a name.", code="nas_name_required")
            connection.name = payload.name.strip()
            changed.append("name")
        if payload.host is not None:
            host = validate_host(payload.host)
            if host != connection.host:
                connection.host = host
                changed.append("host")
                reach_changed = True
        if payload.port is not None and payload.port != connection.port:
            connection.port = payload.port
            changed.append("port")
            reach_changed = True
        if payload.share_name is not None:
            share = validate_share_name(payload.share_name)
            if share != connection.share_name:
                connection.share_name = share
                changed.append("share_name")
                reach_changed = True
        if payload.base_path is not None:
            base = normalize(payload.base_path)
            if base != connection.base_path:
                connection.base_path = base
                changed.append("base_path")
                reach_changed = True
        if payload.domain is not None and payload.domain.strip() != connection.domain:
            connection.domain = payload.domain.strip()
            changed.append("domain")
            reach_changed = True
        if payload.username is not None and payload.username.strip() != connection.username:
            connection.username = payload.username.strip()
            changed.append("username")
            reach_changed = True
        new_password = payload.password if payload.password else None
        if new_password is not None:
            connection.password_encrypted = encrypt_password(new_password)
            changed.append("password")
            reach_changed = True
        if (
            payload.require_encryption is not None
            and payload.require_encryption != connection.require_encryption
        ):
            connection.require_encryption = payload.require_encryption
            changed.append("require_encryption")
            reach_changed = True
        if payload.is_active is not None and payload.is_active != connection.is_active:
            connection.is_active = payload.is_active
            changed.append("is_active")
            reach_changed = reach_changed or payload.is_active
        if reach_changed and connection.is_active:
            await self._check(connection, password=new_password)
        try:
            await self.session.flush()
        except IntegrityError as exc:
            raise ConflictError(
                "You already have a NAS connection with this name.", code="nas_name_taken"
            ) from exc
        if changed:
            await self.audit.record(
                "nas_connection_updated",
                entity_type="nas_connection",
                entity_id=connection.id,
                entity_label=connection.name,
                details={"changed": changed},
            )
        # The flush expired the server-side ``updated_at``; load it here, as
        # reading it lazily outside the async session raises MissingGreenlet.
        await self.session.refresh(connection, ["updated_at"])
        return _read(connection)

    async def delete(self, connection_id: uuid.UUID) -> None:
        """Remove the connection - and with it every share made from it."""
        connection = await self.get_owned(connection_id)
        label = connection.name
        await self.session.delete(connection)
        await self.session.flush()
        await self.audit.record(
            "nas_connection_deleted",
            entity_type="nas_connection",
            entity_id=connection_id,
            entity_label=label,
        )

    async def check(self, connection_id: uuid.UUID) -> NasCheckResult:
        await self.settings.require_use(self.user)
        connection = await self.get_owned(connection_id)
        try:
            await self._check(connection)
        except BadRequestError as exc:
            await self.session.flush()
            return NasCheckResult(ok=False, code=exc.code, message=exc.message)
        except ValidationError as exc:
            connection.last_checked_at = datetime.now(UTC)
            connection.last_error = exc.message[:500]
            await self.session.flush()
            return NasCheckResult(ok=False, code=exc.code, message=exc.message)
        await self.session.flush()
        return NasCheckResult(ok=True)

    async def browse(self, connection_id: uuid.UUID, path: str | None) -> NasListingRead:
        await self.settings.require_use(self.user)
        connection = await self.get_owned(connection_id)
        if not connection.is_active:
            raise BadRequestError("This NAS connection is paused.", code="nas_connection_paused")
        relative = normalize(path)
        target = await target_for(self.session, connection)
        try:
            listing = await get_backend().list_dir(target, relative)
        except NasError as exc:
            raise nas_error(exc) from exc
        shared: dict = dict(
            (
                await self.session.execute(
                    select(NasSharedItem.path, NasSharedItem.id)
                    .join(NasShareGrant, NasShareGrant.item_id == NasSharedItem.id)
                    .where(
                        NasSharedItem.connection_id == connection.id,
                        NasShareGrant.revoked_at.is_(None),
                    )
                    .distinct()
                )
            )
            .tuples()
            .all()
        )
        return NasListingRead(
            path=relative,
            entries=[
                NasEntryRead(
                    name=entry.name,
                    path=entry.path,
                    is_dir=entry.is_dir,
                    size=entry.size,
                    modified_at=entry.modified_at,
                    content_type=None if entry.is_dir else guess_content_type(entry.name),
                    shared_item_id=shared.get(entry.path),
                )
                for entry in listing.entries
            ],
            truncated=listing.truncated,
        )

    async def open_content(
        self, connection_id: uuid.UUID, path: str | None, *, download: bool
    ) -> tuple[NasTarget, NasEntry, bool]:
        """Stream a file directly from the owner's own NAS connection."""
        await self.settings.require_use(self.user)
        connection = await self.get_owned(connection_id)
        if not connection.is_active:
            raise BadRequestError("This NAS connection is paused.", code="nas_connection_paused")
        relative = normalize(path)
        target = await target_for(self.session, connection)
        try:
            entry = await get_backend().stat(target, relative)
        except NasError as exc:
            raise nas_error(exc) from exc
        if entry.is_dir:
            raise BadRequestError("That item is a folder, not a file.", code="nas_is_a_directory")
        inline = not download and is_previewable(entry.name)
        return target, entry, inline
