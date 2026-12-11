"use client";

import { Check, Loader2, Search, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ChatUserAvatar } from "@/components/messages/conversation-avatar";
import { useMessages } from "@/components/messages/messages-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { addGroupMembers, searchChatUsers } from "@/lib/messages/api";
import { cn } from "@/lib/utils";
import type { ChatConversation, ChatUser } from "@/types/api";

export function GroupMembersDialog({
  conversation,
  open,
  onOpenChange,
  onUpdated,
}: {
  conversation: ChatConversation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (conv: ChatConversation) => void;
}) {
  const { t } = useTranslation();
  const { upsertConversation } = useMessages();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const existingIds = new Set(conversation.participants.map((p) => p.user.id));

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery("");
      setSelectedIds([]);
      setUsers([]);
    }
    onOpenChange(nextOpen);
  }

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void searchChatUsers(query.trim(), 25)
        .then((res) => {
          if (active) {
            setUsers(res.filter((u) => !existingIds.has(u.id)));
          }
        })
        .catch(() => {
          if (active) setUsers([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query, conversation.participants.length]);

  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleAdd() {
    if (selectedIds.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const updated = await addGroupMembers(conversation.id, selectedIds);
      upsertConversation(updated);
      onUpdated?.(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.addMembersError")));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        title={t("messages.addMembersTitle")}
        className="flex h-[460px] max-h-[calc(100vh-4rem)] max-w-md flex-col overflow-hidden rounded-2xl"
      >
        <div className="shrink-0">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("messages.searchPeoplePlaceholder")}
            leadingIcon={<Search className="size-4" />}
            className="focus-visible:border-border focus-visible:ring-0"
            autoFocus
          />
        </div>

        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="text-muted-foreground flex h-full items-center justify-center gap-2 text-xs">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              <span>{t("messages.loading")}</span>
            </div>
          ) : users.length === 0 ? (
            <div className="text-muted-foreground flex h-full items-center justify-center px-4 text-center text-xs">
              <p>{t("messages.noUsersFound")}</p>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {users.map((u) => {
                const selected = selectedIds.includes(u.id);
                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => toggle(u.id)}
                      className={cn(
                        "hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                        selected && "bg-surface-selected",
                      )}
                    >
                      <ChatUserAvatar user={u} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {u.full_name.trim() || u.username}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          @{u.username}
                        </span>
                      </span>
                      {selected ? (
                        <Check
                          className="text-primary size-4 shrink-0"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="mt-3 shrink-0">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t("messages.cancel")}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={selectedIds.length === 0 || submitting}
            onClick={() => void handleAdd()}
          >
            <UserPlus className="size-4" aria-hidden />
            {t("messages.addMembersAction")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
