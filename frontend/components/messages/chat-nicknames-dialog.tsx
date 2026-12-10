"use client";

import { Check, Loader2, Pencil, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ChatUserAvatar } from "@/components/messages/conversation-avatar";
import { useMessages } from "@/components/messages/messages-provider";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { updateParticipantNickname } from "@/lib/messages/api";
import type { ChatConversation } from "@/types/api";

export function ChatNicknamesDialog({
  conversation,
  open,
  onOpenChange,
  onUpdated,
}: {
  conversation: ChatConversation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (updated: ChatConversation) => void;
}) {
  const { t } = useTranslation();
  const { upsertConversation } = useMessages();
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setEditingUserId(null);
    setDraft("");
  } else if (!open && prevOpen) {
    setPrevOpen(false);
    setEditingUserId(null);
    setDraft("");
  }

  function startEditing(userId: string, currentNickname: string) {
    if (savingUserId) return;
    setEditingUserId(userId);
    setDraft(currentNickname);
  }

  async function saveNickname(
    userId: string,
    rawValue: string,
    currentNickname: string,
  ) {
    if (savingUserId) return;
    const cleaned = rawValue.trim() || null;
    if ((cleaned ?? "") === currentNickname.trim()) {
      setEditingUserId(null);
      return;
    }
    setSavingUserId(userId);
    try {
      const updated = await updateParticipantNickname(
        conversation.id,
        userId,
        cleaned,
      );
      upsertConversation(updated);
      onUpdated?.(updated);
      setEditingUserId(null);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.nicknameSaveError")));
    } finally {
      setSavingUserId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("messages.nicknamesTitle")}
        headerCentered
        className="max-w-md rounded-2xl"
      >
        <TooltipProvider delayDuration={250}>
          <ul className="max-h-96 space-y-1 overflow-y-auto pr-0.5">
            {conversation.participants.map((part) => {
              const realName =
                part.user.full_name.trim() || part.user.username;
              const current = part.nickname?.trim() ?? "";
              const isEditing = editingUserId === part.user.id;
              const isBusy = savingUserId === part.user.id;

              if (isEditing) {
                return (
                  <li
                    key={part.user.id}
                    className="flex items-center gap-3 rounded-xl px-2.5 py-2"
                  >
                    <ChatUserAvatar user={part.user} size="md" showOnline={false} />
                    <div className="relative min-w-0 flex-1">
                      <input
                        type="text"
                        value={draft}
                        maxLength={64}
                        autoFocus
                        placeholder={t("messages.nicknamePlaceholder")}
                        aria-label={t("messages.nicknameFor", {
                          name: realName,
                        })}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void saveNickname(part.user.id, draft, current);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingUserId(null);
                          }
                        }}
                        className="bg-muted/85 text-foreground placeholder:text-muted-foreground h-10 w-full rounded-full px-4 pr-9 text-sm outline-none"
                      />
                      {draft ? (
                        <button
                          type="button"
                          aria-label={t("messages.clearNickname")}
                          onClick={() => setDraft("")}
                          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      ) : null}
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={t("messages.save")}
                          onClick={() =>
                            void saveNickname(part.user.id, draft, current)
                          }
                          className="bg-muted text-foreground hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2
                              className="size-4 animate-spin"
                              aria-hidden
                            />
                          ) : (
                            <Check className="size-4" aria-hidden />
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("messages.save")}</TooltipContent>
                    </Tooltip>
                  </li>
                );
              }

              return (
                <li key={part.user.id}>
                  <div className="hover:bg-surface-hover flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors duration-150">
                    <button
                      type="button"
                      onClick={() => startEditing(part.user.id, current)}
                      className="focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <ChatUserAvatar
                        user={part.user}
                        size="md"
                        showOnline={false}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="text-foreground block truncate text-sm font-semibold">
                          {current || realName}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          {current ? realName : t("messages.setNickname")}
                        </span>
                      </span>
                    </button>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={t("messages.editNicknameFor", {
                            name: realName,
                          })}
                          onClick={() => startEditing(part.user.id, current)}
                          className="bg-muted/85 text-foreground hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <Pencil className="size-4" aria-hidden />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {t("messages.editNicknameFor", { name: realName })}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </li>
              );
            })}
          </ul>
        </TooltipProvider>
      </DialogContent>
    </Dialog>
  );
}
