"""User accounts.

Local (username + password) authentication is the first provider. The model
deliberately keeps identity-provider fields separate from the password hash so
an OIDC/Keycloak user can exist with no local credential at all.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    # Uniqueness is declared here, on the table, rather than per column: it must
    # be case-insensitive ("Admin" and "admin" are one account, otherwise login
    # is ambiguous), which a plain column constraint cannot express. Declaring
    # it in the model - not only in a migration - is what keeps Alembic
    # autogenerate from proposing to drop these on the next schema change.
    __table_args__ = (
        Index("uq_users_username_lower", text("lower(username)"), unique=True),
        Index("uq_users_email_lower", text("lower(email)"), unique=True),
        # Partial unique index: at most one protected bootstrap administrator
        # may exist, enforced by the database rather than by convention.
        Index(
            "uq_users_single_protected",
            "is_protected",
            unique=True,
            postgresql_where=text("is_protected"),
        ),
    )

    username: Mapped[str] = mapped_column(String(64), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    # server_default mirrors the migration so a row inserted outside the ORM
    # still gets a value, and so autogenerate does not propose dropping it.
    full_name: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=""
    )
    #: Optional remote image chosen by the account owner. Avatar binary uploads
    #: will use object storage once the attachments domain lands.
    avatar_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    avatar_object_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    avatar_content_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    avatar_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cover_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    cover_object_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    cover_content_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    cover_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: The uncropped upload behind the avatar/cover and where its crop sat
    #: (``{"zoom", "x", "y"}``, offsets as a fraction of the crop frame), so
    #: "Reposition" can reopen the picture instead of asking for it again.
    #: Only the owner can read the original. NULL for images saved before this
    #: existed or restored from a backup; the cropped image is used then.
    avatar_original_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    avatar_original_content_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    avatar_crop: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    cover_original_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    cover_original_content_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    cover_crop: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    pronouns: Mapped[str] = mapped_column(String(64), nullable=False, default="", server_default="")
    profile_url: Mapped[str] = mapped_column(
        String(2048), nullable=False, default="", server_default=""
    )
    social_links: Mapped[list[str]] = mapped_column(
        JSON, nullable=False, default=list, server_default="[]"
    )
    company: Mapped[str] = mapped_column(String(255), nullable=False, default="", server_default="")
    status_emoji: Mapped[str] = mapped_column(
        String(32), nullable=False, default="", server_default=""
    )
    status_text: Mapped[str] = mapped_column(
        String(140), nullable=False, default="", server_default=""
    )
    status_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    welcome_effect: Mapped[str] = mapped_column(
        String(32), nullable=False, default="", server_default=""
    )
    welcome_message: Mapped[str] = mapped_column(
        String(140), nullable=False, default="", server_default=""
    )

    #: Argon2id hash. NULL for users that authenticate only through an external
    #: identity provider - those accounts must never fall back to a password.
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    is_superuser: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    receive_admin_emails: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    #: Marks the built-in bootstrap administrator. A protected account cannot be
    #: renamed, deactivated, deleted, or have its password changed through the
    #: API - it is the guaranteed way back into the instance. Enforced in
    #: :mod:`app.modules.auth.service` and by a partial unique index that keeps
    #: at most one protected account in the table.
    is_protected: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )

    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    #: When the user accepted the personal-data policy at sign-in. ``None`` means
    #: they have not yet, so the next sign-in is refused until they do.
    privacy_accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    #: Two-factor authentication (RFC 6238 TOTP) state.
    totp_secret_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    totp_pending_secret_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    totp_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    totp_enabled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    totp_recovery_codes: Mapped[list[str]] = mapped_column(
        JSON, nullable=False, default=list, server_default="[]"
    )
    totp_email_otp_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    totp_email_otp_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    totp_email_otp_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    totp_email_otp_attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )

    @property
    def avatar_has_original(self) -> bool:
        return bool(self.avatar_original_key)

    @property
    def cover_has_original(self) -> bool:
        return bool(self.cover_original_key)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<User {self.username}>"
