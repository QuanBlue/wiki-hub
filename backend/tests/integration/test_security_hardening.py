"""Attacks that used to work, replayed against a real PostgreSQL database."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AuthenticationError, PermissionDeniedError
from app.models.page import WikiPage
from app.models.permission import (
    GlobalPermission,
    Group,
    GroupGlobalPermission,
    GroupMember,
    UserGlobalPermissionOverride,
)
from app.models.restriction import PageRestrictionPermission
from app.models.space import Space, SpaceRole, SpaceVisibility
from app.models.user import User
from app.modules.admin_mail.service import sign_in_link
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import SessionService
from app.modules.pages.service import PageService
from app.modules.permissions.service import PermissionService
from app.modules.spaces.service import SpaceService
from app.schemas.page import PageCreate, PageMove
from app.schemas.permission import GroupUpdate
from app.schemas.space import SpaceCreate
from app.schemas.user import UserCreate, UserUpdate
from app.services.audit import ClientInfo
from tests.integration.conftest import unique

pytestmark = pytest.mark.integration

PASSWORD = "password-1234"


async def _user(
    session: AsyncSession,
    *grants: GlobalPermission,
    superuser: bool = False,
) -> User:
    name = unique("u")
    user = await AuthService(session).create_user(
        UserCreate(
            username=name,
            email=f"{name}@example.com",
            password=PASSWORD,
            is_superuser=superuser,
        )
    )
    for permission in grants:
        session.add(
            UserGlobalPermissionOverride(user_id=user.id, permission=permission, enabled=True)
        )
    await session.flush()
    return user


async def _group(
    session: AsyncSession, owner: User, *grants: GlobalPermission, members: tuple[User, ...] = ()
) -> Group:
    group = Group(name=unique("g"), description="", owner_id=owner.id)
    session.add(group)
    await session.flush()
    for user in members:
        session.add(GroupMember(group_id=group.id, user_id=user.id))
    for permission in grants:
        session.add(GroupGlobalPermission(group_id=group.id, permission=permission))
    await session.flush()
    return group


async def _sign_in(session: AsyncSession, user: User, *, impersonator: User | None = None) -> str:
    jti = uuid.uuid4().hex
    await SessionService(session).create(
        user_id=user.id,
        token_jti=jti,
        expires_at=datetime.now(UTC) + timedelta(hours=1),
        client=ClientInfo(ip="127.0.0.1", user_agent="test"),
        impersonator_id=impersonator.id if impersonator else None,
    )
    return jti


async def _is_live(session: AsyncSession, user: User, jti: str) -> bool:
    try:
        await SessionService(session).require_active(user_id=user.id, token_jti=jti)
    except AuthenticationError:
        return False
    return True


# --- sessions ----------------------------------------------------------------


async def test_changing_a_password_ends_every_other_session(session: AsyncSession) -> None:
    user, bystander = await _user(session), await _user(session)
    mine, stolen = await _sign_in(session, user), await _sign_in(session, user)
    unrelated = await _sign_in(session, bystander)

    await AuthService(session, actor=user).change_password(
        user.id, PASSWORD, "Brand-new-1", current_jti=mine
    )

    assert await _is_live(session, user, mine)
    assert not await _is_live(session, user, stolen)
    assert await _is_live(session, bystander, unrelated)


async def test_an_admin_reset_ends_every_session_of_that_account(session: AsyncSession) -> None:
    root = await _user(session, superuser=True)
    root.is_protected = True
    admin, member = await _user(session, superuser=True), await _user(session)
    stolen = await _sign_in(session, admin)
    # Whoever stole the administrator's account also used it to act as someone else.
    as_member = await _sign_in(session, member, impersonator=admin)

    await AuthService(session, actor=root).reset_password(admin.id, "Brand-new-1")

    assert not await _is_live(session, admin, stolen)
    assert not await _is_live(session, member, as_member)


@pytest.mark.parametrize("change", [{"is_superuser": False}, {"is_active": False}])
async def test_a_view_as_session_ends_with_the_admins_rights(
    session: AsyncSession, change: dict[str, bool]
) -> None:
    admin, member = await _user(session, superuser=True), await _user(session)
    jti = await _sign_in(session, member, impersonator=admin)
    assert await _is_live(session, member, jti)
    for field, value in change.items():
        setattr(admin, field, value)
    await session.flush()
    assert not await _is_live(session, member, jti)


# --- privilege escalation ----------------------------------------------------


async def test_manage_groups_is_not_a_way_to_become_an_administrator(
    session: AsyncSession,
) -> None:
    root = await _user(session, superuser=True)
    attacker = await _user(session, GlobalPermission.manage_groups)
    admins = await _group(session, root, GlobalPermission.system_admin)
    permissions = PermissionService(session)

    with pytest.raises(PermissionDeniedError) as joined:
        await permissions.set_group_member(admins, attacker.id, attacker, present=True)
    assert joined.value.code == "group_privileged"
    for payload in (
        GroupUpdate(owner_ids=[attacker.id]),
        GroupUpdate(owner_id=attacker.id),
        GroupUpdate(is_active=False),
    ):
        with pytest.raises(PermissionDeniedError):
            await permissions.update_group(admins, payload, attacker)
    with pytest.raises(PermissionDeniedError):
        await permissions.delete_group(admins, attacker)
    assert not await PermissionService(session).is_system_admin(attacker)

    # Ordinary groups, and renaming a privileged one, still work for them.
    plain = await _group(session, root)
    await permissions.set_group_member(plain, attacker.id, attacker, present=True)
    await permissions.update_group(admins, GroupUpdate(description="Admins"), attacker)
    # A system administrator is not held back.
    await permissions.set_group_member(admins, attacker.id, root, present=True)
    assert await PermissionService(session).is_system_admin(attacker)


async def test_manage_users_cannot_take_over_someone_with_more_power(
    session: AsyncSession,
) -> None:
    root = await _user(session, superuser=True)
    helpdesk = await _user(session, GlobalPermission.manage_users)
    group_admin, group_manager = (
        await _user(session),
        await _user(session, GlobalPermission.manage_groups),
    )
    await _group(session, root, GlobalPermission.system_admin, members=(group_admin,))
    accounts = AuthService(session, actor=helpdesk)

    for target in (group_admin, group_manager):
        with pytest.raises(PermissionDeniedError) as denied:
            await accounts.reset_password(target.id, "Brand-new-1")
        assert denied.value.code == "peer_admin_protected"
        with pytest.raises(PermissionDeniedError):
            await accounts.reset_2fa(target.id)
        with pytest.raises(PermissionDeniedError):
            await accounts.update_user(target.id, UserUpdate(email="mine@example.com"))

    member = await _user(session)
    await accounts.reset_password(member.id, "Brand-new-1")
    await AuthService(session, actor=root).reset_password(group_admin.id, "Brand-new-1")


async def test_an_admin_cannot_act_as_a_peer(session: AsyncSession) -> None:
    admin, peer = await _user(session, superuser=True), await _user(session, superuser=True)
    with pytest.raises(PermissionDeniedError) as denied:
        await AuthService(session, actor=admin).begin_impersonation(peer.id)
    assert denied.value.code == "peer_admin_protected"


async def test_only_a_known_address_goes_into_an_official_email(session: AsyncSession) -> None:
    member, admin = await _user(session), await _user(session, superuser=True)
    evil = "https://evil.example/login"
    assert await sign_in_link(session, member, evil) is None
    assert await sign_in_link(session, member, "http://localhost:3000/login") is not None
    assert await sign_in_link(session, admin, evil) == evil


# --- restricted pages --------------------------------------------------------


async def _restricted_branch(
    session: AsyncSession,
) -> tuple[User, User, User, Space, WikiPage, WikiPage]:
    """An open page > a Restricted page > an inheriting child, in an Open space."""
    owner, reader, outsider = [await _user(session) for _ in range(3)]
    space = await SpaceService(session).create(
        SpaceCreate(key=unique("S").upper()[:10], name="Open", visibility=SpaceVisibility.open),
        owner,
    )
    pages = PageService(session)
    secret = await pages.create(space, PageCreate(title="HR"), owner)
    child = await pages.create(space, PageCreate(title="Salaries", parent_id=secret.id), owner)
    await PermissionService(session).set_page_restriction(
        secret, reader.id, PageRestrictionPermission.view, owner, group=False, present=True
    )
    return owner, reader, outsider, space, secret, child


async def _can_view(session: AsyncSession, page: WikiPage, user: User) -> bool:
    return await PermissionService(session).can_view_page(page, user)


async def test_trashing_a_restricted_page_does_not_open_its_children(
    session: AsyncSession,
) -> None:
    owner, reader, outsider, space, secret, child = await _restricted_branch(session)
    assert not await _can_view(session, child, outsider)

    await PageService(session).trash(space, secret, owner)

    assert child.parent_id is None
    assert not await _can_view(session, child, outsider)
    assert await _can_view(session, child, reader)


async def test_a_page_trashed_before_its_restricted_parent_stays_restricted(
    session: AsyncSession,
) -> None:
    owner, reader, outsider, space, secret, child = await _restricted_branch(session)
    pages = PageService(session)
    await pages.trash(space, child, owner)
    await pages.trash(space, secret, owner)
    assert not await _can_view(session, child, outsider)

    await pages.purge(space, secret.id, owner)
    await session.refresh(child)
    assert not await _can_view(session, child, outsider)

    await pages.restore(space, child.id, owner)
    assert not await _can_view(session, child, outsider)
    assert await _can_view(session, child, reader)


async def test_an_unrestricted_child_keeps_inheriting_after_its_parent_is_trashed(
    session: AsyncSession,
) -> None:
    owner = await _user(session)
    space = await SpaceService(session).create(
        SpaceCreate(key=unique("S").upper()[:10], name="Open", visibility=SpaceVisibility.open),
        owner,
    )
    pages = PageService(session)
    parent = await pages.create(space, PageCreate(title="Parent"), owner)
    child = await pages.create(space, PageCreate(title="Child", parent_id=parent.id), owner)
    await pages.trash(space, parent, owner)
    assert child.inherit_restrictions is True


async def test_turning_inheritance_off_does_not_widen_a_pages_own_list(
    session: AsyncSession,
) -> None:
    owner, reader, _outsider, _space, _secret, child = await _restricted_branch(session)
    only = await _user(session)
    permissions = PermissionService(session)
    await permissions.set_page_restriction(
        child, only.id, PageRestrictionPermission.view, owner, group=False, present=True
    )
    assert not await _can_view(session, child, reader)
    await permissions.set_page_inheritance(child, owner, inherit=False)
    assert not await _can_view(session, child, reader)
    assert await _can_view(session, child, only)


async def test_moving_a_branch_needs_edit_on_every_page_in_it(session: AsyncSession) -> None:
    owner, _reader, attacker, space, secret, _child = await _restricted_branch(session)
    spaces, pages = SpaceService(session), PageService(session)
    top = await pages.create(space, PageCreate(title="Handbook"), owner)
    secret.parent_id = top.id
    await session.flush()
    mine = await spaces.create(SpaceCreate(key=unique("M").upper()[:10], name="Mine"), attacker)

    with pytest.raises(PermissionDeniedError, match="every page"):
        await pages.move(space, top, PageMove(destination_space_key=mine.key), attacker)
    assert secret.space_id == space.id

    await spaces.set_member(mine, attacker, owner.id, SpaceRole.editor)
    await PageService(session).move(space, top, PageMove(destination_space_key=mine.key), owner)
    assert secret.space_id == mine.id
