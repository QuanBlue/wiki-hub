"""NAS connections and file sharing, plus the use_nas global permission

Revision ID: 20261217_0001
Revises: 20261211_0001
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261217_0001"
down_revision: str | None = "20261211_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_CONSTRAINT = "ck_group_global_permissions_global_permission"
_OLD = (
    "create_space",
    "manage_users",
    "manage_groups",
    "manage_issues",
    "customize_profile_welcome",
    "system_admin",
)
_NEW = (
    "create_space",
    "manage_users",
    "manage_groups",
    "manage_issues",
    "customize_profile_welcome",
    "use_nas",
    "system_admin",
)


def _replace_permission_check(values: tuple[str, ...]) -> None:
    """Drop existing CHECK(s) on group_global_permissions.permission and recreate."""
    op.execute(
        """
        DO $$
        DECLARE c record;
        BEGIN
          FOR c IN
            SELECT conname FROM pg_constraint
            WHERE conrelid = 'group_global_permissions'::regclass AND contype = 'c'
          LOOP
            EXECUTE format('ALTER TABLE group_global_permissions DROP CONSTRAINT %I', c.conname);
          END LOOP;
        END $$;
        """
    )
    listed = ", ".join(f"'{value}'" for value in values)
    op.execute(
        f"ALTER TABLE group_global_permissions ADD CONSTRAINT {_CONSTRAINT} "
        f"CHECK (permission IN ({listed}))"
    )


def _uuid(name: str, *args: object, **kwargs: object) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), *args, **kwargs)  # type: ignore[arg-type]


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    _replace_permission_check(_NEW)

    op.create_table(
        "nas_settings",
        sa.Column("id", sa.Integer(), primary_key=True, server_default=sa.text("1")),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "allowed_hosts",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "public_links_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")
        ),
        sa.Column(
            "organization_links_enabled",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
        sa.Column("max_public_link_days", sa.Integer(), nullable=True),
        _uuid(
            "updated_by_id",
            sa.ForeignKey(
                "users.id", ondelete="SET NULL", name="fk_nas_settings_updated_by_id_users"
            ),
            nullable=True,
        ),
        *_timestamps(),
        sa.CheckConstraint("id = 1", name="ck_nas_settings_singleton"),
    )

    op.create_table(
        "nas_connections",
        _uuid("id", primary_key=True),
        _uuid(
            "owner_id",
            sa.ForeignKey("users.id", ondelete="CASCADE", name="fk_nas_connections_owner_id_users"),
            nullable=False,
        ),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("host", sa.String(255), nullable=False),
        sa.Column("port", sa.Integer(), nullable=False, server_default="445"),
        sa.Column("share_name", sa.String(255), nullable=False),
        sa.Column("base_path", sa.String(1024), nullable=False, server_default=""),
        sa.Column("domain", sa.String(255), nullable=False, server_default=""),
        sa.Column("username", sa.String(255), nullable=False),
        sa.Column("password_encrypted", sa.Text(), nullable=False),
        sa.Column(
            "require_encryption", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("last_checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.String(500), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("owner_id", "name", name="uq_nas_connections_owner_name"),
    )
    op.create_index("ix_nas_connections_owner_id", "nas_connections", ["owner_id"])

    op.create_table(
        "nas_shared_items",
        _uuid("id", primary_key=True),
        _uuid(
            "owner_id",
            sa.ForeignKey(
                "users.id", ondelete="CASCADE", name="fk_nas_shared_items_owner_id_users"
            ),
            nullable=False,
        ),
        _uuid(
            "connection_id",
            sa.ForeignKey(
                "nas_connections.id",
                ondelete="CASCADE",
                name="fk_nas_shared_items_connection_id_nas_connections",
            ),
            nullable=False,
        ),
        sa.Column("path", sa.String(2048), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("is_dir", sa.Boolean(), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("modified_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("connection_id", "path", name="uq_nas_shared_items_connection_path"),
    )
    op.create_index("ix_nas_shared_items_owner_id", "nas_shared_items", ["owner_id"])

    op.create_table(
        "nas_share_grants",
        _uuid("id", primary_key=True),
        _uuid(
            "item_id",
            sa.ForeignKey(
                "nas_shared_items.id",
                ondelete="CASCADE",
                name="fk_nas_share_grants_item_id_nas_shared_items",
            ),
            nullable=False,
        ),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("permission", sa.String(16), nullable=False),
        _uuid(
            "user_id",
            sa.ForeignKey("users.id", ondelete="CASCADE", name="fk_nas_share_grants_user_id_users"),
            nullable=True,
        ),
        _uuid(
            "group_id",
            sa.ForeignKey(
                "groups.id", ondelete="CASCADE", name="fk_nas_share_grants_group_id_groups"
            ),
            nullable=True,
        ),
        _uuid(
            "conversation_id",
            sa.ForeignKey(
                "chat_conversations.id",
                ondelete="CASCADE",
                name="fk_nas_share_grants_conversation_id_chat_conversations",
            ),
            nullable=True,
        ),
        sa.Column("token", sa.String(64), nullable=True),
        sa.Column("password_hash", sa.String(255), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("view_count", sa.Integer(), nullable=False, server_default="0"),
        _uuid(
            "created_by_id",
            sa.ForeignKey(
                "users.id", ondelete="SET NULL", name="fk_nas_share_grants_created_by_id_users"
            ),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ('user', 'group', 'conversation', 'organization', 'public')",
            name="ck_nas_share_grants_kind",
        ),
        sa.CheckConstraint(
            "permission IN ('view', 'download')", name="ck_nas_share_grants_permission"
        ),
        sa.CheckConstraint(
            "(kind = 'user') = (user_id IS NOT NULL)"
            " AND (kind = 'group') = (group_id IS NOT NULL)"
            " AND (kind = 'conversation') = (conversation_id IS NOT NULL)"
            " AND (kind IN ('organization', 'public')) = (token IS NOT NULL)",
            name="ck_nas_share_grants_target",
        ),
    )
    op.create_index("ix_nas_share_grants_item_id", "nas_share_grants", ["item_id"])
    op.create_index("ix_nas_share_grants_user_id", "nas_share_grants", ["user_id"])
    op.create_index("ix_nas_share_grants_group_id", "nas_share_grants", ["group_id"])
    op.create_index("ix_nas_share_grants_conversation_id", "nas_share_grants", ["conversation_id"])
    op.create_index("ix_nas_share_grants_token", "nas_share_grants", ["token"], unique=True)

    op.add_column(
        "chat_messages",
        _uuid(
            "nas_share_grant_id",
            sa.ForeignKey(
                "nas_share_grants.id",
                ondelete="SET NULL",
                name="fk_chat_messages_nas_share_grant_id_nas_share_grants",
            ),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("chat_messages", "nas_share_grant_id")
    op.drop_index("ix_nas_share_grants_token", table_name="nas_share_grants")
    op.drop_index("ix_nas_share_grants_conversation_id", table_name="nas_share_grants")
    op.drop_index("ix_nas_share_grants_group_id", table_name="nas_share_grants")
    op.drop_index("ix_nas_share_grants_user_id", table_name="nas_share_grants")
    op.drop_index("ix_nas_share_grants_item_id", table_name="nas_share_grants")
    op.drop_table("nas_share_grants")
    op.drop_index("ix_nas_shared_items_owner_id", table_name="nas_shared_items")
    op.drop_table("nas_shared_items")
    op.drop_index("ix_nas_connections_owner_id", table_name="nas_connections")
    op.drop_table("nas_connections")
    op.drop_table("nas_settings")
    op.execute("DELETE FROM group_global_permissions WHERE permission = 'use_nas'")
    op.execute("DELETE FROM user_global_permission_overrides WHERE permission = 'use_nas'")
    _replace_permission_check(_OLD)
