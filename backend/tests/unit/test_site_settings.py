from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from pydantic import ValidationError

from app.models.audit import AuditAction
from app.models.site_settings import DEFAULT_TRASH_RETENTION_DAYS
from app.schemas.site_settings import (
    SidebarPermissions,
    SiteSettingsUpdate,
    SystemAnnouncement,
)
from app.services.site_settings import SiteSettingsService


class _Result:
    def __init__(self, row):
        self.row = row

    def scalar_one_or_none(self):
        return self.row


def test_sidebar_permissions_default_keeps_knowledge_navigation_open() -> None:
    permissions = SidebarPermissions()

    assert permissions.home == ["admin", "member"]
    assert permissions.spaces == ["admin", "member"]
    assert permissions.favorites == ["admin", "member"]
    assert permissions.pinned == ["admin", "member"]
    assert permissions.settings == ["admin"]
    assert permissions.backups == ["admin"]


def test_sidebar_permissions_allows_hiding_knowledge_navigation_from_everyone() -> None:
    permissions = SidebarPermissions(recent=[])
    assert permissions.recent == []


def test_sidebar_permissions_dedupes_an_explicit_role_list() -> None:
    permissions = SidebarPermissions(recent=["admin", "admin", "member"])
    assert permissions.recent == ["admin", "member"]


def test_sidebar_permissions_does_not_expose_administration_to_members() -> None:
    with pytest.raises(ValidationError, match="administrators only"):
        SidebarPermissions(settings=["admin", "member"])


def test_sidebar_permissions_coerces_home_back_to_visible_for_everyone() -> None:
    """Coerced, not rejected: this model also parses whatever is already
    stored on the settings row, including a legacy value saved before Home
    became fixed. Rejecting it would crash every effective-settings read."""
    assert SidebarPermissions(home=["admin"]).home == ["admin", "member"]
    assert SidebarPermissions(home=[]).home == ["admin", "member"]


def test_site_settings_validators_normalise_and_validate_extensions() -> None:
    payload = SiteSettingsUpdate(
        site_name="  WikiHub  ", allowed_attachment_types=[".PNG", "png", "", "*"]
    )
    assert payload.site_name == "WikiHub"
    assert payload.allowed_attachment_types == ["png", "*"]
    assert SiteSettingsUpdate(site_name="   ").site_name is None
    with pytest.raises(ValidationError, match="valid file extension"):
        SiteSettingsUpdate(allowed_attachment_types=["not-valid!"])


def test_site_settings_string_fields_normalise_blanks_to_none() -> None:
    blank = SiteSettingsUpdate(
        theme_color="   ", default_font="   ", logo_icon="   ", custom_logo_url="   "
    )
    assert blank.theme_color is None
    assert blank.default_font is None
    assert blank.logo_icon is None
    assert blank.custom_logo_url is None

    trimmed = SiteSettingsUpdate(
        theme_color="  Emerald  ",
        default_font="  Inter  ",
        logo_icon="  Book  ",
        custom_logo_url="  /logo.png  ",
    )
    assert trimmed.theme_color == "Emerald"
    assert trimmed.default_font == "inter"
    assert trimmed.logo_icon == "book"
    assert trimmed.custom_logo_url == "/logo.png"

    unset = SiteSettingsUpdate()
    assert unset.theme_color is None
    assert unset.default_font is None
    assert unset.logo_icon is None
    assert unset.custom_logo_url is None

    explicit_none = SiteSettingsUpdate(
        site_name=None,
        theme_color=None,
        default_font=None,
        logo_icon=None,
        custom_logo_url=None,
        allowed_attachment_types=None,
    )
    assert explicit_none.theme_color is None
    assert explicit_none.default_font is None
    assert explicit_none.logo_icon is None
    assert explicit_none.custom_logo_url is None
    assert explicit_none.allowed_attachment_types is None


def test_site_settings_effective_defaults_and_overrides() -> None:
    defaults = SiteSettingsService.env_defaults()
    assert defaults.max_upload_size_bytes > 0
    assert defaults.theme_color == "blue"
    assert defaults.logo_icon == "default"
    assert defaults.custom_logo_url is None
    assert defaults.chat_enabled is True
    # Nobody has chosen a Trash period: a deleted page is kept for 30 days.
    assert defaults.trash_retention_days == DEFAULT_TRASH_RETENTION_DAYS == 30
    overridden = type(
        "Row",
        (),
        {
            "site_name": "Custom",
            "theme_color": "emerald",
            "logo_icon": "sparkles",
            "custom_logo_url": "https://example.com/logo.svg",
            "max_upload_size_mb": 2,
            "max_backup_import_size_mb": 3,
            "allowed_attachment_types": ["md"],
            "sidebar_permissions": None,
            "session_ttl_hours": 4,
            "trash_retention_days": 90,
            "chat_enabled": False,
        },
    )()
    effective = SiteSettingsService._effective(overridden)
    assert effective.site_name == "Custom"
    assert effective.theme_color == "emerald"
    assert effective.logo_icon == "sparkles"
    assert effective.custom_logo_url == "https://example.com/logo.svg"
    assert effective.max_upload_size_mb == 2
    assert effective.max_backup_import_size_mb == 3
    assert effective.allowed_attachment_types == ["md"]
    assert effective.session_ttl_hours == 4
    assert effective.trash_retention_days == 90
    assert effective.chat_enabled is False


@pytest.mark.asyncio
async def test_site_settings_read_and_update_audit_paths() -> None:
    row = SimpleNamespace(
        site_name="Old",
        theme_color=None,
        logo_icon=None,
        custom_logo_url=None,
        max_upload_size_mb=None,
        max_backup_import_size_mb=None,
        allowed_attachment_types=None,
        sidebar_permissions=None,
        session_ttl_hours=None,
        updated_by_id="user-id",
        updated_at=None,
    )
    session = Mock()
    session.execute = AsyncMock(return_value=_Result(row))
    session.get = AsyncMock(return_value=SimpleNamespace(username="admin"))
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    service = SiteSettingsService(session, actor=SimpleNamespace(id="actor-id"))
    service.audit.record = AsyncMock()

    read = await service.read()
    assert read.updated_by_username == "admin"
    effective = await service.get_effective()
    assert effective.site_name == "Old"
    assert (await service.read_sidebar_permissions()).permissions.home == ["admin", "member"]

    await service.update(SiteSettingsUpdate(site_name="New"))
    assert row.site_name == "New"
    assert row.updated_by_id == "actor-id"
    service.audit.record.assert_awaited_once()


@pytest.mark.asyncio
async def test_site_settings_update_creates_row_and_skips_empty_audit() -> None:
    session = Mock()
    session.execute = AsyncMock(return_value=_Result(None))
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    service = SiteSettingsService(session)
    service.audit.record = AsyncMock()
    result = await service.update(SiteSettingsUpdate())
    assert result.overrides.site_name is None
    service.audit.record.assert_not_awaited()


@pytest.mark.parametrize("days", [1, 30, 3650])
def test_trash_retention_accepts_one_day_to_ten_years(days: int) -> None:
    assert SiteSettingsUpdate(trash_retention_days=days).trash_retention_days == days


@pytest.mark.parametrize("days", [0, -1, 3651])
def test_trash_retention_refuses_nonsense(days: int) -> None:
    with pytest.raises(ValidationError):
        SiteSettingsUpdate(trash_retention_days=days)


@pytest.mark.asyncio
async def test_trash_retention_is_stored_audited_and_reset_by_null() -> None:
    row = SimpleNamespace(
        site_name=None,
        theme_color=None,
        default_font=None,
        logo_icon=None,
        custom_logo_url=None,
        max_upload_size_mb=None,
        max_backup_import_size_mb=None,
        allowed_attachment_types=None,
        sidebar_permissions=None,
        session_ttl_hours=None,
        trash_retention_days=None,
        updated_by_id=None,
        updated_at=None,
    )
    session = Mock()
    session.execute = AsyncMock(return_value=_Result(row))
    session.get = AsyncMock(return_value=None)
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    service = SiteSettingsService(session, actor=SimpleNamespace(id="actor-id"))
    service.audit.record = AsyncMock()

    result = await service.update(SiteSettingsUpdate(trash_retention_days=90))
    assert row.trash_retention_days == 90
    assert result.overrides.trash_retention_days == 90
    assert result.effective.trash_retention_days == 90
    changes = service.audit.record.await_args.kwargs["details"]["changes"]
    assert "trash_retention_days" in changes

    # An explicit null puts the built-in default back; leaving it out changes nothing.
    await service.update(SiteSettingsUpdate(site_name="Docs"))
    assert row.trash_retention_days == 90
    result = await service.update(SiteSettingsUpdate(trash_retention_days=None))
    assert row.trash_retention_days is None
    assert result.overrides.trash_retention_days is None
    assert result.effective.trash_retention_days == DEFAULT_TRASH_RETENTION_DAYS


def test_system_announcement_schedule_and_content_validation() -> None:
    now = datetime(2026, 10, 30, 10, 0, tzinfo=UTC)

    # Disabled or empty content is never active
    assert not SystemAnnouncement(enabled=True, content_html="<p>   </p>").is_currently_active(now)
    assert not SystemAnnouncement(enabled=False, content_html="<p>Hello</p>").is_currently_active(now)

    # Active when enabled, non-empty, and within schedule
    active = SystemAnnouncement(
        enabled=True,
        level="warning",
        title="  Release v2.5  ",
        content_html="<p>Deploying at <strong>18:00</strong></p>",
        starts_at=now - timedelta(hours=1),
        expires_at=now + timedelta(hours=2),
        dismissible=False,
        show_on_login=True,
    )
    assert active.title == "Release v2.5"
    assert active.is_currently_active(now)
    assert not active.is_currently_active(now - timedelta(hours=2))
    assert not active.is_currently_active(now + timedelta(hours=2))

    # Rejects expiry before or equal to start
    with pytest.raises(ValidationError, match="after the start time"):
        SystemAnnouncement(
            enabled=True,
            content_html="<p>Notice</p>",
            starts_at=now,
            expires_at=now - timedelta(minutes=5),
        )

    # title=None, content_html="" / None cleanups
    ann_none = SystemAnnouncement(title=None, content_html="")
    assert ann_none.title is None
    assert ann_none.content_html == ""

    # naive starts_at converted to UTC and is_currently_active with naive now
    naive_dt = datetime(2026, 10, 30, 10, 0)
    ann_naive = SystemAnnouncement(starts_at=naive_dt)
    assert ann_naive.starts_at.tzinfo == UTC
    assert not ann_naive.is_currently_active(now=naive_dt)


@pytest.mark.asyncio
async def test_system_announcement_update_records_audit_and_reads_active() -> None:
    row = SimpleNamespace(
        site_name=None,
        theme_color=None,
        default_font=None,
        logo_icon=None,
        custom_logo_url=None,
        max_upload_size_mb=None,
        max_backup_import_size_mb=None,
        allowed_attachment_types=None,
        sidebar_permissions=None,
        announcement=None,
        session_ttl_hours=None,
        trash_retention_days=None,
        updated_by_id=None,
        updated_at=None,
    )
    session = Mock()
    session.execute = AsyncMock(return_value=_Result(row))
    session.get = AsyncMock(return_value=None)
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    service = SiteSettingsService(session, actor=SimpleNamespace(id="actor-id"))
    service.audit.record = AsyncMock()

    announcement = SystemAnnouncement(
        enabled=True,
        level="info",
        title="Release Notice",
        content_html="<p>Contact admin@example.com</p>",
    )
    result = await service.update(SiteSettingsUpdate(announcement=announcement))
    assert row.announcement is not None
    assert row.announcement["updated_at"] is not None
    assert result.effective.announcement.enabled is True
    assert result.effective.announcement.title == "Release Notice"
    service.audit.record.assert_awaited_once()
    assert service.audit.record.await_args.args[0] == AuditAction.announcement_updated

    active_read = await service.read_announcement()
    assert active_read.announcement is not None
    assert active_read.announcement.title == "Release Notice"

    # Only sidebar_permissions updated audits with sidebar_permissions_updated action
    service.audit.record.reset_mock()
    await service.update(SiteSettingsUpdate(sidebar_permissions={"home": ["admin"]}))
    assert service.audit.record.await_args.args[0] == AuditAction.sidebar_permissions_updated


def test_announcement_is_currently_active_naive_timezone() -> None:
    ann = SystemAnnouncement(
        enabled=True,
        title="Notice",
        content_html="<p>Test</p>",
        starts_at=datetime(2025, 1, 1, tzinfo=UTC),
        expires_at=datetime(2025, 1, 10, tzinfo=UTC),
    )
    # Passing naive datetime should be converted to UTC
    naive_within = datetime(2025, 1, 5)
    assert ann.is_currently_active(now=naive_within) is True
    naive_before = datetime(2024, 12, 31)
    assert ann.is_currently_active(now=naive_before) is False
    naive_after = datetime(2025, 1, 11)
    assert ann.is_currently_active(now=naive_after) is False


