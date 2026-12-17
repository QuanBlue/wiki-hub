"""Request and response bodies for NAS connections and NAS file sharing."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

GrantKind = Literal["user", "group", "conversation", "organization", "public"]
PersonKind = Literal["user", "group", "conversation"]
LinkKind = Literal["organization", "public"]
GrantPermission = Literal["view", "download"]

MAX_RECIPIENTS = 50


# --- administrator settings -------------------------------------------------


class NasSettingsRead(BaseModel):
    enabled: bool
    allowed_hosts: list[str]
    public_links_enabled: bool
    organization_links_enabled: bool
    max_public_link_days: int | None


class NasSettingsUpdate(BaseModel):
    enabled: bool | None = None
    allowed_hosts: list[str] | None = Field(default=None, max_length=100)
    public_links_enabled: bool | None = None
    organization_links_enabled: bool | None = None
    max_public_link_days: int | None = Field(default=None, ge=1, le=365)
    clear_max_public_link_days: bool = False


class NasStatusRead(BaseModel):
    """What the signed-in person may do - drives whether NAS UI is shown at all."""

    enabled: bool
    can_use: bool
    public_links_enabled: bool
    organization_links_enabled: bool
    max_public_link_days: int | None
    has_allowed_hosts: bool


# --- connections --------------------------------------------------------------


class NasConnectionBase(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    host: str = Field(min_length=1, max_length=255)
    port: int = Field(default=445, ge=1, le=65535)
    share_name: str = Field(min_length=1, max_length=255)
    base_path: str = Field(default="", max_length=1024)
    domain: str = Field(default="", max_length=255)
    username: str = Field(min_length=1, max_length=255)
    require_encryption: bool = False


class NasConnectionCreate(NasConnectionBase):
    password: str = Field(min_length=1, max_length=1024)


class NasConnectionUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    host: str | None = Field(default=None, min_length=1, max_length=255)
    port: int | None = Field(default=None, ge=1, le=65535)
    share_name: str | None = Field(default=None, min_length=1, max_length=255)
    base_path: str | None = Field(default=None, max_length=1024)
    domain: str | None = Field(default=None, max_length=255)
    username: str | None = Field(default=None, min_length=1, max_length=255)
    #: Left out (or blank) keeps the saved password.
    password: str | None = Field(default=None, max_length=1024)
    require_encryption: bool | None = None
    is_active: bool | None = None


class NasConnectionRead(BaseModel):
    id: uuid.UUID
    name: str
    host: str
    port: int
    share_name: str
    base_path: str
    domain: str
    username: str
    require_encryption: bool
    is_active: bool
    last_checked_at: datetime | None
    last_error: str | None
    shared_item_count: int = 0
    created_at: datetime
    updated_at: datetime


class NasCheckResult(BaseModel):
    ok: bool
    code: str | None = None
    message: str | None = None


# --- browsing -----------------------------------------------------------------


class NasEntryRead(BaseModel):
    name: str
    #: Relative to the root being browsed (the connection, or the shared folder).
    path: str
    is_dir: bool
    size: int
    modified_at: datetime | None
    content_type: str | None = None
    #: Owner view only: this exact path already has active grants.
    shared_item_id: uuid.UUID | None = None


class NasListingRead(BaseModel):
    path: str
    entries: list[NasEntryRead]
    truncated: bool


# --- sharing --------------------------------------------------------------------


class NasItemRef(BaseModel):
    connection_id: uuid.UUID
    path: str = Field(min_length=1, max_length=2048)


class NasRecipient(BaseModel):
    kind: PersonKind
    id: uuid.UUID


class NasShareCreate(NasItemRef):
    """Share with specific people, groups and conversations in one go."""

    recipients: list[NasRecipient] = Field(min_length=1, max_length=MAX_RECIPIENTS)
    permission: GrantPermission = "download"
    expires_in_days: int | None = Field(default=None, ge=1, le=365)
    message: str | None = Field(default=None, max_length=2000)


class NasLinkCreate(NasItemRef):
    kind: LinkKind
    permission: GrantPermission = "view"
    expires_in_days: int | None = Field(default=None, ge=1, le=365)
    password: str | None = Field(default=None, max_length=128)


class NasGrantUpdate(BaseModel):
    permission: GrantPermission | None = None
    expires_in_days: int | None = Field(default=None, ge=1, le=365)
    clear_expiration: bool = False
    password: str | None = Field(default=None, max_length=128)
    clear_password: bool = False


class NasPrincipalRead(BaseModel):
    id: uuid.UUID
    name: str
    #: ``@username`` for people, member count for groups, nothing for chats.
    detail: str = ""
    avatar_url: str | None = None


class NasGrantRead(BaseModel):
    id: uuid.UUID
    kind: GrantKind
    permission: GrantPermission
    principal: NasPrincipalRead | None = None
    #: Link grants: the path the frontend turns into a full URL.
    link_path: str | None = None
    has_password: bool = False
    expires_at: datetime | None
    is_expired: bool
    view_count: int
    created_at: datetime


class NasOwnerRead(BaseModel):
    id: uuid.UUID
    username: str
    full_name: str
    avatar_url: str | None = None


class NasItemRead(BaseModel):
    id: uuid.UUID
    name: str
    path: str
    is_dir: bool
    size_bytes: int
    modified_at: datetime | None
    content_type: str | None = None
    owner: NasOwnerRead
    connection_name: str | None = None
    created_at: datetime


class NasItemAccessRead(NasItemRead):
    """The owner's "Manage access" view of one shared item."""

    connection_id: uuid.UUID
    grants: list[NasGrantRead]


class NasSharedWithMeRead(NasItemRead):
    permission: GrantPermission
    shared_at: datetime
    #: How it reached this person: their own account, a group, a conversation.
    via: list[str]
    expires_at: datetime | None = None


class NasShareResult(BaseModel):
    item: NasItemAccessRead
    #: Recipients skipped: unknown, inactive, not a member of that conversation…
    skipped: list[str] = Field(default_factory=list)


class NasViewRead(BaseModel):
    """What a recipient (or the owner) sees when opening a shared item."""

    item: NasItemRead
    permission: GrantPermission
    is_owner: bool
    #: Current state on the NAS; ``available`` false when it cannot be read now.
    available: bool
    unavailable_reason: str | None = None
    current_size: int | None = None
    current_modified_at: datetime | None = None
    changed_since_shared: bool = False
    #: Only for a folder: the sub-path being looked at and its listing.
    listing: NasListingRead | None = None
    entry: NasEntryRead | None = None


class NasRecipientCandidate(BaseModel):
    kind: PersonKind
    id: uuid.UUID
    name: str
    detail: str = ""
    avatar_url: str | None = None


class PublicNasView(BaseModel):
    name: str
    is_dir: bool
    owner_name: str
    permission: GrantPermission
    has_password: bool
    is_password_verified: bool
    expires_at: datetime | None
    #: Short-lived key for content requests once a password has been entered.
    access_key: str | None = None
    available: bool = True
    unavailable_reason: str | None = None
    entry: NasEntryRead | None = None
    listing: NasListingRead | None = None


class PublicNasUnlock(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class NasChatShareCreate(NasItemRef):
    """The Messenger composer's "From NAS" button."""

    permission: GrantPermission = "download"
    expires_in_days: int | None = Field(default=None, ge=1, le=365)
    body: str = Field(default="", max_length=4000)
