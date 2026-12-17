"""Coverage tests for seasonal themes, lunar calendar, site settings, and related modules."""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, date, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from app.api.v1 import admin_monitor, meta
from app.api.v1 import site_settings as site_settings_api
from app.core.config import Environment, Settings
from app.core.exceptions import BadRequestError, ServiceUnavailableError
from app.models.admin_mail import MailHealth
from app.modules.admin_mail import crypto as mail_crypto
from app.modules.admin_mail import smtp as mail_smtp
from app.modules.stats.service import MAX_CUSTOM_DAYS, StatsService, resolve_window
from app.schemas.site_settings import (
    EffectiveSettings,
    SeasonalActivateRequest,
    SeasonalEventItem,
    SeasonalThemeSettings,
    SiteSettingsUpdate,
)
from app.services import lunar_calendar, seasonal_theme
from app.services.site_settings import SiteSettingsService
from app.workers import tasks


class _ScalarResult:
    def __init__(self, row: object) -> None:
        self._row = row

    def scalar_one_or_none(self) -> object:
        return self._row


def _make_event(
    event_id: str = "custom_ev",
    *,
    preset: str = "new_year",
    calendar_type: str = "solar",
    event_month: int = 6,
    event_day: int = 15,
    start_month: int = 6,
    start_day: int = 14,
    end_month: int = 6,
    end_day: int = 16,
    enabled: bool = True,
    auto_activate: bool = True,
    show_on_home_calendar: bool = True,
) -> SeasonalEventItem:
    return SeasonalEventItem(
        id=event_id,
        builtin=False,
        name_en=f"Event {event_id}",
        name_vi=f"Sự kiện {event_id}",
        preset=preset,  # type: ignore[arg-type]
        calendar_type=calendar_type,  # type: ignore[arg-type]
        event_month=event_month,
        event_day=event_day,
        start_month=start_month,
        start_day=start_day,
        end_month=end_month,
        end_day=end_day,
        enabled=enabled,
        auto_activate=auto_activate,
        show_on_home_calendar=show_on_home_calendar,
    )


def _settings_row(**overrides: object) -> SimpleNamespace:
    values: dict[str, object] = {
        "site_name": None,
        "theme_color": None,
        "default_font": None,
        "logo_icon": None,
        "custom_logo_url": None,
        "max_upload_size_mb": None,
        "max_backup_import_size_mb": None,
        "allowed_attachment_types": None,
        "sidebar_permissions": None,
        "announcement": None,
        "seasonal_theme": None,
        "login_panel": None,
        "login_image_object_key": None,
        "login_image_content_type": None,
        "login_image_updated_at": None,
        "session_ttl_hours": None,
        "trash_retention_days": None,
        "public_shares_enabled": None,
        "chat_enabled": None,
        "require_2fa_mode": "off",
        "updated_by_id": None,
        "updated_at": None,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


# ---------------------------------------------------------------------------
# seasonal_theme.py: _today_vn, wrap-around windows, filtering, reminders
# ---------------------------------------------------------------------------


def test_today_vn_handles_naive_and_aware_datetimes() -> None:
    naive_utc = datetime(2026, 12, 24, 20, 0)
    assert seasonal_theme._today_vn(naive_utc) == date(2026, 12, 25)

    aware_utc = datetime(2026, 12, 24, 16, 0, tzinfo=UTC)
    assert seasonal_theme._today_vn(aware_utc) == date(2026, 12, 24)

    assert isinstance(seasonal_theme._today_vn(None), date)


def test_resolve_occurrence_wrap_around_with_event_in_start_year() -> None:
    solar_nye = _make_event(
        "solar_nye",
        calendar_type="solar",
        event_month=12,
        event_day=31,
        start_month=12,
        start_day=29,
        end_month=1,
        end_day=2,
    )
    ev_date, starts_on, ends_on = seasonal_theme._resolve_occurrence(solar_nye, 2026)
    assert ev_date == date(2026, 12, 31)
    assert starts_on == date(2026, 12, 29)
    assert ends_on == date(2027, 1, 2)

    lunar_nye = _make_event(
        "lunar_nye",
        calendar_type="lunar",
        event_month=12,
        event_day=29,
        start_month=12,
        start_day=25,
        end_month=1,
        end_day=3,
    )
    l_ev, l_start, l_end = seasonal_theme._resolve_occurrence(lunar_nye, 2026)
    assert l_start < l_ev < l_end
    assert l_ev.year == 2027
    assert l_end == lunar_calendar.lunar_to_solar(2027, 1, 3)


def test_seasonal_filters_skip_disabled_hidden_and_unmatched_events(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    disabled = _make_event("disabled_ev", enabled=False)
    no_auto = _make_event("manual_only", auto_activate=False, show_on_home_calendar=False)
    none_preset = _make_event("no_preset", preset="none")
    active = _make_event("active_ev", preset="christmas")

    cfg = SeasonalThemeSettings(
        mode="auto",
        reminder_enabled=True,
        reminder_days_before=5,
        events=[disabled, no_auto, none_preset, active],
    )

    resolved = seasonal_theme.resolve_active_seasonal_theme(cfg, date(2026, 6, 15))
    assert resolved.event_id == "active_ev"
    assert resolved.preset == "christmas"

    reminders = seasonal_theme.find_upcoming_reminders(cfg, date(2026, 6, 10))
    assert [r.event_id for r in reminders] == ["active_ev", "manual_only"]

    calendar = seasonal_theme.build_home_calendar(cfg, date(2026, 6, 10))
    assert [entry.event_id for entry in calendar] == ["active_ev", "no_preset"]

    # Defensive guard when no candidate year produces an upcoming/active occurrence.
    monkeypatch.setattr(seasonal_theme, "_candidate_years", lambda _today: (2020,))
    assert seasonal_theme.build_home_calendar(cfg, date(2026, 6, 10)) == []


@pytest.mark.asyncio
async def test_dispatch_upcoming_seasonal_reminders_empty_and_in_app_only(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    event = _make_event("mid_june", preset="lotus_gold")
    cfg_notified = SeasonalThemeSettings(
        mode="auto",
        reminder_enabled=True,
        reminder_days_before=7,
        reminder_send_email=False,
        events=[event],
        notified_occurrences={"mid_june:2026": "2026-06-10T00:00:00+00:00"},
    )
    existing_row = _settings_row(seasonal_theme=cfg_notified.model_dump(mode="json"))

    session_noop = Mock()
    session_noop.execute = AsyncMock(return_value=_ScalarResult(existing_row))
    now = datetime(2026, 6, 10, 8, 0, tzinfo=UTC)
    assert await seasonal_theme.dispatch_upcoming_seasonal_reminders(session_noop, now=now) == {
        "events": 0,
        "notifications": 0,
        "emails": 0,
    }

    # Pending reminder with no existing SiteSettings row and reminder_send_email=False.
    cfg_pending = cfg_notified.model_copy(update={"notified_occurrences": {}})
    effective = SiteSettingsService.env_defaults().model_copy(
        update={"seasonal_theme": cfg_pending}
    )

    class _FakeMailService:
        def __init__(self, _session: object) -> None:
            self.repo = SimpleNamespace(active_mailboxes=AsyncMock(return_value=[]))

        async def _system_administrators(self) -> list[SimpleNamespace]:
            return [SimpleNamespace(id=uuid.uuid4())]

    notified_calls: list[tuple[object, str]] = []

    async def _fake_notify(
        _session: object,
        user_id: uuid.UUID,
        kind: str,
        *,
        params: dict[str, object] | None = None,
        link: str | None = None,
    ) -> None:
        notified_calls.append((user_id, kind))
        assert params is not None and link == "/admin/settings?tab=seasonal"

    monkeypatch.setattr("app.modules.admin_mail.service.AdminMailService", _FakeMailService)
    monkeypatch.setattr("app.modules.notifications.service.notify", _fake_notify)
    monkeypatch.setattr(SiteSettingsService, "get_effective", AsyncMock(return_value=effective))

    session_create = Mock()
    session_create.execute = AsyncMock(return_value=_ScalarResult(None))
    session_create.add = Mock()
    session_create.flush = AsyncMock()

    result = await seasonal_theme.dispatch_upcoming_seasonal_reminders(session_create, now=now)
    assert result == {"events": 1, "notifications": 1, "emails": 0}
    assert len(notified_calls) == 1
    session_create.add.assert_called_once()
    assert session_create.flush.await_count == 2


@pytest.mark.asyncio
async def test_dispatch_upcoming_seasonal_reminders_emails_outcomes_and_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    event = _make_event("autumn_fest", preset="autumn_harvest")
    cfg = SeasonalThemeSettings(
        mode="auto",
        reminder_enabled=True,
        reminder_days_before=7,
        reminder_send_email=True,
        events=[event],
    )
    row = _settings_row(seasonal_theme=cfg.model_dump(mode="json"))
    effective = SiteSettingsService.env_defaults().model_copy(update={"seasonal_theme": cfg})

    mailboxes = [
        SimpleNamespace(
            smtp_host="smtp1.local",
            smtp_port=587,
            smtp_security="starttls",
            smtp_username="u1",
            smtp_password_enc="enc1",
            email="a1@example.com",
            display_name="Admin 1",
        ),
        SimpleNamespace(
            smtp_host="smtp2.local",
            smtp_port=587,
            smtp_security="starttls",
            smtp_username="u2",
            smtp_password_enc="enc2",
            email="a2@example.com",
            display_name=None,
        ),
        SimpleNamespace(
            smtp_host="smtp3.local",
            smtp_port=587,
            smtp_security="starttls",
            smtp_username="u3",
            smtp_password_enc="bad",
            email="a3@example.com",
            display_name="Admin 3",
        ),
    ]

    class _FakeMailService:
        def __init__(self, _session: object) -> None:
            self.repo = SimpleNamespace(active_mailboxes=AsyncMock(return_value=mailboxes))

        async def _system_administrators(self) -> list[SimpleNamespace]:
            return [SimpleNamespace(id=uuid.uuid4())]

    def _fake_decrypt(token: str) -> str:
        if token == "bad":
            raise RuntimeError("corrupt token")
        return "plain-pw"

    send_outcomes = iter(
        [
            mail_smtp.SmtpOutcome(ok=True, health=MailHealth.ok),
            mail_smtp.SmtpOutcome(ok=False, health=MailHealth.error, error="550 rejected"),
        ]
    )

    async def _fake_send(cfg_arg: mail_smtp.SmtpConfig, **_kwargs: object) -> mail_smtp.SmtpOutcome:
        return next(send_outcomes)

    monkeypatch.setattr("app.modules.admin_mail.service.AdminMailService", _FakeMailService)
    monkeypatch.setattr("app.modules.notifications.service.notify", AsyncMock())
    monkeypatch.setattr(mail_crypto, "decrypt", _fake_decrypt, raising=False)
    monkeypatch.setattr(mail_smtp, "send", _fake_send)
    monkeypatch.setattr(SiteSettingsService, "get_effective", AsyncMock(return_value=effective))

    session = Mock()
    session.execute = AsyncMock(return_value=_ScalarResult(row))
    session.flush = AsyncMock()

    now = datetime(2026, 6, 10, 8, 0, tzinfo=UTC)
    result = await seasonal_theme.dispatch_upcoming_seasonal_reminders(session, now=now)
    assert result == {"events": 1, "notifications": 1, "emails": 1}
    assert "autumn_fest:2026" in row.seasonal_theme["notified_occurrences"]
    session.flush.assert_awaited_once()


# ---------------------------------------------------------------------------
# lunar_calendar.py: Julian pre-1582, ancient delta_t, leap_month < 0, non-leap
# ---------------------------------------------------------------------------


def test_lunar_calendar_historical_julian_and_leap_edge_cases() -> None:
    # Pre-1582 Julian calendar round-trip (_jd_from_date < 2299161, _jd_to_date <= 2299160)
    jd_1500 = lunar_calendar._jd_from_date(1, 1, 1500)
    assert jd_1500 < 2299161
    assert lunar_calendar._jd_to_date(jd_1500) == date(1500, 1, 1)

    # Ancient year (< 800 AD, t < -11 in _new_moon)
    ancient = lunar_calendar.lunar_to_solar(700, 1, 1)
    assert ancient.year == 700

    # Leap year where leap_off < 2 -> leap_month < 0 adjusted by +12 (lunar 2033-2034)
    solar_2034 = lunar_calendar.lunar_to_solar(2034, 1, 1)
    assert solar_2034 == date(2034, 2, 19)
    leap_11 = lunar_calendar.lunar_to_solar(2033, 11, 1, is_leap=True)
    assert leap_11 > lunar_calendar.lunar_to_solar(2033, 11, 1, is_leap=False)

    # Passing is_leap=True for a non-leap month in a leap year (2025 has leap month 6)
    assert lunar_calendar.lunar_to_solar(2025, 1, 1, is_leap=True) == lunar_calendar.lunar_to_solar(
        2025, 1, 1, is_leap=False
    )


# ---------------------------------------------------------------------------
# site_settings.py (service & schema & API) + meta.py
# ---------------------------------------------------------------------------


def test_site_settings_schema_validation_and_dedup() -> None:
    with pytest.raises(ValidationError, match="Field cannot be blank"):
        SeasonalEventItem(
            id="   ",
            name_en="Test",
            name_vi="Thử",
            event_month=1,
            event_day=1,
            start_month=1,
            start_day=1,
            end_month=1,
            end_day=1,
        )

    events = [_make_event(f"ev_{i}") for i in range(65)]
    events.insert(1, _make_event("ev_0"))
    cfg = SeasonalThemeSettings(events=events)
    assert len(cfg.events) == 60
    assert cfg.events[0].id == "ev_0"
    assert cfg.events[1].id == "ev_1"


@pytest.mark.asyncio
async def test_site_settings_service_seasonal_methods_and_notified_merge() -> None:
    stored_seasonal = SeasonalThemeSettings(
        notified_occurrences={"new_year:2026": "2026-12-22T00:00:00+00:00"}
    ).model_dump(mode="json")
    row = _settings_row(seasonal_theme=stored_seasonal)

    session = Mock()
    session.execute = AsyncMock(return_value=_ScalarResult(row))
    session.get = AsyncMock(return_value=None)
    session.flush = AsyncMock()
    session.refresh = AsyncMock()

    service = SiteSettingsService(session, actor=SimpleNamespace(id=uuid.uuid4()))
    service.audit.record = AsyncMock()

    reminders = await service.read_seasonal_reminders()
    assert isinstance(reminders, list)

    calendar = await service.read_seasonal_calendar()
    assert len(calendar) > 0

    activated = await service.activate_seasonal_preset("christmas")
    assert activated.preset == "christmas"
    assert activated.source == "manual"
    assert row.seasonal_theme["manual_preset"] == "christmas"
    assert "new_year:2026" in row.seasonal_theme["notified_occurrences"]

    # Also test when row.seasonal_theme is not a dict (None).
    row.seasonal_theme = None
    fresh_cfg = SeasonalThemeSettings(
        mode="manual",
        manual_preset="halloween",
        notified_occurrences={"halloween:2026": "2026-10-21T00:00:00+00:00"},
    )
    await service.update(SiteSettingsUpdate(seasonal_theme=fresh_cfg))
    assert row.seasonal_theme["notified_occurrences"] == {
        "halloween:2026": "2026-10-21T00:00:00+00:00"
    }


@pytest.mark.asyncio
async def test_site_settings_service_early_start_round_trip(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(seasonal_theme, "_today_vn", lambda now=None: date(2026, 12, 17))
    stored_seasonal = SeasonalThemeSettings(mode="auto", reminder_enabled=False).model_dump(
        mode="json"
    )
    row = _settings_row(seasonal_theme=stored_seasonal)
    session = Mock()
    session.execute = AsyncMock(return_value=_ScalarResult(row))
    session.get = AsyncMock(return_value=None)
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    service = SiteSettingsService(session, actor=SimpleNamespace(id=uuid.uuid4()))
    service.audit.record = AsyncMock()

    # Reminders are off: Home stays quiet, the settings page still lists them.
    assert await service.read_seasonal_reminders() == []
    listed = await service.read_seasonal_reminders(include_when_disabled=True)
    assert "christmas" in {item.event_id for item in listed}

    shown = await service.start_seasonal_event_early("christmas")
    assert shown.preset == "christmas"
    assert shown.source == "auto"
    assert shown.started_early is True
    assert row.seasonal_theme["early_starts"] == {"christmas:2026": "2026-12-17"}

    # A regular settings save (stale draft without early_starts) keeps it.
    await service.update(
        SiteSettingsUpdate(seasonal_theme=SeasonalThemeSettings(mode="auto"))
    )
    assert row.seasonal_theme["early_starts"] == {"christmas:2026": "2026-12-17"}

    with pytest.raises(BadRequestError):
        await service.start_seasonal_event_early("no_such_event")

    back = await service.cancel_seasonal_early_start("christmas")
    assert back.started_early is False
    assert row.seasonal_theme["early_starts"] == {}


@pytest.mark.asyncio
async def test_site_settings_and_meta_seasonal_endpoints() -> None:
    admin = SimpleNamespace(id=uuid.uuid4())
    svc = Mock()
    svc.read_seasonal_reminders = AsyncMock(return_value=[])
    svc.activate_seasonal_preset = AsyncMock()
    svc.read = AsyncMock(return_value="settings-read")

    assert await site_settings_api.read_seasonal_reminders(admin, svc) == []
    svc.read_seasonal_reminders.assert_awaited_once_with(include_when_disabled=False)
    await site_settings_api.read_seasonal_reminders(admin, svc, include_all=True)
    svc.read_seasonal_reminders.assert_awaited_with(include_when_disabled=True)

    res = await site_settings_api.activate_seasonal_theme(
        SeasonalActivateRequest(preset="christmas"), svc, admin
    )
    assert res == "settings-read"
    svc.activate_seasonal_preset.assert_awaited_once_with("christmas")
    svc.read.assert_awaited_once()

    effective: EffectiveSettings = SiteSettingsService.env_defaults()
    meta_svc_ok = Mock(get_effective=AsyncMock(return_value=effective))
    cal_ok = await meta.seasonal_calendar(meta_svc_ok)
    assert len(cal_ok) > 0

    meta_svc_err = Mock(get_effective=AsyncMock(side_effect=SQLAlchemyError("db down")))
    cal_fallback = await meta.seasonal_calendar(meta_svc_err)
    assert len(cal_fallback) == len(cal_ok)


# ---------------------------------------------------------------------------
# workers/tasks.py, core/config.py, api/v1/admin_monitor.py, stats/service.py
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_check_seasonal_theme_reminders_task_branches(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class _Scope:
        async def __aenter__(self) -> object:
            return object()

        async def __aexit__(self, *exc: object) -> None:
            return None

    logged: list[tuple[str, dict[str, int]]] = []
    monkeypatch.setattr(tasks, "session_scope", lambda: _Scope())
    monkeypatch.setattr(
        tasks.logger,
        "info",
        lambda event, **kw: logged.append((event, kw)),
    )

    monkeypatch.setattr(
        seasonal_theme,
        "dispatch_upcoming_seasonal_reminders",
        AsyncMock(return_value={"events": 2, "notifications": 2, "emails": 1}),
    )
    await tasks.check_seasonal_theme_reminders({})
    assert logged == [
        ("seasonal_theme_reminders_sent", {"events": 2, "notifications": 2, "emails": 1})
    ]

    logged.clear()
    monkeypatch.setattr(
        seasonal_theme,
        "dispatch_upcoming_seasonal_reminders",
        AsyncMock(return_value={"events": 0, "notifications": 0, "emails": 0}),
    )
    await tasks.check_seasonal_theme_reminders({})
    assert logged == []


def test_config_derives_deterministic_secret_key_when_omitted_outside_prod(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("WIKIHUB_SECRET_KEY", raising=False)
    monkeypatch.delenv("WIKIHUB_ENV", raising=False)
    cfg = Settings(
        _env_file=None,  # type: ignore[call-arg]
        env=Environment.development,
        postgres_user="u",
        postgres_password="p",
        postgres_db="d",
    )
    expected = hashlib.sha256(b"wikihub-fallback-secret:u:p:d").hexdigest()
    assert cfg.secret_key == expected


@pytest.mark.asyncio
async def test_admin_monitor_overview_returns_503_on_controller_401(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def _handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/host":
            return httpx.Response(401)
        return httpx.Response(200, json={"docker_ok": True, "containers": []})

    monkeypatch.setattr(
        admin_monitor,
        "controller_client",
        lambda: httpx.AsyncClient(
            transport=httpx.MockTransport(_handler), base_url="http://controller"
        ),
    )

    with pytest.raises(ServiceUnavailableError, match="rejected the controller token"):
        await admin_monitor.overview(SimpleNamespace())


@pytest.mark.asyncio
async def test_stats_resolve_window_max_days_and_top_contributors() -> None:
    with pytest.raises(ValueError, match=f"exceed {MAX_CUSTOM_DAYS} days"):
        resolve_window(
            30,
            start_date=date(2025, 1, 1),
            end_date=date(2026, 1, 2),
        )

    uid_a = uuid.uuid4()
    uid_b = uuid.uuid4()
    uid_missing = uuid.uuid4()

    edits_rows = [
        SimpleNamespace(user_id=uid_a, edits=4),
        SimpleNamespace(user_id=uid_b, edits=2),
    ]
    pages_rows = [
        SimpleNamespace(user_id=uid_b, pages_created=5),
        SimpleNamespace(user_id=uid_missing, pages_created=1),
    ]
    users = [
        SimpleNamespace(id=uid_a, username="alice", full_name="Alice"),
        SimpleNamespace(id=uid_b, username="bob", full_name="Bob"),
    ]

    session = Mock()
    session.execute = AsyncMock(side_effect=[edits_rows, pages_rows])
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: users))

    result = await StatsService(session).top_contributors(days=30, limit=2)
    assert len(result.items) == 2
    # bob: 2 edits + 5 pages = 7; alice: 4 edits + 0 pages = 4; missing excluded by limit=2
    assert result.items[0].username == "bob"
    assert result.items[0].edits == 2 and result.items[0].pages_created == 5
    assert result.items[1].username == "alice"

    # Also verify missing-user fallback fields when limit includes all contributors.
    session.execute = AsyncMock(side_effect=[edits_rows, pages_rows])
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: users))
    full = await StatsService(session).top_contributors(days=30, limit=10)
    missing_item = next(item for item in full.items if item.user_id == uid_missing)
    assert missing_item.username == ""
    assert missing_item.full_name is None
