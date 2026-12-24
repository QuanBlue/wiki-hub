from __future__ import annotations

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.core.exceptions import (
    BadRequestError,
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
)
from app.models.permission import GlobalPermission, Permission
from app.models.restriction import PageRestrictionPermission
from app.models.space import SpaceRole, SpaceVisibility
from app.modules.permissions.service import OPEN_SPACE_PERMISSIONS, PermissionService, _safe_refresh
from app.schemas.permission import GroupCreate, GroupUpdate


def svc() -> PermissionService:
    service = PermissionService(Mock())
    service.session.scalar = AsyncMock()
    service.session.scalars = AsyncMock()
    service.session.get = AsyncMock()
    # Default: no rows, so `_user_permission_overrides`'s `for permission,
    # enabled in rows` iterates zero times unless a test overrides this -
    # every other caller of `session.execute` already sets its own
    # return_value/side_effect before relying on it.
    service.session.execute = AsyncMock(return_value=[])
    service.session.flush = AsyncMock()
    service.session.delete = AsyncMock()
    service.session.add = Mock()
    # Take the full per-page restriction path unless a test opts out.
    service._space_has_page_restrictions = AsyncMock(return_value=True)
    return service


def user(**values):
    defaults = {
        "id": uuid.uuid4(),
        "is_superuser": False,
        "is_active": True,
        "username": "u",
        "full_name": "",
    }
    defaults.update(values)
    return SimpleNamespace(**defaults)


@pytest.mark.asyncio
async def test_permission_resolution_and_guards() -> None:
    service = svc()
    admin = user(is_superuser=True)
    regular = user()
    space = SimpleNamespace(id=uuid.uuid4(), visibility=SpaceVisibility.open)
    assert await service.is_system_admin(admin) is True
    assert await service.global_permissions(admin)
    assert await service.effective_permissions(space, admin)
    assert await service.role_of(space, admin) is SpaceRole.admin

    # `session.scalar` covers the `is_space_owner` check inside
    # `effective_permissions` - None means "not an owner". `session.scalars`
    # (plural) backs every group-membership query, including the one behind
    # `global_permissions`/`is_system_admin` now that a user-level override
    # can also apply on top of it (see `_user_permission_overrides`, which
    # reads `session.execute` and defaults to no rows via `svc()`) - a plain
    # `return_value` rather than a fixed-length `side_effect` list means this
    # doesn't have to be recounted every time a call above adds another query.
    service.session.scalar.return_value = None
    service.session.scalars.return_value = []
    assert await service.is_system_admin(regular) is False
    permissions = await service.effective_permissions(space, regular)
    # An Open space now hands out everything except admin/restrictions
    # (OPEN_SPACE_PERMISSIONS), not just View - see the module docstring.
    assert permissions == set(OPEN_SPACE_PERMISSIONS)
    # Add is part of that Open baseline, so this reads as an editor now.
    assert await service.role_of(space, regular) is SpaceRole.editor
    with pytest.raises(PermissionDeniedError):
        # restrictions is one of the two permissions Open never hands out
        # for free - unlike delete/move, which it now does.
        await service.require(space, regular, Permission.restrictions)
    with pytest.raises(PermissionDeniedError):
        await service.require_global(regular, GlobalPermission.manage_groups)

    service.session.scalars.return_value = [GlobalPermission.manage_groups]
    assert await service.global_permissions(regular) == [GlobalPermission.manage_groups]
    service.effective_permissions = AsyncMock(return_value={Permission.add})
    assert await service.role_of(space, regular) is SpaceRole.editor
    service.effective_permissions = AsyncMock(return_value=set())
    assert await service.role_of(space, regular) is None


@pytest.mark.asyncio
async def test_group_and_removal_rules() -> None:
    service = svc()
    actor = user(is_superuser=True)
    owner = user()
    service.session.get.return_value = owner
    service.session.scalar.side_effect = [None, None]
    group = await service.create_group(
        GroupCreate(name=" Team ", description=" Desc ", owner_id=owner.id), actor
    )
    assert group.name == "Team"
    service.session.get.return_value = group
    assert await service.get_group(group.id) is group
    assert await service.can_manage_group(group, actor) is True
    await service.update_group(
        group, GroupUpdate(name="Renamed", description="D", is_active=False), actor
    )
    assert group.name == "Renamed" and group.is_active is False

    service.session.scalar.side_effect = [None, None, None]
    await service.delete_group(group, actor)
    service.session.delete.assert_awaited_once_with(group)

    service.session.scalar = AsyncMock(return_value=object())
    with pytest.raises(ConflictError):
        await service.assert_user_can_be_removed(owner)


@pytest.mark.asyncio
async def test_safe_refresh_swallows_refresh_errors() -> None:
    # A best-effort ORM refresh after flush must never bubble up and fail the
    # caller - if the row is already stale/gone we just skip the refresh.
    session = Mock()
    session.refresh = AsyncMock(side_effect=RuntimeError("boom"))
    await _safe_refresh(session, object())
    session.refresh.assert_awaited_once()

    no_refresh = SimpleNamespace()
    await _safe_refresh(no_refresh, object())  # no `refresh` attribute at all


@pytest.mark.asyncio
async def test_update_group_replaces_owners() -> None:
    service = svc()
    actor = user(is_superuser=True)
    other_owner = user()
    group = SimpleNamespace(id=uuid.uuid4(), owner_id=uuid.uuid4())
    service.session.get.side_effect = [other_owner]
    service.session.scalar.side_effect = [None]  # not already a member

    await service.update_group(group, GroupUpdate(owner_ids=[other_owner.id]), actor)

    assert group.owner_id == other_owner.id
    service.session.execute.assert_awaited()
    assert service.session.add.call_count == 3  # GroupOwner + GroupMember + AuditLog

    with pytest.raises(ConflictError):
        await service.update_group(group, GroupUpdate(owner_ids=[]), actor)

    service.session.get.side_effect = [None]
    with pytest.raises(NotFoundError):
        await service.update_group(group, GroupUpdate(owner_ids=[uuid.uuid4()]), actor)


@pytest.mark.asyncio
async def test_page_visibility_and_restriction_helpers() -> None:
    service = svc()
    actor = user()
    space = SimpleNamespace(id=uuid.uuid4(), visibility=SpaceVisibility.open)
    page = SimpleNamespace(id=uuid.uuid4(), space_id=space.id, parent_id=None)
    service.session.get.return_value = space
    service.is_system_admin = AsyncMock(return_value=False)
    service.effective_permissions = AsyncMock(return_value={Permission.view, Permission.add})
    service._principal_permission_denied = AsyncMock(return_value=False)
    service.session.execute = AsyncMock(return_value=SimpleNamespace(all=lambda: []))
    service._view_restricted_flags = AsyncMock(return_value={page.id: False})
    service._restriction_rows_exist = AsyncMock(return_value=False)
    service._principal_has_restriction = AsyncMock(return_value=False)
    assert await service.can_view_page(page, actor) is True
    assert await service.can_edit_page(page, actor) is True
    assert await service.page_view_is_restricted(page) is False

    service._view_restricted_flags = AsyncMock(return_value={page.id: True})
    assert await service.page_view_is_restricted(page) is True

    # can_edit_page's own fallback still checks edit rows directly - it has
    # no separate "Restricted" flag of its own, only the page's view one.
    service.can_view_page = AsyncMock(return_value=True)
    service._restriction_rows_exist = AsyncMock(return_value=True)
    assert await service.can_edit_page(page, actor) is False
    service._principal_has_restriction = AsyncMock(return_value=True)
    assert await service.can_edit_page(page, actor) is True
    del service.can_view_page

    service.effective_permissions = AsyncMock(
        return_value={Permission.view, Permission.restrictions}
    )
    await service.require_page_restriction_admin(page, actor)
    service.effective_permissions = AsyncMock(return_value={Permission.view})
    with pytest.raises(PermissionDeniedError):
        await service.require_page_restriction_admin(page, actor)

    service.session.scalar.side_effect = [None, None]
    assert (
        await PermissionService._restriction_rows_exist(
            service, page.id, PageRestrictionPermission.view
        )
        is False
    )
    service.session.scalar.side_effect = [object(), None]
    assert (
        await PermissionService._restriction_rows_exist(
            service, page.id, PageRestrictionPermission.view
        )
        is True
    )


@pytest.mark.asyncio
async def test_page_restriction_listing_and_missing_space() -> None:
    service = svc()
    actor = user()
    page = SimpleNamespace(id=uuid.uuid4(), space_id=uuid.uuid4(), parent_id=None)
    service.session.get.return_value = None
    with pytest.raises(NotFoundError):
        await service.require_page_restriction_admin(page, actor)

    space = SimpleNamespace(id=page.space_id, visibility=SpaceVisibility.open)
    service.session.get.return_value = space
    service.effective_permissions = AsyncMock(
        return_value={Permission.view, Permission.restrictions}
    )
    service.session.execute.side_effect = [
        Mock(
            all=Mock(
                return_value=[
                    (
                        SimpleNamespace(permission=PageRestrictionPermission.view),
                        SimpleNamespace(id="u", username="user"),
                    )
                ]
            )
        ),
        Mock(
            all=Mock(
                return_value=[
                    (
                        SimpleNamespace(permission=PageRestrictionPermission.edit),
                        SimpleNamespace(id="g", name="group"),
                    )
                ]
            )
        ),
    ]
    rows = await service.list_page_restrictions(page, actor)
    assert {row["principal_type"] for row in rows} == {"user", "group"}


@pytest.mark.asyncio
async def test_group_members_and_global_permissions() -> None:
    service = svc()
    actor = user(is_superuser=True)
    group = SimpleNamespace(id=uuid.uuid4(), owner_id=uuid.uuid4(), name="Ops")
    target = user()
    service.session.get = AsyncMock(return_value=target)
    service.session.scalar = AsyncMock(return_value=None)
    await service.set_group_member(group, target.id, actor, True)
    assert service.session.add.called

    existing = SimpleNamespace()
    service.session.scalar = AsyncMock(return_value=existing)
    await service.set_group_member(group, target.id, actor, False)
    service.session.delete.assert_awaited_with(existing)

    group.owner_id = target.id
    with pytest.raises(ConflictError):
        await service.set_group_member(group, target.id, actor, False)
    service.session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await service.set_group_member(group, target.id, actor, True)

    denied = svc()
    denied.can_manage_group = AsyncMock(return_value=False)
    with pytest.raises(PermissionDeniedError):
        await denied.set_group_member(group, target.id, actor, True)
    denied.is_system_admin = AsyncMock(return_value=False)
    with pytest.raises(PermissionDeniedError):
        await denied.set_group_global_permission(group, GlobalPermission.manage_groups, actor, True)

    service.session.get = AsyncMock(return_value=group)
    # Newly granted permission records an audit row; duplicate grant is a no-op.
    service.session.scalar = AsyncMock(side_effect=[GlobalPermission.manage_groups, None])
    await service.set_group_global_permission(group, GlobalPermission.manage_groups, actor, True)
    await service.set_group_global_permission(group, GlobalPermission.manage_groups, actor, True)
    # Revoking an existing grant records an audit row; revoking absent is a no-op.
    service.session.scalar = AsyncMock(side_effect=[GlobalPermission.manage_groups, None])
    await service.set_group_global_permission(group, GlobalPermission.manage_groups, actor, False)
    await service.set_group_global_permission(group, GlobalPermission.manage_groups, actor, False)


@pytest.mark.asyncio
async def test_set_user_permission_overrides_tracks_changes_and_clears_cache() -> None:
    service = svc()
    target = user()

    assert await service.set_user_permission_overrides(target, {}) == {}

    memo = {("global", target.id): frozenset()}
    service.session.info = {"wikihub_permission_cache": memo}
    service.session.sync_session = Mock()
    service.session.execute = AsyncMock(
        return_value=Mock(
            all=Mock(
                return_value=[
                    (GlobalPermission.manage_users, True),
                    (GlobalPermission.create_space, True),
                    (GlobalPermission.manage_issues, False),
                ]
            )
        )
    )

    changed = await service.set_user_permission_overrides(
        target,
        {
            GlobalPermission.customize_profile_welcome: True,  # insert
            GlobalPermission.manage_users: False,  # update True -> False
            GlobalPermission.create_space: True,  # unchanged
            GlobalPermission.manage_issues: None,  # delete existing
            GlobalPermission.manage_groups: None,  # delete absent
        },
    )

    assert changed == {
        GlobalPermission.customize_profile_welcome: True,
        GlobalPermission.manage_users: False,
        GlobalPermission.manage_issues: None,
    }
    assert memo == {}
    service.session.flush.assert_awaited_once()


@pytest.mark.asyncio
async def test_space_and_page_permission_assignments() -> None:
    service = svc()
    actor = user(is_superuser=True)
    space = SimpleNamespace(
        id=uuid.uuid4(), visibility=SpaceVisibility.open, name="Docs", key="docs"
    )
    page = SimpleNamespace(id=uuid.uuid4(), space_id=space.id, view_restricted=False)
    principal = SimpleNamespace(id=uuid.uuid4(), is_active=True)
    service.require = AsyncMock()
    service.session.get = AsyncMock(return_value=principal)
    service.session.scalar = AsyncMock(return_value=Permission.view)
    await service.set_space_permission(
        space, principal.id, Permission.view, actor, group=False, present=True
    )
    # Non-view grant inserts the View floor first (`execute`), then the target
    # permission (`scalar`), and handles idempotent duplicates (`scalar` -> None).
    await service.set_space_permission(
        space, principal.id, Permission.add, actor, group=True, present=True
    )
    service.session.scalar = AsyncMock(return_value=None)
    await service.set_space_permission(
        space, principal.id, Permission.add, actor, group=True, present=True
    )

    # Revoking an absent row is a no-op; revoking View with a sibling still
    # present raises `view_required`; removing the last row purges page
    # restrictions.
    await service.set_space_permission(
        space, principal.id, Permission.view, actor, group=False, present=False
    )
    service.session.scalar = AsyncMock(return_value=Permission.view)
    service._has_other_space_permissions = AsyncMock(return_value=True)
    with pytest.raises(ConflictError) as view_err:
        await service.set_space_permission(
            space, principal.id, Permission.view, actor, group=False, present=False
        )
    assert view_err.value.code == "view_required"

    service._has_other_space_permissions = AsyncMock(return_value=False)
    service._has_space_access = AsyncMock(return_value=False)
    service._purge_page_restrictions_for_removed_principal = AsyncMock()
    service.session.scalar = AsyncMock(side_effect=[Permission.view, Permission.view])
    await service.set_space_permission(
        space, principal.id, Permission.view, actor, group=False, present=False
    )
    service._purge_page_restrictions_for_removed_principal.assert_awaited_once_with(
        space, principal.id, group=False
    )

    # Concurrent deletion (`deleted` returns None) does not emit an audit event.
    service.session.scalar = AsyncMock(side_effect=[Permission.view, None])
    await service.set_space_permission(
        space, principal.id, Permission.view, actor, group=False, present=False
    )

    service._has_space_admin = AsyncMock(return_value=False)
    service.session.scalar = AsyncMock(return_value=Permission.admin)
    with pytest.raises(ConflictError):
        await service.set_space_permission(
            space, principal.id, Permission.admin, actor, group=False, present=False
        )

    # Inactive principals cannot be granted new permissions, but can still have
    # existing grants revoked.
    inactive = SimpleNamespace(id=uuid.uuid4(), is_active=False, name="OldGroup")
    service.session.get = AsyncMock(return_value=inactive)
    with pytest.raises(NotFoundError):
        await service.set_space_permission(
            space, inactive.id, Permission.view, actor, group=True, present=True
        )
    service._has_other_space_permissions = AsyncMock(return_value=False)
    service._has_space_access = AsyncMock(return_value=True)
    service.session.scalar = AsyncMock(side_effect=[Permission.view, Permission.view])
    await service.set_space_permission(
        space, inactive.id, Permission.view, actor, group=True, present=False
    )

    service.session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await service.set_space_permission(
            space, principal.id, Permission.view, actor, group=False, present=True
        )

    service.require_page_restriction_admin = AsyncMock()
    service._has_space_access = AsyncMock(return_value=False)
    service.session.get = AsyncMock(return_value=principal)
    with pytest.raises(BadRequestError):
        await service.set_page_restriction(
            page, principal.id, PageRestrictionPermission.view, actor, group=False, present=True
        )

    service._has_space_access = AsyncMock(return_value=True)
    service._set_page_view_restricted = AsyncMock()
    await service.set_page_restriction(
        page, principal.id, PageRestrictionPermission.view, actor, group=False, present=True
    )
    service._set_page_view_restricted.assert_awaited_once_with(page, True)

    service._set_page_view_restricted.reset_mock()
    service.session.scalar = AsyncMock(return_value=PageRestrictionPermission.view)
    await service.set_page_restriction(
        page, principal.id, PageRestrictionPermission.edit, actor, group=True, present=True
    )
    service._set_page_view_restricted.assert_awaited_once_with(page, True)

    service._set_page_view_restricted.reset_mock()
    service.session.scalar = AsyncMock(return_value=None)
    await service.set_page_restriction(
        page, principal.id, PageRestrictionPermission.edit, actor, group=True, present=True
    )
    service._set_page_view_restricted.assert_not_awaited()

    service.session.scalar = AsyncMock(return_value=PageRestrictionPermission.view)
    service._has_other_page_restriction = AsyncMock(return_value=True)
    with pytest.raises(ConflictError) as page_view_err:
        await service.set_page_restriction(
            page, principal.id, PageRestrictionPermission.view, actor, group=False, present=False
        )
    assert page_view_err.value.code == "view_required"

    # Same guard as `set_space_permission`'s View removal check - refused
    # only when another (non-denied) permission still sits on the same
    # principal; here there is none, so this removal still goes through,
    # including for an inactive principal.
    service.session.get = AsyncMock(return_value=inactive)
    service._has_other_page_restriction = AsyncMock(return_value=False)
    await service.set_page_restriction(
        page, inactive.id, PageRestrictionPermission.view, actor, group=True, present=False
    )
    with pytest.raises(NotFoundError):
        await service.set_page_restriction(
            page, inactive.id, PageRestrictionPermission.view, actor, group=True, present=True
        )


@pytest.mark.asyncio
async def test_group_lifecycle_and_space_admin_removal_checks() -> None:
    service = svc()
    actor = user(is_superuser=True)
    owner = user()
    service.require_global = AsyncMock()
    service.session.get = AsyncMock(return_value=owner)
    service.session.scalar = AsyncMock(return_value=None)
    group = await service.create_group(GroupCreate(name="Team", owner_id=owner.id), actor)
    assert group.owner_id == owner.id

    service.session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await service.create_group(GroupCreate(name="Other", owner_id=owner.id), actor)
    service.session.get = AsyncMock(return_value=owner)
    service.session.scalar = AsyncMock(return_value=SimpleNamespace())
    with pytest.raises(ConflictError):
        await service.create_group(GroupCreate(name="Team", owner_id=owner.id), actor)
    service.session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await service.get_group(uuid.uuid4())

    service.can_manage_group = AsyncMock(return_value=True)
    service.session.get = AsyncMock(return_value=owner)
    # Not a member yet, not an owner yet, and nobody else has the new name.
    service.session.scalar = AsyncMock(side_effect=[None, None, None])
    await service.update_group(
        group, GroupUpdate(owner_id=owner.id, name="Renamed", is_active=False), actor
    )
    assert group.name == "Renamed"
    service.session.scalar = AsyncMock(return_value=SimpleNamespace())
    with pytest.raises(ConflictError):
        await service.update_group(group, GroupUpdate(name="Taken"), actor)
    service.session.scalar = AsyncMock(return_value=SimpleNamespace())
    with pytest.raises(ConflictError):
        await service.delete_group(group, actor)

    service.can_manage_group = AsyncMock(return_value=False)
    with pytest.raises(PermissionDeniedError):
        await service.update_group(group, GroupUpdate(name="Denied"), actor)
    with pytest.raises(PermissionDeniedError):
        await service.delete_group(group, actor)

    service.can_manage_group = AsyncMock(return_value=True)
    service.session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await service.update_group(group, GroupUpdate(owner_id=uuid.uuid4()), actor)

    space_id = uuid.uuid4()
    # `scalars` order: owned_spaces (SpaceOwner - empty here, so the new
    # ownership loop makes no `scalar` calls of its own), then the two
    # legacy admin-permission-source queries. `scalar` order per space_id:
    # owned_group, then other_direct/other_legacy/other_group.
    service.session.scalar = AsyncMock(side_effect=[None, None, None, None])
    service.session.scalars = AsyncMock(side_effect=[set(), {space_id}, set()])
    with pytest.raises(ConflictError):
        await service.assert_user_can_be_removed(owner)
    service.session.scalar = AsyncMock(side_effect=[None, object(), None, None])
    service.session.scalars = AsyncMock(side_effect=[set(), {space_id}, set()])
    await service.assert_user_can_be_removed(owner)

    # New: an Owner with no other active Owner covering the space is
    # blocked too, even with no admin-permission row of their own to catch
    # them in the loop above - see the method's own docstring for why that
    # gap needs a separate check.
    service.session.scalar = AsyncMock(side_effect=[None, None])
    service.session.scalars = AsyncMock(side_effect=[{space_id}])
    with pytest.raises(ConflictError):
        await service.assert_user_can_be_removed(owner)
    service.session.scalar = AsyncMock(side_effect=[None, object()])
    service.session.scalars = AsyncMock(side_effect=[{space_id}, set(), set()])
    await service.assert_user_can_be_removed(owner)

    # An Owner unconditionally satisfies `_has_space_admin`, short-circuiting
    # before either fallback query even runs.
    service.session.scalar = AsyncMock(side_effect=[object()])
    assert await service._has_space_admin(SimpleNamespace(id=space_id), excluding={})

    service.session.scalar = AsyncMock(side_effect=[None, object(), None])
    assert await service._has_space_admin(
        SimpleNamespace(id=space_id), excluding={"user_id": owner.id}
    )
    service.session.scalar = AsyncMock(side_effect=[None, None, object()])
    assert await service._has_space_admin(
        SimpleNamespace(id=space_id), excluding={"group_id": uuid.uuid4()}
    )
    service.session.scalar = AsyncMock(side_effect=[None, None, None])
    assert not await service._has_space_admin(SimpleNamespace(id=space_id), excluding={})


@pytest.mark.asyncio
async def test_page_restriction_principal_and_visibility_branches() -> None:
    service = svc()
    actor = user()
    page = SimpleNamespace(id=uuid.uuid4(), space_id=uuid.uuid4(), parent_id=None)
    space = SimpleNamespace(id=page.space_id, visibility=SpaceVisibility.open)

    service.session.scalar = AsyncMock(side_effect=[object(), None])
    assert await service._principal_has_restriction(page.id, actor, PageRestrictionPermission.view)
    service.session.scalar = AsyncMock(side_effect=[None, object()])
    assert await service._principal_has_restriction(page.id, actor, PageRestrictionPermission.edit)

    parent = SimpleNamespace(id=uuid.uuid4(), parent_id=None)
    page.parent_id = parent.id
    service.session.get = AsyncMock(side_effect=[parent, None])
    assert await service._page_chain(page) == [parent, page]

    service.session.get = AsyncMock(return_value=space)
    service.is_system_admin = AsyncMock(return_value=True)
    assert await service.can_view_page(page, actor)
    service.is_system_admin = AsyncMock(return_value=False)
    service.effective_permissions = AsyncMock(return_value=set())
    assert not await service.can_view_page(page, actor)
    service.session.get = AsyncMock(return_value=None)
    assert not await service.can_view_page(page, actor)

    service.session.get = AsyncMock(return_value=space)
    page.parent_id = None
    service.effective_permissions = AsyncMock(return_value={Permission.view, Permission.admin})
    assert await service.can_view_page(page, actor)
    service.effective_permissions = AsyncMock(return_value={Permission.view})
    service._principal_permission_denied = AsyncMock(return_value=False)
    service.session.execute = AsyncMock(return_value=SimpleNamespace(all=lambda: []))
    service._view_restricted_flags = AsyncMock(return_value={page.id: False})
    service._restriction_rows_exist = AsyncMock(return_value=False)
    service._principal_has_restriction = AsyncMock(return_value=False)
    assert not await service.can_edit_page(page, actor)
    service.effective_permissions = AsyncMock(return_value={Permission.view, Permission.add})
    service._restriction_rows_exist = AsyncMock(return_value=True)
    service._principal_has_restriction = AsyncMock(return_value=False)
    assert not await service.can_edit_page(page, actor)


@pytest.mark.asyncio
async def test_group_restriction_missing_principal() -> None:
    service = svc()
    actor = user(is_superuser=True)
    page = SimpleNamespace(id=uuid.uuid4(), space_id=uuid.uuid4())
    service.require_page_restriction_admin = AsyncMock()
    service.session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await service.set_page_restriction(
            page, uuid.uuid4(), PageRestrictionPermission.view, actor, group=True, present=True
        )
