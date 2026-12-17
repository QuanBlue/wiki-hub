"""The administrator's NAS switches, and who may use the feature."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import PermissionDeniedError, ServiceUnavailableError
from app.models.nas import NasSettings
from app.models.permission import GlobalPermission
from app.models.user import User
from app.modules.nas.hosts import AllowList, build_allowlist, parse_entry
from app.modules.permissions.service import PermissionService
from app.schemas.nas import NasSettingsRead, NasSettingsUpdate, NasStatusRead
from app.services.audit import AuditService


def _read(row: NasSettings | None) -> NasSettingsRead:
    if row is None:
        return NasSettingsRead(
            enabled=False,
            allowed_hosts=[],
            public_links_enabled=True,
            organization_links_enabled=True,
            max_public_link_days=None,
        )
    return NasSettingsRead(
        enabled=row.enabled,
        allowed_hosts=list(row.allowed_hosts or []),
        public_links_enabled=row.public_links_enabled,
        organization_links_enabled=row.organization_links_enabled,
        max_public_link_days=row.max_public_link_days,
    )


class NasSettingsService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def row(self) -> NasSettings | None:
        return (await self.session.execute(select(NasSettings))).scalar_one_or_none()

    async def get(self) -> NasSettingsRead:
        return _read(await self.row())

    async def allowlist(self) -> AllowList:
        return build_allowlist((await self.get()).allowed_hosts)

    async def update(self, payload: NasSettingsUpdate, audit: AuditService) -> NasSettingsRead:
        row = await self.row()
        if row is None:
            row = NasSettings(id=1, allowed_hosts=[])
            self.session.add(row)
        changed: dict[str, object] = {}
        if payload.enabled is not None and payload.enabled != row.enabled:
            row.enabled = payload.enabled
            changed["enabled"] = payload.enabled
        if payload.allowed_hosts is not None:
            canonical: list[str] = []
            for entry in payload.allowed_hosts:
                if not entry.strip():
                    continue
                value = parse_entry(entry)
                if value not in canonical:
                    canonical.append(value)
            if canonical != list(row.allowed_hosts or []):
                row.allowed_hosts = canonical
                changed["allowed_hosts"] = canonical
        if (
            payload.public_links_enabled is not None
            and payload.public_links_enabled != row.public_links_enabled
        ):
            row.public_links_enabled = payload.public_links_enabled
            changed["public_links_enabled"] = payload.public_links_enabled
        if (
            payload.organization_links_enabled is not None
            and payload.organization_links_enabled != row.organization_links_enabled
        ):
            row.organization_links_enabled = payload.organization_links_enabled
            changed["organization_links_enabled"] = payload.organization_links_enabled
        if payload.clear_max_public_link_days:
            if row.max_public_link_days is not None:
                row.max_public_link_days = None
                changed["max_public_link_days"] = None
        elif (
            payload.max_public_link_days is not None
            and payload.max_public_link_days != row.max_public_link_days
        ):
            row.max_public_link_days = payload.max_public_link_days
            changed["max_public_link_days"] = payload.max_public_link_days
        if audit.actor is not None:
            row.updated_by_id = audit.actor.id
        await self.session.flush()
        if changed:
            await audit.record("nas_settings_updated", entity_type="nas_settings", details=changed)
        return _read(row)

    async def can_use(self, user: User) -> bool:
        """Enabled by an administrator, and the person holds ``use_nas`` (or is an admin)."""
        if not (await self.get()).enabled:
            return False
        return await PermissionService(self.session).has_global(user, GlobalPermission.use_nas)

    async def require_use(self, user: User) -> NasSettingsRead:
        current = await self.get()
        if not current.enabled:
            raise ServiceUnavailableError(
                "NAS sharing is turned off on this WikiHub.", code="nas_disabled"
            )
        if not await PermissionService(self.session).has_global(user, GlobalPermission.use_nas):
            raise PermissionDeniedError(
                "You have not been given access to NAS sharing.", code="nas_not_permitted"
            )
        return current

    async def require_enabled(self) -> NasSettingsRead:
        current = await self.get()
        if not current.enabled:
            raise ServiceUnavailableError(
                "NAS sharing is turned off on this WikiHub.", code="nas_disabled"
            )
        return current

    async def status(self, user: User) -> NasStatusRead:
        current = await self.get()
        return NasStatusRead(
            enabled=current.enabled,
            can_use=current.enabled and await self.can_use(user),
            public_links_enabled=current.public_links_enabled,
            organization_links_enabled=current.organization_links_enabled,
            max_public_link_days=current.max_public_link_days,
            has_allowed_hosts=bool(current.allowed_hosts),
        )
