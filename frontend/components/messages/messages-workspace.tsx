"use client";

import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  ChevronDown,
  Download,
  File as FileIcon,
  Info,
  LogOut,
  MessageCircleMore,
  MoreHorizontal,
  Palette,
  Pencil,
  Pin,
  Search,
  SquarePen,
  Trash2,
  Upload,
  UserPen,
  UserPlus,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { toast } from "sonner";

import {
  ChatCanvasBackdrop,
  ChatThemeHeaderDecor,
} from "@/components/messages/chat-canvas-backdrop";
import {
  ChatHeaderWelcomeDecor,
  getChatHeaderTheme,
} from "@/components/messages/chat-header-theme";
import { ChatNicknamesDialog } from "@/components/messages/chat-nicknames-dialog";
import { ChatThemeDialog } from "@/components/messages/chat-theme-dialog";
import {
  ChatUserAvatar,
  ConversationAvatar,
} from "@/components/messages/conversation-avatar";
import { CreatePollDialog } from "@/components/messages/create-poll-dialog";
import { ForwardMessageDialog } from "@/components/messages/forward-message-dialog";
import { GroupMembersDialog } from "@/components/messages/group-members-dialog";
import {
  MessageComposer,
  type MessageComposerHandle,
} from "@/components/messages/message-composer";
import { MessageImageLightbox } from "@/components/messages/message-image-lightbox";
import {
  getConversationDisplayName,
  getOtherDirectParticipant,
  getParticipantDisplayName,
  useMessages,
} from "@/components/messages/messages-provider";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { NewChatDialog } from "@/components/messages/new-chat-dialog";
import { PinnedMessagesBar } from "@/components/messages/pinned-messages-bar";
import { PinnedMessagesDialog } from "@/components/messages/pinned-messages-dialog";
import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import {
  MAX_CHAT_ATTACHMENT_MB,
  addPollOption,
  closePoll,
  editMessage,
  getConversation,
  listConversationMedia,
  listMessages,
  listPinnedMessages,
  pinMessage,
  removeOrLeaveGroupMember,
  renameGroup,
  searchChatUsers,
  searchMessages,
  sendMessage,
  togglePollVote,
  toggleReaction,
  unpinMessage,
  unsendMessage,
  uploadGroupAvatar,
  type ConversationFilter,
} from "@/lib/messages/api";
import { getChatTheme } from "@/lib/messages/chat-themes";
import {
  getDesktopNotificationReason,
  type DesktopNotificationSupportReason,
} from "@/lib/messages/desktop-notify";
import {
  formatConversationPreview,
  formatPresenceLabel,
} from "@/lib/messages/format";
import { formatRelative } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import type {
  ChatAttachment,
  ChatConversation,
  ChatMessage,
  ChatPinnedMessage,
  ChatSearchHit,
  ChatUser,
} from "@/types/api";

function hasDraggedFiles(dt: DataTransfer | null | undefined): boolean {
  if (!dt) return false;
  if (dt.files && dt.files.length > 0) return true;
  const types = dt.types ? Array.from(dt.types) : [];
  if (types.length === 0) return true;
  return types.includes("Files") || types.includes("application/x-moz-file");
}

export function MessagesWorkspace({
  initialConversationId = null,
  initialUsername = null,
}: {
  initialConversationId?: string | null;
  initialUsername?: string | null;
}) {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const {
    chatEnabled,
    currentUser,
    conversations,
    conversationsLoaded,
    typingByConversation,
    soundEnabled,
    setSoundEnabled,
    desktopNotifyEnabled,
    desktopNotifyPermission,
    toggleDesktopNotify,
    requestDesktopNotify,
    setActiveWorkspaceConversationId,
    markConversationRead,
    toggleMute,
    sendTyping,
    openDirectChat,
    upsertConversation,
    removeConversation,
    subscribeEvents,
  } = useMessages();

  const [promptDismissed, setPromptDismissed] = useState(false);
  const [desktopReason, setDesktopReason] =
    useState<DesktopNotificationSupportReason>("supported");

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setDesktopReason(getDesktopNotificationReason());
    });
    return () => {
      active = false;
    };
  }, [desktopNotifyPermission]);

  async function handleDesktopNotifyToggle() {
    const perm = await toggleDesktopNotify();
    if (perm === "denied") {
      toast.info(t("messages.desktopNotifyBlocked"));
    } else if (perm === "unsupported") {
      toast.info(t("messages.desktopNotifyUnsupported"));
    }
  }

  async function handleRequestDesktopNotify() {
    const perm = await requestDesktopNotify();
    if (perm === "granted") {
      toast.success(t("notifications.desktopNotifyEnabledToast"));
    } else if (perm === "denied") {
      toast.info(t("messages.desktopNotifyBlocked"));
    } else if (perm === "unsupported") {
      toast.info(t("messages.desktopNotifyUnsupported"));
    }
  }

  const [selectedId, setSelectedId] = useState<string | null>(
    initialConversationId,
  );
  const [selectedConversation, setSelectedConversation] =
    useState<ChatConversation | null>(null);
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [globalMessageHits, setGlobalMessageHits] = useState<ChatSearchHit[]>(
    [],
  );
  const [userSearchHits, setUserSearchHits] = useState<ChatUser[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pins, setPins] = useState<ChatPinnedMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardTarget, setForwardTarget] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState("");
  const [inChatHits, setInChatHits] = useState<ChatSearchHit[]>([]);

  const [mobilePanel, setMobilePanel] = useState<"list" | "chat" | "info">(
    initialConversationId || initialUsername ? "chat" : "list",
  );
  const [pollDialogOpen, setPollDialogOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState<"images" | "files">("images");
  const [mediaByTab, setMediaByTab] = useState<{
    images: ChatAttachment[];
    files: ChatAttachment[];
  }>({ images: [], files: [] });
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [openSections, setOpenSections] = useState({
    info: true,
    customize: true,
    members: true,
    media: true,
  });

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatTab, setNewChatTab] = useState<"direct" | "group">("direct");
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [themeDialogOpen, setThemeDialogOpen] = useState(false);
  const [previewThemeKey, setPreviewThemeKey] = useState<
    string | null | undefined
  >(undefined);
  const [nicknamesDialogOpen, setNicknamesDialogOpen] = useState(false);
  const [pinsDialogOpen, setPinsDialogOpen] = useState(false);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [removeTarget, setRemoveTarget] = useState<{
    id: string;
    name: string;
    isSelf: boolean;
  } | null>(null);
  const [removePending, setRemovePending] = useState(false);

  const groupAvatarInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<MessageComposerHandle>(null);
  const dragDepthRef = useRef(0);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const highlightTimerRef = useRef<number | null>(null);
  const initUserHandledRef = useRef(false);
  const selectedIdRef = useRef(selectedId);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    setActiveWorkspaceConversationId(selectedId);
    return () => setActiveWorkspaceConversationId(null);
  }, [selectedId, setActiveWorkspaceConversationId]);

  // If URL carries ?u=<username>, resolve user and open/create DM once.
  useEffect(() => {
    if (!chatEnabled || !initialUsername || initUserHandledRef.current) return;
    initUserHandledRef.current = true;
    void searchChatUsers(initialUsername, 10)
      .then(async (users) => {
        const exact =
          users.find(
            (u) => u.username.toLowerCase() === initialUsername.toLowerCase(),
          ) ?? users[0];
        if (!exact) return;
        const conv = await openDirectChat(exact.id);
        if (conv) {
          setSelectedId(conv.id);
          setMobilePanel("chat");
        }
      })
      .catch(() => undefined);
  }, [chatEnabled, initialUsername, openDirectChat]);

  // Auto-select first conversation on desktop if none selected.
  useEffect(() => {
    if (
      !selectedId &&
      !initialUsername &&
      conversationsLoaded &&
      conversations.length > 0 &&
      typeof window !== "undefined" &&
      window.innerWidth >= 768
    ) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setSelectedId(conversations[0]!.id);
      });
      return () => {
        active = false;
      };
    }
  }, [conversations, conversationsLoaded, initialUsername, selectedId]);

  const activeConv = useMemo(() => {
    if (!selectedId) return null;
    return (
      conversations.find((c) => c.id === selectedId) ??
      (selectedConversation?.id === selectedId ? selectedConversation : null)
    );
  }, [conversations, selectedConversation, selectedId]);

  useEffect(() => {
    if (!selectedId || !chatEnabled) return;
    if (!conversations.some((c) => c.id === selectedId)) {
      void getConversation(selectedId)
        .then((conv) => {
          setSelectedConversation(conv);
          upsertConversation(conv);
        })
        .catch(() => undefined);
    }
  }, [chatEnabled, conversations, selectedId, upsertConversation]);

  const loadConversationMessages = useCallback(
    async (convId: string) => {
      setLoadingMessages(true);
      try {
        const page = await listMessages(convId, { limit: 40 });
        if (selectedIdRef.current !== convId) return;
        setMessages(page.items);
        setHasMoreBefore(page.has_more_before);
        const last = page.items[page.items.length - 1];
        if (last) {
          void markConversationRead(convId, last.id);
        }
      } catch {
        if (selectedIdRef.current === convId) setMessages([]);
      } finally {
        if (selectedIdRef.current === convId) setLoadingMessages(false);
      }
    },
    [markConversationRead],
  );

  const loadMedia = useCallback(
    async (convId: string, kind?: "images" | "files") => {
      try {
        if (kind) {
          const items = await listConversationMedia(convId, kind, 40, 0);
          if (selectedIdRef.current !== convId) return;
          setMediaByTab((prev) => ({ ...prev, [kind]: items }));
          return;
        }
        const [imgs, files] = await Promise.all([
          listConversationMedia(convId, "images", 40, 0).catch(() => []),
          listConversationMedia(convId, "files", 40, 0).catch(() => []),
        ]);
        if (selectedIdRef.current !== convId) return;
        setMediaByTab({ images: imgs, files });
      } catch {
        // Keep existing cached items on transient failure to avoid flicker
      }
    },
    [],
  );

  const loadPins = useCallback(async (convId: string) => {
    try {
      const list = await Promise.resolve(listPinnedMessages?.(convId));
      if (selectedIdRef.current === convId && Array.isArray(list)) {
        setPins(list);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  // Load messages, pinned messages, and both media tabs ONLY when selectedId changes
  // (never when switching between Shared media / Shared files tabs!).
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (!selectedId || !chatEnabled) {
        setMessages([]);
        setPins([]);
        setMediaByTab({ images: [], files: [] });
        return;
      }
      setReplyTo(null);
      setEditingMsg(null);
      setEditingTitle(false);
      setInChatSearchOpen(false);
      setInChatSearchQuery("");
      setMediaByTab({ images: [], files: [] });
      void loadConversationMessages(selectedId);
      void loadMedia(selectedId);
      void loadPins(selectedId);
    });
    return () => {
      active = false;
    };
  }, [chatEnabled, loadConversationMessages, loadMedia, loadPins, selectedId]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Subscribe to real-time SSE events for the active conversation.
  useEffect(() => {
    return subscribeEvents((event) => {
      if (event.type === "resync" && selectedId) {
        void loadConversationMessages(selectedId);
        void loadMedia(selectedId);
        void loadPins(selectedId);
        return;
      }
      if (!selectedId || !("conversation_id" in event)) return;
      if (event.conversation_id !== selectedId) return;

      if (event.type === "message.new") {
        setMessages((prev) =>
          prev.some((m) => m.id === event.message.id)
            ? prev
            : [...prev, event.message],
        );
        if (
          event.message.sender_id !== currentUser?.id &&
          document.visibilityState === "visible"
        ) {
          void markConversationRead(selectedId, event.message.id);
        }
        if (event.message.attachments.length > 0) {
          void loadMedia(selectedId);
        }
      } else if (
        event.type === "message.updated" ||
        event.type === "message.deleted"
      ) {
        setMessages((prev) =>
          prev.map((m) => (m.id === event.message.id ? event.message : m)),
        );
        if (event.type === "message.deleted") {
          void loadMedia(selectedId);
          void loadPins(selectedId);
        }
      } else if (event.type === "reaction.updated") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id ? { ...m, reactions: event.reactions } : m,
          ),
        );
      } else if (event.type === "pin.updated") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id
              ? { ...m, is_pinned: event.is_pinned }
              : m,
          ),
        );
        void loadPins(selectedId);
      }
    });
  }, [
    currentUser?.id,
    loadConversationMessages,
    loadMedia,
    loadPins,
    markConversationRead,
    selectedId,
    subscribeEvents,
  ]);

  // Global search across people + message bodies in left sidebar.
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !chatEnabled) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        searchMessages(q, undefined, 10).catch(() => []),
        searchChatUsers(q, 8).catch(() => []),
      ]).then(([hits, users]) => {
        if (!active) return;
        setGlobalMessageHits(hits);
        setUserSearchHits(users);
      });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [chatEnabled, searchQuery]);

  // In-conversation message search bar.
  useEffect(() => {
    const q = inChatSearchQuery.trim();
    if (!inChatSearchOpen || !q || !selectedId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void searchMessages(q, selectedId, 15)
        .then((hits) => {
          if (active) setInChatHits(hits);
        })
        .catch(() => {
          if (active) setInChatHits([]);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [inChatSearchOpen, inChatSearchQuery, selectedId]);

  const activeGlobalMessageHits =
    searchQuery.trim() && chatEnabled ? globalMessageHits : [];
  const activeUserSearchHits =
    searchQuery.trim() && chatEnabled ? userSearchHits : [];
  const activeInChatHits =
    inChatSearchOpen && inChatSearchQuery.trim() && selectedId
      ? inChatHits
      : [];

  const filteredConversations = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filter === "unread" && conv.unread_count <= 0) return false;
      if (filter === "groups" && conv.kind !== "group") return false;
      if (!term) return true;
      const name = getConversationDisplayName(conv, currentUser?.id).toLowerCase();
      if (name.includes(term)) return true;
      return conv.participants.some(
        (p) =>
          p.user.id !== currentUser?.id &&
          (p.user.username.toLowerCase().includes(term) ||
            p.user.full_name.toLowerCase().includes(term) ||
            (p.nickname && p.nickname.toLowerCase().includes(term))),
      );
    });
  }, [conversations, currentUser?.id, filter, searchQuery]);

  function pulseMessage(messageId: string) {
    setHighlightedId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId(null);
    }, 2000);
  }

  async function jumpToMessage(conversationId: string, messageId: string) {
    if (conversationId !== selectedId) {
      setSelectedId(conversationId);
      setMobilePanel("chat");
      router.replace(`/messages?c=${encodeURIComponent(conversationId)}`);
    } else if (messages.some((m) => m.id === messageId)) {
      pulseMessage(messageId);
      return;
    }

    try {
      const page = await listMessages(conversationId, {
        around: messageId,
        limit: 40,
      });
      setMessages(page.items);
      setHasMoreBefore(page.has_more_before);
      pulseMessage(messageId);
    } catch {
      // ignore missing message
    }
  }

  async function handleLoadOlder() {
    if (!selectedId || loadingOlder || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(selectedId, {
        before: messages[0]!.id,
        limit: 35,
      });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...page.items.filter((m) => !seen.has(m.id)), ...prev];
      });
      setHasMoreBefore(page.has_more_before);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(payload: {
    body: string;
    replyToId?: string | null;
    sharedPageId?: string | null;
    files: File[];
  }) {
    if (!activeConv) return;
    try {
      const created = await sendMessage(activeConv.id, payload);
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
      upsertConversation({
        ...activeConv,
        last_message: created,
        last_message_at: created.created_at,
        unread_count: 0,
      });
      if (created.attachments.length > 0) {
        void loadMedia(activeConv.id);
      }
    } catch (err) {
      toast.error(describeApiError(err, t("messages.sendError")));
      throw err;
    }
  }

  async function handleSaveEdit(messageId: string, body: string) {
    try {
      const updated = await editMessage(messageId, body);
      setMessages((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m)),
      );
    } catch (err) {
      toast.error(describeApiError(err, t("messages.editError")));
      throw err;
    }
  }

  async function handleUnsend(msg: ChatMessage) {
    try {
      const deleted = await unsendMessage(msg.id);
      setMessages((prev) =>
        prev.map((m) => (m.id === deleted.id ? deleted : m)),
      );
      if (activeConv) {
        void loadMedia(activeConv.id);
        void loadPins(activeConv.id);
      }
    } catch (err) {
      toast.error(describeApiError(err, t("messages.unsendError")));
    }
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    try {
      const reactions = await toggleReaction(messageId, emoji);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
      );
    } catch (err) {
      toast.error(describeApiError(err, t("messages.reactionError")));
    }
  }

  async function handleTogglePin(msg: ChatMessage) {
    if (!activeConv) return;
    try {
      if (msg.is_pinned) {
        await unpinMessage(msg.id);
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, is_pinned: false } : m)),
        );
      } else {
        await pinMessage(msg.id);
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, is_pinned: true } : m)),
        );
      }
      void loadPins(activeConv.id);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.pinError")));
    }
  }

  function mergeUpdatedMessage(updatedMsg: ChatMessage) {
    setMessages((prev) =>
      prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m)),
    );
  }

  async function handleVotePoll(pollId: string, optionId: string) {
    try {
      const updatedMsg = await togglePollVote(pollId, optionId);
      mergeUpdatedMessage(updatedMsg);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.pollVoteError")));
    }
  }

  async function handleAddPollOption(pollId: string, text: string) {
    try {
      const updatedMsg = await addPollOption(pollId, text);
      mergeUpdatedMessage(updatedMsg);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.pollVoteError")));
    }
  }

  async function handleClosePoll(pollId: string) {
    try {
      const updatedMsg = await closePoll(pollId);
      mergeUpdatedMessage(updatedMsg);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.pollVoteError")));
    }
  }

  async function handleRenameGroup() {
    if (!activeConv || !titleDraft.trim()) return;
    try {
      const updated = await renameGroup(activeConv.id, titleDraft.trim());
      upsertConversation(updated);
      setEditingTitle(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.renameError")));
    }
  }

  async function handleUploadGroupAvatar(file: File) {
    if (!activeConv) return;
    try {
      const updated = await uploadGroupAvatar(activeConv.id, file);
      upsertConversation(updated);
      toast.success(t("messages.groupAvatarUpdated"));
    } catch (err) {
      toast.error(describeApiError(err, t("messages.avatarUploadError")));
    }
  }

  async function handleConfirmRemoveOrLeave() {
    if (!activeConv || !removeTarget) return;
    setRemovePending(true);
    try {
      await removeOrLeaveGroupMember(activeConv.id, removeTarget.id);
      if (removeTarget.isSelf) {
        removeConversation(activeConv.id);
        setSelectedId(null);
        setMobilePanel("list");
      } else {
        const refreshed = await getConversation(activeConv.id);
        upsertConversation(refreshed);
      }
      setRemoveTarget(null);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.removeMemberError")));
    } finally {
      setRemovePending(false);
    }
  }

  function applyMuteDuration(hours: number | null) {
    if (!activeConv) return;
    if (hours === null) {
      void toggleMute(activeConv.id, null);
      return;
    }
    const targetDate =
      hours === -1
        ? new Date("9999-12-31T23:59:59Z")
        : new Date(Date.now() + hours * 3600 * 1000);
    void toggleMute(activeConv.id, targetDate.toISOString());
  }

  const participantNicknames = useMemo(() => {
    const map: Record<string, string | null | undefined> = {};
    if (!activeConv) return map;
    for (const p of activeConv.participants) {
      map[p.user.id] = p.nickname;
    }
    return map;
  }, [activeConv]);

  if (!chatEnabled) {
    return (
      <div className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-8">
        <div className="border-border bg-surface max-w-md rounded-lg border p-6 text-center shadow-sm">
          <MessageCircleMore
            className="text-muted-foreground mx-auto size-8"
            aria-hidden
          />
          <h1 className="mt-3 text-base font-semibold">
            {t("messages.disabledTitle")}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("messages.disabledDescription")}
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) return null;

  const activeTitle = activeConv
    ? getConversationDisplayName(activeConv, currentUser.id)
    : "";
  const activeOther = activeConv
    ? getOtherDirectParticipant(activeConv, currentUser.id)
    : null;
  const effectiveThemeKey =
    previewThemeKey !== undefined ? previewThemeKey : activeConv?.theme_key;
  const convTheme = getChatTheme(effectiveThemeKey);
  const welcomeTheme =
    !convTheme && activeConv?.kind === "direct"
      ? getChatHeaderTheme(activeOther?.user.welcome_effect)
      : null;
  const isLightHeader = Boolean(
    (convTheme && convTheme.headerTextLight) ||
      (welcomeTheme && welcomeTheme.isLight),
  );
  const hasStyledHeader = Boolean(convTheme || welcomeTheme);
  const activeMyParticipant = activeConv?.participants.find(
    (p) => p.user.id === currentUser.id,
  );
  const canManageGroup =
    activeConv?.kind === "group" &&
    (activeMyParticipant?.role === "owner" ||
      activeMyParticipant?.role === "admin");

  const isStackedGroupAvatar =
    Boolean(activeConv) &&
    activeConv!.kind === "group" &&
    !activeConv!.avatar_url;
  const headerAvatarRingClass = hasStyledHeader
    ? isLightHeader
      ? "ring-black/15 dark:ring-white/25"
      : "ring-white/30"
    : "ring-surface";
  const centerHeaderIconBtnClass = cn(
    "focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
    hasStyledHeader
      ? isLightHeader
        ? "text-zinc-900/80 hover:bg-black/[0.06] hover:text-zinc-950 active:bg-black/[0.11] focus-visible:ring-zinc-900/60 dark:text-white/90 dark:hover:bg-white/12 dark:hover:text-white dark:active:bg-white/20"
        : "text-white/90 hover:bg-white/12 hover:text-white active:bg-white/20 focus-visible:ring-white/80"
      : "wh-chat-accent-text wh-chat-accent-hover",
  );

  function handleCenterDragEnter(event: DragEvent<HTMLElement>) {
    if (!activeConv || editingMsg || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDraggingFiles(true);
  }

  function handleCenterDragOver(event: DragEvent<HTMLElement>) {
    if (!activeConv || editingMsg || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDraggingFiles(true);
  }

  function handleCenterDragLeave() {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDraggingFiles(false);
    }
  }

  function handleCenterDrop(event: DragEvent<HTMLElement>) {
    if (!activeConv || editingMsg) return;
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFiles(false);
    if (event.dataTransfer?.files?.length) {
      composerRef.current?.addFiles(event.dataTransfer.files);
    }
  }

  const activeMediaItems =
    mediaTab === "images" ? mediaByTab.images : mediaByTab.files;
  const pinnedCount = Math.max(pins.length, activeConv?.pinned_count ?? 0);

  return (
    <TooltipProvider delayDuration={200} skipDelayDuration={300} disableHoverableContent>
      <div className="bg-background flex h-full min-h-0 w-full flex-1 overflow-hidden md:gap-3 md:p-3">
        {/* LEFT CARD: Conversations & Global Search */}
        <aside
          data-workspace-card="list"
          className={cn(
            "bg-surface-sunken/65 dark:bg-surface md:border-border flex min-h-0 w-full shrink-0 flex-col overflow-hidden md:w-72 md:rounded-lg md:border md:shadow-xs xl:w-80",
            mobilePanel !== "list" && "hidden md:flex",
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3.5 pb-2">
            <h1 className="text-xl font-bold tracking-tight">
              {t("messages.title")}
            </h1>
            <div className="flex items-center gap-1">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="text-foreground/80 hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground/[0.05] transition-colors duration-150 hover:bg-foreground/[0.09] active:bg-foreground/[0.13] focus-visible:ring-2 focus-visible:outline-none dark:bg-white/[0.06] dark:hover:bg-white/[0.12] dark:active:bg-white/[0.16]"
                        aria-label={t("messages.moreActions")}
                      >
                        <MoreHorizontal className="size-4" aria-hidden />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t("messages.moreActions")}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" className="min-w-52">
                  <DropdownMenuItem
                    onSelect={() => void handleDesktopNotifyToggle()}
                  >
                    {desktopNotifyPermission === "granted" &&
                    desktopNotifyEnabled ? (
                      <Bell className="text-primary size-4" aria-hidden />
                    ) : (
                      <BellOff className="size-4" aria-hidden />
                    )}
                    {desktopNotifyPermission === "granted" &&
                    desktopNotifyEnabled
                      ? t("messages.desktopNotifyOn")
                      : desktopNotifyPermission === "granted"
                        ? t("messages.desktopNotifyOff")
                        : t("messages.desktopNotifyEnable")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setSoundEnabled(!soundEnabled)}
                  >
                    {soundEnabled ? (
                      <Volume2 className="size-4" aria-hidden />
                    ) : (
                      <VolumeX className="size-4" aria-hidden />
                    )}
                    {soundEnabled
                      ? t("messages.soundOn")
                      : t("messages.soundOff")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setNewChatTab("group");
                      setNewChatOpen(true);
                    }}
                  >
                    <Users className="size-4" aria-hidden />
                    {t("messages.newGroup")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="text-foreground/80 hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground/[0.05] transition-colors duration-150 hover:bg-foreground/[0.09] active:bg-foreground/[0.13] focus-visible:ring-2 focus-visible:outline-none dark:bg-white/[0.06] dark:hover:bg-white/[0.12] dark:active:bg-white/[0.16]"
                    onClick={() => {
                      setNewChatTab("direct");
                      setNewChatOpen(true);
                    }}
                    aria-label={t("messages.newMessage")}
                  >
                    <SquarePen className="size-4" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("messages.newMessage")}</TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="shrink-0 space-y-2.5 px-4 pb-2.5">
            {desktopNotifyPermission === "default" && !promptDismissed ? (
              <div className="bg-primary-subtle/70 border-primary/20 flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs">
                <span className="text-foreground min-w-0 flex-1 leading-snug">
                  {t("messages.desktopNotifyPrompt")}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleRequestDesktopNotify()}
                    className="bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-ring cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {t("messages.desktopNotifyEnableBtn")}
                  </button>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("messages.close")}
                        onClick={() => setPromptDismissed(true)}
                        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-full p-0.5 transition-colors duration-150 hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("messages.close")}</TooltipContent>
                  </Tooltip>
                </div>
              </div>
            ) : !promptDismissed &&
              (desktopNotifyPermission === "denied" ||
                (desktopNotifyPermission === "unsupported" &&
                  desktopReason === "insecure_context")) ? (
              <div className="bg-surface-sunken border-border/70 flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px]">
                <span className="text-muted-foreground min-w-0 flex-1 leading-snug">
                  {desktopNotifyPermission === "denied"
                    ? t("messages.desktopNotifyBlocked")
                    : t("messages.desktopNotifyUnsupported")}
                </span>
                <button
                  type="button"
                  aria-label={t("messages.close")}
                  onClick={() => setPromptDismissed(true)}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-150 hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            ) : null}

            <div className="bg-surface-hover/85 focus-within:bg-surface-hover flex h-9 items-center gap-2 rounded-md border border-transparent px-3 transition-colors duration-150">
              <Search
                className="text-muted-foreground size-4 shrink-0"
                aria-hidden
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("messages.searchAllPlaceholder")}
                aria-label={t("messages.searchAllPlaceholder")}
                className="placeholder:text-muted-foreground w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(["all", "unread", "groups"] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setFilter(tabKey)}
                  className={cn(
                    "focus-visible:ring-ring cursor-pointer rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                    filter === tabKey
                      ? "bg-primary-subtle text-primary"
                      : "text-foreground/80 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] dark:hover:bg-white/[0.08]",
                  )}
                >
                  {t(`messages.filter_${tabKey}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {filteredConversations.length === 0 &&
            globalMessageHits.length === 0 &&
            userSearchHits.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium">
                  {t("messages.emptyListTitle")}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {t("messages.emptyListHint")}
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setNewChatTab("direct");
                    setNewChatOpen(true);
                  }}
                >
                  <SquarePen className="size-3.5" aria-hidden />
                  {t("messages.newMessage")}
                </Button>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {filteredConversations.map((conv) => {
                  const isSelected = conv.id === selectedId;
                  const title = getConversationDisplayName(conv, currentUser.id);
                  const preview = formatConversationPreview(
                    conv,
                    currentUser.id,
                    t,
                  );
                  const isUnread = conv.unread_count > 0;
                  const timeLabel = conv.last_message_at
                    ? formatRelative(conv.last_message_at, locale)
                    : "";
                  const lastMsg = conv.last_message;
                  const lastReadPartner =
                    !isUnread &&
                    lastMsg &&
                    lastMsg.sender_id === currentUser.id
                      ? conv.participants.find(
                          (p) =>
                            p.user.id !== currentUser.id &&
                            p.last_read_at &&
                            new Date(p.last_read_at).getTime() >=
                              new Date(lastMsg.created_at).getTime(),
                        )
                      : undefined;

                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(conv.id);
                          setMobilePanel("chat");
                          router.replace(
                            `/messages?c=${encodeURIComponent(conv.id)}`,
                          );
                        }}
                        className={cn(
                          "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                          isSelected
                            ? "bg-primary-subtle/75"
                            : "hover:bg-foreground/[0.05] active:bg-foreground/[0.09] dark:hover:bg-white/[0.07]",
                        )}
                      >
                        <ConversationAvatar
                          conversation={conv}
                          currentUserId={currentUser.id}
                          size="lg"
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "text-foreground block truncate text-[14px]",
                              isUnread ? "font-semibold" : "font-medium",
                            )}
                          >
                            {title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1 text-[13px]">
                            <span
                              className={cn(
                                "min-w-0 truncate",
                                isUnread
                                  ? "text-foreground font-semibold"
                                  : "text-muted-foreground",
                              )}
                            >
                              {preview}
                            </span>
                            {timeLabel ? (
                              <span className="text-muted-foreground shrink-0 text-xs">
                                · {timeLabel}
                              </span>
                            ) : null}
                          </span>
                        </span>

                        <span className="flex shrink-0 items-center gap-1.5 pl-1">
                          {conv.is_muted ? (
                            <BellOff
                              className="text-muted-foreground size-3.5 shrink-0"
                              aria-label={t("messages.muted")}
                            />
                          ) : null}
                          {isUnread ? (
                            <span
                              aria-label={String(conv.unread_count)}
                              className="bg-primary size-2.5 shrink-0 rounded-full"
                            />
                          ) : lastReadPartner ? (
                            <Avatar
                              name={lastReadPartner.user.full_name}
                              username={lastReadPartner.user.username}
                              src={versionedAvatarUrl(
                                lastReadPartner.user.avatar_url,
                                lastReadPartner.user.avatar_updated_at,
                              )}
                              crop={lastReadPartner.user.avatar_crop}
                              contentType={
                                lastReadPartner.user.avatar_content_type
                              }
                              className="size-3.5 text-[8px]"
                            />
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}

                {activeGlobalMessageHits.length > 0 ? (
                  <>
                    <li className="text-muted-foreground px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide">
                      {t("messages.messageMatches")}
                    </li>
                    {activeGlobalMessageHits.map((hit) => (
                      <li key={hit.message.id}>
                        <button
                          type="button"
                          onClick={() =>
                            void jumpToMessage(
                              hit.message.conversation_id,
                              hit.message.id,
                            )
                          }
                          className="focus-visible:ring-ring w-full cursor-pointer rounded-md px-3 py-2 text-left transition-colors duration-150 hover:bg-foreground/[0.05] active:bg-foreground/[0.09] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.07]"
                        >
                          <p className="truncate text-xs font-semibold">
                            {hit.conversation_title}
                          </p>
                          <p className="text-muted-foreground truncate text-xs">
                            {hit.message.body}
                          </p>
                        </button>
                      </li>
                    ))}
                  </>
                ) : null}

                {activeUserSearchHits.length > 0 ? (
                  <>
                    <li className="text-muted-foreground px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide">
                      {t("messages.peopleSection")}
                    </li>
                    {activeUserSearchHits.map((person) => (
                      <li key={person.id}>
                        <button
                          type="button"
                          onClick={() => {
                            void openDirectChat(person.id).then((conv) => {
                              if (conv) {
                                setSelectedId(conv.id);
                                setMobilePanel("chat");
                              }
                            });
                          }}
                          className="focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors duration-150 hover:bg-foreground/[0.05] active:bg-foreground/[0.09] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.07]"
                        >
                          <ChatUserAvatar user={person} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium">
                              {person.full_name.trim() || person.username}
                            </span>
                            <span className="text-muted-foreground block truncate text-[11px]">
                              @{person.username}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </>
                ) : null}
              </ul>
            )}
          </div>
        </aside>

        {/* CENTER CARD: Active Conversation */}
        <section
          data-workspace-card="chat"
          data-chat-theme={convTheme?.key}
          style={convTheme?.cssVars}
          onDragEnter={handleCenterDragEnter}
          onDragOver={handleCenterDragOver}
          onDragLeave={handleCenterDragLeave}
          onDrop={handleCenterDrop}
          className={cn(
            "bg-surface dark:bg-surface-raised/75 md:border-border relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:rounded-lg md:border md:shadow-sm",
            mobilePanel !== "chat" && "hidden md:flex",
          )}
        >
          {activeConv ? (
            <>
              <header
                data-welcome-theme={welcomeTheme?.effect}
                className={cn(
                  "border-border relative flex shrink-0 items-center justify-between gap-3 overflow-hidden border-b px-4 py-2.5 transition-colors duration-200",
                  convTheme
                    ? cn(
                        convTheme.headerBgClass,
                        convTheme.headerTextLight
                          ? "border-black/10 dark:border-white/10"
                          : "border-white/15",
                      )
                    : welcomeTheme
                      ? cn(
                          welcomeTheme.headerBgClass,
                          welcomeTheme.isLight
                            ? "border-black/10 text-rose-950 dark:border-white/10 dark:text-pink-50"
                            : "border-white/15 text-white",
                        )
                      : "bg-surface",
                )}
              >
                {convTheme ? (
                  <ChatThemeHeaderDecor
                    themeKey={convTheme.key}
                    isLightHeader={isLightHeader}
                  />
                ) : welcomeTheme ? (
                  <ChatHeaderWelcomeDecor theme={welcomeTheme} />
                ) : null}

                <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className={cn(centerHeaderIconBtnClass, "md:hidden")}
                        onClick={() => setMobilePanel("list")}
                        aria-label={t("messages.back")}
                      >
                        <ArrowLeft className="size-4" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("messages.back")}</TooltipContent>
                  </Tooltip>

                  {activeConv.kind === "direct" && activeOther ? (
                    <Link
                      href={`/users/${encodeURIComponent(activeOther.user.username)}`}
                      className={cn(
                        "group/header-user focus-visible:ring-ring -mx-1.5 inline-flex w-fit max-w-full min-w-0 items-center gap-2.5 rounded-md px-1.5 py-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                        hasStyledHeader
                          ? isLightHeader
                            ? "hover:bg-black/[0.06] active:bg-black/[0.11] dark:hover:bg-white/12 dark:active:bg-white/20"
                            : "hover:bg-white/12 active:bg-white/20 focus-visible:ring-white/80"
                          : "hover:bg-foreground/[0.06] active:bg-foreground/[0.10] dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]",
                      )}
                    >
                      <div
                        className={cn(
                          "inline-flex shrink-0 items-center justify-center rounded-full leading-none",
                          welcomeTheme
                            ? cn("ring-2", welcomeTheme.ringClass)
                            : convTheme &&
                              (isLightHeader
                                ? "ring-2 ring-black/15 dark:ring-white/25"
                                : "ring-2 ring-white/35"),
                        )}
                      >
                        <ConversationAvatar
                          conversation={activeConv}
                          currentUserId={currentUser.id}
                          size="md"
                          ringClassName={headerAvatarRingClass}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h2
                            className={cn(
                              "truncate text-[15px] leading-tight font-semibold underline-offset-2 group-hover/header-user:underline",
                              welcomeTheme?.mono && "font-mono",
                            )}
                          >
                            {activeTitle}
                          </h2>
                          {welcomeTheme ? (
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center justify-center rounded-full p-0.5",
                                welcomeTheme.isLight
                                  ? "bg-black/[0.08] text-rose-950 dark:bg-white/15 dark:text-pink-100"
                                  : "bg-white/20 text-white",
                              )}
                            >
                              <welcomeTheme.Icon
                                className="size-3.5"
                                aria-hidden
                              />
                            </span>
                          ) : null}
                        </div>
                        <p
                          className={cn(
                            "truncate text-xs",
                            hasStyledHeader
                              ? isLightHeader
                                ? "text-zinc-700 dark:text-white/75"
                                : "text-white/80"
                              : "text-muted-foreground",
                          )}
                        >
                          {formatPresenceLabel(activeOther?.user, locale, t)}
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <>
                      <div
                        className={cn(
                          "inline-flex shrink-0 items-center justify-center rounded-full leading-none",
                          !isStackedGroupAvatar &&
                            (welcomeTheme
                              ? cn("ring-2", welcomeTheme.ringClass)
                              : convTheme &&
                                (isLightHeader
                                  ? "ring-2 ring-black/15 dark:ring-white/25"
                                  : "ring-2 ring-white/35")),
                        )}
                      >
                        <ConversationAvatar
                          conversation={activeConv}
                          currentUserId={currentUser.id}
                          size="md"
                          ringClassName={headerAvatarRingClass}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h2
                            className={cn(
                              "truncate text-[15px] leading-tight font-semibold",
                              welcomeTheme?.mono && "font-mono",
                            )}
                          >
                            {activeTitle}
                          </h2>
                          {welcomeTheme ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  tabIndex={0}
                                  aria-label={t(welcomeTheme.effectLabelKey)}
                                  className={cn(
                                    "inline-flex shrink-0 items-center justify-center rounded-full p-0.5",
                                    welcomeTheme.isLight
                                      ? "bg-black/[0.08] text-rose-950 dark:bg-white/15 dark:text-pink-100"
                                      : "bg-white/20 text-white",
                                  )}
                                >
                                  <welcomeTheme.Icon
                                    className="size-3.5"
                                    aria-hidden
                                  />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {t(welcomeTheme.effectLabelKey)}
                              </TooltipContent>
                            </Tooltip>
                          ) : null}
                        </div>
                        <p
                          className={cn(
                            "truncate text-xs",
                            hasStyledHeader
                              ? isLightHeader
                                ? "text-zinc-700 dark:text-white/75"
                                : "text-white/80"
                              : "text-muted-foreground",
                          )}
                        >
                          {t("messages.memberCount", {
                            count: activeConv.participants.length,
                          })}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <div className="relative z-10 flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          centerHeaderIconBtnClass,
                          inChatSearchOpen &&
                            (hasStyledHeader
                              ? isLightHeader
                                ? "bg-black/[0.12] dark:bg-white/20"
                                : "bg-white/22"
                              : "wh-chat-accent-tint"),
                        )}
                        onClick={() => setInChatSearchOpen((v) => !v)}
                        aria-label={t("messages.searchInChat")}
                      >
                        <Search className="size-4" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {t("messages.searchInChat")}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className={cn(centerHeaderIconBtnClass, "lg:hidden")}
                        onClick={() => setMobilePanel("info")}
                        aria-label={t("messages.conversationInfo")}
                      >
                        <Info className="size-4" aria-hidden />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {t("messages.conversationInfo")}
                    </TooltipContent>
                  </Tooltip>
                </div>
              </header>

              {draggingFiles ? (
                <div className="wh-chat-accent-border bg-surface/92 pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center backdrop-blur-[2px]">
                  <Upload className="wh-chat-accent-text size-7" aria-hidden />
                  <p className="wh-chat-accent-text text-sm font-semibold">
                    {t("messages.dropFilesHint")}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t("messages.dropFilesSubhint", {
                      maxMb: MAX_CHAT_ATTACHMENT_MB,
                    })}
                  </p>
                </div>
              ) : null}

              <PinnedMessagesBar
                pins={pins}
                onJumpToMessage={(id) => void jumpToMessage(activeConv.id, id)}
                onOpenAll={() => setPinsDialogOpen(true)}
                onUnpin={(msg) => void handleTogglePin(msg)}
              />

              {inChatSearchOpen ? (
                <div className="border-border bg-surface-sunken shrink-0 space-y-2 border-b px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Input
                      value={inChatSearchQuery}
                      onChange={(e) => setInChatSearchQuery(e.target.value)}
                      placeholder={t("messages.searchInChatPlaceholder")}
                      leadingIcon={<Search className="size-3.5" />}
                      className="h-8 text-xs focus-visible:border-border focus-visible:ring-0"
                      autoFocus
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => {
                            setInChatSearchOpen(false);
                            setInChatSearchQuery("");
                          }}
                          aria-label={t("messages.close")}
                        >
                          <X className="size-4" aria-hidden />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("messages.close")}</TooltipContent>
                    </Tooltip>
                  </div>
                  {activeInChatHits.length > 0 ? (
                    <ul className="max-h-36 space-y-1 overflow-y-auto">
                      {activeInChatHits.map((hit) => (
                        <li key={hit.message.id}>
                          <button
                            type="button"
                            onClick={() =>
                              void jumpToMessage(activeConv.id, hit.message.id)
                            }
                            className="hover:bg-surface-hover focus-visible:ring-ring flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <span className="truncate">{hit.message.body}</span>
                            <span className="text-muted-foreground shrink-0 text-[10px]">
                              {formatRelative(hit.message.created_at, locale)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : inChatSearchQuery.trim() ? (
                    <p className="text-muted-foreground text-xs">
                      {t("messages.noMessagesFound")}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div
                className={cn(
                  "relative flex min-h-0 flex-1 flex-col overflow-hidden",
                  (convTheme || welcomeTheme) && "wh-chat-canvas",
                )}
              >
                <ChatCanvasBackdrop
                  themeKey={effectiveThemeKey}
                  welcomeMotif={
                    !effectiveThemeKey
                      ? (welcomeTheme?.motifVariant ?? null)
                      : null
                  }
                />
                <MessageTimeline
                  conversation={activeConv}
                  messages={messages}
                  currentUserId={currentUser.id}
                  typingUsers={typingByConversation[activeConv.id] ?? []}
                  loading={loadingMessages}
                  loadingOlder={loadingOlder}
                  hasMoreBefore={hasMoreBefore}
                  highlightedMessageId={highlightedId}
                  welcomeMotif={welcomeTheme?.motifVariant ?? null}
                  hideBackdrop
                  themeCssVars={convTheme?.cssVars}
                  onLoadOlder={handleLoadOlder}
                  onReply={(msg) => {
                    setEditingMsg(null);
                    setReplyTo(msg);
                  }}
                  onEdit={(msg) => {
                    setReplyTo(null);
                    setEditingMsg(msg);
                  }}
                  onUnsend={handleUnsend}
                  onToggleReaction={handleToggleReaction}
                  onTogglePin={handleTogglePin}
                  onForward={(msg) => setForwardTarget(msg)}
                  onJumpToMessage={(id) => void jumpToMessage(activeConv.id, id)}
                  onVotePoll={handleVotePoll}
                  onAddPollOption={handleAddPollOption}
                  onClosePoll={handleClosePoll}
                />

                <MessageComposer
                  ref={composerRef}
                  disableDropZone
                  conversationKind={activeConv.kind}
                  themed={Boolean(convTheme)}
                  quickEmoji={convTheme?.quickEmoji}
                  themeCssVars={convTheme?.cssVars}
                  replyTo={replyTo}
                  editingMessage={editingMsg}
                  participants={activeConv.participants.map((p) => p.user)}
                  participantNicknames={participantNicknames}
                  currentUserId={currentUser.id}
                  onCancelReplyOrEdit={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                  }}
                  onSend={handleSend}
                  onSaveEdit={handleSaveEdit}
                  onTypingChange={(typing) => sendTyping(activeConv.id, typing)}
                  onCreatePoll={() => setPollDialogOpen(true)}
                />
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="bg-surface-sunken text-primary flex size-14 items-center justify-center rounded-full">
                <MessageCircleMore className="size-7" aria-hidden />
              </span>
              <h2 className="mt-4 text-base font-semibold">
                {t("messages.selectConversationTitle")}
              </h2>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                {t("messages.selectConversationHint")}
              </p>
              <Button
                type="button"
                variant="primary"
                className="mt-4"
                onClick={() => {
                  setNewChatTab("direct");
                  setNewChatOpen(true);
                }}
              >
                <SquarePen className="size-4" aria-hidden />
                {t("messages.newMessage")}
              </Button>
            </div>
          )}
        </section>

        {/* RIGHT CARD: Conversation Info, Customize Chat, Members & Shared Media */}
        {activeConv ? (
          <aside
            data-workspace-card="info"
            data-chat-theme={convTheme?.key}
            data-welcome-theme={welcomeTheme?.effect}
            style={convTheme?.cssVars}
            className={cn(
              convTheme
                ? "bg-surface dark:bg-surface-raised/75"
                : "bg-surface-sunken/65 dark:bg-surface",
              "md:border-border flex min-h-0 w-full shrink-0 flex-col overflow-hidden md:rounded-lg md:border md:shadow-xs lg:w-72 xl:w-80",
              mobilePanel === "info" ? "flex" : "hidden lg:flex",
            )}
          >
            <div
              className={cn(
                "border-border relative flex shrink-0 items-center justify-between overflow-hidden border-b px-4 py-3 lg:hidden",
                convTheme
                  ? cn(
                      convTheme.headerBgClass,
                      convTheme.headerTextLight
                        ? "border-black/10 dark:border-white/10"
                        : "border-white/15",
                    )
                  : welcomeTheme
                    ? cn(
                        welcomeTheme.headerBgClass,
                        welcomeTheme.isLight
                          ? "border-black/10 text-rose-950 dark:border-white/10 dark:text-pink-50"
                          : "border-white/15 text-white",
                      )
                    : "",
              )}
            >
              {convTheme ? (
                <ChatThemeHeaderDecor
                  themeKey={convTheme.key}
                  isLightHeader={isLightHeader}
                />
              ) : welcomeTheme ? (
                <ChatHeaderWelcomeDecor theme={welcomeTheme} />
              ) : null}
              <button
                type="button"
                onClick={() => setMobilePanel("chat")}
                className={cn(
                  "relative z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                  hasStyledHeader
                    ? isLightHeader
                      ? "text-zinc-900/80 hover:bg-black/[0.06] hover:text-zinc-950 active:bg-black/[0.11] focus-visible:ring-zinc-900/60 dark:text-white/90 dark:hover:bg-white/12 dark:hover:text-white dark:active:bg-white/20"
                      : "text-white/90 hover:bg-white/12 hover:text-white active:bg-white/20 focus-visible:ring-white/80"
                    : "text-foreground hover:bg-foreground/[0.06] focus-visible:ring-ring dark:hover:bg-white/[0.08]",
                )}
              >
                <ArrowLeft className="size-4" aria-hidden />
                {t("messages.back")}
              </button>
              <span className="relative z-10 text-sm font-semibold">
                {t("messages.conversationInfo")}
              </span>
              <span className="relative z-10 w-12" />
            </div>

            <div
              className={cn(
                "min-h-0 flex-1 overflow-y-auto",
                convTheme && "wh-chat-canvas",
              )}
            >
              {hasStyledHeader ? (
                <div
                  className={cn(
                    "relative h-16 w-full shrink-0 overflow-hidden border-b",
                    convTheme
                      ? cn(
                          convTheme.headerBgClass,
                          convTheme.headerTextLight
                            ? "border-black/10 dark:border-white/10"
                            : "border-white/15",
                        )
                      : welcomeTheme
                        ? cn(
                            welcomeTheme.headerBgClass,
                            welcomeTheme.isLight
                              ? "border-black/10 text-rose-950 dark:border-white/10 dark:text-pink-50"
                              : "border-white/15 text-white",
                          )
                        : "",
                  )}
                  aria-hidden
                >
                  {convTheme ? (
                    <ChatThemeHeaderDecor
                      themeKey={convTheme.key}
                      isLightHeader={isLightHeader}
                    />
                  ) : welcomeTheme ? (
                    <ChatHeaderWelcomeDecor theme={welcomeTheme} />
                  ) : null}
                </div>
              ) : null}

              {/* Top Profile Header */}
              <div
                className={cn(
                  "flex flex-col items-center px-4 pb-4 text-center",
                  hasStyledHeader ? "relative z-10 pt-0" : "pt-5",
                )}
              >
                <div
                  className={cn(
                    "relative",
                    hasStyledHeader && "-mt-10",
                  )}
                >
                  <ConversationAvatar
                    conversation={activeConv}
                    currentUserId={currentUser.id}
                    size="2xl"
                    ringClassName="ring-surface"
                    className={cn(
                      hasStyledHeader &&
                        !isStackedGroupAvatar &&
                        "ring-surface rounded-full ring-2",
                    )}
                  />
                  {canManageGroup ? (
                    <>
                      <input
                        ref={groupAvatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadGroupAvatar(file);
                          e.target.value = "";
                        }}
                      />
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => groupAvatarInputRef.current?.click()}
                            aria-label={t("messages.changeGroupAvatar")}
                            className="border-border bg-surface text-foreground hover:bg-surface-hover focus-visible:ring-ring absolute right-0 bottom-0 cursor-pointer rounded-full border p-1.5 shadow-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <Camera className="size-3.5" aria-hidden />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t("messages.changeGroupAvatar")}
                        </TooltipContent>
                      </Tooltip>
                    </>
                  ) : null}
                </div>

                {editingTitle && activeConv.kind === "group" ? (
                  <div className="mt-3 flex w-full items-center gap-1.5">
                    <Input
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      className="h-8 text-xs focus-visible:border-border focus-visible:ring-0"
                      maxLength={120}
                      autoFocus
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => void handleRenameGroup()}
                          aria-label={t("messages.save")}
                          className={cn(
                            "focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md transition-opacity duration-150 focus-visible:ring-2 focus-visible:outline-none",
                            convTheme
                              ? "wh-chat-accent-bg hover:opacity-85 active:opacity-75"
                              : "bg-primary text-primary-foreground hover:bg-primary-hover",
                          )}
                        >
                          <Check className="size-3.5" aria-hidden />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("messages.save")}</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 shrink-0"
                          onClick={() => setEditingTitle(false)}
                          aria-label={t("messages.cancel")}
                        >
                          <X className="size-3.5" aria-hidden />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("messages.cancel")}</TooltipContent>
                    </Tooltip>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center gap-1.5">
                    <h3 className="text-base font-semibold">{activeTitle}</h3>
                    {canManageGroup ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={t("messages.renameGroup")}
                            onClick={() => {
                              setTitleDraft(activeConv.title ?? "");
                              setEditingTitle(true);
                            }}
                            className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring cursor-pointer rounded p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t("messages.renameGroup")}
                        </TooltipContent>
                      </Tooltip>
                    ) : null}
                  </div>
                )}

                <p className="text-muted-foreground mt-0.5 text-xs">
                  {activeConv.kind === "direct"
                    ? formatPresenceLabel(activeOther?.user, locale, t)
                    : t("messages.memberCount", {
                        count: activeConv.participants.length,
                      })}
                </p>

                {/* Quick circular action buttons */}
                <div className="mt-4 flex items-start justify-center gap-5">
                  {activeConv.kind === "direct" && activeOther ? (
                    <Link
                      href={`/users/${encodeURIComponent(activeOther.user.username)}`}
                      aria-label={t("messages.viewProfile")}
                      className="group/action flex w-16 flex-col items-center gap-1.5 text-center focus-visible:outline-none"
                    >
                      <span
                        className={cn(
                          "group-focus-visible/action:ring-ring flex size-9 items-center justify-center rounded-full transition-all duration-150 group-focus-visible/action:ring-2",
                          convTheme
                            ? "wh-chat-accent-tint wh-chat-accent-text group-hover/action:opacity-85 group-active/action:opacity-75"
                            : "text-foreground bg-foreground/[0.06] group-hover/action:bg-foreground/[0.10] group-active/action:bg-foreground/[0.14] dark:bg-white/[0.08] dark:group-hover/action:bg-white/[0.14] dark:group-active/action:bg-white/[0.18]",
                        )}
                      >
                        <UserRound className="size-4" aria-hidden />
                      </span>
                      <span
                        aria-hidden
                        className="text-muted-foreground group-hover/action:text-foreground text-[11px] leading-tight font-medium"
                      >
                        {t("messages.profileShort")}
                      </span>
                    </Link>
                  ) : null}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={
                          activeConv.is_muted
                            ? t("messages.unmute")
                            : t("messages.mute")
                        }
                        className="group/action flex w-16 cursor-pointer flex-col items-center gap-1.5 text-center focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            "group-focus-visible/action:ring-ring flex size-9 items-center justify-center rounded-full transition-all duration-150 group-focus-visible/action:ring-2",
                            convTheme
                              ? "wh-chat-accent-tint wh-chat-accent-text group-hover/action:opacity-85 group-active/action:opacity-75"
                              : "text-foreground bg-foreground/[0.06] group-hover/action:bg-foreground/[0.10] group-active/action:bg-foreground/[0.14] dark:bg-white/[0.08] dark:group-hover/action:bg-white/[0.14] dark:group-active/action:bg-white/[0.18]",
                          )}
                        >
                          {activeConv.is_muted ? (
                            <Bell className="size-4" aria-hidden />
                          ) : (
                            <BellOff className="size-4" aria-hidden />
                          )}
                        </span>
                        <span
                          aria-hidden
                          className="text-muted-foreground group-hover/action:text-foreground text-[11px] leading-tight font-medium"
                        >
                          {activeConv.is_muted
                            ? t("messages.unmute")
                            : t("messages.muteShort")}
                        </span>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center">
                      {activeConv.is_muted ? (
                        <DropdownMenuItem
                          onClick={() => applyMuteDuration(null)}
                        >
                          {t("messages.unmute")}
                        </DropdownMenuItem>
                      ) : (
                        <>
                          <DropdownMenuItem
                            onClick={() => applyMuteDuration(0.25)}
                          >
                            {t("messages.mute15m")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => applyMuteDuration(1)}
                          >
                            {t("messages.mute1h")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => applyMuteDuration(8)}
                          >
                            {t("messages.mute8h")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => applyMuteDuration(24)}
                          >
                            {t("messages.mute24h")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => applyMuteDuration(-1)}
                          >
                            {t("messages.muteForever")}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <button
                    type="button"
                    aria-label={t("messages.searchShort")}
                    onClick={() => {
                      setInChatSearchOpen(true);
                      setMobilePanel("chat");
                    }}
                    className="group/action flex w-16 cursor-pointer flex-col items-center gap-1.5 text-center focus-visible:outline-none"
                  >
                    <span
                      className={cn(
                        "group-focus-visible/action:ring-ring flex size-9 items-center justify-center rounded-full transition-all duration-150 group-focus-visible/action:ring-2",
                        convTheme
                          ? "wh-chat-accent-tint wh-chat-accent-text group-hover/action:opacity-85 group-active/action:opacity-75"
                          : "text-foreground bg-foreground/[0.06] group-hover/action:bg-foreground/[0.10] group-active/action:bg-foreground/[0.14] dark:bg-white/[0.08] dark:group-hover/action:bg-white/[0.14] dark:group-active/action:bg-white/[0.18]",
                      )}
                    >
                      <Search className="size-4" aria-hidden />
                    </span>
                    <span
                      aria-hidden
                      className="text-muted-foreground group-hover/action:text-foreground text-[11px] leading-tight font-medium"
                    >
                      {t("messages.searchShort")}
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-1 px-2.5 pb-4">
                {/* Section 1: Chat info (Pinned messages) */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSections((s) => ({ ...s, info: !s.info }))
                    }
                    className={cn(
                      "focus-visible:ring-ring flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      convTheme
                        ? "wh-chat-accent-hover"
                        : "hover:bg-foreground/[0.05] dark:hover:bg-white/[0.07]",
                    )}
                  >
                    <span>{t("messages.chatInfoSection")}</span>
                    <ChevronDown
                      className={cn(
                        "text-muted-foreground size-4 transition-transform duration-150",
                        !openSections.info && "-rotate-90",
                      )}
                      aria-hidden
                    />
                  </button>
                  {openSections.info ? (
                    <div className="space-y-0.5 pl-1">
                      <button
                        type="button"
                        onClick={() => setPinsDialogOpen(true)}
                        className={cn(
                          "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          convTheme
                            ? "wh-chat-accent-hover"
                            : "hover:bg-foreground/[0.05] active:bg-foreground/[0.09] dark:hover:bg-white/[0.07]",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-full",
                            convTheme
                              ? "wh-chat-accent-tint wh-chat-accent-text"
                              : "bg-surface-sunken",
                          )}
                        >
                          <Pin className="size-3.5" aria-hidden />
                        </span>
                        <span className="flex-1">
                          {t("messages.pinnedMessagesTitle")}
                        </span>
                        {pinnedCount > 0 ? (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              convTheme
                                ? "wh-chat-accent-tint wh-chat-accent-text"
                                : "bg-surface-sunken text-muted-foreground",
                            )}
                          >
                            {pinnedCount}
                          </span>
                        ) : null}
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Section 2: Customize chat (Theme & Nicknames) */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSections((s) => ({
                        ...s,
                        customize: !s.customize,
                      }))
                    }
                    className={cn(
                      "focus-visible:ring-ring flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      convTheme
                        ? "wh-chat-accent-hover"
                        : "hover:bg-foreground/[0.05] dark:hover:bg-white/[0.07]",
                    )}
                  >
                    <span>{t("messages.customizeChatSection")}</span>
                    <ChevronDown
                      className={cn(
                        "text-muted-foreground size-4 transition-transform duration-150",
                        !openSections.customize && "-rotate-90",
                      )}
                      aria-hidden
                    />
                  </button>
                  {openSections.customize ? (
                    <div className="space-y-0.5 pl-1">
                      <button
                        type="button"
                        onClick={() => setThemeDialogOpen(true)}
                        className={cn(
                          "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          convTheme
                            ? "wh-chat-accent-hover"
                            : "hover:bg-foreground/[0.05] active:bg-foreground/[0.09] dark:hover:bg-white/[0.07]",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-full",
                            convTheme
                              ? "wh-chat-accent-tint wh-chat-accent-text"
                              : "bg-surface-sunken",
                          )}
                        >
                          <Palette className="size-3.5" aria-hidden />
                        </span>
                        <span className="flex-1">
                          {t("messages.changeTheme")}
                        </span>
                        <span
                          className="border-border size-4 shrink-0 rounded-full border"
                          style={{
                            background: convTheme
                              ? convTheme.swatchBackground
                              : "var(--primary)",
                          }}
                          aria-hidden
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setNicknamesDialogOpen(true)}
                        className={cn(
                          "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          convTheme
                            ? "wh-chat-accent-hover"
                            : "hover:bg-foreground/[0.05] active:bg-foreground/[0.09] dark:hover:bg-white/[0.07]",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-full",
                            convTheme
                              ? "wh-chat-accent-tint wh-chat-accent-text"
                              : "bg-surface-sunken",
                          )}
                        >
                          <UserPen className="size-3.5" aria-hidden />
                        </span>
                        <span className="flex-1">
                          {t("messages.nicknamesTitle")}
                        </span>
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Section 3: Group members */}
                {activeConv.kind === "group" ? (
                  <div>
                    <div className="flex items-center justify-between pr-1">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSections((s) => ({
                            ...s,
                            members: !s.members,
                          }))
                        }
                        className={cn(
                          "focus-visible:ring-ring flex flex-1 cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          convTheme
                            ? "wh-chat-accent-hover"
                            : "hover:bg-foreground/[0.05] dark:hover:bg-white/[0.07]",
                        )}
                      >
                        <span>
                          {t("messages.membersHeading", {
                            count: activeConv.participants.length,
                          })}
                        </span>
                        <ChevronDown
                          className={cn(
                            "text-muted-foreground size-4 transition-transform duration-150",
                            !openSections.members && "-rotate-90",
                          )}
                          aria-hidden
                        />
                      </button>
                      {canManageGroup ? (
                        <button
                          type="button"
                          onClick={() => setAddMembersOpen(true)}
                          className={cn(
                            "focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                            convTheme
                              ? "wh-chat-accent-text wh-chat-accent-hover"
                              : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                          )}
                        >
                          <UserPlus className="size-3.5" aria-hidden />
                          {t("messages.add")}
                        </button>
                      ) : null}
                    </div>

                    {openSections.members ? (
                      <div className="px-1.5 pt-1">
                        <ul className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                          {activeConv.participants.map((part) => {
                            const name = getParticipantDisplayName(part);
                            const canKick =
                              part.user.id !== currentUser.id &&
                              (activeMyParticipant?.role === "owner" ||
                                (activeMyParticipant?.role === "admin" &&
                                  part.role === "member"));
                            return (
                              <li
                                key={part.user.id}
                                className="flex items-center gap-2 rounded-md px-1 py-1"
                              >
                                <ChatUserAvatar user={part.user} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <Link
                                    href={`/users/${encodeURIComponent(part.user.username)}`}
                                    className={cn(
                                      "block truncate text-xs font-medium",
                                      convTheme
                                        ? "hover:underline"
                                        : "hover:text-primary",
                                    )}
                                  >
                                    {name}
                                  </Link>
                                  {part.role !== "member" ? (
                                    <span className="text-muted-foreground block text-[10px]">
                                      {part.role === "owner"
                                        ? t("messages.roleOwner")
                                        : t("messages.roleAdmin")}
                                    </span>
                                  ) : null}
                                </div>
                                {canKick ? (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRemoveTarget({
                                            id: part.user.id,
                                            name,
                                            isSelf: false,
                                          })
                                        }
                                        aria-label={t("messages.removeMember")}
                                        className="text-muted-foreground hover:bg-danger-bg hover:text-danger focus-visible:ring-ring cursor-pointer rounded p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                                      >
                                        <Trash2
                                          className="size-3.5"
                                          aria-hidden
                                        />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      {t("messages.removeMember")}
                                    </TooltipContent>
                                  </Tooltip>
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:bg-danger-bg hover:text-danger mt-2 w-full justify-start"
                          onClick={() =>
                            setRemoveTarget({
                              id: currentUser.id,
                              name:
                                currentUser.full_name || currentUser.username,
                              isSelf: true,
                            })
                          }
                        >
                          <LogOut className="size-3.5" aria-hidden />
                          {t("messages.leaveGroup")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Section 4: Shared Media & Files */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSections((s) => ({ ...s, media: !s.media }))
                    }
                    className={cn(
                      "focus-visible:ring-ring flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      convTheme
                        ? "wh-chat-accent-hover"
                        : "hover:bg-foreground/[0.05] dark:hover:bg-white/[0.07]",
                    )}
                  >
                    <span>{t("messages.sharedMediaSection")}</span>
                    <ChevronDown
                      className={cn(
                        "text-muted-foreground size-4 transition-transform duration-150",
                        !openSections.media && "-rotate-90",
                      )}
                      aria-hidden
                    />
                  </button>

                  {openSections.media ? (
                    <div className="px-1.5 pt-1.5">
                      <div className="mb-2.5 flex items-center gap-1">
                        {(["images", "files"] as const).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => {
                              setMediaTab(kind);
                              void loadMedia(activeConv.id, kind);
                            }}
                            className={cn(
                              "focus-visible:ring-ring cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                              mediaTab === kind
                                ? convTheme
                                  ? "wh-chat-accent-tint wh-chat-accent-text"
                                  : "bg-primary-subtle text-primary"
                                : convTheme
                                  ? "text-muted-foreground wh-chat-accent-hover hover:text-foreground"
                                  : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                            )}
                          >
                            {kind === "images"
                              ? t("messages.sharedImages")
                              : t("messages.sharedFiles")}
                          </button>
                        ))}
                      </div>

                      {activeMediaItems.length === 0 ? (
                        <p className="text-muted-foreground py-4 text-center text-xs">
                          {mediaTab === "images"
                            ? t("messages.noSharedImages")
                            : t("messages.noSharedFiles")}
                        </p>
                      ) : mediaTab === "images" ? (
                        <div className="grid grid-cols-3 gap-1.5">
                          {activeMediaItems.map((img, index) => (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() => setLightboxIndex(index)}
                              className="hover:opacity-90 focus-visible:ring-ring aspect-square cursor-pointer overflow-hidden rounded-md transition-opacity duration-150 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <img
                                src={img.content_url}
                                alt={img.filename}
                                className="size-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {activeMediaItems.map((file) => (
                            <li key={file.id}>
                              <a
                                href={file.content_url}
                                download={file.filename}
                                className={cn(
                                  "border-border focus-visible:ring-ring flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                  convTheme
                                    ? "wh-chat-accent-hover"
                                    : "hover:bg-surface-hover",
                                )}
                              >
                                <FileIcon
                                  className={cn(
                                    "size-4 shrink-0",
                                    convTheme
                                      ? "wh-chat-accent-text"
                                      : "text-primary",
                                  )}
                                  aria-hidden
                                />
                                <span className="min-w-0 flex-1 truncate font-medium">
                                  {file.filename}
                                </span>
                                <Download
                                  className="text-muted-foreground size-3.5 shrink-0"
                                  aria-hidden
                                />
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </aside>
        ) : null}

        <NewChatDialog
          open={newChatOpen}
          onOpenChange={setNewChatOpen}
          initialTab={newChatTab}
          onCreated={(conv) => {
            setSelectedId(conv.id);
            setMobilePanel("chat");
            router.replace(`/messages?c=${encodeURIComponent(conv.id)}`);
          }}
        />

        {activeConv ? (
          <>
            <ChatThemeDialog
              conversation={activeConv}
              open={themeDialogOpen}
              onOpenChange={(nextOpen) => {
                setThemeDialogOpen(nextOpen);
                if (!nextOpen) setPreviewThemeKey(undefined);
              }}
              onPreviewChange={setPreviewThemeKey}
              onUpdated={(updated) => {
                setSelectedConversation(updated);
                upsertConversation(updated);
              }}
            />
            <ChatNicknamesDialog
              conversation={activeConv}
              open={nicknamesDialogOpen}
              onOpenChange={setNicknamesDialogOpen}
              onUpdated={(updated) => {
                setSelectedConversation(updated);
                upsertConversation(updated);
              }}
            />
            <CreatePollDialog
              conversationId={activeConv.id}
              open={pollDialogOpen}
              onOpenChange={setPollDialogOpen}
              themeCssVars={convTheme?.cssVars}
              onCreated={(msg) => {
                setMessages((prev) =>
                  prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
                );
              }}
            />
            <PinnedMessagesDialog
              conversation={activeConv}
              pins={pins}
              open={pinsDialogOpen}
              onOpenChange={setPinsDialogOpen}
              onJumpToMessage={(id) => void jumpToMessage(activeConv.id, id)}
              onUnpin={(msg) => void handleTogglePin(msg)}
            />
          </>
        ) : null}

        <ForwardMessageDialog
          message={forwardTarget}
          open={Boolean(forwardTarget)}
          onOpenChange={(open) => {
            if (!open) setForwardTarget(null);
          }}
        />

        {activeConv && activeConv.kind === "group" ? (
          <GroupMembersDialog
            conversation={activeConv}
            open={addMembersOpen}
            onOpenChange={setAddMembersOpen}
            onUpdated={upsertConversation}
          />
        ) : null}

        <ConfirmDialog
          open={Boolean(removeTarget)}
          onOpenChange={(open) => {
            if (!open && !removePending) setRemoveTarget(null);
          }}
          title={
            removeTarget?.isSelf
              ? t("messages.leaveGroupConfirmTitle")
              : t("messages.removeMemberConfirmTitle")
          }
          description={
            removeTarget?.isSelf
              ? t("messages.leaveGroupConfirmDescription")
              : t("messages.removeMemberConfirmDescription", {
                  name: removeTarget?.name ?? "",
                })
          }
          confirmLabel={
            removeTarget?.isSelf
              ? t("messages.leaveGroup")
              : t("messages.removeMember")
          }
          cancelLabel={t("messages.cancel")}
          destructive
          pending={removePending}
          onConfirm={() => void handleConfirmRemoveOrLeave()}
        />

        {mediaTab === "images" ? (
          <MessageImageLightbox
            images={mediaByTab.images}
            activeIndex={lightboxIndex}
            onChangeIndex={setLightboxIndex}
            onClose={() => setLightboxIndex(null)}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
