"use client";

import { Check, Loader2, Search, Users, X } from "lucide-react";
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
import {
  createGroupConversation,
  searchChatUsers,
} from "@/lib/messages/api";
import { cn } from "@/lib/utils";
import type { ChatConversation, ChatUser } from "@/types/api";

export function NewChatDialog({
  open,
  onOpenChange,
  initialTab = "direct",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "direct" | "group";
  onCreated?: (conv: ChatConversation) => void;
}) {
  const { t } = useTranslation();
  const { openDirectChat, openConversation, upsertConversation } = useMessages();

  const [tabOverride, setTabOverride] = useState<"direct" | "group" | null>(
    null,
  );
  const tab = tabOverride ?? initialTab;
  const [query, setQuery] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<ChatUser[]>([]);
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setTabOverride(null);
      setQuery("");
      setGroupTitle("");
      setSelectedUsers([]);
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
          if (active) setUsers(res);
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
  }, [open, query]);

  async function handleSelectDirect(user: ChatUser) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const conv = await openDirectChat(user.id);
      if (conv) onCreated?.(conv);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.createError")));
    } finally {
      setSubmitting(false);
    }
  }

  function toggleMember(user: ChatUser) {
    setSelectedUsers((prev) =>
      prev.some((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, user],
    );
  }

  async function handleCreateGroup() {
    const title = groupTitle.trim();
    if (!title || selectedUsers.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const conv = await createGroupConversation(
        title,
        selectedUsers.map((u) => u.id),
      );
      upsertConversation(conv);
      openConversation(conv.id);
      onCreated?.(conv);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.createError")));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        title={t("messages.newChatTitle")}
        className="flex h-[520px] max-h-[calc(100vh-4rem)] max-w-md flex-col overflow-hidden rounded-2xl"
      >
        <div
          role="tablist"
          className="bg-surface-sunken mb-3 grid shrink-0 grid-cols-2 gap-1 rounded-xl p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "direct"}
            onClick={() => setTabOverride("direct")}
            className={cn(
              "focus-visible:ring-ring cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
              tab === "direct"
                ? "bg-surface text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t("messages.directTab")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "group"}
            onClick={() => setTabOverride("group")}
            className={cn(
              "focus-visible:ring-ring cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
              tab === "group"
                ? "bg-surface text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t("messages.groupTab")}
          </button>
        </div>

        {tab === "group" ? (
          <div className="mb-2.5 shrink-0">
            <Input
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder={t("messages.groupNamePlaceholder")}
              aria-label={t("messages.groupNamePlaceholder")}
              maxLength={120}
              className="focus-visible:border-border focus-visible:ring-0"
            />
          </div>
        ) : null}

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
                const isSelected = selectedUsers.some((s) => s.id === u.id);
                const label = u.full_name.trim() || u.username;
                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        tab === "direct"
                          ? void handleSelectDirect(u)
                          : toggleMember(u)
                      }
                      className={cn(
                        "hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                        isSelected && "bg-surface-selected",
                      )}
                    >
                      <ChatUserAvatar user={u} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {label}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          @{u.username}
                        </span>
                      </span>
                      {tab === "group" && isSelected ? (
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

        {tab === "group" && selectedUsers.length > 0 ? (
          <div className="border-border/60 mt-2 flex max-h-[72px] shrink-0 flex-wrap gap-1.5 overflow-y-auto border-t pt-2">
            {selectedUsers.map((u) => (
              <span
                key={u.id}
                className="bg-primary-subtle text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
              >
                <span>{u.full_name.trim() || u.username}</span>
                <button
                  type="button"
                  aria-label={t("messages.removeMember")}
                  onClick={() => toggleMember(u)}
                  className="hover:text-foreground cursor-pointer rounded-full p-0.5"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {tab === "group" ? (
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
              disabled={
                !groupTitle.trim() || selectedUsers.length === 0 || submitting
              }
              onClick={() => void handleCreateGroup()}
            >
              <Users className="size-4" aria-hidden />
              {t("messages.createGroupAction")}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
