"""Runtime-editable instance settings.

A single row (``id = 1``), enforced by a CHECK constraint.

**NULL means "inherit from the environment".** That is the load-bearing
decision: if the row instead stored a snapshot of the env value, then changing
``WIKIHUB_SITE_NAME`` in the environment would silently do nothing forever.
NULL keeps "reset to the environment default" a reachable state.

Typed columns rather than a key/value table: key/value needs a value-type
discriminator, a cast on every read and a per-key validation registry - more
machinery than a handful of typed columns, with worse types. The cost is a
migration per new setting, which ``alembic check`` then keeps honest.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

#: The only valid primary key. Exposed so services and tests agree on it.
SINGLETON_ID = 1

#: How long a deleted page stays in its space's Trash when no administrator has chosen.
DEFAULT_TRASH_RETENTION_DAYS = 30


class SiteSettings(TimestampMixin, Base):
    __tablename__ = "site_settings"
    __table_args__ = (CheckConstraint("id = 1", name="singleton"),)

    id: Mapped[int] = mapped_column(
        SmallInteger, primary_key=True, autoincrement=False, default=SINGLETON_ID
    )

    # Every override is nullable: NULL = fall back to the env-backed default.
    site_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    theme_color: Mapped[str | None] = mapped_column(String(50), nullable=True)
    default_font: Mapped[str | None] = mapped_column(String(50), nullable=True)
    logo_icon: Mapped[str | None] = mapped_column(String(50), nullable=True)
    custom_logo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    max_upload_size_mb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_backup_import_size_mb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    allowed_attachment_types: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    session_ttl_hours: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: Whether public/external read-only share links are enabled system-wide. NULL = on.
    public_shares_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: Whether real-time user-to-user messaging is enabled system-wide. NULL = on.
    chat_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: Whether real-time collaborative page editing is enabled system-wide. NULL = on.
    collab_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: Days a deleted page can be restored from its space's Trash. NULL = the default above.
    trash_retention_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: Per-role visibility for the application navigation. NULL keeps the
    #: conservative built-in policy (knowledge navigation for everyone,
    #: administration for administrators only).
    sidebar_permissions: Mapped[dict[str, list[str]] | None] = mapped_column(JSONB, nullable=True)
    #: Top-of-page system announcement banner (rich HTML content, level, schedule,
    #: dismissibility). NULL = no announcement configured.
    announcement: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    #: Global seasonal / holiday theme effects, calendar events, and admin reminder
    #: configuration. NULL = built-in defaults (auto mode with 15 default holidays).
    seasonal_theme: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    #: Copy for the left panel of the sign-in page, per language (see
    #: ``schemas.site_settings.LoginPanel``). NULL = the built-in text.
    login_panel: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    #: Illustration uploaded for that panel. Kept out of ``login_panel`` so the
    #: object key can only ever be set by the upload endpoint.
    login_image_object_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    login_image_content_type: Mapped[str | None] = mapped_column(Text, nullable=True)
    login_image_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: How many AI calls one person may make an hour (questions, chat, writing help...), and
    #: how many a document translation may. NULL = the value from the environment
    #: (``WIKIHUB_AI_RATE_LIMIT`` / ``WIKIHUB_AI_TRANSLATE_RATE_LIMIT``). See ``ai.limits``.
    ai_requests_per_hour: Mapped[int | None] = mapped_column(Integer, nullable=True)
    ai_translate_requests_per_hour: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: Whether questions the wiki could not answer are kept for Administration > AI assistant >
    #: Unanswered questions. NULL = on. See ``ai.question_gaps``.
    record_unanswered_questions: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: Two-factor authentication enforcement policy: 'off' | 'admins' | 'all'.
    require_2fa_mode: Mapped[str] = mapped_column(
        String(16), nullable=False, default="off", server_default="off"
    )

    updated_by_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<SiteSettings id={self.id}>"
