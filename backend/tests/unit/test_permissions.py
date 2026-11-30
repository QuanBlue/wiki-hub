from app.models.permission import (
    GlobalPermission,
    GroupGlobalPermission,
    Permission,
    UserGlobalPermissionOverride,
)
from app.models.restriction import (
    PageGroupRestriction,
    PageRestrictionPermission,
    PageUserRestriction,
)
from app.models.space import SpaceRole
from app.modules.permissions.service import ALL_SPACE_PERMISSIONS, ROLE_PERMISSIONS


def test_legacy_roles_map_to_additive_permissions() -> None:
    assert ROLE_PERMISSIONS[SpaceRole.viewer] == {Permission.view}
    assert ROLE_PERMISSIONS[SpaceRole.editor] == {Permission.view, Permission.add}
    assert ROLE_PERMISSIONS[SpaceRole.admin] == ALL_SPACE_PERMISSIONS


def test_space_admin_preset_contains_all_space_capabilities() -> None:
    assert {
        Permission.view,
        Permission.add,
        Permission.delete,
        Permission.delete_own,
        Permission.restrictions,
        Permission.export,
        Permission.move,
        Permission.admin,
    } <= ALL_SPACE_PERMISSIONS


def test_permission_enum_columns_accommodate_every_enum_value() -> None:
    assert GroupGlobalPermission.__table__.c.permission.type.length == 64
    assert UserGlobalPermissionOverride.__table__.c.permission.type.length == 64

    for model, enum_cls in (
        (GroupGlobalPermission, GlobalPermission),
        (UserGlobalPermissionOverride, GlobalPermission),
        (PageUserRestriction, PageRestrictionPermission),
        (PageGroupRestriction, PageRestrictionPermission),
    ):
        col_length = model.__table__.c.permission.type.length
        assert col_length is not None
        assert max(len(member.value) for member in enum_cls) <= col_length

    assert max(len(member.value) for member in Permission) <= 12
