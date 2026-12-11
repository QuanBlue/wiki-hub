"""add page_collab_states, revision co_authors, and site_settings.collab_enabled

Revision ID: 20261211_0001
Revises: 20261210_0004
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261211_0001"
down_revision: str | None = "20261210_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "page_collab_states",
        sa.Column(
            "page_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pages.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("yjs_state", sa.LargeBinary(), nullable=False, server_default=sa.text("''")),
        sa.Column("seeded", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "has_unpublished_changes",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("base_updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "contributor_ids",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "last_editor_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.add_column(
        "page_revisions",
        sa.Column(
            "co_authors",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column(
        "site_settings",
        sa.Column("collab_enabled", sa.Boolean(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("site_settings", "collab_enabled")
    op.drop_column("page_revisions", "co_authors")
    op.drop_table("page_collab_states")
