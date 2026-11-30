"""widen group_global_permissions and user_global_permission_overrides permission columns

Revision ID: 20261130_0001
Revises: 20261127_0001
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261130_0001"
down_revision: str | None = "20261127_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Migrations 0018 and 20260914 created these columns from a non-native
    # Enum without an explicit length, which SQLAlchemy compiled to VARCHAR(13)
    # (matching len("manage_groups")/len("manage_users")). Longer permissions
    # such as "customize_profile_welcome" (25 chars) fail to insert until widened.
    op.alter_column(
        "group_global_permissions",
        "permission",
        existing_type=sa.String(length=13),
        type_=sa.String(length=64),
        existing_nullable=False,
    )
    op.alter_column(
        "user_global_permission_overrides",
        "permission",
        existing_type=sa.String(length=13),
        type_=sa.String(length=64),
        existing_nullable=False,
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM group_global_permissions WHERE char_length(permission) > 13"
    )
    op.execute(
        "DELETE FROM user_global_permission_overrides WHERE char_length(permission) > 13"
    )
    op.alter_column(
        "user_global_permission_overrides",
        "permission",
        existing_type=sa.String(length=64),
        type_=sa.String(length=13),
        existing_nullable=False,
    )
    op.alter_column(
        "group_global_permissions",
        "permission",
        existing_type=sa.String(length=64),
        type_=sa.String(length=13),
        existing_nullable=False,
    )
