"""Search history: each member's searches with a snapshot of what they found

Revision ID: 20261218_0001
Revises: 20261217_0001
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261218_0001"
down_revision: str | None = "20261217_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "search_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE", name="fk_search_history_user_id_users"),
            nullable=False,
        ),
        sa.Column("query", sa.String(500), nullable=False),
        sa.Column("mode", sa.String(16), nullable=False),
        sa.Column("case_sensitive", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("whole_word", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("space_key", sa.String(32), nullable=True),
        sa.Column("signature", sa.String(64), nullable=False),
        sa.Column("result_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("has_more", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "results",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("run_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "searched_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.PrimaryKeyConstraint("id", name="pk_search_history"),
        sa.UniqueConstraint("user_id", "signature", name="uq_search_history_user_signature"),
    )
    op.create_index("ix_search_history_user_searched", "search_history", ["user_id", "searched_at"])


def downgrade() -> None:
    op.drop_index("ix_search_history_user_searched", table_name="search_history")
    op.drop_table("search_history")
