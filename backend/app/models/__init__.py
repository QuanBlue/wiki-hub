"""SQLAlchemy models.

Every model must be imported here: Alembic's autogenerate walks
``Base.metadata``, and a model that is never imported is invisible to it.
"""

from __future__ import annotations

from app.models.admin_mail import AdminMailbox, AdminMailLog, AdminRequest, AdminRequestRecipient
from app.models.ai_connection import AiConnection
from app.models.ai_embedding_settings import AiEmbeddingSettings
from app.models.ai_question import AiQuestionGap
from app.models.ai_skill import AiSkill
from app.models.ai_web_search_settings import AiWebSearchSettings
from app.models.attachment import PageAttachment
from app.models.attachment_text import AttachmentText
from app.models.audit import AuditAction, AuditLog
from app.models.backup_job import AutomatedBackupSettings, BackupArchive, BackupJob
from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.collab import PageCollabState
from app.models.comment import CommentLike, PageComment
from app.models.document_import import DocumentImportItem, DocumentImportJob
from app.models.draft import PageDraft
from app.models.import_job import ImportArchive, ImportJob, ImportLog
from app.models.issue import Issue, IssueAttachment, IssueNote, IssueStatus
from app.models.message import (
    ChatAttachment,
    ChatConversation,
    ChatMessage,
    ChatParticipant,
    ChatPinnedMessage,
    ChatPoll,
    ChatPollOption,
    ChatPollVote,
    ChatReaction,
)
from app.models.nas import NasConnection, NasSettings, NasSharedItem, NasShareGrant
from app.models.notification import Notification
from app.models.page import PageLike, PageWatch, UserPagePin, WikiPage
from app.models.page_graph import PageGraphState, PageLink
from app.models.page_review import PageReview
from app.models.page_template import PageTemplate
from app.models.permission import (
    GlobalPermission,
    Group,
    GroupGlobalPermission,
    GroupMember,
    Permission,
    SpaceGroupPermission,
    SpaceUserPermission,
    UserGlobalPermissionOverride,
)
from app.models.restriction import (
    PageGroupRestriction,
    PageRestrictionPermission,
    PageUserRestriction,
)
from app.models.revision import PageRevision
from app.models.search_history import SearchHistoryEntry
from app.models.share import PageShare, PublicPageShare
from app.models.site_settings import SINGLETON_ID, SiteSettings
from app.models.space import (
    Space,
    SpaceFavorite,
    SpaceMember,
    SpaceRole,
    SpaceStatus,
    SpaceVisibility,
    SpaceVisit,
    SpaceWatch,
)
from app.models.stats import AiUsage, ContentViewDaily, UserActivityDaily
from app.models.user import User
from app.models.user_page_label import UserPageLabel
from app.models.user_session import UserSession
from app.models.user_tag import UserTag

__all__ = [
    "SINGLETON_ID",
    "AdminMailLog",
    "AdminMailbox",
    "AdminRequest",
    "AdminRequestRecipient",
    "AiConnection",
    "AiEmbeddingSettings",
    "AiQuestionGap",
    "AiSkill",
    "AiUsage",
    "AiWebSearchSettings",
    "AttachmentText",
    "AuditAction",
    "AuditLog",
    "AutomatedBackupSettings",
    "BackupArchive",
    "BackupJob",
    "Base",
    "ChatAttachment",
    "ChatConversation",
    "ChatMessage",
    "ChatParticipant",
    "ChatPinnedMessage",
    "ChatPoll",
    "ChatPollOption",
    "ChatPollVote",
    "ChatReaction",
    "CommentLike",
    "ContentViewDaily",
    "DocumentImportItem",
    "DocumentImportJob",
    "GlobalPermission",
    "Group",
    "GroupGlobalPermission",
    "GroupMember",
    "ImportArchive",
    "ImportJob",
    "ImportLog",
    "Issue",
    "IssueAttachment",
    "IssueNote",
    "IssueStatus",
    "NasConnection",
    "NasSettings",
    "NasShareGrant",
    "NasSharedItem",
    "Notification",
    "PageAttachment",
    "PageCollabState",
    "PageComment",
    "PageDraft",
    "PageGraphState",
    "PageGroupRestriction",
    "PageLike",
    "PageLink",
    "PageRestrictionPermission",
    "PageReview",
    "PageRevision",
    "PageShare",
    "PageTemplate",
    "PageUserRestriction",
    "PageWatch",
    "Permission",
    "PublicPageShare",
    "SearchHistoryEntry",
    "SiteSettings",
    "Space",
    "SpaceFavorite",
    "SpaceGroupPermission",
    "SpaceMember",
    "SpaceRole",
    "SpaceStatus",
    "SpaceUserPermission",
    "SpaceVisibility",
    "SpaceVisit",
    "SpaceWatch",
    "TimestampMixin",
    "UUIDPrimaryKeyMixin",
    "User",
    "UserActivityDaily",
    "UserGlobalPermissionOverride",
    "UserPageLabel",
    "UserPagePin",
    "UserSession",
    "UserTag",
    "WikiPage",
]

# Registers the ORM filter that hides pages in the Trash; needs the models above.
import app.db.soft_delete  # noqa: F401
