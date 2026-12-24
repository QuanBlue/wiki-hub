from __future__ import annotations

import uuid
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from pydantic import ValidationError

from app.core.exceptions import (
    AuthenticationError,
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
)
from app.models.audit import AuditAction
from app.models.permission import GlobalPermission
from app.modules.auth import service as auth_module
from app.modules.auth.service import AuthService
from app.schemas.user import (
    PasswordChange,
    PasswordReset,
    SelfProfileUpdate,
    UserCreate,
    UserUpdate,
)


def user(**overrides):
    values = {
        "id": uuid.uuid4(),
        "username": "alice",
        "email": "alice@example.com",
        "full_name": "Alice",
        "avatar_url": None,
        "password_hash": "hash",
        "is_active": True,
        "is_superuser": False,
        "is_protected": False,
        "receive_admin_emails": True,
        "last_login_at": None,
        "privacy_accepted_at": datetime(2026, 1, 1, tzinfo=UTC),
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def service(actor=None, impersonator=None) -> AuthService:
    result = AuthService(Mock(), actor=actor, impersonator=impersonator)
    result.session.flush = AsyncMock()
    result.session.delete = AsyncMock()
    result.users = Mock()
    result.audit = Mock(record=AsyncMock())
    return result


def test_password_change_rules() -> None:
    """Self-service changes must be a strong password: the account owner is
    the one who has to live with it, so the app enforces its shape."""
    valid = PasswordChange(current_password="current", new_password="Stronger8")
    assert valid.new_password == "Stronger8"

    with pytest.raises(ValidationError):
        PasswordChange(current_password="current", new_password="lowercase8")
    with pytest.raises(ValidationError):
        PasswordChange(current_password="current", new_password="NoNumbers")


def test_password_reset_skips_strength_rules() -> None:
    """An administrator resetting someone else's password is trusted to pick
    whatever value they need - only the minimum length still applies."""
    reset = PasswordReset(new_password="123456a@")
    assert reset.new_password == "123456a@"

    with pytest.raises(ValidationError):
        PasswordReset(new_password="short1")


def test_self_profile_email_validation() -> None:
    assert SelfProfileUpdate(email=None).email is None
    assert SelfProfileUpdate(email=" me@wikihub.local ").email == "me@wikihub.local"
    with pytest.raises(ValidationError, match="valid email address"):
        SelfProfileUpdate(email="not-an-email")


@pytest.mark.asyncio
async def test_authentication_and_user_lookup_paths(monkeypatch: pytest.MonkeyPatch) -> None:
    svc = service()
    monkeypatch.setattr(
        auth_module, "verify_password", Mock(side_effect=[False, False, True, True])
    )
    monkeypatch.setattr(auth_module, "needs_rehash", Mock(return_value=False))
    active = user()
    svc.users.get_by_identifier = AsyncMock(side_effect=[None, active, active, active])

    with pytest.raises(AuthenticationError):
        await svc.authenticate("missing", "pw")
    with pytest.raises(AuthenticationError):
        await svc.authenticate("alice", "pw")
    active.is_active = False
    with pytest.raises(AuthenticationError) as inactive_error:
        await svc.authenticate("alice", "pw")
    assert inactive_error.value.code == "account_inactive"
    assert "deactivated" in inactive_error.value.message
    active.is_active = True
    assert await svc.authenticate("alice", "pw") is active
    assert active.last_login_at is not None

    svc.users.search = AsyncMock(return_value=([active], 1))
    assert await svc.search_users(q="a") == ([active], 1)
    svc.users.get = AsyncMock(side_effect=[active, None, user(is_active=False)])
    assert await svc.get_active_user(active.id) is active
    with pytest.raises(AuthenticationError):
        await svc.get_active_user(active.id)
    with pytest.raises(AuthenticationError):
        await svc.get_active_user(active.id)


@pytest.mark.asyncio
async def test_impersonation_guards_and_success(monkeypatch: pytest.MonkeyPatch) -> None:
    is_admin = AsyncMock(return_value=False)
    monkeypatch.setattr(
        "app.modules.permissions.service.PermissionService.is_system_admin", is_admin
    )
    actor = user(is_superuser=True)
    target = user(username="bob")
    svc = service(actor=actor)
    svc.users.get = AsyncMock(return_value=target)
    with pytest.raises(ConflictError):
        await service(actor=actor, impersonator=user()).begin_impersonation(target.id)
    assert await svc.begin_impersonation(target.id) is target
    svc.audit.record.assert_awaited_once()

    # Another administrator is off limits, except to the built-in one.
    is_admin.return_value = True
    with pytest.raises(PermissionDeniedError) as peer:
        await svc.begin_impersonation(target.id)
    assert peer.value.code == "peer_admin_protected"
    root = service(actor=user(is_superuser=True, is_protected=True))
    root.users.get = AsyncMock(return_value=target)
    assert await root.begin_impersonation(target.id) is target
    is_admin.return_value = False

    for bad in [None, user(id=actor.id), user(is_protected=True), user(is_active=False)]:
        guarded = service(actor=actor)
        guarded.users.get = AsyncMock(return_value=bad)
        if bad is None:
            expected = NotFoundError
        elif bad.id == actor.id:
            expected = ConflictError
        elif bad.is_protected:
            expected = PermissionDeniedError
        else:
            expected = ConflictError
        with pytest.raises(expected):
            await guarded.begin_impersonation(target.id)

    with pytest.raises(PermissionDeniedError):
        await service(actor=user(is_superuser=False)).begin_impersonation(target.id)

    with pytest.raises(ConflictError):
        await service(actor=actor).end_impersonation()
    impersonating = service(actor=actor, impersonator=target)
    impersonating.users.get = AsyncMock(return_value=actor)
    assert await impersonating.end_impersonation() is actor


@pytest.mark.asyncio
async def test_create_update_profile_and_password_operations(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(auth_module, "hash_password", lambda value: f"hashed:{value}")
    monkeypatch.setattr(auth_module, "verify_password", lambda value, hashed: value == "old")
    svc = service()
    monkeypatch.setattr(
        "app.modules.permissions.service.PermissionService",
        Mock(return_value=Mock(assert_user_can_be_removed=AsyncMock())),
    )
    svc.users.get_by_username = AsyncMock(return_value=None)
    svc.users.get_by_email = AsyncMock(return_value=None)
    svc.users.add = Mock()
    created = await svc.create_user(
        UserCreate(username="New", email="NEW@example.com", full_name=" Name ", password="password")
    )
    assert created.username == "New" and created.email == "new@example.com"
    assert created.receive_admin_emails is False

    created_opted_in = await svc.create_user(
        UserCreate(
            username="OptedIn",
            email="optedin@example.com",
            full_name="OptedIn Admin",
            password="password",
            receive_admin_emails=True,
        )
    )
    assert created_opted_in.receive_admin_emails is True

    target = user()
    svc.users.get = AsyncMock(return_value=target)
    updated = await svc.update_user(
        target.id, UserUpdate(email=" NEW@EXAMPLE.COM ", full_name=" New Name ", is_active=False)
    )
    assert updated.email == "new@example.com" and updated.full_name == "New Name"
    assert svc.audit.record.await_count >= 2

    svc.actor = target
    profile = await svc.update_own_profile(
        target.id,
        SelfProfileUpdate(
            email="profile@wikihub.local",
            full_name=" Profile",
            avatar_url="https://avatar.example",
            bio="Profile biography",
            pronouns="they/them",
            profile_url="https://example.com",
            social_links=["https://github.com/example", "https://example.org"],
            company="Product",
        ),
    )
    assert profile.email == "profile@wikihub.local"
    assert profile.full_name == "Profile" and str(profile.avatar_url) == "https://avatar.example/"
    assert profile.bio == "Profile biography" and profile.company == "Product"
    assert profile.social_links == ["https://github.com/example", "https://example.org/"]
    svc.users.get_by_email = AsyncMock(return_value=user(id=uuid.uuid4()))
    with pytest.raises(ConflictError, match="E-mail"):
        await svc.update_own_profile(target.id, SelfProfileUpdate(email="taken@example.com"))
    revoke = AsyncMock()
    monkeypatch.setattr(auth_module.SessionService, "revoke_for_credential_change", revoke)
    await svc.change_password(target.id, "old", "new", current_jti="mine")
    assert target.password_hash == "hashed:new"
    revoke.assert_awaited_once_with(user_id=target.id, keep_jti="mine")
    revoke.reset_mock()
    # Their own account, so the session they are using stays (see
    # tests/integration/test_security_hardening.py for somebody else's).
    await svc.reset_password(target.id, "reset", current_jti="mine")
    assert target.password_hash == "hashed:reset"
    revoke.assert_awaited_once_with(user_id=target.id, keep_jti="mine")


@pytest.mark.asyncio
async def test_mutation_guards_delete_and_bootstrap(monkeypatch: pytest.MonkeyPatch) -> None:
    protected = user(is_protected=True, is_superuser=True)
    svc = service(actor=protected)
    with pytest.raises(PermissionDeniedError):
        svc.assert_mutable(protected)

    svc.users.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await svc.update_user(uuid.uuid4(), UserUpdate(full_name="x"))
    with pytest.raises(NotFoundError):
        await svc.delete_user(uuid.uuid4())
    with pytest.raises(NotFoundError):
        await svc.change_password(uuid.uuid4(), "old", "new")

    # Protected account allows toggling email receiving preference
    protected_admin = user(is_protected=True, is_superuser=True, receive_admin_emails=True)
    svc.users.get = AsyncMock(return_value=protected_admin)
    await svc.update_user(protected_admin.id, UserUpdate(receive_admin_emails=False))
    assert protected_admin.receive_admin_emails is False

    # Structural changes against protected account remain blocked
    with pytest.raises(PermissionDeniedError):
        await svc.update_user(protected_admin.id, UserUpdate(full_name="Renamed"))

    # An existing protected admin whose configured identity and password
    # already match is returned completely untouched - no rehash, no rename.
    monkeypatch.setattr(auth_module, "verify_password", lambda *_args: True)
    existing = user(is_protected=True, username="admin", email="a@b.com", full_name="Admin")
    svc.users.get_protected = AsyncMock(return_value=existing)
    assert await svc.ensure_bootstrap_admin("admin", "pw", "a@b.com", "Admin") == (
        existing,
        False,
        False,
        False,
    )

    svc.users.get_protected = AsyncMock(return_value=None)
    clash = user(username="admin")
    svc.users.get_by_username = AsyncMock(return_value=clash)
    promoted, created, rotated, changed = await svc.ensure_bootstrap_admin(
        "admin", "pw", "a@b.com", "Admin"
    )
    assert promoted is clash and created is False and rotated is False and clash.is_protected
    assert changed is False

    svc.users.get_by_username = AsyncMock(return_value=None)
    svc.users.add = Mock()
    promoted, created, rotated, changed = await svc.ensure_bootstrap_admin(
        " admin ", "pw", "A@B.com", " Admin "
    )
    assert promoted.is_protected and created is True and rotated is False and changed is False


@pytest.mark.asyncio
async def test_bootstrap_admin_rotates_password_when_it_no_longer_matches(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """WIKIHUB_ADMIN_PASSWORD changing in .env must rotate the stored hash on
    the next seed - that is the point of it being editable at all for a
    protected account no other write path can change the password of."""
    monkeypatch.setattr(auth_module, "verify_password", lambda *_args: False)
    monkeypatch.setattr(auth_module, "hash_password", lambda value: f"hashed:{value}")

    existing = user(
        is_protected=True,
        username="admin",
        email="a@b.com",
        full_name="Admin",
        password_hash="stale-hash",
    )
    svc = service()
    svc.users.get_protected = AsyncMock(return_value=existing)
    revoke = AsyncMock()
    monkeypatch.setattr(auth_module.SessionService, "revoke_for_credential_change", revoke)

    admin, created, rotated, changed = await svc.ensure_bootstrap_admin(
        "admin", "new-password", "a@b.com", "Admin"
    )
    revoke.assert_awaited_once_with(user_id=existing.id)

    assert admin is existing
    assert created is False
    assert rotated is True
    assert changed is False
    assert existing.password_hash == "hashed:new-password"
    svc.audit.record.assert_awaited_once()


@pytest.mark.asyncio
async def test_bootstrap_admin_resyncs_identity_fields_when_they_differ(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """WIKIHUB_ADMIN_USERNAME/EMAIL/FULL_NAME changing in .env must resync
    the account the same way a changed password does."""
    monkeypatch.setattr(auth_module, "verify_password", lambda *_args: True)

    existing = user(
        is_protected=True, username="old-name", email="old@example.com", full_name="Old Name"
    )
    svc = service()
    svc.users.get_protected = AsyncMock(return_value=existing)
    svc.users.get_by_username = AsyncMock(return_value=None)
    svc.users.get_by_email = AsyncMock(return_value=None)

    admin, created, rotated, changed = await svc.ensure_bootstrap_admin(
        "new-name", "pw", "new@example.com", "New Name"
    )

    assert admin is existing
    assert created is False
    assert rotated is False
    assert changed is True
    assert existing.username == "new-name"
    assert existing.email == "new@example.com"
    assert existing.full_name == "New Name"
    svc.audit.record.assert_awaited_once()


@pytest.mark.asyncio
async def test_bootstrap_admin_skips_a_colliding_username_or_email(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A field that would steal a *different* account's identity must never
    block startup and must never be applied - it is left as-is."""
    monkeypatch.setattr(auth_module, "verify_password", lambda *_args: True)

    existing = user(
        is_protected=True, username="old-name", email="old@example.com", full_name="Old Name"
    )
    other = user(username="new-name", email="new@example.com")
    svc = service()
    svc.users.get_protected = AsyncMock(return_value=existing)
    svc.users.get_by_username = AsyncMock(return_value=other)
    svc.users.get_by_email = AsyncMock(return_value=other)

    admin, created, rotated, changed = await svc.ensure_bootstrap_admin(
        "new-name", "pw", "new@example.com", "Old Name"
    )

    assert admin is existing
    assert created is False
    assert rotated is False
    # Nothing collided, and full_name was identical, so nothing changed at all.
    assert changed is False
    assert existing.username == "old-name"
    assert existing.email == "old@example.com"
    svc.audit.record.assert_not_awaited()


@pytest.mark.asyncio
async def test_auth_conflict_and_failure_branches(monkeypatch: pytest.MonkeyPatch) -> None:
    svc = service()
    target = user()
    svc.users.count_active_superusers = AsyncMock(return_value=1)
    with pytest.raises(ConflictError, match="only active administrator"):
        await svc._assert_superuser_remains(user(is_superuser=True))
    await svc._assert_superuser_remains(user(is_active=False, is_superuser=True))

    active = user()
    svc.users.get_by_identifier = AsyncMock(return_value=active)
    monkeypatch.setattr(auth_module, "verify_password", lambda *_args: True)
    monkeypatch.setattr(auth_module, "needs_rehash", lambda *_args: True)
    monkeypatch.setattr(auth_module, "hash_password", lambda value: f"new:{value}")
    await svc.authenticate("alice", "pw")
    assert active.password_hash == "new:pw"

    inactive_admin = service(actor=user(is_superuser=True), impersonator=user())
    inactive_admin.users.get = AsyncMock(return_value=user(is_active=False))
    with pytest.raises(AuthenticationError):
        await inactive_admin.end_impersonation()

    svc.users.get_by_username = AsyncMock(return_value=target)
    with pytest.raises(ConflictError, match="Username"):
        await svc.create_user(
            UserCreate(username="New", email="new@example.com", full_name="N", password="password")
        )
    svc.users.get_by_username = AsyncMock(return_value=None)
    svc.users.get_by_email = AsyncMock(return_value=target)
    with pytest.raises(ConflictError, match="E-mail"):
        await svc.create_user(
            UserCreate(username="New", email="new@example.com", full_name="N", password="password")
        )

    svc.users.get = AsyncMock(return_value=target)
    # An admin demoting themselves needs to *be* one - otherwise
    # `assert_actor_is_system_admin` (checked before the self-demotion guard
    # below) would reject the attempt for lacking system-admin power in the
    # first place, rather than for the self-lockout this is actually
    # exercising. Being a superuser also short-circuits that check without
    # touching the mocked session, same as every other target here.
    target.is_superuser = True
    svc.actor = target
    with pytest.raises(ConflictError, match="deactivate"):
        await svc.update_user(target.id, UserUpdate(is_active=False))
    with pytest.raises(ConflictError, match="administrator"):
        await svc.update_user(target.id, UserUpdate(is_superuser=False))
    svc.actor = None
    svc.users.get_by_email = AsyncMock(return_value=user(id=uuid.uuid4()))
    with pytest.raises(ConflictError, match="E-mail"):
        await svc.update_user(target.id, UserUpdate(email="other@example.com"))

    svc.users.get_by_email = AsyncMock(return_value=None)
    svc.users.count_active_superusers = AsyncMock(return_value=2)
    await svc.update_user(target.id, UserUpdate(is_superuser=True))
    assert target.is_superuser is True
    await svc.update_user(target.id, UserUpdate(is_superuser=False))
    assert target.is_superuser is False
    await svc.update_user(target.id, UserUpdate(receive_admin_emails=False))
    assert target.receive_admin_emails is False

    svc.actor = target
    await svc.update_own_profile(target.id, SelfProfileUpdate(receive_admin_emails=True))
    assert target.receive_admin_emails is True
    svc.actor = None

    svc.actor = None
    with pytest.raises(PermissionDeniedError):
        await svc.update_own_profile(target.id, SelfProfileUpdate(full_name="x"))
    svc.users.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await svc.update_own_profile(target.id, SelfProfileUpdate(full_name="x"))

    svc.users.get = AsyncMock(return_value=target)
    monkeypatch.setattr(auth_module, "verify_password", lambda *_args: False)
    with pytest.raises(AuthenticationError):
        await svc.change_password(target.id, "wrong", "newpassword")
    target.is_protected = True
    svc.actor = None
    with pytest.raises(PermissionDeniedError):
        await svc.change_password(target.id, "old", "newpassword")
    with pytest.raises(PermissionDeniedError):
        await svc.reset_password(target.id, "newpassword")
    svc.users.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await svc.reset_password(target.id, "newpassword")

    svc.users.get = AsyncMock(return_value=target)
    target.is_protected = False
    svc.users.count_active_superusers = AsyncMock(return_value=2)
    monkeypatch.setattr(
        "app.modules.permissions.service.PermissionService",
        Mock(return_value=Mock(assert_user_can_be_removed=AsyncMock())),
    )
    await svc.delete_user(target.id)
    svc.session.delete.assert_awaited_once_with(target)


@pytest.mark.asyncio
async def test_login_requires_privacy_consent_until_accepted(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    svc = service()
    monkeypatch.setattr(auth_module, "verify_password", Mock(return_value=True))
    monkeypatch.setattr(auth_module, "needs_rehash", Mock(return_value=False))
    fresh = user(privacy_accepted_at=None)
    svc.users.get_by_identifier = AsyncMock(return_value=fresh)

    # Valid password but no consent: refused, and nothing is written.
    with pytest.raises(PermissionDeniedError) as refused:
        await svc.authenticate("alice", "pw")
    assert refused.value.code == "privacy_consent_required"
    assert fresh.privacy_accepted_at is None
    assert fresh.last_login_at is None

    # Accepting records the time and signs in.
    assert await svc.authenticate("alice", "pw", accept_privacy=True) is fresh
    assert fresh.privacy_accepted_at is not None
    assert fresh.last_login_at == fresh.privacy_accepted_at

    # Already accepted: no flag needed, and the original time is kept.
    accepted_at = fresh.privacy_accepted_at
    assert await svc.authenticate("alice", "pw") is fresh
    assert fresh.privacy_accepted_at == accepted_at


@pytest.mark.asyncio
async def test_update_user_permission_and_admin_email_guards(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    actor = user(username="manager", is_superuser=False)
    target = user(username="target")
    svc = service(actor=actor)
    svc.users.get = AsyncMock(return_value=target)

    # Empty patch is a harmless no-op even for a non-system-admin.
    assert await svc.update_user(target.id, UserUpdate()) is target

    # Combining receive_admin_emails with another field must still require system_admin.
    monkeypatch.setattr(
        "app.modules.permissions.service.PermissionService",
        Mock(
            return_value=Mock(
                is_system_admin=AsyncMock(return_value=False),
                global_permissions=AsyncMock(return_value=[]),
            )
        ),
    )
    with pytest.raises(PermissionDeniedError) as exc_mail:
        await svc.update_user(
            target.id, UserUpdate(full_name="New", receive_admin_emails=False)
        )
    assert exc_mail.value.code == "system_admin_required"

    # Effective system admins still cannot modify their own Global Access overrides.
    monkeypatch.setattr(
        "app.modules.permissions.service.PermissionService",
        Mock(return_value=Mock(is_system_admin=AsyncMock(return_value=True))),
    )
    admin_actor = user(username="root", is_superuser=True)
    admin_svc = service(actor=admin_actor)
    admin_svc.users.get = AsyncMock(return_value=admin_actor)
    with pytest.raises(ConflictError) as exc_self:
        await admin_svc.update_user(
            admin_actor.id,
            UserUpdate(
                global_permission_overrides={GlobalPermission.customize_profile_welcome: True}
            ),
        )
    assert exc_self.value.code == "self_permission_change"

    # Notifications and user_permissions_changed audits follow actual override changes only.
    mock_notify = AsyncMock()
    monkeypatch.setattr(auth_module, "notify", mock_notify)
    mock_perms = Mock(
        is_system_admin=AsyncMock(return_value=True),
        set_user_permission_overrides=AsyncMock(
            side_effect=[
                {GlobalPermission.customize_profile_welcome: True},
                {},
            ]
        ),
    )
    monkeypatch.setattr(
        "app.modules.permissions.service.PermissionService",
        Mock(return_value=mock_perms),
    )
    target_svc = service(actor=admin_actor)
    target_svc.users.get = AsyncMock(return_value=target)

    await target_svc.update_user(
        target.id,
        UserUpdate(
            global_permission_overrides={GlobalPermission.customize_profile_welcome: True}
        ),
    )
    mock_notify.assert_awaited_once_with(
        target_svc.session, target.id, "global_permissions_changed", actor=admin_actor
    )
    target_svc.audit.record.assert_awaited_once_with(
        AuditAction.user_permissions_changed,
        entity_type="user",
        entity_id=target.id,
        entity_label=target.username,
        details={"overrides": {"customize_profile_welcome": True}},
    )

    mock_notify.reset_mock()
    target_svc.audit.record.reset_mock()
    await target_svc.update_user(
        target.id,
        UserUpdate(
            global_permission_overrides={GlobalPermission.customize_profile_welcome: True}
        ),
    )
    mock_notify.assert_not_awaited()
    target_svc.audit.record.assert_not_awaited()
