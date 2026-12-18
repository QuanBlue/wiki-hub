"""A member's own search history: what they searched for, how, and what it found then."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class SearchHistoryEntry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One search, kept once however often it is repeated (``signature``).

    ``results`` is a snapshot of what the search listed when it last ran - titles,
    spaces, snippets and highlights - so it can be read again later even after the pages
    change. Whether the person may still open a page is checked whenever it is shown.
    """

    __tablename__ = "search_history"
    __table_args__ = (
        UniqueConstraint("user_id", "signature", name="uq_search_history_user_signature"),
        Index("ix_search_history_user_searched", "user_id", "searched_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    query: Mapped[str] = mapped_column(String(500), nullable=False)
    #: ``smart``, ``exact`` or ``regex``.
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="smart")
    case_sensitive: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    whole_word: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    #: The space the search was kept to, if any.
    space_key: Mapped[str | None] = mapped_column(String(32), nullable=True)
    #: The query and its options, normalised: the same search is one entry.
    signature: Mapped[str] = mapped_column(String(64), nullable=False)
    result_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    has_more: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    results: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )
    pinned: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    run_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    searched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
