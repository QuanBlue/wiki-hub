"""Targeted unit tests closing remaining branch and line coverage gaps across
admin mail, auth/user accounts, issues, permissions, audit, and backup modules.
"""

from __future__ import annotations

import io
import uuid
import zipfile
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import aiosmtplib
import pytest
from sqlalchemy.dialects import postgresql

from app.api.v1 import admin_mail as admin_mail_api
from app.api.v1 import issues as issues_api
from app.api.v1 import users as users_api
from app.core.exceptions import (
    AuthenticationError,
    BadRequestError,
    ConflictError,
    PayloadTooLargeError,
    ServiceUnavailableError,
    UnsupportedMediaTypeError,
    WikiHubError,
)
from app.models.admin_mail import (
    AdminMailbox,
    AdminMailLog,
    AdminRequestRecipient,
    DeliveryStatus,
    MailHealth,
    MailLogKind,
)
from app.models.audit import AuditAction
from app.models.issue import Issue, IssueAttachment, IssueStatus
from app.models.user import User
from app.modules.admin_mail import email_templates, smtp
from app.modules.admin_mail.crypto import encrypt_password
from app.modules.admin_mail.email_templates import Brand, Signature
from app.modules.admin_mail.service import AdminMailService
from app.modules.audit.service import AuditQueryService
from app.modules.auth.service import AuthService
from app.modules.auth.totp import (
    EMAIL_OTP_MAX_ATTEMPTS,
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_totp_secret,
    hash_email_otp,
    hash_recovery_codes,
)
from app.modules.backup.helpers import _ReportBuilder
from app.modules.backup.package import ScannedPackage
from app.modules.backup.service import BackupService
from app.modules.issues.export import _format_size, build_issue_html, load_issue_images
from app.modules.issues.service import IssueService
from app.modules.permissions.service import _safe_set_committed_value
from app.repositories.admin_mail import AdminMailRepository
from app.repositories.user import UserRepository
from app.schemas.admin_mail import AccountEmailResult, ContactAdminCreate
from app.schemas.audit import AuditLogRead
from app.schemas.backup import (
    BackupCover,
    BackupDocument,
    BackupMeta,
    BackupPageTemplate,
)
from app.schemas.issue import (
    IssueAssign,
    IssueAttachmentRead,
    IssueBulkRequest,
    IssuePerson,
    IssueRead,
)
from app.schemas.user import PublicUserRead, SelfProfileUpdate, UserRead, UserUpdate
from app.services.audit import AuditService, ClientInfo


def _make_session() -> Mock:
    """Create a session mock where `add` is synchronous to avoid unawaited coroutine warnings."""
    session = Mock()
    session.add = Mock()
    session.flush = AsyncMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.delete = AsyncMock()
    session.get = AsyncMock(return_value=None)
    session.execute = AsyncMock()
    session.scalars = AsyncMock(return_value=[])
    session.scalar = AsyncMock(return_value=None)
    return session


def _make_user(**overrides: object) -> User:
    uid = uuid.uuid4()
    defaults: dict[str, object] = {
        "id": uid,
        "username": f"user_{uid.hex[:8]}",
        "email": f"user_{uid.hex[:8]}@company.com",
        "full_name": "Test User",
        "password_hash": "hash",
        "is_active": True,
        "is_superuser": False,
        "is_protected": False,
        "receive_admin_emails": True,
        "bio": "",
        "pronouns": "",
        "profile_url": "",
        "social_links": [],
        "company": "",
        "status_emoji": "",
        "status_text": "",
        "status_expires_at": None,
        "welcome_effect": "",
        "welcome_message": "",
        "totp_enabled": False,
        "totp_secret_encrypted": None,
        "totp_pending_secret_encrypted": None,
        "totp_recovery_codes": [],
        "totp_email_otp_hash": None,
        "totp_email_otp_expires_at": None,
        "totp_email_otp_sent_at": None,
        "totp_email_otp_attempts": 0,
        "avatar_url": None,
        "avatar_object_key": None,
        "avatar_content_type": None,
        "avatar_original_key": None,
        "avatar_original_content_type": None,
        "avatar_crop": None,
        "avatar_updated_at": None,
        "cover_url": None,
        "cover_object_key": None,
        "cover_content_type": None,
        "cover_original_key": None,
        "cover_original_content_type": None,
        "cover_crop": None,
        "cover_updated_at": None,
        "last_login_at": None,
        "privacy_accepted_at": None,
        "created_at": datetime(2026, 1, 1, tzinfo=UTC),
        "updated_at": datetime(2026, 1, 1, tzinfo=UTC),
    }
    defaults.update(overrides)
    return User(**defaults)


def _make_mailbox(**overrides: object) -> AdminMailbox:
    defaults: dict[str, object] = {
        "id": uuid.uuid4(),
        "user_id": uuid.uuid4(),
        "email": "ops@company.com",
        "display_name": "Ops Mailbox",
        "smtp_host": "smtp.company.com",
        "smtp_port": 587,
        "smtp_security": "starttls",
        "smtp_username": "ops@company.com",
        "smtp_password_enc": encrypt_password("mailbox-secret"),
        "is_enabled": True,
        "health_status": MailHealth.ok.value,
        "health_checked_at": None,
        "health_error": None,
    }
    defaults.update(overrides)
    return AdminMailbox(**defaults)


def _make_issue_read(**overrides: object) -> IssueRead:
    reporter = IssuePerson(id=uuid.uuid4(), username="alice", full_name="Alice")
    defaults: dict[str, object] = {
        "id": uuid.uuid4(),
        "title": "Broken link",
        "description": "Click does nothing",
        "status": "open",
        "page_url": None,
        "labels": ["bug"],
        "reporter": reporter,
        "assignee": None,
        "notes": [],
        "attachments": [],
        "created_at": datetime(2026, 1, 1, tzinfo=UTC),
        "updated_at": datetime(2026, 1, 2, tzinfo=UTC),
        "resolved_at": None,
        "email": None,
    }
    defaults.update(overrides)
    return IssueRead(**defaults)


# ---------------------------------------------------------------------------
# Admin mail: SMTP, templates, service, repository, and routes
# ---------------------------------------------------------------------------


def test_smtp_classify_treats_550_551_553_as_recipient_error() -> None:
    for code in (550, 551, 553):
        outcome = smtp.classify(aiosmtplib.SMTPResponseException(code, "User unknown"))
        assert outcome.ok is False
        assert outcome.health is MailHealth.error
        assert outcome.recipient_error is True


def test_email_template_issue_assigned_truncates_description_and_includes_labels() -> None:
    brand = Brand.from_settings("WikiHub", None)
    sig = Signature(name="Bob", title="Admin", email="bob@company.com", url="https://wiki.test")
    text, html = email_templates.issue_assigned(
        brand,
        name="Alice",
        username="alice",
        assigned_by="Bob",
        issue_title="Long issue",
        description="word " * 120,
        labels=["bug", "documentation"],
        issue_url="https://wiki.test/admin/issues?issue=1",
        signature=sig,
    )
    assert "..." in text
    assert "bug, documentation" in text
    assert "bug, documentation" in html


@pytest.mark.asyncio
async def test_admin_mail_service_send_outcomes_and_batch_log_edge_cases() -> None:
    session = _make_session()
    actor = _make_user(is_superuser=True)
    service = AdminMailService(session, actor=actor)
    mailbox = _make_mailbox(health_status=MailHealth.ok.value)

    # Recipient-level SMTP failure must not poison healthy mailbox status.
    AdminMailService._apply_send_outcome(
        mailbox,
        smtp.SmtpOutcome(
            ok=False, health=MailHealth.error, error="550 unknown", recipient_error=True
        ),
    )
    assert mailbox.health_status == MailHealth.ok.value

    # Empty batch delivery list is a no-op.
    service._record_batch_log(kind=MailLogKind.issue_created, subject="Empty", deliveries=[])
    session.add.assert_not_called()

    # Undeliverable recipient address records an undeliverable log entry and returns failed.
    res = await service._deliver(
        mailbox,
        kind=MailLogKind.account_created,
        subject="Welcome",
        text="hi",
        html="<p>hi</p>",
        to="local-only@wikihub.local",
        record_log=True,
    )
    assert res.email_sent is False
    assert "non-routable" in (res.email_error or "")
    logged = session.add.call_args.args[0]
    assert isinstance(logged, AdminMailLog)
    assert logged.error_code == "undeliverable"

    # Pool fallback returns the last failed attempt when every mailbox fails with non-recipient error.
    box2 = _make_mailbox(email="backup@company.com")
    with patch(
        "app.modules.admin_mail.service.smtp.send",
        AsyncMock(
            return_value=smtp.SmtpOutcome(
                ok=False, health=MailHealth.unreachable, error="timeout", recipient_error=False
            )
        ),
    ):
        final_res, last_box = await service._deliver_with_pool_fallback(
            [mailbox, box2],
            kind=MailLogKind.account_created,
            subject="Subject",
            text="Body",
            html="<p>Body</p>",
            to="alice@company.com",
            record_log=False,
        )
    assert final_res.email_sent is False
    assert last_box in (mailbox, box2)


@pytest.mark.asyncio
async def test_admin_mail_service_healthcheck_submit_delivery_and_issues() -> None:
    session = _make_session()
    service = AdminMailService(session)

    # run_healthcheck falls back to enabled_mailboxes when healthcheck_mailboxes is unavailable.
    async def _enabled_mailboxes() -> list[AdminMailbox]:
        return []

    service.repo = SimpleNamespace(
        healthcheck_mailboxes=None,
        enabled_mailboxes=_enabled_mailboxes,
    )
    with patch("app.modules.admin_mail.service.smtp.verify_all", AsyncMock(return_value=[])):
        summary = await service.run_healthcheck()
    assert summary.checked == 0

    # submit_request skips relaying to an admin who has a disabled personal mailbox row.
    admin_with_disabled = _make_user(is_superuser=True, email="disabled@company.com")
    pool_box = _make_mailbox(email="pool@company.com")
    disabled_box = _make_mailbox(user_id=admin_with_disabled.id, is_enabled=False)

    fake_repo = Mock()
    fake_repo.add = Mock()
    fake_repo.active_mailboxes = AsyncMock(return_value=[pool_box])
    fake_repo.working_mailboxes = AsyncMock(return_value=[pool_box])
    fake_repo.get_mailbox_for_user = AsyncMock(return_value=(disabled_box, admin_with_disabled))
    service.repo = fake_repo
    service._system_administrators = AsyncMock(return_value=[admin_with_disabled])  # type: ignore[method-assign]

    with (
        patch("app.modules.admin_mail.service.notify", AsyncMock()),
        patch(
            "app.modules.admin_mail.service.SiteSettingsService.get_effective",
            AsyncMock(return_value=SimpleNamespace(site_name="WikiHub")),
        ),
        patch(
            "app.modules.admin_mail.service.smtp.send",
            AsyncMock(return_value=smtp.SmtpOutcome.success()),
        ),
    ):
        delivery = await service.submit_request(
            ContactAdminCreate(
                kind="account",
                requester_name="Jane",
                requester_email="jane@company.com",
                message="Need access",
            ),
            client_ip="127.0.0.1",
        )
    assert delivery == "sent"

    # _delivery_overview prefers "sent" over "failed" for the same request_id.
    req_id = uuid.uuid4()
    row_failed = AdminRequestRecipient(
        request_id=req_id,
        user_id=uuid.uuid4(),
        mailbox_email="a@company.com",
        delivery_status=DeliveryStatus.failed.value,
    )
    row_sent = AdminRequestRecipient(
        request_id=req_id,
        user_id=uuid.uuid4(),
        mailbox_email="b@company.com",
        delivery_status=DeliveryStatus.sent.value,
    )
    session.scalars = AsyncMock(return_value=[row_failed, row_sent])
    overview = await service._delivery_overview([req_id])
    assert overview[req_id] is row_sent

    # send_issue_created_email skips gracefully when no working mailbox exists.
    service.repo = Mock()
    service.repo.working_mailboxes = AsyncMock(return_value=[])
    reporter = _make_user(email="rep@company.com")
    recipient = _make_user(email="triager@company.com")
    sent_count = await service.send_issue_created_email(
        reporter=reporter,
        issue_id=uuid.uuid4(),
        issue_title="Need help",
        description="Details",
        recipients=[recipient],
    )
    assert sent_count == 0

    # send_issue_assigned_email resolves deliverable mailbox email when user.email is local.
    actor = _make_user(is_superuser=True, email="actor@company.com")
    local_triager = _make_user(email="triager@wikihub.local")
    actor_box = _make_mailbox(user_id=actor.id, email="actorbox@company.com")
    triager_box = _make_mailbox(user_id=local_triager.id, email="triager.real@company.com")

    async def _get_mailbox_for_user(uid: uuid.UUID) -> tuple[AdminMailbox, User] | None:
        if uid == actor.id:
            return (actor_box, actor)
        if uid == local_triager.id:
            return (triager_box, local_triager)
        return None

    service.repo = Mock()
    service.repo.add = Mock()
    service.repo.get_mailbox_for_user = AsyncMock(side_effect=_get_mailbox_for_user)
    with (
        patch(
            "app.modules.admin_mail.service.SiteSettingsService.get_effective",
            AsyncMock(return_value=SimpleNamespace(site_name="WikiHub")),
        ),
        patch(
            "app.modules.admin_mail.service.smtp.send",
            AsyncMock(return_value=smtp.SmtpOutcome.success()),
        ) as mock_send,
    ):
        assigned_res = await service.send_issue_assigned_email(
            actor,
            to_user=local_triager,
            issue_id=uuid.uuid4(),
            issue_title="Check bug",
            description="x" * 450,
            labels=["bug"],
        )
    assert assigned_res.email_sent is True
    assert mock_send.await_args.kwargs["to"] == "triager.real@company.com"


@pytest.mark.asyncio
async def test_admin_mail_service_2fa_otp_and_logs() -> None:
    session = _make_session()
    service = AdminMailService(session)
    mailbox = _make_mailbox()

    service.repo = Mock()
    service.repo.add = Mock()
    service.repo.working_mailboxes = AsyncMock(return_value=[])

    assert await service.has_working_mailboxes() is False
    local_user = _make_user(email="u@wikihub.local")
    valid_user = _make_user(email="alice@company.com")
    assert await service.can_send_2fa_email(local_user) is False
    assert await service.can_send_2fa_email(valid_user) is False

    with pytest.raises(BadRequestError) as exc_bad_email:
        await service.send_2fa_email_otp(to_user=local_user, code="123456", expires_minutes=5)
    assert exc_bad_email.value.code == "2fa_email_not_configured"

    with pytest.raises(ServiceUnavailableError) as exc_no_pool:
        await service.send_2fa_email_otp(to_user=valid_user, code="123456", expires_minutes=5)
    assert exc_no_pool.value.code == "2fa_email_unavailable"

    service.repo.working_mailboxes = AsyncMock(return_value=[mailbox])
    assert await service.can_send_2fa_email(valid_user) is True

    with (
        patch(
            "app.modules.admin_mail.service.SiteSettingsService.get_effective",
            AsyncMock(return_value=SimpleNamespace(site_name="WikiHub")),
        ),
        patch(
            "app.modules.admin_mail.service.smtp.send",
            AsyncMock(return_value=smtp.SmtpOutcome.success()),
        ),
    ):
        otp_res = await service.send_2fa_email_otp(
            to_user=valid_user,
            code="654321",
            expires_minutes=10,
            ip_address="203.0.113.5",
        )
    assert otp_res.email_sent is True

    log_row = AdminMailLog(
        id=uuid.uuid4(),
        created_at=datetime.now(UTC),
        mailbox_id=mailbox.id,
        from_email=mailbox.email,
        to_email=valid_user.email,
        subject="[WikiHub] Code",
        kind=MailLogKind.two_factor_otp.value,
        status="sent",
    )
    service.repo.list_logs = AsyncMock(return_value=([log_row], 1))
    service.repo.log_counts = AsyncMock(return_value={"all": 5, "sent": 4, "failed": 1})

    page = await service.list_logs(status="sent", kind="two_factor_otp", limit=10, offset=0)
    assert page.total == 1
    assert page.items[0].to_email == valid_user.email

    counts = await service.log_counts(kind="two_factor_otp")
    assert counts.all == 5
    assert counts.sent == 4
    assert counts.failed == 1


@pytest.mark.asyncio
async def test_admin_mail_repository_and_routes() -> None:
    session = _make_session()
    mailbox = _make_mailbox()
    mb_id = mailbox.id
    log_row = AdminMailLog(
        id=uuid.uuid4(),
        created_at=datetime.now(UTC),
        mailbox_id=mb_id,
        from_email="ops@company.com",
        to_email="alice@company.com",
        subject="Hello",
        kind=MailLogKind.account_created.value,
        status="sent",
    )

    enabled_res = Mock(scalars=Mock(return_value=[mailbox]))
    count_res_sent = Mock(scalar_one=Mock(return_value=1))
    rows_res_sent = Mock(scalars=Mock(return_value=Mock(all=Mock(return_value=[log_row]))))
    count_res_failed = Mock(scalar_one=Mock(return_value=0))
    rows_res_failed = Mock(scalars=Mock(return_value=Mock(all=Mock(return_value=[]))))
    counts_res = Mock(one=Mock(return_value=(3, 2, 1)))

    session.execute = AsyncMock(
        side_effect=[
            enabled_res,
            count_res_sent,
            rows_res_sent,
            count_res_failed,
            rows_res_failed,
            counts_res,
        ]
    )

    repo = AdminMailRepository(session)
    assert await repo.enabled_mailboxes() == [mailbox]

    rows, total = await repo.list_logs(
        status="sent",
        kind="account_created",
        mailbox_id=mb_id,
        q="alice",
        sort="subject",
        order="asc",
        limit=10,
        offset=5,
    )
    assert rows == [log_row]
    assert total == 1

    # Verify compiled PostgreSQL SQL contains expected filter clauses.
    rows_stmt = session.execute.await_args_list[2].args[0]
    compiled = str(rows_stmt.compile(dialect=postgresql.dialect()))
    assert "admin_mail_logs.status =" in compiled
    assert "admin_mail_logs.recipients @>" in compiled
    assert "ILIKE" in compiled

    rows_f, total_f = await repo.list_logs(status="failed", sort="created_at", order="desc")
    assert rows_f == []
    assert total_f == 0

    counts = await repo.log_counts(kind="account_created", mailbox_id=mb_id, q="alice")
    assert counts == {"all": 3, "sent": 2, "failed": 1}

    # Route wrappers for /admin/mail/logs and /admin/mail/logs/counts.
    mock_service = Mock()
    mock_service.list_logs = AsyncMock(return_value="logs-page")
    mock_service.log_counts = AsyncMock(return_value="logs-counts")
    admin = _make_user(is_superuser=True)
    assert (
        await admin_mail_api.list_mail_logs(
            admin,
            mock_service,
            status_filter="sent",
            kind="two_factor_otp",
            mailbox_id=mb_id,
            q="alice",
            sort="created_at",
            order="desc",
            limit=25,
            offset=0,
        )
        == "logs-page"
    )
    assert (
        await admin_mail_api.mail_log_counts(
            admin,
            mock_service,
            kind="two_factor_otp",
            mailbox_id=mb_id,
            q="alice",
        )
        == "logs-counts"
    )


# ---------------------------------------------------------------------------
# Auth service, user schemas, user routes, and user repository
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_auth_service_profile_welcome_status_and_2fa_reconfigure() -> None:
    session = _make_session()
    actor = _make_user(is_superuser=True)
    target = _make_user(
        is_active=False,
        welcome_effect="confetti",
        welcome_message="Welcome!",
    )

    auth = AuthService(session, actor=actor)
    auth.users = Mock()
    auth.users.get = AsyncMock(return_value=target)
    auth.audit = Mock(record=AsyncMock())

    with patch("app.modules.auth.service.notify", AsyncMock()) as mock_notify:
        updated = await auth.update_user(
            target.id,
            UserUpdate(is_active=True, welcome_effect=""),
        )
    assert updated.is_active is True
    assert updated.welcome_effect == ""
    assert updated.welcome_message == ""
    mock_notify.assert_awaited()

    # update_own_profile: status branches and welcome_effect clearing.
    self_user = _make_user(
        is_superuser=True,
        status_emoji="🚀",
        status_text="Busy",
        status_expires_at=datetime.now(UTC) + timedelta(hours=1),
        welcome_effect="snow",
        welcome_message="Hello",
    )
    self_auth = AuthService(session, actor=self_user)
    self_auth.users = Mock()
    self_auth.users.get = AsyncMock(return_value=self_user)
    self_auth.audit = Mock(record=AsyncMock())

    # 1) clear_status=True
    await self_auth.update_own_profile(self_user.id, SelfProfileUpdate(clear_status=True))
    assert self_user.status_emoji == ""
    assert self_user.status_text == ""
    assert self_user.status_expires_at is None

    # 2) status set without explicit expiry -> defaults to ~24h ahead
    await self_auth.update_own_profile(
        self_user.id,
        SelfProfileUpdate(status_emoji="🔥", status_text="Shipping"),
    )
    assert self_user.status_expires_at is not None

    # 3) status set with explicit expiry
    custom_expiry = datetime.now(UTC) + timedelta(hours=2)
    await self_auth.update_own_profile(
        self_user.id,
        SelfProfileUpdate(status_emoji="✨", status_text="Focus", status_expires_at=custom_expiry),
    )
    assert self_user.status_expires_at == custom_expiry

    # 4) blank status clears expiry; blank welcome_effect clears welcome_message
    await self_auth.update_own_profile(
        self_user.id,
        SelfProfileUpdate(status_emoji="", status_text="", welcome_effect=""),
    )
    assert self_user.status_expires_at is None
    assert self_user.welcome_message == ""

    # begin_2fa_reconfigure branches.
    tfa_user = _make_user(totp_enabled=False, totp_secret_encrypted=None)
    with pytest.raises(ConflictError) as exc_not_enabled:
        await self_auth.begin_2fa_reconfigure(
            tfa_user, password="pw", code="123456", issuer="WikiHub"
        )
    assert exc_not_enabled.value.code == "2fa_not_enabled"

    tfa_user.totp_enabled = True
    tfa_user.totp_secret_encrypted = "unreadable-token"
    recovery_codes = generate_recovery_codes()
    tfa_user.totp_recovery_codes = hash_recovery_codes(recovery_codes)

    with (
        patch("app.modules.auth.service.verify_password", return_value=False),
        pytest.raises(AuthenticationError),
    ):
        await self_auth.begin_2fa_reconfigure(
            tfa_user, password="wrong", code="123456", issuer="WikiHub"
        )

    with (
        patch("app.modules.auth.service.verify_password", return_value=True),
        pytest.raises(AuthenticationError) as exc_bad_code,
    ):
        await self_auth.begin_2fa_reconfigure(
            tfa_user, password="ok", code="INVALID-CODE", issuer="WikiHub"
        )
    assert exc_bad_code.value.code == "2fa_invalid_code"

    with patch("app.modules.auth.service.verify_password", return_value=True):
        new_secret, uri = await self_auth.begin_2fa_reconfigure(
            tfa_user, password="ok", code=recovery_codes[0], issuer="WikiHub"
        )
    assert new_secret
    assert "otpauth://totp/" in uri
    assert len(tfa_user.totp_recovery_codes) == len(recovery_codes) - 1

    # verify_2fa_login with pre-exhausted email OTP attempts clears OTP and commits.
    tfa_user.totp_secret_encrypted = encrypt_totp_secret(generate_totp_secret())
    tfa_user.totp_email_otp_hash = hash_email_otp(tfa_user.id, "123456")
    tfa_user.totp_email_otp_expires_at = datetime.now(UTC) + timedelta(minutes=5)
    tfa_user.totp_email_otp_attempts = EMAIL_OTP_MAX_ATTEMPTS
    with pytest.raises(AuthenticationError) as exc_exhausted:
        await self_auth.verify_2fa_login(tfa_user, "123456", method="email")
    assert exc_exhausted.value.code == "2fa_email_otp_attempts_exceeded"
    assert tfa_user.totp_email_otp_hash is None
    session.commit.assert_awaited()


def test_user_schema_clears_naive_expired_status_and_preserves_external_avatar() -> None:
    naive_past = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=5)
    user = _make_user(
        avatar_url="https://cdn.example.com/pic.png",
        status_emoji="☕",
        status_text="Coffee",
        status_expires_at=naive_past,
    )
    read = UserRead.model_validate(user)
    assert read.avatar_url == "https://cdn.example.com/pic.png"
    assert read.status_emoji == ""
    assert read.status_text == ""
    assert read.status_expires_at is None

    pub = PublicUserRead.model_validate(user)
    assert pub.status_emoji == ""
    assert pub.status_expires_at is None


@pytest.mark.asyncio
async def test_users_api_avatar_original_cover_activity_and_repo_privacy_sort() -> None:
    session = _make_session()
    storage = Mock()
    storage.put = AsyncMock()
    storage.get = AsyncMock(return_value=b"orig-bytes")
    storage.delete = AsyncMock()
    user = _make_user()

    # _store_original error branches via upload_own_avatar.
    avatar_file = Mock(content_type="image/png", read=AsyncMock(return_value=b"png-data"))
    bad_orig = Mock(content_type="text/plain", read=AsyncMock(return_value=b"txt"))
    with pytest.raises(UnsupportedMediaTypeError):
        await users_api.upload_own_avatar(
            Mock(), avatar_file, user, session, storage, original=bad_orig
        )

    big_orig = Mock(
        content_type="image/png",
        read=AsyncMock(return_value=b"x" * (users_api.MAX_AVATAR_BYTES + 1)),
    )
    with pytest.raises(PayloadTooLargeError):
        await users_api.upload_own_avatar(
            Mock(), avatar_file, user, session, storage, original=big_orig
        )

    empty_orig = Mock(content_type="image/png", read=AsyncMock(return_value=b""))
    with pytest.raises(BadRequestError, match="original image is empty"):
        await users_api.upload_own_avatar(
            Mock(), avatar_file, user, session, storage, original=empty_orig
        )

    # read_own_avatar_original: 404 when absent, 200 when present.
    user.avatar_original_key = None
    missing_resp = await users_api.read_own_avatar_original(user, storage)
    assert missing_resp.status_code == 404

    user.avatar_original_key = "avatars/orig.png"
    user.avatar_original_content_type = "image/png"
    ok_resp = await users_api.read_own_avatar_original(user, storage)
    assert ok_resp.status_code == 200
    assert ok_resp.body == b"orig-bytes"

    # report_activity records only when not impersonating.
    with patch("app.api.v1.users.record_activity", AsyncMock()) as mock_rec:
        await users_api.report_activity(user, None)
        mock_rec.assert_awaited_once_with(user.id)

    # upload_own_cover rejects empty uploads.
    empty_cover = Mock(content_type="image/png", read=AsyncMock(return_value=b""))
    with pytest.raises(BadRequestError, match="profile cover is empty"):
        await users_api.upload_own_cover(empty_cover, user, session, storage)

    # UserRepository.search supports sort="privacy" in both directions.
    repo = UserRepository(session)
    session.execute = AsyncMock(
        side_effect=[
            Mock(scalar_one=Mock(return_value=1)),
            Mock(scalars=Mock(return_value=Mock(all=Mock(return_value=[user])))),
            Mock(scalar_one=Mock(return_value=1)),
            Mock(scalars=Mock(return_value=Mock(all=Mock(return_value=[user])))),
        ]
    )
    res_asc = await repo.search(sort="privacy", order="asc")
    res_desc = await repo.search(sort="privacy", order="desc")
    assert res_asc == ([user], 1)
    assert res_desc == ([user], 1)


# ---------------------------------------------------------------------------
# Issues: routes, service, and export
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_issues_api_assign_bulk_and_email_assignee_paths() -> None:
    session = _make_session()
    actor = _make_user(is_superuser=True, email="actor@company.com")
    triager_id = uuid.uuid4()
    triager_person = IssuePerson(id=triager_id, username="triager", full_name="Triager")
    before_issue = _make_issue_read(assignee=None)
    after_issue = _make_issue_read(id=before_issue.id, assignee=triager_person)

    # bulk_update_issues with action="assign" calls _email_assignee and counts sent emails.
    bulk_svc = Mock(bulk=AsyncMock(return_value=([after_issue], [], [], [after_issue])))
    with (
        patch("app.api.v1.issues.IssueService", return_value=bulk_svc),
        patch("app.api.v1.issues._email_assignee", AsyncMock(return_value="sent")) as mock_ea,
    ):
        bulk_res = await issues_api.bulk_update_issues(
            IssueBulkRequest(ids=[after_issue.id], action="assign", assignee_id=triager_id),
            actor,
            session,
        )
    assert bulk_res.updated == 1
    assert bulk_res.emailed == 1
    mock_ea.assert_awaited_once()

    # assign_issue notifies new assignee.
    assign_svc = Mock(
        read=AsyncMock(return_value=before_issue),
        assign=AsyncMock(return_value=after_issue),
    )
    with (
        patch("app.api.v1.issues.IssueService", return_value=assign_svc),
        patch(
            "app.api.v1.issues._email_assignee", AsyncMock(return_value="sent")
        ) as mock_assign_mail,
    ):
        assigned = await issues_api.assign_issue(
            after_issue.id, IssueAssign(assignee_id=triager_id), actor, session
        )
    assert assigned.assignee == triager_person
    mock_assign_mail.assert_awaited_once()

    # _email_assignee branches:
    assert await issues_api._email_assignee(session, actor, before_issue) == "skipped"

    self_assigned = _make_issue_read(
        assignee=IssuePerson(id=actor.id, username=actor.username, full_name=actor.full_name)
    )
    assert await issues_api._email_assignee(session, actor, self_assigned) == "skipped"

    session.get = AsyncMock(return_value=None)
    assert await issues_api._email_assignee(session, actor, after_issue) == "skipped"

    inactive_user = _make_user(id=triager_id, is_active=False)
    session.get = AsyncMock(return_value=inactive_user)
    assert await issues_api._email_assignee(session, actor, after_issue) == "skipped"

    local_active = _make_user(id=triager_id, is_active=True, email="t@wikihub.local")
    session.get = AsyncMock(return_value=local_active)
    fake_mail = Mock()
    fake_mail.repo = Mock(get_mailbox_for_user=AsyncMock(return_value=None))
    with patch("app.api.v1.issues.AdminMailService", return_value=fake_mail):
        assert await issues_api._email_assignee(session, actor, after_issue) == "skipped"

    # WikiHubError and unexpected Exception become "failed", while success becomes "sent".
    routable = _make_user(id=triager_id, is_active=True, email="triager@company.com")
    session.get = AsyncMock(return_value=routable)

    fake_mail.send_issue_assigned_email = AsyncMock(
        side_effect=WikiHubError("No mailbox", code="no_admin_mailbox")
    )
    with patch("app.api.v1.issues.AdminMailService", return_value=fake_mail):
        assert await issues_api._email_assignee(session, actor, after_issue) == "failed"

    fake_mail.send_issue_assigned_email = AsyncMock(side_effect=RuntimeError("boom"))
    with patch("app.api.v1.issues.AdminMailService", return_value=fake_mail):
        assert await issues_api._email_assignee(session, actor, after_issue) == "failed"

    fake_mail.send_issue_assigned_email = AsyncMock(
        return_value=AccountEmailResult(email_sent=True)
    )
    with patch("app.api.v1.issues.AdminMailService", return_value=fake_mail):
        assert await issues_api._email_assignee(session, actor, after_issue) == "sent"


@pytest.mark.asyncio
async def test_issues_service_and_export_edge_cases() -> None:
    session = _make_session()
    user = _make_user()
    svc = IssueService(session, user)
    storage = Mock()

    issue_id = uuid.uuid4()
    row_missing = IssueAttachment(
        id=uuid.uuid4(),
        issue_id=issue_id,
        filename="gone.png",
        content_type="image/png",
        object_key="issues/gone.png",
        size_bytes=10,
    )
    row_dup1 = IssueAttachment(
        id=uuid.uuid4(),
        issue_id=issue_id,
        filename="shot.png",
        content_type="image/png",
        object_key="issues/shot1.png",
        size_bytes=10,
    )
    row_dup2 = IssueAttachment(
        id=uuid.uuid4(),
        issue_id=issue_id,
        filename="shot.png",
        content_type="image/png",
        object_key="issues/shot2.png",
        size_bytes=10,
    )

    svc._prepare_export = AsyncMock(  # type: ignore[method-assign]
        return_value=(b"docx-bytes", "issue.docx", [row_missing, row_dup1, row_dup2])
    )
    docx_bytes, docx_name = await svc.export_docx(storage, [issue_id], lang="en")
    assert (docx_bytes, docx_name) == (b"docx-bytes", "issue.docx")

    async def _storage_get(key: str) -> bytes:
        if key == "issues/gone.png":
            raise FileNotFoundError(key)
        return b"img-bytes"

    storage.get = AsyncMock(side_effect=_storage_get)
    zip_bytes, _mime, zip_name = await svc.export_package(storage, [issue_id], lang="en")
    assert zip_name == "issue.zip"
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        names = set(zf.namelist())
    assert f"{issue_id}/shot.png" in names
    assert f"{issue_id}/shot_1.png" in names

    # add_attachment normalizes blank media type before parameters to application/octet-stream.
    issue_obj = Issue(
        id=issue_id,
        reporter_id=user.id,
        title="Bug",
        description="desc",
        status=IssueStatus.open.value,
    )
    svc._load = AsyncMock(return_value=issue_obj)  # type: ignore[method-assign]
    session.execute = AsyncMock(return_value=Mock(scalar_one=Mock(return_value=0)))
    storage.put = AsyncMock()
    att_read = await svc.add_attachment(
        storage,
        issue_id,
        filename="notes.txt",
        content_type=" ; charset=utf-8",
        data=b"hello",
    )
    assert att_read.content_type == "application/octet-stream"

    # issues.export: _format_size KB/MB, build_issue_html attachment list, and load_issue_images skip.
    assert _format_size(512) == "512 B"
    assert _format_size(2048) == "2.0 KB"
    assert _format_size(2 * 1024 * 1024) == "2.0 MB"

    issue_with_atts = _make_issue_read(
        attachments=[
            IssueAttachmentRead(
                id=uuid.uuid4(),
                filename="trace.log",
                content_type="text/plain",
                size_bytes=2048,
                content_url="/api/v1/issues/att/1",
                created_at=datetime(2026, 1, 1, tzinfo=UTC),
            ),
            IssueAttachmentRead(
                id=uuid.uuid4(),
                filename="heap.bin",
                content_type="application/octet-stream",
                size_bytes=2 * 1024 * 1024,
                content_url="/api/v1/issues/att/2",
                created_at=datetime(2026, 1, 1, tzinfo=UTC),
            ),
        ]
    )
    html = build_issue_html(issue_with_atts, [])
    assert "2.0 KB" in html
    assert "2.0 MB" in html

    storage.get = AsyncMock(return_value=b"png")
    imgs = await load_issue_images(
        storage,
        [("notes.txt", "text/plain", "k-txt"), ("shot.png", "image/png", "k-png")],
    )
    assert imgs == [("shot.png", "image/png", b"png")]


# ---------------------------------------------------------------------------
# Permissions, Audit, and Backup edge cases
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_permissions_and_audit_edge_cases() -> None:
    # _safe_set_committed_value falls back to setattr on non-ORM objects.
    fake_obj = SimpleNamespace()
    _safe_set_committed_value(fake_obj, "flag", True)
    assert fake_obj.flag is True

    # AuditService truncates long user_agent and stringifies UUID values in changes().
    from app.services.audit import _USER_AGENT_MAX

    session = _make_session()
    audit_svc = AuditService(session, client=ClientInfo(ip="127.0.0.1", user_agent="u" * 600))
    entry = await audit_svc.record(AuditAction.user_updated, entity_type="user")
    assert entry.user_agent is not None
    assert len(entry.user_agent) == _USER_AGENT_MAX

    new_uid = uuid.uuid4()
    diff = AuditService.changes({"id": None}, {"id": new_uid}, ["id"])
    assert diff == {"id": {"from": None, "to": str(new_uid)}}

    # AuditQueryService populates impersonator avatar/full_name when impersonator_username matches.
    query_session = Mock()
    query_session.execute = AsyncMock(
        return_value=Mock(
            all=Mock(
                return_value=[
                    ("alice", "/a.png", "Alice A"),
                    ("root", "/root.png", "Root Admin"),
                ]
            )
        )
    )
    qsvc = AuditQueryService(query_session)
    sample = AuditLogRead(
        id=uuid.uuid4(),
        created_at=datetime.now(UTC),
        actor_id=uuid.uuid4(),
        actor_username="alice",
        impersonator_username="root",
        action=AuditAction.user_updated.value,
        entity_type="user",
        entity_id=uuid.uuid4(),
        entity_label="alice",
        details={},
        ip_address="127.0.0.1",
    )
    qsvc.repo = Mock(
        session=query_session,
        search=AsyncMock(return_value=([sample], 1)),
    )
    page = await qsvc.search()
    assert page.items[0].actor_avatar_url == "/a.png"
    assert page.items[0].impersonator_avatar_url == "/root.png"
    assert page.items[0].impersonator_full_name == "Root Admin"


@pytest.mark.asyncio
async def test_backup_importer_restorer_and_exporter_edge_cases(tmp_path) -> None:
    session = _make_session()
    service = BackupService(session)
    service.audit = Mock(record=AsyncMock())
    service.users = Mock(
        get_protected=AsyncMock(return_value=None),
        get_by_username=AsyncMock(return_value=None),
    )
    service.spaces = Mock(get_by_key=AsyncMock(return_value=None))
    service.site_settings = Mock(
        get_effective=AsyncMock(return_value=SimpleNamespace(max_backup_import_size_bytes=10**9))
    )

    # importer.py 1070-1071: space-scoped template with blank space_key is skipped as missing_space.
    doc = BackupDocument(
        wikihub_backup=BackupMeta(
            version=1,
            exported_at=datetime.now(UTC),
            app_version="1",
            site_name="WikiHub",
            includes_credentials=False,
            counts={},
        ),
        page_templates=[
            BackupPageTemplate(
                id=uuid.uuid4(),
                scope="space",
                space_key="",
                name="Orphan Space Template",
                content="<p>Hello</p>",
            )
        ],
    )
    report = _ReportBuilder()
    await service._apply(doc, report, [])
    assert any(
        e.kind == "page_template" and e.outcome == "skipped" and e.reason == "missing_space"
        for e in report.entries
    )

    # restorer.py 336, 339: cover skipped when user already existed or user lookup returns None.
    zip_path = tmp_path / "restore-covers.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("document.json", "{}")
        zf.writestr("covers/existing.png", b"img1")
        zf.writestr("covers/missing.png", b"img2")

    cover_doc = BackupDocument(
        wikihub_backup=BackupMeta(
            version=1,
            exported_at=datetime.now(UTC),
            app_version="1",
            site_name="WikiHub",
            includes_credentials=False,
            counts={},
        ),
        covers=[
            BackupCover(
                username="existing_user",
                content_type="image/png",
                object_path="covers/existing.png",
                sha256="a",
                size_bytes=4,
            ),
            BackupCover(
                username="missing_user",
                content_type="image/png",
                object_path="covers/missing.png",
                sha256="b",
                size_bytes=4,
            ),
        ],
    )

    async def _restore_execute(stmt, *_args, **_kwargs):
        sql = str(stmt).lower()
        res = Mock()
        if "select users.username" in sql:
            res.scalars.return_value = ["existing_user"]
        else:
            res.scalars.return_value = []
        res.all.return_value = []
        return res

    session.execute = AsyncMock(side_effect=_restore_execute)
    savepoint = AsyncMock(is_active=True)
    session.begin_nested = AsyncMock(return_value=savepoint)
    service.import_document = AsyncMock(  # type: ignore[method-assign]
        return_value=SimpleNamespace(
            dry_run=False,
            version=1,
            includes_credentials=False,
            created={},
            skipped={},
            errors=[],
            users_without_password=[],
            entries=[],
            entries_truncated=False,
            conflicting_space_keys=[],
        )
    )
    storage = Mock(put=AsyncMock(), delete=AsyncMock(), get=AsyncMock())
    scanned = ScannedPackage(
        document=cover_doc,
        manifest={},
        entries={},
        archive_sha256="x",
        archive_size_bytes=100,
    )
    with patch("app.modules.backup.service.scan_full_backup", return_value=scanned):
        res_report = await service.restore_full_package(str(zip_path), storage, dry_run=False)
    assert res_report.created.get("cover", 0) == 0
    storage.put.assert_not_awaited()

    # exporter.py 1071: _write_once skips duplicate content-addressed object_path.
    u1 = _make_user(username="u1", avatar_object_key="ava/1", avatar_content_type="image/png")
    u2 = _make_user(username="u2", avatar_object_key="ava/2", avatar_content_type="image/png")
    export_svc = BackupService(session)
    export_svc.audit = Mock(record=AsyncMock())
    export_svc.site_settings = Mock(
        read=AsyncMock(return_value=Mock(overrides=SimpleNamespace(model_dump=lambda: {}))),
        get_effective=AsyncMock(return_value=SimpleNamespace(site_name="WikiHub")),
    )

    async def _export_execute(query, *_args, **_kwargs):
        cols = query.column_descriptions
        entity = cols[0].get("entity") if len(cols) == 1 else None
        names = {c["name"] for c in cols}
        res = Mock()
        if entity is User:
            res.scalars.return_value = [u1, u2]
        elif any("count" in n.lower() for n in names):
            res.scalar_one.return_value = 0
        else:
            res.scalars.return_value = []
            res.all.return_value = []
        return res

    session.execute = AsyncMock(side_effect=_export_execute)
    storage.get = AsyncMock(return_value=b"identical-avatar-bytes")
    export_zip = str(tmp_path / "export-dedup.zip")
    manifest = await export_svc.export_full_package(export_zip, storage)
    avatar_entries = [e for e in manifest["entries"] if e["path"].startswith("objects/avatars/")]
    assert len(avatar_entries) == 1


async def test_bulk_assigning_counts_only_the_people_who_were_emailed() -> None:
    actor = _make_user(is_superuser=True)
    person = IssuePerson(id=uuid.uuid4(), username="triager", full_name="Triager")
    issues = [_make_issue_read(assignee=person), _make_issue_read(assignee=person)]
    service = Mock(bulk=AsyncMock(return_value=(issues, [], [], issues)))
    with (
        patch("app.api.v1.issues.IssueService", return_value=service),
        patch("app.api.v1.issues._email_assignee", AsyncMock(side_effect=["skipped", "sent"])),
    ):
        result = await issues_api.bulk_update_issues(
            IssueBulkRequest(
                ids=[issue.id for issue in issues], action="assign", assignee_id=person.id
            ),
            actor,
            _make_session(),
        )
    assert (result.updated, result.emailed) == (2, 1)


async def test_an_assignee_without_a_real_address_is_emailed_through_their_mailbox() -> None:
    session = _make_session()
    assignee = _make_user(email="triager@wikihub.local")
    session.get = AsyncMock(return_value=assignee)
    issue = _make_issue_read(
        assignee=IssuePerson(id=assignee.id, username="triager", full_name="Triager")
    )
    mail = Mock(
        send_issue_assigned_email=AsyncMock(return_value=AccountEmailResult(email_sent=True))
    )
    mail.repo.get_mailbox_for_user = AsyncMock(
        return_value=(_make_mailbox(email="triager@company.com"), assignee)
    )
    with patch("app.api.v1.issues.AdminMailService", return_value=mail):
        outcome = await issues_api._email_assignee(session, _make_user(), issue)

    assert outcome == "sent"
    mail.send_issue_assigned_email.assert_awaited_once()
