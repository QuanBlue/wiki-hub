"use client";

import { Pin, PinOff } from "lucide-react";

import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/context";
import { formatRelative } from "@/lib/relative-time";
import type { ChatConversation, ChatMessage, ChatPinnedMessage } from "@/types/api";

export function PinnedMessagesDialog({
  conversation,
  pins,
  open,
  onOpenChange,
  onJumpToMessage,
  onUnpin,
}: {
  conversation: ChatConversation;
  pins: ChatPinnedMessage[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJumpToMessage: (messageId: string) => void;
  onUnpin: (message: ChatMessage) => void;
}) {
  const { t, locale } = useTranslation();

  function senderDisplayName(msg: ChatMessage): string {
    const part = conversation.participants.find(
      (p) => p.user.id === msg.sender_id,
    );
    return (
      part?.nickname?.trim() ||
      msg.sender?.full_name.trim() ||
      msg.sender?.username ||
      ""
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("messages.pinnedMessagesTitle")} className="max-w-md">
        {pins.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center py-8 text-center text-xs">
            <Pin className="mb-2 size-6 opacity-50" aria-hidden />
            <p>{t("messages.noPinnedMessages")}</p>
          </div>
        ) : (
          <TooltipProvider delayDuration={250}>
            <ul className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
              {pins.map((pin) => {
                const msg = pin.message;
                const name = senderDisplayName(msg);
                const preview =
                  msg.body.trim() ||
                  (msg.attachments.length > 0
                    ? t("messages.attachmentCount", {
                        count: msg.attachments.length,
                      })
                    : msg.nas_share?.name
                      ? t("nas.chat.preview", { name: msg.nas_share.name })
                      : msg.shared_page?.title || t("messages.sharedPagePreview"));
                return (
                  <li
                    key={pin.id}
                    className="border-border bg-surface-sunken/60 flex items-start gap-2.5 rounded-lg border p-2.5"
                  >
                    {msg.sender ? (
                      <Avatar
                        name={msg.sender.full_name}
                        username={msg.sender.username}
                        src={versionedAvatarUrl(
                          msg.sender.avatar_url,
                          msg.sender.avatar_updated_at,
                        )}
                        crop={msg.sender.avatar_crop}
                        contentType={msg.sender.avatar_content_type}
                        className="mt-0.5 size-7 shrink-0"
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onJumpToMessage(pin.message_id);
                      }}
                      className="hover:text-primary focus-visible:ring-ring min-w-0 flex-1 cursor-pointer rounded text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <p className="truncate text-xs font-semibold">{name}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs break-words">
                        {preview}
                      </p>
                      <p className="text-muted-foreground mt-1 text-[10px]">
                        {t("messages.pinnedAtMeta", {
                          time: formatRelative(pin.pinned_at, locale),
                        })}
                      </p>
                    </button>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => onUnpin(msg)}
                          aria-label={t("messages.unpinMessage")}
                          className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring shrink-0 cursor-pointer rounded-md p-1.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <PinOff className="size-3.5" aria-hidden />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {t("messages.unpinMessage")}
                      </TooltipContent>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          </TooltipProvider>
        )}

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
