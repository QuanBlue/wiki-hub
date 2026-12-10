"""add chat themes, participant nicknames & seen_at, link previews, forwarding, and pinned messages

Revision ID: 20261210_0003
Revises: 20261210_0002
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261210_0003"
down_revision: str | None = "20261210_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "chat_conversations",
        sa.Column("theme_key", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "chat_participants",
        sa.Column("seen_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "chat_participants",
        sa.Column("nickname", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "chat_messages",
        sa.Column("link_preview", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "chat_messages",
        sa.Column(
            "is_forwarded",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "chat_messages",
        sa.Column(
            "forwarded_from_message_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("chat_messages.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )

    op.create_table(
        "chat_pinned_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "conversation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("chat_conversations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "message_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("chat_messages.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "pinned_by_id",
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
        sa.UniqueConstraint(
            "conversation_id",
            "message_id",
            name="uq_chat_pinned_messages_conv_msg",
        ),
    )
    op.create_index(
        "ix_chat_pinned_messages_conv_created",
        "chat_pinned_messages",
        ["conversation_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_chat_pinned_messages_conv_created", table_name="chat_pinned_messages")
    op.drop_table("chat_pinned_messages")
    op.drop_column("chat_messages", "forwarded_from_message_id")
    op.drop_column("chat_messages", "is_forwarded")
    op.drop_column("chat_messages", "link_preview")
    op.drop_column("chat_participants", "nickname")
    op.drop_column("chat_participants", "seen_at")
    op.drop_column("chat_conversations", "theme_key")
