"use client";

import { Check, Loader2, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ChatUserAvatar } from "@/components/messages/conversation-avatar";
import { useMessages } from "@/components/messages/messages-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    const initial: Record<string, string> = {};
    for (const p of conversation.participants) {
      initial[p.user.id] = p.nickname ?? "";
    }
    setDrafts(initial);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  async function saveNickname(userId: string, rawValue: string) {
    if (savingUserId) return;
    const cleaned = rawValue.trim() || null;
    setSavingUserId(userId);
    try {
      const updated = await updateParticipantNickname(
        conversation.id,
        userId,
        cleaned,
      );
      upsertConversation(updated);
      onUpdated?.(updated);
      setDrafts((prev) => ({ ...prev, [userId]: cleaned ?? "" }));
    } catch (err) {
      toast.error(describeApiError(err, t("messages.nicknameSaveError")));
    } finally {
      setSavingUserId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("messages.nicknamesTitle")} className="max-w-md">
        <TooltipProvider delayDuration={250}>
          <ul className="max-h-80 space-y-3 overflow-y-auto pr-0.5">
            {conversation.participants.map((part) => {
              const realName =
                part.user.full_name.trim() || part.user.username;
              const draft = drafts[part.user.id] ?? "";
              const current = part.nickname ?? "";
              const changed = draft.trim() !== current.trim();
              const isBusy = savingUserId === part.user.id;
              return (
                <li
                  key={part.user.id}
                  className="flex items-center gap-2.5"
                >
                  <ChatUserAvatar user={part.user} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">
                        {realName}
                      </span>
                      <span className="text-muted-foreground truncate text-[11px]">
                        @{part.user.username}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={draft}
                        maxLength={64}
                        placeholder={t("messages.nicknamePlaceholder")}
                        aria-label={t("messages.nicknameFor", {
                          name: realName,
                        })}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [part.user.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && changed) {
                            e.preventDefault();
                            void saveNickname(part.user.id, draft);
                          }
                        }}
                        className="h-8 text-xs"
                      />
                      {current ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={isBusy}
                              aria-label={t("messages.clearNickname")}
                              onClick={() => void saveNickname(part.user.id, "")}
                              className="size-8 shrink-0"
                            >
                              <RotateCcw className="size-3.5" aria-hidden />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("messages.clearNickname")}
                          </TooltipContent>
                        </Tooltip>
                      ) : null}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant={changed ? "primary" : "secondary"}
                            size="icon"
                            disabled={!changed || isBusy}
                            aria-label={t("messages.save")}
                            onClick={() =>
                              void saveNickname(part.user.id, draft)
                            }
                            className="size-8 shrink-0"
                          >
                            {isBusy ? (
                              <Loader2
                                className="size-3.5 animate-spin"
                                aria-hidden
                              />
                            ) : (
                              <Check className="size-3.5" aria-hidden />
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("messages.save")}</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </TooltipProvider>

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
