"use client";

import { Maximize2, Minus, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  ChatHeaderWelcomeDecor,
  getChatHeaderTheme,
} from "@/components/messages/chat-header-theme";
import { ConversationAvatar } from "@/components/messages/conversation-avatar";
import { MessageComposer } from "@/components/messages/message-composer";
import {
  getConversationDisplayName,
  getOtherDirectParticipant,
  useMessages,
} from "@/components/messages/messages-provider";
import { MessageTimeline } from "@/components/messages/message-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import {
  editMessage,
  listMessages,
  searchMessages,
  sendMessage,
  toggleReaction,
  unsendMessage,
} from "@/lib/messages/api";
import { formatPresenceLabel } from "@/lib/messages/format";
import type { ChatConversation, ChatMessage, ChatSearchHit } from "@/types/api";

export function FloatingChatWindow({
  conversation,
  currentUserId,
  onMinimize,
  onClose,
}: {
  conversation: ChatConversation;
  currentUserId: string;
  onMinimize: () => void;
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const {
    typingByConversation,
    markConversationRead,
    sendTyping,
    subscribeEvents,
    upsertConversation,
  } = useMessages();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<ChatSearchHit[]>([]);

  const highlightTimerRef = useRef<number | null>(null);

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
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [conversation.id, conversation.unread_count, markConversationRead]);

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
      } else if (event.type === "reaction.updated") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id ? { ...m, reactions: event.reactions } : m,
          ),
        );
      }
    });
  }, [conversation.id, currentUserId, loadLatest, markConversationRead, subscribeEvents]);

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

  const title = getConversationDisplayName(conversation, currentUserId);
  const other = getOtherDirectParticipant(conversation, currentUserId);
  const subtitle =
    conversation.kind === "direct"
      ? formatPresenceLabel(other?.user, locale, t)
      : t("messages.memberCount", { count: conversation.participants.length });
  const headerTheme =
    conversation.kind === "direct"
      ? getChatHeaderTheme(other?.user.welcome_effect)
      : null;
  const HeaderIcon = headerTheme?.Icon;
  const themedBtnClass = headerTheme
    ? headerTheme.isLight
      ? "size-7 text-rose-950/85 hover:bg-black/10 hover:text-rose-950 active:bg-black/15 focus-visible:ring-rose-950/60"
      : "size-7 text-white/90 hover:bg-white/18 hover:text-white active:bg-white/28 focus-visible:ring-white/80"
    : "size-7 text-primary hover:bg-primary-subtle hover:text-primary-hover active:bg-primary/15";

  function handleWindowFocusRead() {
    if (conversation.unread_count <= 0) return;
    const last = messages[messages.length - 1];
    if (last) {
      void markConversationRead(conversation.id, last.id);
    }
  }

  return (
    <section
      aria-label={title}
      onFocusCapture={handleWindowFocusRead}
      onPointerDown={handleWindowFocusRead}
      className="border-border-strong/80 bg-surface ring-foreground/[0.08] pointer-events-auto flex h-[min(464px,calc(100dvh-var(--wh-topbar-height)-1rem))] w-[344px] flex-col overflow-hidden rounded-t-2xl border border-b-0 ring-1 shadow-[0_14px_38px_-6px_rgba(15,23,42,0.26),0_4px_14px_-2px_rgba(15,23,42,0.14)] dark:ring-white/[0.1] dark:shadow-[0_18px_44px_-4px_rgba(0,0,0,0.72)]"
    >
      {/* Mini window header */}
      <header
        data-welcome-theme={headerTheme?.effect}
        className={cn(
          "relative flex shrink-0 items-center gap-2 overflow-hidden border-b px-3 py-2.5",
          headerTheme
            ? cn(
                "border-black/10 shadow-xs dark:border-white/10",
                headerTheme.headerBgClass,
                headerTheme.isLight ? "text-rose-950" : "text-white",
                headerTheme.mono && "font-mono",
              )
            : "border-border/80 bg-surface shadow-[0_2px_6px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.45)]",
        )}
      >
        {headerTheme ? <ChatHeaderWelcomeDecor theme={headerTheme} /> : null}

        <ConversationAvatar
          conversation={conversation}
          currentUserId={currentUserId}
          size="sm"
          className={cn(
            "relative z-10 rounded-full",
            headerTheme &&
              (headerTheme.isLight
                ? "ring-2 ring-rose-950/20"
                : "ring-2 ring-white/40"),
          )}
        />
        <div className="relative z-10 min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <Link
              href={`/messages?c=${encodeURIComponent(conversation.id)}`}
              className={cn(
                "block truncate rounded text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                headerTheme
                  ? headerTheme.isLight
                    ? "hover:underline focus-visible:ring-rose-950/60"
                    : "hover:underline focus-visible:ring-white/80"
                  : "hover:text-primary focus-visible:ring-ring",
              )}
            >
              {title}
            </Link>
            {headerTheme && HeaderIcon ? (
              <span
                title={t(headerTheme.effectLabelKey)}
                className={cn(
                  "inline-flex shrink-0 items-center justify-center rounded-full p-0.5",
                  headerTheme.isLight
                    ? "bg-black/10 text-rose-950"
                    : "bg-white/18 text-white",
                )}
              >
                <HeaderIcon className="size-2.5" aria-hidden />
              </span>
            ) : null}
          </div>
          <p
            className={cn(
              "truncate text-[10px]",
              headerTheme
                ? headerTheme.isLight
                  ? "text-rose-950/75"
                  : "text-white/80"
                : "text-muted-foreground",
            )}
          >
            {subtitle}
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={themedBtnClass}
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label={t("messages.searchInChat")}
            title={t("messages.searchInChat")}
          >
            <Search className="size-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={themedBtnClass}
            asChild
            aria-label={t("messages.openFull")}
            title={t("messages.openFull")}
          >
            <Link href={`/messages?c=${encodeURIComponent(conversation.id)}`}>
              <Maximize2 className="size-3.5" aria-hidden />
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={themedBtnClass}
            onClick={onMinimize}
            aria-label={t("messages.minimize")}
            title={t("messages.minimize")}
          >
            <Minus className="size-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={themedBtnClass}
            onClick={onClose}
            aria-label={t("messages.close")}
            title={t("messages.close")}
          >
            <X className="size-3.5" aria-hidden />
          </Button>
        </div>
      </header>

      {searchOpen ? (
        <div className="border-border bg-surface-sunken shrink-0 space-y-1.5 border-b px-2.5 py-2">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("messages.searchInChatPlaceholder")}
            className="h-7 text-xs"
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
                    className="hover:bg-surface-hover focus-visible:ring-ring w-full cursor-pointer truncate rounded px-2 py-1 text-left text-[11px] focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {hit.message.body}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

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
        onJumpToMessage={(id) => void jumpToMessage(id)}
      />

      <MessageComposer
        replyTo={replyTo}
        editingMessage={editingMsg}
        participants={conversation.participants.map((p) => p.user)}
        currentUserId={currentUserId}
        onCancelReplyOrEdit={() => {
          setReplyTo(null);
          setEditingMsg(null);
        }}
        onSend={handleSend}
        onSaveEdit={handleSaveEdit}
        onTypingChange={(typing) => sendTyping(conversation.id, typing)}
        compact
      />
    </section>
  );
}
