"use client";

import {
  Bell,
  BellOff,
  Camera,
  ChevronDown,
  LogOut,
  Maximize2,
  Minus,
  Palette,
  Pencil,
  Pin,
  Search,
  Upload,
  User as UserIcon,
  UserPen,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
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
import { ConversationAvatar } from "@/components/messages/conversation-avatar";
import { CreatePollDialog } from "@/components/messages/create-poll-dialog";
import { ForwardMessageDialog } from "@/components/messages/forward-message-dialog";
import {
  GroupMembersRosterDialog,
  GroupRenameDialog,
} from "@/components/messages/group-manage-dialogs";
import { GroupMembersDialog } from "@/components/messages/group-members-dialog";
import {
  MessageComposer,
  type MessageComposerHandle,
} from "@/components/messages/message-composer";
import {
  getConversationDisplayName,
  getOtherDirectParticipant,
  useMessages,
} from "@/components/messages/messages-provider";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { PinnedMessagesBar } from "@/components/messages/pinned-messages-bar";
import { PinnedMessagesDialog } from "@/components/messages/pinned-messages-dialog";
import { NasChatPickerDialog } from "@/components/nas/nas-chat-picker-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
  listMessages,
  listPinnedMessages,
  pinMessage,
  removeOrLeaveGroupMember,
  searchMessages,
  sendMessage,
  togglePollVote,
  toggleReaction,
  unpinMessage,
  unsendMessage,
  uploadGroupAvatar,
} from "@/lib/messages/api";
import { getChatTheme } from "@/lib/messages/chat-themes";
import {
  findRecentEditableMessage,
  formatPresenceLabel,
} from "@/lib/messages/format";
import { cn } from "@/lib/utils";
import type {
  ChatConversation,
  ChatMessage,
  ChatPinnedMessage,
  ChatSearchHit,
} from "@/types/api";

function hasDraggedFiles(dt: DataTransfer | null | undefined): boolean {
  if (!dt) return false;
  if (dt.files && dt.files.length > 0) return true;
  const types = dt.types ? Array.from(dt.types) : [];
  if (types.length === 0) return true;
  return types.includes("Files") || types.includes("application/x-moz-file");
}

export function FloatingChatWindow({
  conversation,
  currentUserId,
  isActive = false,
  onActivate,
  onMinimize,
  onClose,
}: {
  conversation: ChatConversation;
  currentUserId: string;
  isActive?: boolean;
  onActivate?: () => void;
  onMinimize: () => void;
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const {
    typingByConversation,
    markConversationRead,
    toggleMute,
    sendTyping,
    subscribeEvents,
    upsertConversation,
    removeConversation,
  } = useMessages();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pins, setPins] = useState<ChatPinnedMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardTarget, setForwardTarget] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<ChatSearchHit[]>([]);

  const [themeDialogOpen, setThemeDialogOpen] = useState(false);
  const [nicknamesDialogOpen, setNicknamesDialogOpen] = useState(false);
  const [pinsDialogOpen, setPinsDialogOpen] = useState(false);
  const [pollDialogOpen, setPollDialogOpen] = useState(false);
  const [nasPickerOpen, setNasPickerOpen] = useState(false);
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [membersRosterOpen, setMembersRosterOpen] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leavePending, setLeavePending] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [removePending, setRemovePending] = useState(false);

  const highlightTimerRef = useRef<number | null>(null);
  const groupAvatarInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<MessageComposerHandle>(null);
  const dragDepthRef = useRef(0);
  const [draggingFiles, setDraggingFiles] = useState(false);

  const loadPins = useCallback(async () => {
    try {
      const list = await Promise.resolve(listPinnedMessages?.(conversation.id));
      if (Array.isArray(list)) setPins(list);
    } catch {
      // ignore transient error
    }
  }, [conversation.id]);

  const loadLatest = useCallback(async () => {
    setLoading(true);
    try {
      const page = await listMessages(conversation.id, { limit: 35 });
      setMessages(page.items);
      setHasMoreBefore(page.has_more_before);
      const last = page.items[page.items.length - 1];
      const isFocused =
        document.visibilityState === "visible" &&
        (typeof document.hasFocus !== "function" || document.hasFocus());
      if (last && conversation.unread_count > 0 && isFocused) {
        void markConversationRead(conversation.id, last.id);
      }
      void loadPins();
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [conversation.id, conversation.unread_count, loadPins, markConversationRead]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadLatest();
    });
    return () => {
      active = false;
    };
  }, [loadLatest]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return subscribeEvents((event) => {
      if (event.type === "resync") {
        void loadLatest();
        return;
      }
      if (!("conversation_id" in event) || event.conversation_id !== conversation.id) {
        return;
      }
      if (event.type === "message.new") {
        setMessages((prev) =>
          prev.some((m) => m.id === event.message.id)
            ? prev
            : [...prev, event.message],
        );
        const isFocused =
          document.visibilityState === "visible" &&
          (typeof document.hasFocus !== "function" || document.hasFocus());
        if (event.message.sender_id !== currentUserId && isFocused) {
          void markConversationRead(conversation.id, event.message.id);
        }
      } else if (
        event.type === "message.updated" ||
        event.type === "message.deleted"
      ) {
        setMessages((prev) =>
          prev.map((m) => (m.id === event.message.id ? event.message : m)),
        );
        if (event.type === "message.deleted") {
          void loadPins();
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
        void loadPins();
      }
    });
  }, [
    conversation.id,
    currentUserId,
    loadLatest,
    loadPins,
    markConversationRead,
    subscribeEvents,
  ]);

  useEffect(() => {
    if (!searchOpen || !searchQuery.trim()) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void searchMessages(searchQuery.trim(), conversation.id, 12)
        .then((hits) => {
          if (active) setSearchHits(hits);
        })
        .catch(() => {
          if (active) setSearchHits([]);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [conversation.id, searchOpen, searchQuery]);

  const activeSearchHits = searchOpen && searchQuery.trim() ? searchHits : [];

  function pulseMessage(messageId: string) {
    setHighlightedId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId(null);
    }, 2000);
  }

  async function jumpToMessage(messageId: string) {
    if (messages.some((m) => m.id === messageId)) {
      pulseMessage(messageId);
      return;
    }
    try {
      const page = await listMessages(conversation.id, {
        around: messageId,
        limit: 40,
      });
      setMessages(page.items);
      setHasMoreBefore(page.has_more_before);
      pulseMessage(messageId);
    } catch {
      // ignore missing target
    }
  }

  async function handleLoadOlder() {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(conversation.id, {
        before: first.id,
        limit: 30,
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
    try {
      const created = await sendMessage(conversation.id, payload);
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
      upsertConversation({
        ...conversation,
        last_message: created,
        last_message_at: created.created_at,
        unread_count: 0,
      });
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
      void loadPins();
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
      void loadPins();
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
      throw err; // the poll keeps the typed text for another try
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

  async function applyMuteDuration(hours: number | null) {
    try {
      const until =
        hours === null
          ? null
          : hours < 0
            ? new Date(Date.UTC(9999, 11, 31)).toISOString()
            : new Date(Date.now() + hours * 3600 * 1000).toISOString();
      await toggleMute(conversation.id, until);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.muteError")));
    }
  }

  async function handleUploadGroupAvatar(file: File) {
    try {
      const updated = await uploadGroupAvatar(conversation.id, file);
      upsertConversation(updated);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.avatarUploadError")));
    }
  }

  async function handleLeaveGroup() {
    setLeavePending(true);
    try {
      await removeOrLeaveGroupMember(conversation.id, currentUserId);
      removeConversation(conversation.id);
      setLeaveConfirmOpen(false);
      onClose();
    } catch (err) {
      toast.error(describeApiError(err, t("messages.leaveError")));
    } finally {
      setLeavePending(false);
    }
  }

  async function handleRemoveMember() {
    if (!removeTarget) return;
    setRemovePending(true);
    try {
      await removeOrLeaveGroupMember(conversation.id, removeTarget.id);
      upsertConversation({
        ...conversation,
        participants: conversation.participants.filter(
          (p) => p.user.id !== removeTarget.id,
        ),
      });
      setRemoveTarget(null);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.removeMemberError")));
    } finally {
      setRemovePending(false);
    }
  }

  const participantNicknames = useMemo(() => {
    const map: Record<string, string | null | undefined> = {};
    for (const p of conversation.participants) {
      map[p.user.id] = p.nickname;
    }
    return map;
  }, [conversation.participants]);

  const title = getConversationDisplayName(conversation, currentUserId);
  const other = getOtherDirectParticipant(conversation, currentUserId);
  const myPart = conversation.participants.find(
    (p) => p.user.id === currentUserId,
  );
  const canManageGroup =
    conversation.kind === "group" &&
    (myPart?.role === "owner" || myPart?.role === "admin");

  const subtitle =
    conversation.kind === "direct"
      ? formatPresenceLabel(other?.user, locale, t)
      : t("messages.memberCount", { count: conversation.participants.length });

  const convTheme = getChatTheme(conversation.theme_key);
  const welcomeTheme =
    !convTheme && conversation.kind === "direct"
      ? getChatHeaderTheme(other?.user.welcome_effect)
      : null;
  const HeaderIcon = welcomeTheme?.Icon;
  const isLightHeader = Boolean(
    (convTheme && convTheme.headerTextLight) ||
      (welcomeTheme && welcomeTheme.isLight),
  );
  const hasStyledHeader = Boolean(convTheme || welcomeTheme);
  const isStackedGroupAvatar =
    conversation.kind === "group" && !conversation.avatar_url;
  const avatarRingClass = hasStyledHeader
    ? isLightHeader
      ? "ring-black/15 dark:ring-white/25"
      : "ring-white/30"
    : "ring-surface";
  const themedBtnClass = cn(
    "focus-visible:ring-ring flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
    hasStyledHeader
      ? isLightHeader
        ? "text-zinc-900/80 hover:bg-black/[0.06] hover:text-zinc-950 active:bg-black/[0.11] focus-visible:ring-zinc-900/60 dark:text-white/90 dark:hover:bg-white/12 dark:hover:text-white dark:active:bg-white/20"
        : "text-white/90 hover:bg-white/12 hover:text-white active:bg-white/20 focus-visible:ring-white/80"
      : "wh-chat-accent-text wh-chat-accent-hover",
  );

  const pinnedCount = Math.max(pins.length, conversation.pinned_count ?? 0);

  function handleWindowFocusRead() {
    onActivate?.();
    if (conversation.unread_count <= 0) return;
    const last = messages[messages.length - 1];
    if (last) {
      void markConversationRead(conversation.id, last.id);
    }
  }

  // Downloading a file or opening an image counts as reading the chat, even
  // when this window still believes it has nothing unread.
  function handleAttachmentOpenRead() {
    const last = messages[messages.length - 1];
    if (!last) return;
    const self = conversation.participants.find(
      (p) => p.user.id === currentUserId,
    );
    if (conversation.unread_count <= 0 && self?.last_read_message_id === last.id) {
      return;
    }
    void markConversationRead(conversation.id, last.id);
  }

  function handleWindowDragEnter(event: DragEvent<HTMLElement>) {
    if (editingMsg || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDraggingFiles(true);
  }

  function handleWindowDragOver(event: DragEvent<HTMLElement>) {
    if (editingMsg || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDraggingFiles(true);
  }

  function handleWindowDragLeave() {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDraggingFiles(false);
    }
  }

  function handleWindowDrop(event: DragEvent<HTMLElement>) {
    if (editingMsg) return;
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFiles(false);
    if (event.dataTransfer?.files?.length) {
      composerRef.current?.addFiles(event.dataTransfer.files);
      onActivate?.();
    }
  }

  return (
    <TooltipProvider delayDuration={200} skipDelayDuration={300} disableHoverableContent>
      <section
        aria-label={title}
        data-chat-window-id={conversation.id}
        data-active={isActive ? "true" : "false"}
        data-chat-theme={convTheme?.key}
        style={convTheme?.cssVars}
        onFocusCapture={handleWindowFocusRead}
        onPointerDown={handleWindowFocusRead}
        onDragEnter={handleWindowDragEnter}
        onDragOver={handleWindowDragOver}
        onDragLeave={handleWindowDragLeave}
        onDrop={handleWindowDrop}
        className={cn(
          "bg-surface pointer-events-auto relative flex w-[344px] flex-col overflow-hidden rounded-t-2xl border border-b-0 transition-[height,box-shadow,border-color] duration-150",
          isActive
            ? "wh-chat-window-active z-10 h-[min(468px,calc(100dvh-var(--wh-topbar-height)-1rem))] ring-2 shadow-[0_22px_50px_-6px_rgba(15,23,42,0.32),0_8px_20px_-4px_rgba(15,23,42,0.16)] dark:shadow-[0_24px_56px_-4px_rgba(0,0,0,0.84)]"
            : "border-border-strong/80 ring-foreground/[0.06] h-[min(460px,calc(100dvh-var(--wh-topbar-height)-1rem))] ring-1 shadow-[0_8px_22px_-6px_rgba(15,23,42,0.16),0_2px_8px_-2px_rgba(15,23,42,0.08)] dark:ring-white/[0.08] dark:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.55)]",
        )}
      >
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

        {/* Mini window header with interactive badge dropdown */}
        <header
          data-welcome-theme={welcomeTheme?.effect}
          className={cn(
            "relative flex shrink-0 items-center gap-1 overflow-hidden border-b px-2 py-1.5",
            convTheme
              ? cn(
                  "border-black/10 shadow-xs dark:border-white/10",
                  convTheme.headerBgClass,
                )
              : welcomeTheme
                ? cn(
                    "border-black/10 shadow-xs dark:border-white/10",
                    welcomeTheme.headerBgClass,
                    welcomeTheme.isLight
                      ? "text-rose-950 dark:text-pink-50"
                      : "text-white",
                    welcomeTheme.mono && "font-mono",
                  )
                : "border-border/80 bg-surface shadow-[0_2px_6px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.45)]",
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

          <div className="relative z-10 flex min-w-0 flex-1 items-center">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("messages.chatSettingsMenu")}
                      className={cn(
                        "inline-flex w-fit max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl px-1 py-0.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                        hasStyledHeader
                          ? isLightHeader
                            ? "hover:bg-black/[0.06] active:bg-black/[0.11] focus-visible:ring-zinc-900/60 dark:hover:bg-white/12 dark:active:bg-white/20"
                            : "hover:bg-white/12 active:bg-white/20 focus-visible:ring-white/80"
                          : "hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-ring dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]",
                      )}
                    >
                      <ConversationAvatar
                        conversation={conversation}
                        currentUserId={currentUserId}
                        size="sm"
                        ringClassName={avatarRingClass}
                        className={cn(
                          "shrink-0 rounded-full",
                          hasStyledHeader &&
                            !isStackedGroupAvatar &&
                            (isLightHeader
                              ? "ring-2 ring-black/15 dark:ring-white/25"
                              : "ring-2 ring-white/35"),
                        )}
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1">
                          <span className="truncate text-[13px] leading-4 font-semibold">
                            {title}
                          </span>
                          {welcomeTheme && HeaderIcon ? (
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center justify-center rounded-full p-0.5",
                                welcomeTheme.isLight
                                  ? "bg-black/[0.08] text-rose-950 dark:bg-white/15 dark:text-pink-100"
                                  : "bg-white/18 text-white",
                              )}
                            >
                              <HeaderIcon className="size-3" aria-hidden />
                            </span>
                          ) : null}
                          <ChevronDown
                            className="size-3.5 shrink-0 opacity-80"
                            aria-hidden
                          />
                        </span>
                        <span
                          className={cn(
                            "block truncate text-[11px] leading-3.5",
                            hasStyledHeader
                              ? isLightHeader
                                ? "text-zinc-700 dark:text-white/75"
                                : "text-white/80"
                              : "text-muted-foreground",
                          )}
                        >
                          {subtitle}
                        </span>
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{t("messages.chatSettingsMenu")}</TooltipContent>
              </Tooltip>

              <DropdownMenuContent
                side="left"
                align="start"
                sideOffset={12}
                alignOffset={-6}
                collisionPadding={12}
                className="w-64 rounded-xl py-1.5 shadow-lg"
              >
              <DropdownMenuItem asChild>
                <Link
                  href={`/messages?c=${encodeURIComponent(conversation.id)}`}
                >
                  <Maximize2 className="size-4" aria-hidden />
                  {t("messages.openFull")}
                </Link>
              </DropdownMenuItem>
              {conversation.kind === "direct" && other ? (
                <DropdownMenuItem asChild>
                  <Link
                    href={`/users/${encodeURIComponent(other.user.username)}`}
                  >
                    <UserIcon className="size-4" aria-hidden />
                    {t("messages.viewProfile")}
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />

              <DropdownMenuItem onSelect={() => setThemeDialogOpen(true)}>
                <Palette className="size-4" aria-hidden />
                {t("messages.changeTheme")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setNicknamesDialogOpen(true)}>
                <UserPen className="size-4" aria-hidden />
                {t("messages.nicknamesTitle")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPinsDialogOpen(true)}>
                <Pin className="size-4" aria-hidden />
                <span className="flex-1">
                  {t("messages.pinnedMessagesTitle")}
                </span>
                {pinnedCount > 0 ? (
                  <span className="bg-surface-sunken text-muted-foreground rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                    {pinnedCount}
                  </span>
                ) : null}
              </DropdownMenuItem>

              {conversation.is_muted ? (
                <DropdownMenuItem onSelect={() => void applyMuteDuration(null)}>
                  <Bell className="size-4" aria-hidden />
                  {t("messages.unmute")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <BellOff className="size-4" aria-hidden />
                    {t("messages.mute")}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem
                      onSelect={() => void applyMuteDuration(0.25)}
                    >
                      {t("messages.mute15m")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void applyMuteDuration(1)}
                    >
                      {t("messages.mute1h")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void applyMuteDuration(8)}
                    >
                      {t("messages.mute8h")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void applyMuteDuration(24)}
                    >
                      {t("messages.mute24h")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void applyMuteDuration(-1)}
                    >
                      {t("messages.muteForever")}
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}

              {conversation.kind === "group" ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setMembersRosterOpen(true)}>
                    <Users className="size-4" aria-hidden />
                    {t("messages.viewMembers")}
                  </DropdownMenuItem>
                  {canManageGroup ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() => setRenameDialogOpen(true)}
                      >
                        <Pencil className="size-4" aria-hidden />
                        {t("messages.renameGroup")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => groupAvatarInputRef.current?.click()}
                      >
                        <Camera className="size-4" aria-hidden />
                        {t("messages.changeGroupAvatar")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setAddMembersOpen(true)}
                      >
                        <UserPlus className="size-4" aria-hidden />
                        {t("messages.addMembersTitle")}
                      </DropdownMenuItem>
                    </>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    destructive
                    onSelect={() => setLeaveConfirmOpen(true)}
                  >
                    <LogOut className="size-4" aria-hidden />
                    {t("messages.leaveGroup")}
                  </DropdownMenuItem>
                </>
              ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={themedBtnClass}
                  onClick={() => setSearchOpen((prev) => !prev)}
                  aria-label={t("messages.searchInChat")}
                >
                  <Search className="size-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("messages.searchInChat")}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={themedBtnClass}
                  onClick={onMinimize}
                  aria-label={t("messages.minimize")}
                >
                  <Minus className="size-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("messages.minimize")}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={themedBtnClass}
                  onClick={onClose}
                  aria-label={t("messages.close")}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("messages.close")}</TooltipContent>
            </Tooltip>
          </div>
        </header>

        {draggingFiles ? (
          <div className="wh-chat-accent-border bg-surface/92 pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-4 text-center backdrop-blur-[2px]">
            <Upload className="wh-chat-accent-text size-6" aria-hidden />
            <p className="wh-chat-accent-text text-sm font-semibold">
              {t("messages.dropFilesHint")}
            </p>
            <p className="text-muted-foreground text-xs">
              {t("messages.dropFilesSubhint", { maxMb: MAX_CHAT_ATTACHMENT_MB })}
            </p>
          </div>
        ) : null}

        <PinnedMessagesBar
          pins={pins}
          compact
          onJumpToMessage={(id) => void jumpToMessage(id)}
          onOpenAll={() => setPinsDialogOpen(true)}
          onUnpin={(msg) => void handleTogglePin(msg)}
        />

        {searchOpen ? (
          <div className="border-border bg-surface-sunken shrink-0 space-y-1.5 border-b px-2.5 py-2">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("messages.searchInChatPlaceholder")}
              className="h-7 rounded-full text-xs focus-visible:border-border focus-visible:ring-0"
              autoFocus
            />
            {activeSearchHits.length > 0 ? (
              <ul className="max-h-28 space-y-0.5 overflow-y-auto">
                {activeSearchHits.map((hit) => (
                  <li key={hit.message.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        void jumpToMessage(hit.message.id);
                      }}
                      className="hover:bg-surface-hover focus-visible:ring-ring w-full cursor-pointer truncate rounded-lg px-2 py-1 text-left text-[11px] focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {hit.message.body}
                    </button>
                  </li>
                ))}
              </ul>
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
            themeKey={conversation.theme_key}
            welcomeMotif={
              !conversation.theme_key ? (welcomeTheme?.motifVariant ?? null) : null
            }
          />
          <MessageTimeline
            conversation={conversation}
            messages={messages}
            currentUserId={currentUserId}
            typingUsers={typingByConversation[conversation.id] ?? []}
            loading={loading}
            loadingOlder={loadingOlder}
            hasMoreBefore={hasMoreBefore}
            highlightedMessageId={highlightedId}
            compact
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
            onJumpToMessage={(id) => void jumpToMessage(id)}
            onVotePoll={handleVotePoll}
            onAddPollOption={handleAddPollOption}
            onClosePoll={handleClosePoll}
            onAttachmentOpen={handleAttachmentOpenRead}
          />

          <MessageComposer
            ref={composerRef}
            disableDropZone
            conversationKind={conversation.kind}
            themed={Boolean(convTheme)}
            quickEmoji={convTheme?.quickEmoji}
            themeCssVars={convTheme?.cssVars}
            replyTo={replyTo}
            editingMessage={editingMsg}
            participants={conversation.participants.map((p) => p.user)}
            participantNicknames={participantNicknames}
            currentUserId={currentUserId}
            onCancelReplyOrEdit={() => {
              setReplyTo(null);
              setEditingMsg(null);
            }}
            onSend={handleSend}
            onSaveEdit={handleSaveEdit}
            onEditLastMessage={() => {
              const target = findRecentEditableMessage(
                messages,
                currentUserId,
              );
              if (target) {
                setReplyTo(null);
                setEditingMsg(target);
              }
            }}
            onTypingChange={(typing) => sendTyping(conversation.id, typing)}
            onCreatePoll={() => setPollDialogOpen(true)}
            onShareFromNas={() => setNasPickerOpen(true)}
            compact
          />
        </div>

        <ChatThemeDialog
          conversation={conversation}
          open={themeDialogOpen}
          onOpenChange={setThemeDialogOpen}
          onUpdated={upsertConversation}
        />

        <ChatNicknamesDialog
          conversation={conversation}
          open={nicknamesDialogOpen}
          onOpenChange={setNicknamesDialogOpen}
          onUpdated={upsertConversation}
        />

        <NasChatPickerDialog
          conversationId={conversation.id}
          open={nasPickerOpen}
          onOpenChange={setNasPickerOpen}
          themeCssVars={convTheme?.cssVars}
          onCreated={(msg) => {
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
            );
          }}
        />

        <CreatePollDialog
          conversationId={conversation.id}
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
          conversation={conversation}
          pins={pins}
          open={pinsDialogOpen}
          onOpenChange={setPinsDialogOpen}
          onJumpToMessage={(id) => void jumpToMessage(id)}
          onUnpin={(msg) => void handleTogglePin(msg)}
        />

        <ForwardMessageDialog
          message={forwardTarget}
          open={Boolean(forwardTarget)}
          onOpenChange={(open) => {
            if (!open) setForwardTarget(null);
          }}
        />

        {conversation.kind === "group" ? (
          <>
            <GroupRenameDialog
              conversation={conversation}
              open={renameDialogOpen}
              onOpenChange={setRenameDialogOpen}
            />
            <GroupMembersRosterDialog
              conversation={conversation}
              currentUserId={currentUserId}
              open={membersRosterOpen}
              onOpenChange={setMembersRosterOpen}
              onOpenAddMembers={() => setAddMembersOpen(true)}
              onRemoveMember={(target) => {
                setMembersRosterOpen(false);
                setRemoveTarget(target);
              }}
            />
            <GroupMembersDialog
              conversation={conversation}
              open={addMembersOpen}
              onOpenChange={setAddMembersOpen}
              onUpdated={upsertConversation}
            />
            <ConfirmDialog
              open={leaveConfirmOpen}
              onOpenChange={(open) => {
                if (!open && !leavePending) setLeaveConfirmOpen(false);
              }}
              title={t("messages.leaveGroupConfirmTitle")}
              description={t("messages.leaveGroupConfirmDescription")}
              confirmLabel={t("messages.leaveGroup")}
              cancelLabel={t("messages.cancel")}
              destructive
              pending={leavePending}
              onConfirm={() => void handleLeaveGroup()}
            />
            <ConfirmDialog
              open={Boolean(removeTarget)}
              onOpenChange={(open) => {
                if (!open && !removePending) setRemoveTarget(null);
              }}
              title={t("messages.removeMemberConfirmTitle")}
              description={t("messages.removeMemberConfirmDescription", {
                name: removeTarget?.name ?? "",
              })}
              confirmLabel={t("messages.removeMember")}
              cancelLabel={t("messages.cancel")}
              destructive
              pending={removePending}
              onConfirm={() => void handleRemoveMember()}
            />
          </>
        ) : null}
      </section>
    </TooltipProvider>
  );
}
