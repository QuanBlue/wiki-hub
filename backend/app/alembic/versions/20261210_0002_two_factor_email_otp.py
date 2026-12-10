"""add email otp fallback columns to users

Revision ID: 20261210_0002
Revises: 20261210_0001
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261210_0002"
down_revision: str | None = "20261210_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("totp_email_otp_hash", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("totp_email_otp_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("totp_email_otp_sent_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "totp_email_otp_attempts",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "totp_email_otp_attempts")
    op.drop_column("users", "totp_email_otp_sent_at")
    op.drop_column("users", "totp_email_otp_expires_at")
    op.drop_column("users", "totp_email_otp_hash")
