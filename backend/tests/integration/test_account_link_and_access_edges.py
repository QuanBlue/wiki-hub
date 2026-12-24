"""Accounts, public links and page access at their edges: a 2FA code used twice, profile
fields changed one at a time, who may change a colleague's public link, and what a page keeps
when its parent goes away."""

from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AuthenticationError, PermissionDeniedError
from app.models.audit import AuditAction, AuditLog
from app.models.permission import (
    GlobalPermission,
    GroupGlobalPermission,
    GroupMember,
    GroupOwner,
    Permission,
)
from app.models.restriction import PageRestrictionPermission, PageUserRestriction
from app.models.share import PublicPageShare
from app.models.space import SpaceVisibility
from app.models.user import User
from app.modules.admin_mail import service as mail_service
from app.modules.admin_mail.service import sign_in_link
from app.modules.auth.service import AuthService
from app.modules.auth.totp import (
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_totp_code,
    generate_totp_secret,
    hash_recovery_codes,
)
from app.modules.pages.service import PageService
from app.modules.permissions.service import PermissionService
from app.modules.shares.service import ShareService
from app.modules.spaces.service import SpaceService
from app.schemas.page import PageCreate
from app.schemas.permission import GroupUpdate
from app.schemas.share import PublicShareCreate, PublicShareUpdate
from app.schemas.space import SpaceCreate
from app.schemas.user import SelfProfileUpdate, UserUpdate
from tests.integration.conftest import unique
from tests.integration.test_security_hardening import _group, _user

pytestmark = pytest.mark.integration


async def _audit_count(session: AsyncSession, action: AuditAction, entity_id: object) -> int:
    statement = select(func.count()).where(
        AuditLog.action == action, AuditLog.entity_id == entity_id
    )
    return int(await session.scalar(statement) or 0)


# ------------------------------------------------------------------- accounts


async def test_a_2fa_code_works_once(session: AsyncSession) -> None:
    user = await _user(session)
    secret = generate_totp_secret()
    user.totp_enabled = True
    user.totp_secret_encrypted = encrypt_totp_secret(secret)
    service = AuthService(session, actor=user)
    code = generate_totp_code(secret)

    await service.verify_2fa_login(user, code)

    with pytest.raises(AuthenticationError, match="already been used") as again:
        # Spaces do not make it another code.
        await service.verify_2fa_login(user, f"{code[:3]} {code[3:]}")
    assert again.value.code == "2fa_invalid_code"


async def test_a_recovery_code_is_not_spent_where_an_app_code_was_asked_for(
    session: AsyncSession,
) -> None:
    user = await _user(session)
    codes = generate_recovery_codes()
    user.totp_enabled = True
    user.totp_secret_encrypted = encrypt_totp_secret(generate_totp_secret())
    user.totp_recovery_codes = hash_recovery_codes(codes)
    service = AuthService(session, actor=user)

    with pytest.raises(AuthenticationError):
        await service.verify_2fa_login(user, codes[0], method="totp")
    assert len(user.totp_recovery_codes) == len(codes)

    await service.verify_2fa_login(user, codes[0], method="recovery")
    assert len(user.totp_recovery_codes) == len(codes) - 1


async def test_saving_the_same_email_keeps_a_pending_email_code(session: AsyncSession) -> None:
    admin, user = await _user(session, superuser=True), await _user(session)
    user.totp_email_otp_hash = "pending"
    await session.flush()

    await AuthService(session, actor=user).update_own_profile(
        user.id, SelfProfileUpdate(email=user.email.upper())
    )
    await AuthService(session, actor=admin).update_user(user.id, UserUpdate(email=user.email))
    assert user.totp_email_otp_hash == "pending"
    # Nothing changed, so there is nothing to put in the audit trail.
    assert await _audit_count(session, AuditAction.user_updated, user.id) == 0

    await AuthService(session, actor=user).update_own_profile(
        user.id, SelfProfileUpdate(email=f"{unique('new')}@example.com")
    )
    assert user.totp_email_otp_hash is None
    assert await _audit_count(session, AuditAction.user_updated, user.id) == 1


async def test_status_fields_change_one_at_a_time(session: AsyncSession) -> None:
    user = await _user(session)
    service = AuthService(session, actor=user)

    await service.update_own_profile(user.id, SelfProfileUpdate(status_text=" Away "))
    assert (user.status_emoji, user.status_text) == ("", "Away")
    assert user.status_expires_at is not None

    await service.update_own_profile(user.id, SelfProfileUpdate(status_emoji="🌴"))
    assert (user.status_emoji, user.status_text) == ("🌴", "Away")

    await service.update_own_profile(
        user.id, SelfProfileUpdate(status_emoji=None, status_text=None)
    )
    assert (user.status_emoji, user.status_text, user.status_expires_at) == ("", "", None)


async def test_a_welcome_message_can_change_without_the_effect(session: AsyncSession) -> None:
    user = await _user(session, GlobalPermission.customize_profile_welcome)
    service = AuthService(session, actor=user)
    await service.update_own_profile(
        user.id, SelfProfileUpdate(welcome_effect="sakura", welcome_message="Hi")
    )

    await service.update_own_profile(user.id, SelfProfileUpdate(welcome_message=" Hello "))

    assert (user.welcome_effect, user.welcome_message) == ("sakura", "Hello")


async def test_the_configured_address_replaces_a_members_one_in_mail(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(mail_service.settings, "public_url", "https://wiki.example.com/")
    member = await _user(session)
    link = await sign_in_link(session, member, "https://evil.example/login")
    assert link == "https://wiki.example.com/login"


# --------------------------------------------------------------- public links


async def test_only_its_creator_or_an_editor_changes_a_public_link(session: AsyncSession) -> None:
    owner, creator, reader = [await _user(session) for _ in range(3)]
    key = unique("S").upper()[:10]
    space = await SpaceService(session).create(
        SpaceCreate(key=key, name="Links", visibility=SpaceVisibility.restricted), owner
    )
    permissions = PermissionService(session)
    for person in (creator, reader):
        await permissions.set_space_permission(
            space, person.id, Permission.view, owner, group=False, present=True
        )
    page = await PageService(session).create(space, PageCreate(title="Page"), owner)

    link = await ShareService(session, creator).create_public_share(
        key, page.slug, PublicShareCreate(password="secret")
    )
    assert link.has_password and link.expires_at is None
    # A password of spaces is no password.
    plain = await ShareService(session, creator).create_public_share(
        key, page.slug, PublicShareCreate(password="  ", expires_in_days=1)
    )
    assert not plain.has_password and plain.expires_at is not None

    as_reader = ShareService(session, reader)
    with pytest.raises(PermissionDeniedError, match="Only the person who created this link"):
        await as_reader.update_public_share(
            key, page.slug, link.id, PublicShareUpdate(clear_password=True)
        )
    with pytest.raises(PermissionDeniedError):
        await as_reader.revoke_public_share(key, page.slug, link.id)
    stored = await session.get(PublicPageShare, link.id)
    assert stored is not None and stored.is_active and stored.password_hash

    # Its creator changes one thing without touching the other.
    dated = await ShareService(session, creator).update_public_share(
        key, page.slug, link.id, PublicShareUpdate(expires_in_days=3)
    )
    assert dated.has_password and dated.expires_at is not None
    opened = await ShareService(session, creator).update_public_share(
        key, page.slug, link.id, PublicShareUpdate(clear_password=True)
    )
    assert not opened.has_password and opened.expires_at == dated.expires_at
    # An editor of the page may end a link somebody else made.
    await ShareService(session, owner).revoke_public_share(key, page.slug, link.id)
    assert stored.is_active is False


# ---------------------------------------------------------------- page access


async def _family(session: AsyncSession) -> tuple[User, User, object, object, object]:
    owner, member = await _user(session), await _user(session)
    space = await SpaceService(session).create(
        SpaceCreate(key=unique("S").upper()[:10], name="Open", visibility=SpaceVisibility.open),
        owner,
    )
    pages = PageService(session)
    parent = await pages.create(space, PageCreate(title="Parent"), owner)
    child = await pages.create(space, PageCreate(title="Child", parent_id=parent.id), owner)
    return owner, member, space, parent, child


async def test_restrictions_elsewhere_do_not_freeze_an_open_child(session: AsyncSession) -> None:
    owner, member, space, parent, child = await _family(session)
    other = await PageService(session).create(space, PageCreate(title="Other"), owner)  # type: ignore[arg-type]
    await PermissionService(session).set_page_restriction(
        other, owner.id, PageRestrictionPermission.view, owner, group=False, present=True
    )

    await PageService(session).trash(space, parent, owner)  # type: ignore[arg-type]

    await session.refresh(child)
    assert child.inherit_restrictions is True  # type: ignore[attr-defined]
    assert await PermissionService(session).can_view_page(child, member)  # type: ignore[arg-type]


async def test_a_block_on_the_parent_stays_when_the_parent_is_trashed(
    session: AsyncSession,
) -> None:
    owner, member, space, parent, child = await _family(session)
    await PermissionService(session).set_page_permission_denial(
        parent,  # type: ignore[arg-type]
        member.id,
        PageRestrictionPermission.edit,
        owner,
        group=False,
        denied=True,
    )

    await PageService(session).trash(space, parent, owner)  # type: ignore[arg-type]

    permissions = PermissionService(session)
    assert await permissions.can_view_page(child, member)  # type: ignore[arg-type]
    assert not await permissions.can_edit_page(child, member)  # type: ignore[arg-type]
    assert await permissions.can_edit_page(child, owner)  # type: ignore[arg-type]


async def test_repeating_a_block_or_lifting_one_that_is_not_there_changes_nothing(
    session: AsyncSession,
) -> None:
    owner, member, _space, page, _child = await _family(session)
    permissions = PermissionService(session)
    view = PageRestrictionPermission.view

    async def rows() -> list[bool]:
        statement = select(PageUserRestriction.denied).where(PageUserRestriction.page_id == page.id)  # type: ignore[attr-defined]
        return list(await session.scalars(statement))

    async def block(denied: bool) -> None:
        await permissions.set_page_permission_denial(
            page,  # type: ignore[arg-type]
            member.id,
            view,
            owner,
            group=False,
            denied=denied,
        )

    async def allow(present: bool) -> None:
        await permissions.set_page_restriction(
            page,  # type: ignore[arg-type]
            member.id,
            view,
            owner,
            group=False,
            present=present,
        )

    await block(False)
    await allow(False)
    assert await rows() == []
    await block(True)
    await block(True)
    assert await rows() == [True]
    await block(False)
    assert await rows() == []
    # Lifting a block never takes away an entry on the allow-list.
    await allow(True)
    await block(False)
    assert await rows() == [False]


async def test_a_group_on_the_parents_list_keeps_its_access_to_the_child(
    session: AsyncSession,
) -> None:
    owner, member, space, parent, child = await _family(session)
    named, unnamed = [await _group(session, owner, members=(member,)) for _ in range(2)]
    permissions = PermissionService(session)
    for group in (named, unnamed):
        for permission in (Permission.view, Permission.add):
            await permissions.set_space_permission(
                space,  # type: ignore[arg-type]
                group.id,
                permission,
                owner,
                group=True,
                present=True,
            )
    await permissions.set_page_restriction(
        parent,  # type: ignore[arg-type]
        named.id,
        PageRestrictionPermission.edit,
        owner,
        group=True,
        present=True,
    )

    roster = await permissions.list_page_access_roster_groups(child, space)  # type: ignore[arg-type]

    access = {row[0].id: (row[1], row[2]) for row in roster}
    assert access[named.id] == (True, True)
    assert access[unnamed.id] == (False, False)


# --------------------------------------------------------------------- groups


async def test_an_owner_who_is_a_member_already_is_not_added_twice(session: AsyncSession) -> None:
    admin = await _user(session, superuser=True)
    first, second, third = [await _user(session) for _ in range(3)]
    group = await _group(session, first, members=(first, second, third))
    permissions = PermissionService(session)

    await permissions.update_group(group, GroupUpdate(owner_ids=[second.id, first.id]), admin)
    assert group.owner_id == second.id
    await permissions.update_group(group, GroupUpdate(owner_id=third.id), admin)
    assert group.owner_id == third.id

    members = list(
        await session.scalars(select(GroupMember.user_id).where(GroupMember.group_id == group.id))
    )
    assert sorted(members) == sorted([first.id, second.id, third.id])
    owners = await session.scalars(
        select(GroupOwner.user_id).where(GroupOwner.group_id == group.id)
    )
    assert third.id in set(owners)


async def test_saving_a_group_unchanged_is_not_an_event(session: AsyncSession) -> None:
    admin = await _user(session, superuser=True)
    group = await _group(session, admin, members=(admin,))
    permissions = PermissionService(session)

    await permissions.update_group(group, GroupUpdate(name=group.name), admin)
    assert await _audit_count(session, AuditAction.group_updated, group.id) == 0

    await permissions.update_group(group, GroupUpdate(description="New"), admin)
    assert await _audit_count(session, AuditAction.group_updated, group.id) == 1


async def test_administrators_through_a_group_alone_name_that_group(session: AsyncSession) -> None:
    owner, member = await _user(session), await _user(session)
    group = await _group(session, owner, members=(member,))
    session.add(GroupGlobalPermission(group_id=group.id, permission=GlobalPermission.system_admin))
    await session.flush()

    admins = await PermissionService(session).list_effective_system_admins()

    assert [(u.id, source, by, via) for u, source, by, via in admins] == [
        (member.id, "group", None, group.name)
    ]


async def test_making_an_owner_the_main_owner_again(session: AsyncSession) -> None:
    """Being an owner already must not stop someone from becoming the main one."""
    admin = await _user(session, superuser=True)
    first, second = [await _user(session) for _ in range(2)]
    group = await _group(session, first, members=(first, second))
    permissions = PermissionService(session)
    for owner in (second, first, first):
        await permissions.update_group(group, GroupUpdate(owner_id=owner.id), admin)
        assert group.owner_id == owner.id

    await permissions.update_group(
        group, GroupUpdate(owner_ids=[second.id, first.id, second.id]), admin
    )
    assert group.owner_id == second.id
    owners = await session.scalars(
        select(GroupOwner.user_id).where(GroupOwner.group_id == group.id)
    )
    assert sorted(owners) == sorted([first.id, second.id])
