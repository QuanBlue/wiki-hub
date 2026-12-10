"use client";

import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  Download,
  ExternalLink,
  File as FileIcon,
  Info,
  LogOut,
  MessageCircle,
  PanelRightClose,
  Pencil,
  Search,
  SquarePen,
  Trash2,
  UserPlus,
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
} from "react";
import { toast } from "sonner";

import {
  ChatHeaderWelcomeDecor,
  getChatHeaderTheme,
} from "@/components/messages/chat-header-theme";
import {
  ChatUserAvatar,
  ConversationAvatar,
} from "@/components/messages/conversation-avatar";
import { GroupMembersDialog } from "@/components/messages/group-members-dialog";
import { MessageComposer } from "@/components/messages/message-composer";
import { MessageImageLightbox } from "@/components/messages/message-image-lightbox";
import {
  getConversationDisplayName,
  getOtherDirectParticipant,
  useMessages,
} from "@/components/messages/messages-provider";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { NewChatDialog } from "@/components/messages/new-chat-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import {
  editMessage,
  getConversation,
  listConversationMedia,
  listMessages,
  removeOrLeaveGroupMember,
  renameGroup,
  searchChatUsers,
  searchMessages,
  sendMessage,
  toggleReaction,
  unsendMessage,
  uploadGroupAvatar,
  type ConversationFilter,
} from "@/lib/messages/api";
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
  ChatSearchHit,
  ChatUser,
} from "@/types/api";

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

  async function handleDesktopNotifyToggle() {
    const perm = await toggleDesktopNotify();
    if (perm === "denied") {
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
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState("");
  const [inChatHits, setInChatHits] = useState<ChatSearchHit[]>([]);

  const [infoOpen, setInfoOpen] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<"list" | "chat" | "info">(
    initialConversationId || initialUsername ? "chat" : "list",
  );
  const [mediaTab, setMediaTab] = useState<"images" | "files">("images");
  const [mediaItems, setMediaItems] = useState<ChatAttachment[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatTab, setNewChatTab] = useState<"direct" | "group">("direct");
  const [addMembersOpen, setAddMembersOpen] = useState(false);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [removeTarget, setRemoveTarget] = useState<{
    id: string;
    name: string;
    isSelf: boolean;
  } | null>(null);
  const [removePending, setRemovePending] = useState(false);

  const groupAvatarInputRef = useRef<HTMLInputElement>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const initUserHandledRef = useRef(false);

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
        setMessages(page.items);
        setHasMoreBefore(page.has_more_before);
        const last = page.items[page.items.length - 1];
        if (last) {
          void markConversationRead(convId, last.id);
        }
      } catch {
        setMessages([]);
      } finally {
        setLoadingMessages(false);
      }
    },
    [markConversationRead],
  );

  const loadMedia = useCallback(
    async (convId: string, kind: "images" | "files") => {
      try {
        const items = await listConversationMedia(convId, kind, 40, 0);
        setMediaItems(items);
      } catch {
        setMediaItems([]);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (!selectedId || !chatEnabled) {
        setMessages([]);
        setMediaItems([]);
        return;
      }
      setReplyTo(null);
      setEditingMsg(null);
      setEditingTitle(false);
      setInChatSearchOpen(false);
      setInChatSearchQuery("");
      void loadConversationMessages(selectedId);
      void loadMedia(selectedId, mediaTab);
    });
    return () => {
      active = false;
    };
  }, [chatEnabled, loadConversationMessages, loadMedia, mediaTab, selectedId]);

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
        void loadMedia(selectedId, mediaTab);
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
          void loadMedia(selectedId, mediaTab);
        }
      } else if (
        event.type === "message.updated" ||
        event.type === "message.deleted"
      ) {
        setMessages((prev) =>
          prev.map((m) => (m.id === event.message.id ? event.message : m)),
        );
        if (event.type === "message.deleted") {
          void loadMedia(selectedId, mediaTab);
        }
      } else if (event.type === "reaction.updated") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id ? { ...m, reactions: event.reactions } : m,
          ),
        );
      }
    });
  }, [
    currentUser?.id,
    loadConversationMessages,
    loadMedia,
    markConversationRead,
    mediaTab,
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
            p.user.full_name.toLowerCase().includes(term)),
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
        void loadMedia(activeConv.id, mediaTab);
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
        void loadMedia(activeConv.id, mediaTab);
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

  if (!chatEnabled) {
    return (
      <div className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-8">
        <div className="border-border bg-surface max-w-md rounded-xl border p-6 text-center shadow-sm">
          <MessageCircle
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
  const headerTheme =
    activeConv?.kind === "direct"
      ? getChatHeaderTheme(activeOther?.user.welcome_effect)
      : null;
  const activeMyParticipant = activeConv?.participants.find(
    (p) => p.user.id === currentUser.id,
  );
  const canManageGroup =
    activeConv?.kind === "group" &&
    (activeMyParticipant?.role === "owner" ||
      activeMyParticipant?.role === "admin");

  return (
    <div className="bg-background flex h-full min-h-0 w-full flex-1 overflow-hidden">
      {/* LEFT PANE: Conversations & Global Search */}
      <aside
        className={cn(
          "border-border bg-surface flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-r md:w-72 xl:w-80",
          mobilePanel !== "list" && "hidden md:flex",
        )}
      >
        <div className="border-border flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
          <h1 className="text-base font-semibold tracking-tight">
            {t("messages.title")}
          </h1>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void handleDesktopNotifyToggle()}
              aria-label={
                desktopNotifyPermission === "granted" && desktopNotifyEnabled
                  ? t("messages.desktopNotifyOn")
                  : desktopNotifyPermission === "granted"
                    ? t("messages.desktopNotifyOff")
                    : t("messages.desktopNotifyEnable")
              }
              title={
                desktopNotifyPermission === "granted" && desktopNotifyEnabled
                  ? t("messages.desktopNotifyOn")
                  : desktopNotifyPermission === "granted"
                    ? t("messages.desktopNotifyOff")
                    : t("messages.desktopNotifyEnable")
              }
            >
              {desktopNotifyPermission === "granted" && desktopNotifyEnabled ? (
                <Bell className="text-primary size-4" aria-hidden />
              ) : (
                <BellOff className="size-4" aria-hidden />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSoundEnabled(!soundEnabled)}
              aria-label={
                soundEnabled ? t("messages.soundOn") : t("messages.soundOff")
              }
              title={
                soundEnabled ? t("messages.soundOn") : t("messages.soundOff")
              }
            >
              {soundEnabled ? (
                <Volume2 className="size-4" aria-hidden />
              ) : (
                <VolumeX className="size-4" aria-hidden />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                setNewChatTab("group");
                setNewChatOpen(true);
              }}
              aria-label={t("messages.newGroup")}
              title={t("messages.newGroup")}
            >
              <Users className="size-4" aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                setNewChatTab("direct");
                setNewChatOpen(true);
              }}
              aria-label={t("messages.newMessage")}
              title={t("messages.newMessage")}
            >
              <SquarePen className="size-4" aria-hidden />
            </Button>
          </div>
        </div>

        <div className="border-border shrink-0 space-y-2 border-b px-3 py-2.5">
          {desktopNotifyPermission === "default" && !promptDismissed ? (
            <div className="bg-primary-subtle/70 border-primary/20 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs">
              <span className="text-foreground min-w-0 truncate">
                {t("messages.desktopNotifyPrompt")}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void requestDesktopNotify()}
                  className="bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-ring cursor-pointer rounded px-2 py-0.5 font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  {t("messages.desktopNotifyEnableBtn")}
                </button>
                <button
                  type="button"
                  aria-label={t("messages.close")}
                  onClick={() => setPromptDismissed(true)}
                  className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-0.5 transition-colors duration-150"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          ) : null}
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("messages.searchAllPlaceholder")}
            leadingIcon={<Search className="size-4" />}
            className="h-8 text-xs"
          />
          <div className="flex items-center gap-1">
            {(["all", "unread", "groups"] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setFilter(tabKey)}
                className={cn(
                  "focus-visible:ring-ring cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                  filter === tabKey
                    ? "bg-primary-subtle text-primary"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {t(`messages.filter_${tabKey}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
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
            <ul className="divide-border divide-y">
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
                        "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                        isSelected
                          ? "bg-surface-selected"
                          : "hover:bg-surface-hover active:bg-surface-selected",
                      )}
                    >
                      <ConversationAvatar
                        conversation={conv}
                        currentUserId={currentUser.id}
                        size="md"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-sm",
                              isUnread ? "font-semibold" : "font-medium",
                            )}
                          >
                            {title}
                          </span>
                          {timeLabel ? (
                            <span className="text-muted-foreground shrink-0 text-[11px]">
                              {timeLabel}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5">
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-xs",
                              isUnread
                                ? "text-foreground font-medium"
                                : "text-muted-foreground",
                            )}
                          >
                            {preview}
                          </span>
                          {conv.is_muted ? (
                            <BellOff
                              className="text-muted-foreground size-3.5 shrink-0"
                              aria-label={t("messages.muted")}
                            />
                          ) : null}
                          {isUnread ? (
                            <span className="bg-primary text-primary-foreground flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold">
                              {conv.unread_count > 99
                                ? "99+"
                                : conv.unread_count}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}

              {activeGlobalMessageHits.length > 0 ? (
                <>
                  <li className="bg-surface-sunken text-muted-foreground px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide">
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
                        className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring w-full cursor-pointer px-3.5 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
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
                  <li className="bg-surface-sunken text-muted-foreground px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide">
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
                        className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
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

      {/* CENTER PANE: Active Conversation */}
      <section
        className={cn(
          "bg-background flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
          mobilePanel !== "chat" && "hidden md:flex",
        )}
      >
        {activeConv ? (
          <>
            <header
              data-welcome-theme={headerTheme?.effect}
              className={cn(
                "border-border relative flex shrink-0 items-center justify-between gap-3 overflow-hidden border-b px-4 py-2.5 transition-colors duration-200",
                headerTheme
                  ? cn(
                      headerTheme.headerBgClass,
                      headerTheme.isLight
                        ? "border-black/10 text-slate-900"
                        : "border-white/15 text-white",
                    )
                  : "bg-surface",
              )}
            >
              {headerTheme ? (
                <ChatHeaderWelcomeDecor theme={headerTheme} />
              ) : null}

              <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "md:hidden",
                    headerTheme &&
                      (headerTheme.isLight
                        ? "text-slate-800 hover:bg-black/10 hover:text-slate-950"
                        : "text-white/90 hover:bg-white/15 hover:text-white focus-visible:ring-white/70"),
                  )}
                  onClick={() => setMobilePanel("list")}
                  aria-label={t("messages.back")}
                >
                  <ArrowLeft className="size-4" aria-hidden />
                </Button>
                <div
                  className={cn(
                    "shrink-0 rounded-full",
                    headerTheme && cn("ring-2", headerTheme.ringClass),
                  )}
                >
                  <ConversationAvatar
                    conversation={activeConv}
                    currentUserId={currentUser.id}
                    size="md"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h2
                      className={cn(
                        "truncate text-sm font-semibold",
                        headerTheme?.mono && "font-mono",
                      )}
                    >
                      {activeTitle}
                    </h2>
                    {headerTheme ? (
                      <span
                        title={t(headerTheme.effectLabelKey)}
                        className={cn(
                          "inline-flex shrink-0 items-center justify-center rounded-full p-0.5",
                          headerTheme.isLight
                            ? "bg-black/10 text-slate-800"
                            : "bg-white/20 text-white",
                        )}
                      >
                        <headerTheme.Icon
                          className="size-3.5"
                          aria-hidden
                        />
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "truncate text-xs",
                      headerTheme
                        ? headerTheme.isLight
                          ? "text-slate-700/90"
                          : "text-white/80"
                        : "text-muted-foreground",
                    )}
                  >
                    {activeConv.kind === "direct"
                      ? formatPresenceLabel(activeOther?.user, locale, t)
                      : t("messages.memberCount", {
                          count: activeConv.participants.length,
                        })}
                  </p>
                </div>
              </div>

              <div className="relative z-10 flex items-center gap-1">
                <Button
                  type="button"
                  variant={
                    !headerTheme && inChatSearchOpen ? "secondary" : "ghost"
                  }
                  size="icon"
                  className={cn(
                    headerTheme
                      ? headerTheme.isLight
                        ? inChatSearchOpen
                          ? "bg-black/15 text-slate-950 hover:bg-black/20"
                          : "text-slate-800 hover:bg-black/10 hover:text-slate-950"
                        : inChatSearchOpen
                          ? "bg-white/25 text-white hover:bg-white/30 focus-visible:ring-white/70"
                          : "text-white/90 hover:bg-white/15 hover:text-white focus-visible:ring-white/70"
                      : !inChatSearchOpen &&
                          "text-primary hover:bg-primary-subtle hover:text-primary-hover",
                  )}
                  onClick={() => setInChatSearchOpen((v) => !v)}
                  aria-label={t("messages.searchInChat")}
                  title={t("messages.searchInChat")}
                >
                  <Search className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant={!headerTheme && infoOpen ? "secondary" : "ghost"}
                  size="icon"
                  className={cn(
                    headerTheme
                      ? headerTheme.isLight
                        ? infoOpen
                          ? "bg-black/15 text-slate-950 hover:bg-black/20"
                          : "text-slate-800 hover:bg-black/10 hover:text-slate-950"
                        : infoOpen
                          ? "bg-white/25 text-white hover:bg-white/30 focus-visible:ring-white/70"
                          : "text-white/90 hover:bg-white/15 hover:text-white focus-visible:ring-white/70"
                      : !infoOpen &&
                          "text-primary hover:bg-primary-subtle hover:text-primary-hover",
                  )}
                  onClick={() => {
                    if (
                      typeof window !== "undefined" &&
                      window.innerWidth < 1024
                    ) {
                      setMobilePanel("info");
                    } else {
                      setInfoOpen((v) => !v);
                    }
                  }}
                  aria-label={t("messages.conversationInfo")}
                  title={t("messages.conversationInfo")}
                >
                  {infoOpen ? (
                    <PanelRightClose className="size-4" aria-hidden />
                  ) : (
                    <Info className="size-4" aria-hidden />
                  )}
                </Button>
              </div>
            </header>

            {inChatSearchOpen ? (
              <div className="border-border bg-surface-sunken shrink-0 space-y-2 border-b px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Input
                    value={inChatSearchQuery}
                    onChange={(e) => setInChatSearchQuery(e.target.value)}
                    placeholder={t("messages.searchInChatPlaceholder")}
                    leadingIcon={<Search className="size-3.5" />}
                    className="h-8 text-xs"
                    autoFocus
                  />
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

            <MessageTimeline
              conversation={activeConv}
              messages={messages}
              currentUserId={currentUser.id}
              typingUsers={typingByConversation[activeConv.id] ?? []}
              loading={loadingMessages}
              loadingOlder={loadingOlder}
              hasMoreBefore={hasMoreBefore}
              highlightedMessageId={highlightedId}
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
              onJumpToMessage={(id) => void jumpToMessage(activeConv.id, id)}
            />

            <MessageComposer
              replyTo={replyTo}
              editingMessage={editingMsg}
              participants={activeConv.participants.map((p) => p.user)}
              currentUserId={currentUser.id}
              onCancelReplyOrEdit={() => {
                setReplyTo(null);
                setEditingMsg(null);
              }}
              onSend={handleSend}
              onSaveEdit={handleSaveEdit}
              onTypingChange={(typing) => sendTyping(activeConv.id, typing)}
            />
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <span className="bg-surface-sunken text-primary flex size-14 items-center justify-center rounded-full">
              <MessageCircle className="size-7" aria-hidden />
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

      {/* RIGHT PANE: Conversation Info, Mute, Members & Shared Media */}
      {activeConv && (infoOpen || mobilePanel === "info") ? (
        <aside
          className={cn(
            "border-border bg-surface flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-l lg:w-72 xl:w-80",
            mobilePanel === "info" ? "flex" : "hidden lg:flex",
          )}
        >
          <div className="border-border flex shrink-0 items-center justify-between border-b px-4 py-3 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMobilePanel("chat")}
            >
              <ArrowLeft className="size-4" aria-hidden />
              {t("messages.back")}
            </Button>
            <span className="text-sm font-semibold">
              {t("messages.conversationInfo")}
            </span>
            <span className="w-12" />
          </div>

          <div className="border-border flex shrink-0 flex-col items-center border-b px-4 py-5 text-center">
            <div className="relative">
              <ConversationAvatar
                conversation={activeConv}
                currentUserId={currentUser.id}
                size="xl"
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
                  <button
                    type="button"
                    onClick={() => groupAvatarInputRef.current?.click()}
                    aria-label={t("messages.changeGroupAvatar")}
                    title={t("messages.changeGroupAvatar")}
                    className="border-border bg-surface text-foreground hover:bg-surface-hover focus-visible:ring-ring absolute right-0 bottom-0 cursor-pointer rounded-full border p-1.5 shadow-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Camera className="size-3.5" aria-hidden />
                  </button>
                </>
              ) : null}
            </div>

            {editingTitle && activeConv.kind === "group" ? (
              <div className="mt-3 flex w-full items-center gap-1.5">
                <Input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="h-8 text-xs"
                  maxLength={120}
                  autoFocus
                />
                <Button
                  type="button"
                  variant="primary"
                  size="icon"
                  className="size-8 shrink-0"
                  onClick={() => void handleRenameGroup()}
                  aria-label={t("messages.save")}
                >
                  <Check className="size-3.5" aria-hidden />
                </Button>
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
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-1.5">
                <h3 className="text-sm font-semibold">{activeTitle}</h3>
                {canManageGroup ? (
                  <button
                    type="button"
                    aria-label={t("messages.renameGroup")}
                    title={t("messages.renameGroup")}
                    onClick={() => {
                      setTitleDraft(activeConv.title ?? "");
                      setEditingTitle(true);
                    }}
                    className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring cursor-pointer rounded p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </button>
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

            <div className="mt-4 flex items-center gap-2">
              {activeConv.kind === "direct" && activeOther ? (
                <Button variant="secondary" size="sm" asChild>
                  <Link
                    href={`/users/${encodeURIComponent(activeOther.user.username)}`}
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                    {t("messages.viewProfile")}
                  </Link>
                </Button>
              ) : null}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm">
                    {activeConv.is_muted ? (
                      <Bell className="size-3.5" aria-hidden />
                    ) : (
                      <BellOff className="size-3.5" aria-hidden />
                    )}
                    {activeConv.is_muted
                      ? t("messages.unmute")
                      : t("messages.mute")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center">
                  {activeConv.is_muted ? (
                    <DropdownMenuItem onClick={() => applyMuteDuration(null)}>
                      {t("messages.unmute")}
                    </DropdownMenuItem>
                  ) : (
                    <>
                      <DropdownMenuItem onClick={() => applyMuteDuration(0.25)}>
                        {t("messages.mute15m")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => applyMuteDuration(1)}>
                        {t("messages.mute1h")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => applyMuteDuration(8)}>
                        {t("messages.mute8h")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => applyMuteDuration(24)}>
                        {t("messages.mute24h")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => applyMuteDuration(-1)}>
                        {t("messages.muteForever")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Group members */}
          {activeConv.kind === "group" ? (
            <div className="border-border shrink-0 border-b px-4 py-3">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("messages.membersHeading", {
                    count: activeConv.participants.length,
                  })}
                </h4>
                {canManageGroup ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAddMembersOpen(true)}
                  >
                    <UserPlus className="size-3.5" aria-hidden />
                    {t("messages.add")}
                  </Button>
                ) : null}
              </div>

              <ul className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                {activeConv.participants.map((part) => {
                  const name = part.user.full_name.trim() || part.user.username;
                  const canKick =
                    part.user.id !== currentUser.id &&
                    ((activeMyParticipant?.role === "owner") ||
                      (activeMyParticipant?.role === "admin" &&
                        part.role === "member"));
                  return (
                    <li
                      key={part.user.id}
                      className="flex items-center gap-2 rounded-md py-1"
                    >
                      <ChatUserAvatar user={part.user} size="sm" />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/users/${encodeURIComponent(part.user.username)}`}
                          className="hover:text-primary block truncate text-xs font-medium"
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
                          title={t("messages.removeMember")}
                          className="text-muted-foreground hover:bg-danger-bg hover:text-danger focus-visible:ring-ring cursor-pointer rounded p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger-bg hover:text-danger mt-3 w-full justify-start"
                onClick={() =>
                  setRemoveTarget({
                    id: currentUser.id,
                    name: currentUser.full_name || currentUser.username,
                    isSelf: true,
                  })
                }
              >
                <LogOut className="size-3.5" aria-hidden />
                {t("messages.leaveGroup")}
              </Button>
            </div>
          ) : null}

          {/* Shared Media & Files */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-3">
            <div className="mb-3 flex shrink-0 items-center gap-1">
              {(["images", "files"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setMediaTab(kind)}
                  className={cn(
                    "focus-visible:ring-ring cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                    mediaTab === kind
                      ? "bg-primary-subtle text-primary"
                      : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                  )}
                >
                  {kind === "images"
                    ? t("messages.sharedImages")
                    : t("messages.sharedFiles")}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {mediaItems.length === 0 ? (
                <p className="text-muted-foreground py-4 text-center text-xs">
                  {mediaTab === "images"
                    ? t("messages.noSharedImages")
                    : t("messages.noSharedFiles")}
                </p>
              ) : mediaTab === "images" ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {mediaItems.map((img, index) => (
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
                  {mediaItems.map((file) => (
                    <li key={file.id}>
                      <a
                        href={file.content_url}
                        download={file.filename}
                        className="border-border hover:bg-surface-hover focus-visible:ring-ring flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <FileIcon
                          className="text-primary size-4 shrink-0"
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
          images={mediaItems}
          activeIndex={lightboxIndex}
          onChangeIndex={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
    </div>
  );
}
