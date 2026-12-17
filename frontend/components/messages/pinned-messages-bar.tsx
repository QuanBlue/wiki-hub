"use client";

import { ChevronRight, Pin, PinOff } from "lucide-react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { ChatMessage, ChatPinnedMessage } from "@/types/api";

export function PinnedMessagesBar({
  pins,
  compact = false,
  onJumpToMessage,
  onOpenAll,
  onUnpin,
}: {
  pins: ChatPinnedMessage[];
  compact?: boolean;
  onJumpToMessage: (messageId: string) => void;
  onOpenAll: () => void;
  onUnpin?: (message: ChatMessage) => void;
}) {
  const { t } = useTranslation();

  if (pins.length === 0) return null;

  const latest = pins[0]!;
  const msg = latest.message;
  const previewText =
    msg.body.trim() ||
    (msg.attachments.length > 0
      ? t("messages.attachmentLabel")
      : msg.nas_share?.name
        ? t("nas.chat.preview", { name: msg.nas_share.name })
        : msg.shared_page?.title || t("messages.sharedPagePreview"));

  return (
    <TooltipProvider delayDuration={250}>
      <div
        className={cn(
          "border-border bg-surface-sunken/80 flex shrink-0 items-center gap-2 border-b",
          compact ? "px-3 py-1.5" : "px-4 py-2",
        )}
      >
        <Pin className="wh-chat-accent-text size-3.5 shrink-0" aria-hidden />
        <button
          type="button"
          onClick={() => onJumpToMessage(latest.message_id)}
          className="focus-visible:ring-ring min-w-0 flex-1 cursor-pointer rounded-md px-1.5 py-0.5 text-left transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
        >
          <span className="block truncate text-xs font-medium">
            {previewText}
          </span>
        </button>

        {pins.length === 1 && onUnpin ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onUnpin(latest.message)}
                aria-label={t("messages.unpinMessage")}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring shrink-0 cursor-pointer rounded-full p-1 transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
              >
                <PinOff className="size-3.5" aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("messages.unpinMessage")}</TooltipContent>
          </Tooltip>
        ) : null}

        <button
          type="button"
          onClick={onOpenAll}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
        >
          <span>
            {pins.length > 1
              ? t("messages.pinnedCountBadge", { count: pins.length })
              : t("messages.viewPinned")}
          </span>
          <ChevronRight className="size-3" aria-hidden />
        </button>
      </div>
    </TooltipProvider>
  );
}
