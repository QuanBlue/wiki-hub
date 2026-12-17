"use client";

import { Check, Forward, Loader2, Search, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  ChatUserAvatar,
  ConversationAvatar,
} from "@/components/messages/conversation-avatar";
import {
  getConversationDisplayName,
  useMessages,
} from "@/components/messages/messages-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import {
  forwardMessage,
  getConversation,
  searchChatUsers,
} from "@/lib/messages/api";
import type { ChatMessage, ChatUser } from "@/types/api";

export function ForwardMessageDialog({
  message,
  open,
  onOpenChange,
}: {
  message: ChatMessage | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { currentUser, conversations, upsertConversation } = useMessages();
  const [query, setQuery] = useState("");
  const [userHits, setUserHits] = useState<ChatUser[]>([]);
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [sentKeys, setSentKeys] = useState<Set<string>>(() => new Set());
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setQuery("");
    setUserHits([]);
    setSentKeys(new Set());
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (!term) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void searchChatUsers(term, 15)
        .then((users) => {
          if (active) setUserHits(users);
        })
        .catch(() => {
          if (active) setUserHits([]);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const filteredConversations = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations
      .filter((conv) => {
        if (!term) return true;
        const title = getConversationDisplayName(
          conv,
          currentUser?.id,
        ).toLowerCase();
        if (title.includes(term)) return true;
        return conv.participants.some(
          (p) =>
            p.user.id !== currentUser?.id &&
            (p.user.username.toLowerCase().includes(term) ||
              p.user.full_name.toLowerCase().includes(term) ||
              (p.nickname && p.nickname.toLowerCase().includes(term))),
        );
      })
      .slice(0, 20);
  }, [conversations, currentUser?.id, query]);

  const extraUsers = useMemo(() => {
    if (!query.trim()) return [];
    const directOtherIds = new Set(
      conversations
        .filter((c) => c.kind === "direct")
        .flatMap((c) =>
          c.participants
            .filter((p) => p.user.id !== currentUser?.id)
            .map((p) => p.user.id),
        ),
    );
    return userHits.filter((u) => !directOtherIds.has(u.id));
  }, [conversations, currentUser?.id, query, userHits]);

  async function sendToConversation(convId: string) {
    if (!message || sendingKey) return;
    const key = `conv:${convId}`;
    setSendingKey(key);
    try {
      const forwarded = await forwardMessage(message.id, {
        conversationIds: [convId],
      });
      const existing = conversations.find((c) => c.id === convId);
      if (existing && forwarded[0]) {
        upsertConversation({
          ...existing,
          last_message: forwarded[0],
          last_message_at: forwarded[0].created_at,
        });
      }
      setSentKeys((prev) => new Set(prev).add(key));
    } catch (err) {
      toast.error(describeApiError(err, t("messages.forwardError")));
    } finally {
      setSendingKey(null);
    }
  }

  async function sendToUser(userId: string) {
    if (!message || sendingKey) return;
    const key = `user:${userId}`;
    setSendingKey(key);
    try {
      const forwarded = await forwardMessage(message.id, { userIds: [userId] });
      if (forwarded[0]) {
        const conv = await getConversation(forwarded[0].conversation_id).catch(
          () => null,
        );
        if (conv) upsertConversation(conv);
      }
      setSentKeys((prev) => new Set(prev).add(key));
    } catch (err) {
      toast.error(describeApiError(err, t("messages.forwardError")));
    } finally {
      setSendingKey(null);
    }
  }

  const previewText = message
    ? message.body.trim() ||
      (message.attachments.length > 0
        ? t("messages.attachmentCount", { count: message.attachments.length })
        : message.nas_share?.name
          ? t("nas.chat.preview", { name: message.nas_share.name })
          : message.shared_page?.title || t("messages.sharedPagePreview"))
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("messages.forwardTitle")} className="max-w-md">
        {message ? (
          <div className="border-border bg-surface-sunken/70 mb-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs">
            <Forward
              className="text-muted-foreground mt-0.5 size-3.5 shrink-0"
              aria-hidden
            />
            <p className="text-muted-foreground line-clamp-2 break-words">
              {previewText}
            </p>
          </div>
        ) : null}

        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("messages.searchPeoplePlaceholder")}
          leadingIcon={<Search className="size-4" />}
          className="focus-visible:border-border focus-visible:ring-0"
          autoFocus
        />

        <div className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-0.5">
          {filteredConversations.map((conv) => {
            const key = `conv:${conv.id}`;
            const isSent = sentKeys.has(key);
            const isSending = sendingKey === key;
            const title = getConversationDisplayName(conv, currentUser?.id);
            return (
              <div
                key={conv.id}
                className="hover:bg-surface-hover flex items-center gap-2.5 rounded-md px-2 py-1.5"
              >
                <ConversationAvatar
                  conversation={conv}
                  currentUserId={currentUser?.id}
                  size="sm"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {title}
                </span>
                <Button
                  type="button"
                  variant={isSent ? "secondary" : "primary"}
                  size="sm"
                  disabled={isSent || Boolean(sendingKey)}
                  onClick={() => void sendToConversation(conv.id)}
                >
                  {isSending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : isSent ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <Send className="size-3.5" aria-hidden />
                  )}
                  {isSent ? t("messages.forwardedDone") : t("messages.send")}
                </Button>
              </div>
            );
          })}

          {extraUsers.map((person) => {
            const key = `user:${person.id}`;
            const isSent = sentKeys.has(key);
            const isSending = sendingKey === key;
            const name = person.full_name.trim() || person.username;
            return (
              <div
                key={person.id}
                className="hover:bg-surface-hover flex items-center gap-2.5 rounded-md px-2 py-1.5"
              >
                <ChatUserAvatar user={person} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {name}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    @{person.username}
                  </span>
                </span>
                <Button
                  type="button"
                  variant={isSent ? "secondary" : "primary"}
                  size="sm"
                  disabled={isSent || Boolean(sendingKey)}
                  onClick={() => void sendToUser(person.id)}
                >
                  {isSending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : isSent ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <Send className="size-3.5" aria-hidden />
                  )}
                  {isSent ? t("messages.forwardedDone") : t("messages.send")}
                </Button>
              </div>
            );
          })}

          {filteredConversations.length === 0 && extraUsers.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-xs">
              {t("messages.noUsersFound")}
            </p>
          ) : null}
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
          >
            {t("messages.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
