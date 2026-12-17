"""Real-time user-to-user messaging models (direct & group conversations)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ChatConversation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A 1-1 direct thread or a multi-user group conversation."""

    __tablename__ = "chat_conversations"
    __table_args__ = (
        CheckConstraint("kind IN ('direct', 'group')", name="ck_chat_conversations_kind"),
        Index(
            "uq_chat_conversations_direct_key",
            "direct_key",
            unique=True,
            postgresql_where=text("direct_key IS NOT NULL"),
        ),
        Index("ix_chat_conversations_last_message_at", "last_message_at"),
    )

    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    #: Canonical ``"<min_uuid>:<max_uuid>"`` key for direct conversations; NULL for groups.
    direct_key: Mapped[str | None] = mapped_column(String(80), nullable=True)
    title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    theme_key: Mapped[str | None] = mapped_column(String(32), nullable=True)
    avatar_object_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    avatar_content_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    avatar_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    last_message_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey(
            "chat_messages.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_chat_conversations_last_message",
        ),
        nullable=True,
    )
    last_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatConversation {self.kind} {self.id}>"


class ChatParticipant(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Membership, role, read cursor and mute state for a user in a conversation."""

    __tablename__ = "chat_participants"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'admin', 'member')", name="ck_chat_participants_role"),
        UniqueConstraint("conversation_id", "user_id", name="uq_chat_participants_conv_user"),
        Index(
            "ix_chat_participants_user_active",
            "user_id",
            postgresql_where=text("left_at IS NULL"),
        ),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(
        String(16), nullable=False, default="member", server_default="member"
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_read_message_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="SET NULL"),
        nullable=True,
    )
    last_read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    nickname: Mapped[str | None] = mapped_column(String(64), nullable=True)
    muted_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatParticipant conv={self.conversation_id} user={self.user_id}>"


class ChatMessage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A single user or system message inside a conversation."""

    __tablename__ = "chat_messages"
    __table_args__ = (
        CheckConstraint("kind IN ('text', 'system')", name="ck_chat_messages_kind"),
        Index("ix_chat_messages_conv_created", "conversation_id", "created_at", "id"),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    sender_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    kind: Mapped[str] = mapped_column(
        String(16), nullable=False, default="text", server_default="text"
    )
    body: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    system_event: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    reply_to_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="SET NULL"),
        nullable=True,
    )
    shared_page_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("pages.id", ondelete="SET NULL"),
        nullable=True,
    )
    #: A NAS file or folder shared into this conversation (see app/models/nas.py).
    #: The grant names the conversation, so every current participant may open it.
    nas_share_grant_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("nas_share_grants.id", ondelete="SET NULL"),
        nullable=True,
    )
    link_preview: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    is_forwarded: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    forwarded_from_message_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="SET NULL"),
        nullable=True,
    )
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatMessage {self.id} conv={self.conversation_id}>"


class ChatAttachment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Image or file attachment uploaded with a chat message (stored in MinIO/S3)."""

    __tablename__ = "chat_attachments"
    __table_args__ = (
        Index("ix_chat_attachments_message_id", "message_id"),
        Index("ix_chat_attachments_conv_created", "conversation_id", "is_image", "created_at"),
    )

    message_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="CASCADE"),
        nullable=False,
    )
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(
        String(255), nullable=False, default="application/octet-stream"
    )
    object_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    is_image: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatAttachment {self.filename} msg={self.message_id}>"


class ChatReaction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A single emoji reaction from one user on a message."""

    __tablename__ = "chat_reactions"
    __table_args__ = (
        UniqueConstraint("message_id", "user_id", name="uq_chat_reactions_message_user"),
        Index("ix_chat_reactions_message_id", "message_id"),
    )

    message_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatReaction {self.emoji} msg={self.message_id}>"


class ChatPinnedMessage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A pinned message inside a conversation."""

    __tablename__ = "chat_pinned_messages"
    __table_args__ = (
        UniqueConstraint("conversation_id", "message_id", name="uq_chat_pinned_messages_conv_msg"),
        Index("ix_chat_pinned_messages_conv_created", "conversation_id", "created_at"),
    )

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    message_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="CASCADE"),
        nullable=False,
    )
    pinned_by_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatPinnedMessage conv={self.conversation_id} msg={self.message_id}>"


class ChatPoll(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A poll attached to a conversation message."""

    __tablename__ = "chat_polls"
    __table_args__ = (
        Index("ix_chat_polls_conv_id", "conversation_id"),
    )

    message_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_messages.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    question: Mapped[str] = mapped_column(String(240), nullable=False)
    allow_multiple: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    allow_add_options: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    is_closed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatPoll {self.id} msg={self.message_id}>"


class ChatPollOption(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """An individual answer choice on a chat poll."""

    __tablename__ = "chat_poll_options"
    __table_args__ = (
        Index("ix_chat_poll_options_poll_pos", "poll_id", "position"),
    )

    poll_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_polls.id", ondelete="CASCADE"),
        nullable=False,
    )
    text: Mapped[str] = mapped_column(String(160), nullable=False)
    position: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatPollOption {self.id} poll={self.poll_id}>"


class ChatPollVote(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A single vote from a user on a chat poll option."""

    __tablename__ = "chat_poll_votes"
    __table_args__ = (
        UniqueConstraint("option_id", "user_id", name="uq_chat_poll_votes_option_user"),
        Index("ix_chat_poll_votes_poll_id", "poll_id"),
        Index("ix_chat_poll_votes_option_id", "option_id"),
    )

    poll_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_polls.id", ondelete="CASCADE"),
        nullable=False,
    )
    option_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_poll_options.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<ChatPollVote poll={self.poll_id} opt={self.option_id} user={self.user_id}>"
