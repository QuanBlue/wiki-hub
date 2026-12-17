"""Pydantic v2 schemas for real-time user-to-user messaging."""

from __future__ import annotations

import unicodedata
import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ALLOWED_REACTION_EMOJIS: tuple[str, ...] = ("👍", "❤️", "😂", "😮", "😢", "😡")

_EXTRA_EMOJI_CODEPOINTS: frozenset[int] = frozenset({
    0x00A9,  # ©
    0x00AE,  # ®
    0x203C,  # ‼️
    0x2049,  # ⁉️
    0x2122,  # ™
    0x2139,  # ℹ️
    0x2194,
    0x2195,
    0x2196,
    0x2197,
    0x2198,
    0x2199,
    0x21A9,
    0x21AA,
    0x25FB,
    0x25FC,
    0x25FD,
    0x25FE,
    0x2934,
    0x2935,
    0x3030,
    0x303D,
    0x3297,
    0x3299,
})


def _is_emoji_base(ch: str) -> bool:
    cp = ord(ch)
    if (
        0x1F000 <= cp <= 0x1FAFF
        or 0x2600 <= cp <= 0x27BF
        or 0x231A <= cp <= 0x23FA
        or 0x2B05 <= cp <= 0x2B55
        or cp in _EXTRA_EMOJI_CODEPOINTS
    ):
        return True
    # Exclude standalone regional indicators / modifiers from generic base check.
    if 0x1F1E6 <= cp <= 0x1F1FF or 0x1F3FB <= cp <= 0x1F3FF:
        return False
    return unicodedata.category(ch) == "So" and cp >= 0x2190


def is_valid_reaction_emoji(value: str) -> bool:
    """Return True if *value* is a single standard Unicode emoji sequence."""
    if not value or value != value.strip() or len(value) > 16:
        return False
    if any(ch.isspace() or ord(ch) < 0x20 or ord(ch) == 0x7F for ch in value):
        return False

    # Regional indicator country flags (e.g. 🇻🇳, 🇺🇸)
    if len(value) == 2 and all(0x1F1E6 <= ord(ch) <= 0x1F1FF for ch in value):
        return True

    # Keycap sequences (e.g. 1️⃣, #️⃣, *️⃣)
    if (
        len(value) in (2, 3)
        and value[0] in "0123456789#*"
        and value[-1] == "\u20E3"
        and (len(value) == 2 or value[1] == "\uFE0F")
    ):
        return True

    # Subdivision tag flags (e.g. 🏴󠁧󠁢󠁥󠁮󠁧󠁿)
    if (
        len(value) >= 3
        and value[0] == "\U0001F3F4"
        and value[-1] == "\U000E007F"
        and all(0xE0020 <= ord(ch) <= 0xE007E for ch in value[1:-1])
    ):
        return True

    segments = value.split("\u200D")
    if not (1 <= len(segments) <= 5):
        return False

    for seg in segments:
        if not seg or len(seg) > 3 or not _is_emoji_base(seg[0]):
            return False
        seen_vs16 = False
        seen_skin = False
        for ch in seg[1:]:
            cp = ord(ch)
            if ch == "\uFE0F" and not seen_vs16:
                seen_vs16 = True
            elif 0x1F3FB <= cp <= 0x1F3FF and not seen_skin:
                seen_skin = True
            else:
                return False
    return True
ALLOWED_CHAT_THEMES: tuple[str, ...] = (
    "classic",
    "berry",
    "sunset",
    "ocean",
    "emerald",
    "rose",
    "amber",
    "lavender",
    "aurora",
    "midnight",
    "cherry",
    "mint",
    "peach",
    "monochrome",
    "pride",
    "tet",
    "christmas",
    "halloween",
    "midautumn",
    "cosmos",
    "sakura",
    "coral",
    "matcha",
    "coffee",
    "gold",
    "cyberpunk",
)
MAX_MESSAGE_LENGTH = 4000
MAX_ATTACHMENTS_PER_MESSAGE = 10
MAX_CHAT_ATTACHMENT_MB = 5
MAX_CHAT_ATTACHMENT_BYTES = MAX_CHAT_ATTACHMENT_MB * 1024 * 1024
MAX_GROUP_MEMBERS = 100
MAX_GROUP_TITLE_LENGTH = 120
MAX_NICKNAME_LENGTH = 64
MAX_FORWARD_TARGETS = 10
MAX_PINS_PER_CONVERSATION = 50
MAX_POLL_QUESTION_LENGTH = 240
MAX_POLL_OPTION_LENGTH = 160
MIN_POLL_OPTIONS = 2
MAX_INITIAL_POLL_OPTIONS = 12
MAX_POLL_OPTIONS = 20

ConversationKind = Literal["direct", "group"]
ConversationFilter = Literal["all", "unread", "groups"]
ParticipantRole = Literal["owner", "admin", "member"]
MessageKind = Literal["text", "system"]
MediaKind = Literal["images", "files"]


class ChatUserRead(BaseModel):
    """Minimal user identity + live presence for messaging views."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    full_name: str = ""
    avatar_url: str | None = None
    avatar_content_type: str | None = None
    avatar_crop: dict[str, float] | None = None
    avatar_updated_at: datetime | None = None
    is_online: bool = False
    last_active_at: datetime | None = None
    status_emoji: str = ""
    status_text: str = ""
    status_expires_at: datetime | None = None
    welcome_effect: str = ""


class ChatParticipantRead(BaseModel):
    """Participant inside a conversation, including their read cursor."""

    user: ChatUserRead
    role: ParticipantRole
    joined_at: datetime
    last_read_message_id: uuid.UUID | None = None
    last_read_at: datetime | None = None
    seen_at: datetime | None = None
    nickname: str | None = None


class ChatAttachmentRead(BaseModel):
    """File or image attached to a chat message."""

    id: uuid.UUID
    message_id: uuid.UUID
    filename: str
    content_type: str
    size_bytes: int
    is_image: bool
    content_url: str
    created_at: datetime


class ChatReactorRead(BaseModel):
    """A person who reacted to a message."""

    user_id: uuid.UUID
    username: str
    full_name: str = ""


class ChatReactionSummary(BaseModel):
    """Aggregated emoji reaction pill on a message."""

    emoji: str
    count: int
    reacted_by_me: bool
    users: list[ChatReactorRead] = Field(default_factory=list)


class ChatReplyPreview(BaseModel):
    """Compact quoted message attached to a reply."""

    id: uuid.UUID
    sender_id: uuid.UUID | None = None
    sender_name: str
    body: str = ""
    is_deleted: bool = False
    attachment_count: int = 0


class ChatSharedPageRead(BaseModel):
    """Rich preview card for a WikiHub page shared inside a chat message.

    ``accessible=False`` never exposes ``title``, ``slug``, ``space_key`` or
    ``excerpt`` so private spaces/restricted pages do not leak across chat.
    """

    id: uuid.UUID
    accessible: bool
    title: str | None = None
    slug: str | None = None
    space_key: str | None = None
    space_name: str | None = None
    excerpt: str | None = None


class ChatNasShareRead(BaseModel):
    """A file or folder from someone's NAS, shared into a conversation.

    ``accessible=False`` (revoked, expired, owner gone, or the reader is not
    let in) withholds the name and size, like a page card for a private page.
    """

    grant_id: uuid.UUID
    item_id: uuid.UUID | None = None
    accessible: bool
    #: ``revoked``, ``expired`` or ``unavailable`` when not accessible.
    state: str = "ok"
    name: str | None = None
    is_dir: bool = False
    size_bytes: int | None = None
    content_type: str | None = None
    owner_name: str | None = None
    permission: str | None = None
    expires_at: datetime | None = None
    is_owner: bool = False


class ChatLinkPreviewRead(BaseModel):
    """Rich metadata preview unfurled from the first public URL in a message."""

    url: str
    title: str | None = None
    description: str | None = None
    image_url: str | None = None
    site_name: str | None = None
    favicon_url: str | None = None


class ChatSharedLinkRead(BaseModel):
    """Link shared in a conversation message, enriched with optional preview metadata."""

    message_id: uuid.UUID
    url: str
    title: str | None = None
    description: str | None = None
    image_url: str | None = None
    site_name: str | None = None
    favicon_url: str | None = None
    sender: ChatUserRead | None = None
    created_at: datetime


class ChatPollVoterRead(BaseModel):
    """A participant who voted for a poll option."""

    user_id: uuid.UUID
    username: str
    full_name: str = ""
    avatar_url: str | None = None
    avatar_crop: dict[str, float] | None = None
    avatar_content_type: str | None = None
    avatar_updated_at: datetime | None = None


class ChatPollOptionRead(BaseModel):
    """Single poll option with aggregated votes."""

    id: uuid.UUID
    text: str
    position: int
    vote_count: int = 0
    voted_by_me: bool = False
    voters: list[ChatPollVoterRead] = Field(default_factory=list)


class ChatPollRead(BaseModel):
    """Hydrated poll attached to a conversation message."""

    id: uuid.UUID
    question: str
    allow_multiple: bool = True
    allow_add_options: bool = True
    is_closed: bool = False
    closed_at: datetime | None = None
    total_votes: int = 0
    total_voters: int = 0
    options: list[ChatPollOptionRead] = Field(default_factory=list)


class ChatMessageRead(BaseModel):
    """Single message returned by the API and over the real-time SSE stream."""

    id: uuid.UUID
    conversation_id: uuid.UUID
    sender_id: uuid.UUID | None = None
    sender: ChatUserRead | None = None
    kind: MessageKind
    body: str
    system_event: dict[str, Any] | None = None
    reply_to_id: uuid.UUID | None = None
    reply_to: ChatReplyPreview | None = None
    shared_page: ChatSharedPageRead | None = None
    nas_share: ChatNasShareRead | None = None
    link_preview: ChatLinkPreviewRead | None = None
    poll: ChatPollRead | None = None
    attachments: list[ChatAttachmentRead] = Field(default_factory=list)
    reactions: list[ChatReactionSummary] = Field(default_factory=list)
    mentions: list[str] = Field(default_factory=list)
    is_pinned: bool = False
    is_forwarded: bool = False
    edited_at: datetime | None = None
    deleted_at: datetime | None = None
    created_at: datetime


class ChatPinnedMessageRead(BaseModel):
    """A pinned message record with who pinned it and when."""

    id: uuid.UUID
    conversation_id: uuid.UUID
    message_id: uuid.UUID
    message: ChatMessageRead
    pinned_by: ChatUserRead | None = None
    pinned_at: datetime


class ChatConversationRead(BaseModel):
    """Conversation row with participant roster, latest message preview & mute state."""

    id: uuid.UUID
    kind: ConversationKind
    title: str | None = None
    theme_key: str | None = None
    pinned_count: int = 0
    avatar_url: str | None = None
    avatar_updated_at: datetime | None = None
    participants: list[ChatParticipantRead] = Field(default_factory=list)
    last_message: ChatMessageRead | None = None
    last_message_at: datetime | None = None
    unread_count: int = 0
    muted_until: datetime | None = None
    is_muted: bool = False
    created_at: datetime


class ChatSummaryRead(BaseModel):
    """Global top-bar badge summary."""

    chat_enabled: bool = True
    unread_conversations: int = 0
    unread_messages: int = 0


class ChatMessagePage(BaseModel):
    """Chronological slice of messages with bidirectional cursor flags."""

    items: list[ChatMessageRead]
    has_more_before: bool = False
    has_more_after: bool = False


class ChatSearchHitRead(BaseModel):
    """Search match returned by ``GET /api/v1/messages/search``."""

    message: ChatMessageRead
    conversation_title: str


class DirectConversationCreate(BaseModel):
    user_id: uuid.UUID


class GroupConversationCreate(BaseModel):
    title: str = Field(min_length=1, max_length=MAX_GROUP_TITLE_LENGTH)
    member_ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_GROUP_MEMBERS)

    @field_validator("title")
    @classmethod
    def _clean_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Group name cannot be empty.")
        return stripped


class GroupConversationUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=MAX_GROUP_TITLE_LENGTH)

    @field_validator("title")
    @classmethod
    def _clean_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Group name cannot be empty.")
        return stripped


class GroupMembersAdd(BaseModel):
    user_ids: list[uuid.UUID] = Field(min_length=1, max_length=MAX_GROUP_MEMBERS)


class ConversationMuteUpdate(BaseModel):
    #: ``None`` unmutes; a future timestamp mutes until that time (year 9999 = indefinite).
    muted_until: datetime | None = None


class ConversationThemeUpdate(BaseModel):
    """Set or reset (``None``) a conversation's visual theme."""

    theme_key: str | None = None

    @field_validator("theme_key")
    @classmethod
    def _check_theme_key(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if cleaned not in ALLOWED_CHAT_THEMES:
            raise ValueError("Unsupported chat theme.")
        return cleaned


class ParticipantNicknameUpdate(BaseModel):
    """Set or clear (``None`` / blank) a participant's nickname in a conversation."""

    nickname: str | None = Field(default=None, max_length=MAX_NICKNAME_LENGTH)

    @field_validator("nickname")
    @classmethod
    def _clean_nickname(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None


class MessageForwardRequest(BaseModel):
    """Target conversations and/or direct users to forward a message into."""

    conversation_ids: list[uuid.UUID] = Field(default_factory=list, max_length=MAX_FORWARD_TARGETS)
    user_ids: list[uuid.UUID] = Field(default_factory=list, max_length=MAX_FORWARD_TARGETS)

    @model_validator(mode="after")
    def _check_targets(self) -> MessageForwardRequest:
        total = len(self.conversation_ids) + len(self.user_ids)
        if total < 1:
            raise ValueError("Select at least one recipient to forward to.")
        if total > MAX_FORWARD_TARGETS:
            raise ValueError(
                f"You can forward to at most {MAX_FORWARD_TARGETS} recipients at once."
            )
        return self


class MessageCreate(BaseModel):
    body: str = Field(default="", max_length=MAX_MESSAGE_LENGTH)
    reply_to_id: uuid.UUID | None = None
    shared_page_id: uuid.UUID | None = None


class MessageUpdate(BaseModel):
    body: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)

    @field_validator("body")
    @classmethod
    def _clean_body(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Message cannot be empty.")
        return stripped


class ReactionToggle(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)

    @field_validator("emoji")
    @classmethod
    def _check_allowed_emoji(cls, value: str) -> str:
        if not is_valid_reaction_emoji(value):
            raise ValueError("Unsupported reaction emoji.")
        return value


class ReadReceiptUpdate(BaseModel):
    message_id: uuid.UUID | None = None


class TypingUpdate(BaseModel):
    is_typing: bool


class PresenceHeartbeatRequest(BaseModel):
    active: bool = True


class PresenceStatusRead(BaseModel):
    user_id: uuid.UUID
    is_online: bool
    last_active_at: datetime | None = None


class PollCreate(BaseModel):
    """Create a poll inside a conversation."""

    question: str = Field(min_length=1, max_length=MAX_POLL_QUESTION_LENGTH)
    options: list[str] = Field(min_length=MIN_POLL_OPTIONS, max_length=MAX_INITIAL_POLL_OPTIONS)
    allow_multiple: bool = True
    allow_add_options: bool = True

    @field_validator("question")
    @classmethod
    def _clean_question(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Poll question cannot be empty.")
        return stripped

    @field_validator("options")
    @classmethod
    def _clean_options(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        seen: set[str] = set()
        for raw in values:
            item = raw.strip()
            if not item:
                continue
            if len(item) > MAX_POLL_OPTION_LENGTH:
                raise ValueError(
                    f"Poll options cannot exceed {MAX_POLL_OPTION_LENGTH} characters."
                )
            lowered = item.lower()
            if lowered in seen:
                continue
            seen.add(lowered)
            cleaned.append(item)
        if len(cleaned) < MIN_POLL_OPTIONS:
            raise ValueError(f"Provide at least {MIN_POLL_OPTIONS} distinct non-empty options.")
        if len(cleaned) > MAX_INITIAL_POLL_OPTIONS:
            raise ValueError(f"Provide at most {MAX_INITIAL_POLL_OPTIONS} initial options.")
        return cleaned


class PollVoteToggle(BaseModel):
    """Toggle the caller's vote on one poll option."""

    option_id: uuid.UUID


class PollOptionCreate(BaseModel):
    """Append a new answer option to an open poll."""

    text: str = Field(min_length=1, max_length=MAX_POLL_OPTION_LENGTH)

    @field_validator("text")
    @classmethod
    def _clean_text(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Option text cannot be empty.")
        return stripped
