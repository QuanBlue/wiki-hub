"""Persisted real-time collaborative editing (Yjs) shared draft state."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, LargeBinary, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class PageCollabState(TimestampMixin, Base):
    """Shared Yjs CRDT state for a page's active or unpublished live draft.

    One row per page. Holds the compacted Yjs v1 update snapshot (``yjs_state``)
    containing both ``title`` (``Y.Text``) and ``prosemirror`` (``Y.XmlFragment``).
    When an editor clicks Publish, ``has_unpublished_changes`` clears to False and
    ``contributor_ids`` resets so subsequent edits track a fresh set of co-authors.
    """

    __tablename__ = "page_collab_states"

    page_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("pages.id", ondelete="CASCADE"),
        primary_key=True,
    )
    yjs_state: Mapped[bytes] = mapped_column(LargeBinary, nullable=False, default=b"")
    seeded: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    has_unpublished_changes: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    base_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    contributor_ids: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    last_editor_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
