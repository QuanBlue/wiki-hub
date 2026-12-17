"""Files on people's own NAS devices, and who they have shared them with.

WikiHub never copies these files. A person registers an SMB connection to their
NAS (``NasConnection``), browses it through WikiHub, and shares a file or a
folder (``NasSharedItem``) with people, groups, chat conversations, everyone
signed in, or anyone holding a public link (``NasShareGrant``). Every read is
streamed live from the NAS with the *owner's* stored credentials, after
WikiHub has checked that the reader holds an active grant.

None of these tables are part of a WikiHub backup: they hold encrypted NAS
passwords, and a restored grant would point at a connection whose password
cannot be decrypted with another instance's key anyway.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum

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
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class NasGrantKind(StrEnum):
    """Who a grant lets in - modelled on the familiar "share with" choices."""

    #: One WikiHub account.
    user = "user"
    #: Every active member of a WikiHub group, resolved at read time.
    group = "group"
    #: Every current participant of a chat conversation, resolved at read time.
    conversation = "conversation"
    #: Anyone signed in to WikiHub who has the link.
    organization = "organization"
    #: Anyone with the link, signed in or not; may carry a password.
    public = "public"


class NasGrantPermission(StrEnum):
    #: Preview in the browser only; no download button and no attachment response.
    view = "view"
    #: Preview and download.
    download = "download"


GRANT_KINDS = tuple(kind.value for kind in NasGrantKind)
GRANT_PERMISSIONS = tuple(permission.value for permission in NasGrantPermission)


class NasSettings(TimestampMixin, Base):
    """The administrator's switches for the feature. Exactly one row (``id = 1``)."""

    __tablename__ = "nas_settings"
    __table_args__ = (CheckConstraint("id = 1", name="ck_nas_settings_singleton"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1, server_default=text("1"))
    enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    #: Hostnames (``nas.lan``, ``*.corp.lan``), IP addresses and CIDR ranges a
    #: connection may point at. Empty means nothing is reachable: WikiHub's
    #: server must never be usable to probe arbitrary hosts on its network.
    allowed_hosts: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    public_links_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    organization_links_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    #: Longest a public link may live, in days. ``None`` lets a link never expire.
    max_public_link_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_by_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class NasConnection(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One person's saved SMB connection to a share on their NAS."""

    __tablename__ = "nas_connections"
    __table_args__ = (
        UniqueConstraint("owner_id", "name", name="uq_nas_connections_owner_name"),
        Index("ix_nas_connections_owner_id", "owner_id"),
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    host: Mapped[str] = mapped_column(String(255), nullable=False)
    port: Mapped[int] = mapped_column(Integer, nullable=False, default=445, server_default="445")
    share_name: Mapped[str] = mapped_column(String(255), nullable=False)
    #: Folder inside the share used as the root; ``""`` is the share itself.
    base_path: Mapped[str] = mapped_column(
        String(1024), nullable=False, default="", server_default=""
    )
    domain: Mapped[str] = mapped_column(String(255), nullable=False, default="", server_default="")
    username: Mapped[str] = mapped_column(String(255), nullable=False)
    #: Fernet token, see ``app/modules/nas/crypto.py``. Never returned by the API.
    password_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    #: Ask the NAS to encrypt traffic (SMB 3). Off by default because many
    #: consumer NAS units only speak SMB 2.
    require_encryption: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str | None] = mapped_column(String(500), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<NasConnection {self.name} {self.host}/{self.share_name}>"


class NasSharedItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A file or folder on someone's NAS that has (or had) at least one grant."""

    __tablename__ = "nas_shared_items"
    __table_args__ = (
        UniqueConstraint("connection_id", "path", name="uq_nas_shared_items_connection_path"),
        Index("ix_nas_shared_items_owner_id", "owner_id"),
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    connection_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("nas_connections.id", ondelete="CASCADE"), nullable=False
    )
    #: Normalised, ``/``-separated, relative to the connection's base path.
    path: Mapped[str] = mapped_column(String(2048), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    is_dir: Mapped[bool] = mapped_column(Boolean, nullable=False)
    #: Size and modification time when it was first shared - lets a reader see
    #: that a live file has changed since.
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    modified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class NasShareGrant(UUIDPrimaryKeyMixin, Base):
    """One way into a shared item: a person, group, conversation or link."""

    __tablename__ = "nas_share_grants"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('user', 'group', 'conversation', 'organization', 'public')",
            name="ck_nas_share_grants_kind",
        ),
        CheckConstraint(
            "permission IN ('view', 'download')", name="ck_nas_share_grants_permission"
        ),
        CheckConstraint(
            "(kind = 'user') = (user_id IS NOT NULL)"
            " AND (kind = 'group') = (group_id IS NOT NULL)"
            " AND (kind = 'conversation') = (conversation_id IS NOT NULL)"
            " AND (kind IN ('organization', 'public')) = (token IS NOT NULL)",
            name="ck_nas_share_grants_target",
        ),
        Index("ix_nas_share_grants_item_id", "item_id"),
        Index("ix_nas_share_grants_user_id", "user_id"),
        Index("ix_nas_share_grants_group_id", "group_id"),
        Index("ix_nas_share_grants_conversation_id", "conversation_id"),
        Index("ix_nas_share_grants_token", "token", unique=True),
    )

    item_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("nas_shared_items.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    permission: Mapped[str] = mapped_column(String(16), nullable=False)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    group_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("groups.id", ondelete="CASCADE"), nullable=True
    )
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=True,
    )
    #: Link grants only: the unguessable part of the URL.
    token: Mapped[str | None] = mapped_column(String(64), nullable=True)
    #: Public links only, argon2 like a login password.
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), nullable=False
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
