"""Mail that does not get through: every mailbox failing, addresses nobody can receive at, and
who counts as an administrator when a request comes in."""

from __future__ import annotations

import uuid
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.admin_mail import (
    AdminMailbox,
    AdminMailLog,
    AdminRequestRecipient,
    MailHealth,
    MailLogKind,
)
from app.models.permission import GlobalPermission
from app.models.user import User
from app.modules.admin_mail import service as service_module
from app.modules.admin_mail.crypto import encrypt_password
from app.modules.admin_mail.service import AdminMailService
from app.modules.admin_mail.smtp import SmtpOutcome
from tests.integration.conftest import unique
from tests.integration.test_admin_mail_service import _admin, _request
from tests.integration.test_security_hardening import _group, _user

pytestmark = pytest.mark.integration

TIMED_OUT = SmtpOutcome(ok=False, health=MailHealth.unreachable, error="timed out")


async def _box(session: AsyncSession, owner: User) -> AdminMailbox:
    box = AdminMailbox(
        user_id=owner.id,
        email=f"{unique('box')}@example.com",
        smtp_host="smtp.example.com",
        smtp_port=587,
        smtp_security="starttls",
        smtp_username=unique("login"),
        smtp_password_enc=encrypt_password("secret"),
        is_enabled=True,
        health_status="ok",
    )
    session.add(box)
    await session.flush()
    return box


@pytest.fixture
def send(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    fake = AsyncMock(return_value=SmtpOutcome.success())
    monkeypatch.setattr(service_module.smtp, "send", fake)
    return fake


async def test_every_mailbox_is_tried_for_an_administrator_without_one(
    session: AsyncSession, send: AsyncMock
) -> None:
    boxes = [await _box(session, await _admin(session)) for _ in range(2)]
    relayed = await _admin(session)
    # The mailboxes reach their own owners, but none reaches this one.
    send.side_effect = lambda *_args, to, **_kwargs: (
        TIMED_OUT if to == relayed.email else SmtpOutcome.success()
    )

    result = await AdminMailService(session).submit_request(_request(), client_ip=None)

    assert result == "sent"
    tried = [call.args[0].username for call in send.await_args_list if call.kwargs["to"]]
    assert len(tried) == len(set(tried)) == 2
    row = await session.scalar(
        select(AdminRequestRecipient).where(AdminRequestRecipient.user_id == relayed.id)
    )
    assert row is not None
    assert (row.delivery_status, row.delivery_error) == ("failed", "timed out")
    log = (await session.scalars(select(AdminMailLog))).one()
    assert log.recipients is not None
    assert {item["to_email"]: item["status"] for item in log.recipients} == {
        boxes[0].email: "sent",
        boxes[1].email: "sent",
        relayed.email: "failed",
    }


async def test_only_active_members_of_an_administrator_group_are_told(
    session: AsyncSession,
) -> None:
    owner, active, disabled = [await _user(session) for _ in range(3)]
    await _group(session, owner, GlobalPermission.system_admin, members=(active, disabled))
    disabled.is_active = False
    await session.flush()

    await AdminMailService(session).submit_request(_request(), client_ip=None)

    assert list(await session.scalars(select(AdminRequestRecipient.user_id))) == [active.id]


async def test_an_issue_mail_that_fails_is_logged_and_not_counted(
    session: AsyncSession, send: AsyncMock
) -> None:
    await _box(session, await _admin(session))
    reporter, triager = await _user(session), await _admin(session)
    send.return_value = TIMED_OUT

    sent = await AdminMailService(session).send_issue_created_email(
        reporter=reporter,
        issue_id=uuid.uuid4(),
        issue_title="Broken",
        description="It broke",
        recipients=[triager],
    )

    assert sent == 0
    log = (await session.scalars(select(AdminMailLog))).one()
    assert (log.kind, log.status) == (MailLogKind.issue_created, "failed")
    assert log.recipients is not None
    assert log.recipients[0]["to_email"] == triager.email
    assert log.recipients[0]["error_code"] == "unreachable"


async def test_an_address_nobody_receives_at_is_reported_and_never_written_to(
    session: AsyncSession, send: AsyncMock
) -> None:
    actor, person = await _admin(session), await _user(session)
    box = await _box(session, actor)
    person.email = f"{unique('p')}@wikihub.local"
    await session.flush()
    service = AdminMailService(session)

    closed = await service.send_issue_closed_email(
        actor, to_user=person, issue_title="Broken", taken_by=None, note=None
    )
    assigned = await service.send_issue_assigned_email(
        actor, to_user=person, issue_id=uuid.uuid4(), issue_title="Broken", description=""
    )

    for result in (closed, assigned):
        assert result.email_sent is False
        assert result.email_error is not None and person.email in result.email_error
    logged = await session.scalars(select(AdminMailLog.error_code))
    assert list(logged) == ["undeliverable", "undeliverable"]

    # Another mailbox cannot help, and a grouped send writes its own log entry.
    other = await _box(session, await _admin(session))
    result, _used = await service._deliver_with_pool_fallback(
        [box, other],
        kind=MailLogKind.issue_created,
        subject="S",
        text="T",
        html="<p>T</p>",
        to=person.email,
        record_log=False,
    )
    assert result.email_sent is False
    assert len((await session.scalars(select(AdminMailLog))).all()) == 2
    send.assert_not_awaited()
    assert box.health_status == other.health_status == "ok"
