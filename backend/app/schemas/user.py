"""User and authentication schemas.

SQLAlchemy models are never returned from the API; these are the only shapes the
outside world sees. ``password_hash`` deliberately has no representation here.
"""

from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime
from datetime import date as date_type
from typing import Literal

from pydantic import (
    AnyHttpUrl,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from app.models.permission import GlobalPermission
from app.schemas.page import PageRecentItem

WelcomeEffectPreset = Literal[
    "",
    "phoenix",
    "hacker",
    "admin",
    "aurora",
    "sakura",
    "fireworks",
    "ocean",
    "neon",
    "vice",
    "storm",
    "cosmos",
    "snow",
    "lantern",
    "arcade",
    "koi",
    "blockcraft",
    "platformer",
    "racing",
    "tet",
    "halloween",
    "christmas",
    "midautumn",
    "pirate",
    "ninja",
    "rocket",
    "jungle",
    "cyberpunk",
    "steampunk",
    "candy",
    "kawaii",
]


def _clear_expired_status(model: UserRead | PublicUserRead) -> None:
    """Blank out personal status fields once their expiry instant has passed."""
    if model.status_expires_at is None:
        return
    expires = model.status_expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires <= datetime.now(UTC):
        model.status_emoji = ""
        model.status_text = ""
        model.status_expires_at = None


class GlobalPermissionOverride(BaseModel):
    """One user-level grant/deny that beats whatever this user's groups say.

    See `UserGlobalPermissionOverride` for the semantics `enabled` carries."""

    model_config = ConfigDict(from_attributes=True)

    permission: GlobalPermission
    enabled: bool


class UserGroupMembership(BaseModel):
    """One group this user belongs to, with the id a "leave this group"
    action needs - `UserRead.groups` only ever carried names, enough for a
    read-only badge but not enough to act on."""

    id: uuid.UUID
    name: str


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    #: Plain ``str`` on the way out, ``EmailStr`` on the way in. The bootstrap
    #: administrator legitimately uses an internal address such as
    #: ``admin@wikihub.local``, whose special-use TLD public e-mail validation
    #: rejects - and re-validating a value the database already holds would only
    #: make the account unreadable.
    email: str
    full_name: str
    avatar_url: str | None
    avatar_content_type: str | None = None
    avatar_updated_at: datetime | None = None
    cover_url: str | None = None
    cover_content_type: str | None = None
    cover_updated_at: datetime | None = None
    #: Whether the uncropped picture is kept (owner can reopen it to
    #: reposition) and the crop last applied.
    avatar_has_original: bool = False
    avatar_crop: dict[str, float] | None = None
    cover_has_original: bool = False
    cover_crop: dict[str, float] | None = None
    bio: str
    pronouns: str
    profile_url: str
    social_links: list[str] = Field(default_factory=list)
    company: str
    status_emoji: str = ""
    status_text: str = ""
    status_expires_at: datetime | None = None
    welcome_effect: WelcomeEffectPreset = ""
    welcome_message: str = ""
    is_active: bool
    is_superuser: bool

    @model_validator(mode="after")
    def _expire_personal_status(self) -> UserRead:
        _clear_expired_status(self)
        return self

    @field_validator("avatar_url", mode="before")
    @classmethod
    def _normalize_avatar_url(cls, v: str | None) -> str | None:
        if not v:
            return None
        idx = str(v).find("/api/v1/users/")
        if idx != -1:
            return str(v)[idx:]
        return str(v)
    #: Whether this account currently holds `system_admin` from *any* source -
    #: `is_superuser` directly, a group's global permission, or a personal
    #: override (see `PermissionService.is_system_admin`) - not just
    #: `is_superuser` on its own. A plain `Role: Member` account can still
    #: have this be `True` when a group they belong to grants
    #: `system_admin`; the People directory and the Edit User dialog's
    #: Global Access tab both read this so an account's *actual* access is
    #: never hidden behind a Role column that only ever reflects one of the
    #: three paths that can grant it. Populated by both `list_users` and
    #: `_read_user`. `AdminAccountRead` (the Administrators tab) already
    #: names the source precisely via `admin_source`/`granted_via_group` -
    #: this field is the cheap yes/no version for everywhere else.
    is_effective_admin: bool = False
    is_protected: bool
    totp_enabled: bool = False
    receive_admin_emails: bool = True
    last_login_at: datetime | None
    privacy_accepted_at: datetime | None = None
    #: Latest request seen on any live, non-impersonated session. Only filled
    #: in by `list_users`, which is what the People directory's Online column
    #: reads.
    last_active_at: datetime | None = None
    #: Whether `last_active_at` is recent enough to count as signed in right now.
    is_online: bool = False
    created_at: datetime
    groups: list[str] = Field(default_factory=list)
    #: Only populated by a single-user read (`_read_user`) - same reasoning
    #: as `global_permission_overrides` below. `groups` above stays name-only
    #: and is what `list_users` still fills in for the directory table's own
    #: badges; this is for the Edit User dialog's "leave this group" action,
    #: which needs an id to act on, not just a label.
    group_memberships: list[UserGroupMembership] = Field(default_factory=list)
    global_permissions: list[GlobalPermission] = Field(default_factory=list)
    #: This user's own overrides, each beating whatever their groups grant for
    #: that one permission - `global_permissions` above already reflects
    #: their effect and is what every authorization check actually reads;
    #: this is only so the admin UI can show *why* (inherited vs overridden)
    #: and let an administrator change just the override.
    #:
    #: Only populated by a single-user read (`_read_user`), never by
    #: `list_users` - the Edit User dialog used to seed its Global Access
    #: tab from the People directory's own row data, which always left this
    #: empty, so every save looked like it silently reverted on reopen. It
    #: now fetches a fresh `GET /users/{id}` when it opens specifically to
    #: get this filled in.
    global_permission_overrides: list[GlobalPermissionOverride] = Field(default_factory=list)
    #: What this user's groups grant on their own, before any override above
    #: is applied - `global_permissions` cannot be un-mixed back into this
    #: once an override has folded into it, so the Edit User dialog reads
    #: this separately to show, live as each override dropdown is changed,
    #: what "Inherit from groups" would actually fall back to (rather than
    #: only being able to show that after a save and a re-open). Only
    #: populated by a single-user read, same as `global_permission_overrides`.
    global_permissions_from_groups: list[GlobalPermission] = Field(default_factory=list)


class PublicUserRead(BaseModel):
    """The collaboration-safe portion of a member profile."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    full_name: str
    avatar_url: str | None
    avatar_content_type: str | None = None
    avatar_crop: dict[str, float] | None = None
    avatar_updated_at: datetime | None = None
    cover_url: str | None = None
    cover_content_type: str | None = None
    cover_crop: dict[str, float] | None = None
    cover_updated_at: datetime | None = None
    bio: str
    pronouns: str
    profile_url: str
    social_links: list[str] = Field(default_factory=list)
    company: str
    status_emoji: str = ""
    status_text: str = ""
    status_expires_at: datetime | None = None
    welcome_effect: WelcomeEffectPreset = ""
    welcome_message: str = ""
    email: str
    created_at: datetime
    last_active_at: datetime | None = None
    #: Whether this member can administer the workspace. This is safe profile
    #: metadata and avoids presenting administrators as ordinary members.
    is_workspace_admin: bool = False

    @model_validator(mode="after")
    def _expire_personal_status(self) -> PublicUserRead:
        _clear_expired_status(self)
        return self


class UserActivityPage(BaseModel):
    """Cursor-paginated page updates shown on a member profile."""

    items: list[PageRecentItem]
    next_cursor: str | None = None


class UserProfileStats(BaseModel):
    pages_updated: int = 0
    pages_created: int = 0
    spaces_contributed: int = 0


class ContributionDay(BaseModel):
    date: date_type
    count: int


class ContributionHour(BaseModel):
    hour: datetime
    count: int


class UserContributions(BaseModel):
    """Page edits per day for one calendar year, plus the years worth browsing."""

    year: int
    start: date_type
    end: date_type
    total: int = 0
    years: list[int] = []
    days: list[ContributionDay] = []
    hours: list[ContributionHour] = []


class UserDraftItem(BaseModel):
    id: uuid.UUID
    page_id: uuid.UUID
    title: str
    slug: str
    space_key: str
    space_name: str
    content: str
    updated_at: datetime


class UserPinnedPageItem(BaseModel):
    id: uuid.UUID
    title: str
    slug: str
    space_key: str
    space_name: str
    pinned_at: datetime


class UserPageLabelItem(BaseModel):
    id: uuid.UUID
    name: str
    page_id: uuid.UUID
    title: str
    slug: str
    space_key: str
    space_name: str


class UserTagRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str


class UserTagCreate(BaseModel):
    name: str = Field(min_length=1, max_length=64)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return value.strip()


class AdminAccountRead(UserRead):
    """One row of the Administrators tab: a `UserRead` plus *why* this account
    currently holds `system_admin` - `is_superuser` trumps everything else,
    so it is checked first even for an account that also has a group or an
    override in play."""

    admin_source: Literal["superuser", "override", "group"]
    #: Username of whoever last granted `superuser`/`override` access, read
    #: off the audit trail - `None` when that predates the audit trail (the
    #: bootstrap admin, a seed script, an import) or simply was never
    #: recorded. Always `None` for a `group` source: group membership and a
    #: group's own permission grants are not audited per member.
    granted_by: str | None = None
    #: Name(s) of the group(s) currently granting `system_admin`, only set
    #: for a `group` source - there is no individual actor to name there.
    granted_via_group: str | None = None


class MeRead(UserRead):
    """``/auth/me`` - the session, not just the account.

    ``impersonator`` is what lets the UI show "you are viewing as X" and offer
    the way back. It is derived from the signed token, so a client cannot make
    the banner disappear by editing state it holds.
    """

    impersonator: UserRead | None = None


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9._-]+$")
    email: EmailStr
    full_name: str = Field(default="", max_length=255)
    password: str = Field(min_length=8, max_length=128)
    is_superuser: bool = False
    receive_admin_emails: bool = False


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    full_name: str | None = Field(default=None, max_length=255)
    is_active: bool | None = None
    is_superuser: bool | None = None
    receive_admin_emails: bool | None = None
    welcome_effect: WelcomeEffectPreset | None = None
    welcome_message: str | None = Field(default=None, max_length=140)
    #: Keyed by permission; `True`/`False` sets that permission's override,
    #: `None` clears it back to "inherit from groups". Only the permissions
    #: present are touched - omit a key to leave its current override alone.
    global_permission_overrides: dict[GlobalPermission, bool | None] | None = None


class SelfProfileUpdate(BaseModel):
    """Fields an account owner may change without admin privileges."""

    # The seeded administrator may use an internal address such as
    # admin@wikihub.local. EmailStr rejects special-use TLDs, so self-service
    # profile updates use a conservative syntax check for this field.
    email: str | None = Field(default=None, max_length=320)
    full_name: str | None = Field(default=None, max_length=255)
    avatar_url: AnyHttpUrl | None = Field(default=None, max_length=2048)
    bio: str | None = Field(default=None, max_length=500)
    pronouns: str | None = Field(default=None, max_length=64)
    profile_url: AnyHttpUrl | None = Field(default=None, max_length=2048)
    social_links: list[AnyHttpUrl] | None = Field(default=None, max_length=2)
    company: str | None = Field(default=None, max_length=255)
    status_emoji: str | None = Field(default=None, max_length=32)
    status_text: str | None = Field(default=None, max_length=140)
    status_expires_at: datetime | None = None
    clear_status: bool = False
    welcome_effect: WelcomeEffectPreset | None = None
    welcome_message: str | None = Field(default=None, max_length=140)
    receive_admin_emails: bool | None = None

    @field_validator("email")
    @classmethod
    def validate_profile_email(cls, value: str | None) -> str | None:
        if value is None:
            return value
        normalized = value.strip()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
            raise ValueError("Enter a valid email address.")
        return normalized


def validate_password_strength(value: str) -> str:
    if not (re.search(r"[a-z]", value) and re.search(r"[A-Z]", value)):
        raise ValueError("Include an uppercase and lowercase letter.")
    if not re.search(r"[0-9]|[^A-Za-z0-9]", value):
        raise ValueError("Include a number or special character.")
    return value


class PasswordChange(BaseModel):
    """Self-service change: proving the current password is what authorises it."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_new_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)


class PasswordReset(BaseModel):
    """Administrative reset: authorised by the caller's superuser role instead.

    Deliberately has no ``current_password`` - the whole point is recovering an
    account whose password nobody knows. Also deliberately skips the strength
    check that ``PasswordChange`` enforces: an admin setting a password on
    someone else's behalf (e.g. a temporary handoff value) is trusted to pick
    whatever they need, since that account's owner will change it themselves.
    """

    new_password: str = Field(min_length=8, max_length=128)


class ImpersonateRequest(BaseModel):
    user_id: uuid.UUID


class LoginRequest(BaseModel):
    #: Username or e-mail address - the form accepts either.
    username: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=128)
    #: Set by the consent dialog once the user has read and accepted the
    #: personal-data policy. Required for any account that has not accepted yet.
    accept_privacy: bool = False


class LoginResponse(BaseModel):
    """The access token is also set as an httpOnly cookie.

    It is echoed in the body so non-browser clients (CLI, tests, integrations)
    can use the bearer header without parsing Set-Cookie.

    When two-factor authentication is required (either verification or initial
    enforced setup), ``requires_2fa`` is True, ``challenge_token`` is set, and
    no access token is issued until the second factor completes.
    """

    access_token: str | None = None
    token_type: str = "bearer"  # noqa: S105 - a scheme name, not a credential
    expires_at: datetime | None = None
    user: UserRead | None = None
    requires_2fa: bool = False
    requires_2fa_setup: bool = False
    challenge_token: str | None = None
    email_otp_available: bool = False
    masked_email: str | None = None


class TwoFactorStatusRead(BaseModel):
    enabled: bool
    enabled_at: datetime | None = None
    recovery_codes_remaining: int = 0
    enforced: bool = False
    email_otp_available: bool = False
    has_deliverable_email: bool = False
    masked_email: str | None = None


class TwoFactorSetupRequest(BaseModel):
    challenge_token: str | None = None


class TwoFactorSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str


class TwoFactorConfirmRequest(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    challenge_token: str | None = None


class TwoFactorConfirmResponse(BaseModel):
    enabled: bool = True
    recovery_codes: list[str]
    access_token: str | None = None
    token_type: str = "bearer"  # noqa: S105 - a scheme name, not a credential
    expires_at: datetime | None = None
    user: UserRead | None = None


TwoFactorVerifyMethod = Literal["totp", "email", "recovery"]


class TwoFactorVerifyRequest(BaseModel):
    challenge_token: str = Field(min_length=1)
    code: str = Field(min_length=1, max_length=32)
    method: TwoFactorVerifyMethod | None = None


class TwoFactorEmailOtpSendRequest(BaseModel):
    challenge_token: str = Field(min_length=1)


class TwoFactorEmailOtpSendResponse(BaseModel):
    sent: bool = True
    masked_email: str
    expires_in_seconds: int
    resend_after_seconds: int


class TwoFactorDisableRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)
    code: str = Field(min_length=1, max_length=32)


class TwoFactorRegenerateCodesRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)
    code: str = Field(min_length=1, max_length=32)


class TwoFactorRecoveryCodesResponse(BaseModel):
    recovery_codes: list[str]


class SessionRead(BaseModel):
    id: uuid.UUID
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    ip_address: str | None
    user_agent: str | None
    is_current: bool
    is_admin_session: bool
