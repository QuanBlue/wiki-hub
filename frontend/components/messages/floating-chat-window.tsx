"use client";

import { Maximize2, Minus, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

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
      if (last && conversation.unread_count > 0) {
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
        if (
          event.message.sender_id !== currentUserId &&
          document.visibilityState === "visible"
        ) {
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

  return (
    <section
      aria-label={title}
      className="border-border bg-surface pointer-events-auto flex h-[460px] w-[336px] flex-col overflow-hidden rounded-t-xl border border-b-0 shadow-2xl"
    >
      {/* Mini window header */}
      <header className="border-border bg-surface flex items-center gap-2 border-b px-3 py-2">
        <ConversationAvatar
          conversation={conversation}
          currentUserId={currentUserId}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <Link
            href={`/messages?c=${encodeURIComponent(conversation.id)}`}
            className="hover:text-primary focus-visible:ring-ring block truncate rounded text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            {title}
          </Link>
          <p className="text-muted-foreground truncate text-[10px]">
            {subtitle}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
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
            className="size-7"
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
            className="size-7"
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
            className="size-7"
            onClick={onClose}
            aria-label={t("messages.close")}
            title={t("messages.close")}
          >
            <X className="size-3.5" aria-hidden />
          </Button>
        </div>
      </header>

      {searchOpen ? (
        <div className="border-border bg-surface-sunken space-y-1.5 border-b px-2.5 py-2">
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
