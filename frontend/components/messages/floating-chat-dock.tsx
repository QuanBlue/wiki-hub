"use client";

import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { getChatHeaderTheme } from "@/components/messages/chat-header-theme";
import { getChatTheme } from "@/lib/messages/chat-themes";
import { ConversationAvatar } from "@/components/messages/conversation-avatar";
import { FloatingChatWindow } from "@/components/messages/floating-chat-window";
import {
  getConversationDisplayName,
  getOtherDirectParticipant,
  useMessages,
} from "@/components/messages/messages-provider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/context";
import { formatConversationPreview } from "@/lib/messages/format";
import { cn } from "@/lib/utils";

function maxWindowsForWidth(width: number): number {
  if (width >= 1440) return 3;
  if (width >= 1024) return 2;
  return 1;
}

export function FloatingChatDock() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const {
    chatEnabled,
    currentUser,
    conversations,
    openWindowIds,
    minimizedIds,
    openConversation,
    minimizeWindow,
    closeWindow,
  } = useMessages();

  const [maxOpen, setMaxOpen] = useState(2);

  useEffect(() => {
    const update = () => setMaxOpen(maxWindowsForWidth(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const isMessagesRoute = pathname?.startsWith("/messages") ?? false;
  const visible = chatEnabled && Boolean(currentUser) && !isMessagesRoute;

  const convMap = new Map(conversations.map((c) => [c.id, c]));
  const openConvs = openWindowIds
    .map((id) => convMap.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const visibleWindows = openConvs.slice(-maxOpen);
  const overflowMinimized = openConvs.slice(0, Math.max(0, openConvs.length - maxOpen));
  const bubbleConvs = [
    ...overflowMinimized,
    ...minimizedIds
      .map((id) => convMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c)),
  ].slice(0, 6);

  const currentTailWindowId =
    visibleWindows[visibleWindows.length - 1]?.id ?? null;
  const [prevTailWindowId, setPrevTailWindowId] = useState<string | null>(
    currentTailWindowId,
  );
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>(
    currentTailWindowId,
  );
  if (currentTailWindowId !== prevTailWindowId) {
    setPrevTailWindowId(currentTailWindowId);
    setFocusedWindowId(currentTailWindowId);
  }

  useEffect(() => {
    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest("[data-chat-window-id]") ||
        target.closest("[data-radix-popper-content-wrapper]") ||
        target.closest('[role="dialog"]') ||
        target.closest('[role="menu"]')
      ) {
        return;
      }
      setFocusedWindowId(null);
    }
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () =>
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, []);

  // Publish dynamic dock offset so ScrollToTop shifts neatly above either
  // expanded mini windows or stacked minimized chat bubbles.
  useEffect(() => {
    const root = document.documentElement;
    if (!visible || (visibleWindows.length === 0 && bubbleConvs.length === 0)) {
      root.style.removeProperty("--wh-messenger-dock-offset");
      return;
    }
    const bubblesHeight =
      bubbleConvs.length > 0
        ? 20 +
          bubbleConvs.length * 48 +
          Math.max(0, bubbleConvs.length - 1) * 10
        : 0;
    const windowHeight = visibleWindows.length > 0 ? 472 : 0;
    const offsetPx = Math.max(windowHeight, bubblesHeight);
    root.style.setProperty("--wh-messenger-dock-offset", `${offsetPx}px`);
    return () => {
      root.style.removeProperty("--wh-messenger-dock-offset");
    };
  }, [bubbleConvs.length, visible, visibleWindows.length]);

  if (!visible || !currentUser) return null;
  if (visibleWindows.length === 0 && bubbleConvs.length === 0) return null;

  return (
    <TooltipProvider delayDuration={250}>
      <div className="wh-messenger-dock pointer-events-none fixed right-4 bottom-0 z-[38] hidden flex-row-reverse items-end gap-3 sm:flex">
        {/* Minimized avatar bubbles stack on the right */}
        {bubbleConvs.length > 0 ? (
          <div className="pointer-events-auto mb-3 flex flex-col items-center gap-2.5">
            {bubbleConvs.map((conv) => {
              const title = getConversationDisplayName(conv, currentUser.id);
              const preview = formatConversationPreview(conv, currentUser.id, t);
              const other =
                conv.kind === "direct"
                  ? getOtherDirectParticipant(conv, currentUser.id)
                  : null;
              const convTheme = getChatTheme(conv.theme_key);
              const bubbleTheme = convTheme
                ? null
                : getChatHeaderTheme(other?.user.welcome_effect);
              const BubbleEffectIcon = bubbleTheme?.Icon;
              const ringClass = convTheme?.ringClass ?? bubbleTheme?.ringClass;
              return (
                <div key={conv.id} className="group relative">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => openConversation(conv.id)}
                        aria-label={title}
                        className={cn(
                          "ring-surface border-border-strong/75 bg-surface hover:border-primary/80 focus-visible:ring-ring relative flex size-12 cursor-pointer items-center justify-center rounded-full border ring-2 shadow-[0_8px_24px_-4px_rgba(15,23,42,0.32),0_3px_8px_rgba(15,23,42,0.16)] transition-[transform,box-shadow,border-color] duration-150 hover:scale-105 hover:shadow-[0_12px_28px_-4px_rgba(15,23,42,0.4)] focus-visible:ring-2 focus-visible:outline-none dark:shadow-[0_10px_28px_rgba(0,0,0,0.72)]",
                          ringClass,
                        )}
                      >
                        <ConversationAvatar
                          conversation={conv}
                          currentUserId={currentUser.id}
                          size="md"
                        />
                        {BubbleEffectIcon ? (
                          <span
                            aria-hidden
                            className="border-surface bg-surface text-foreground absolute -bottom-0.5 -left-0.5 flex size-4 items-center justify-center rounded-full border shadow-xs group-hover:hidden"
                          >
                            <BubbleEffectIcon className="size-2.5" aria-hidden />
                          </span>
                        ) : null}
                        {conv.unread_count > 0 ? (
                          <span className="bg-danger text-danger-foreground ring-surface absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-semibold ring-2 shadow-xs">
                            {conv.unread_count > 99 ? "99+" : conv.unread_count}
                          </span>
                        ) : null}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="left">
                      <p className="font-semibold">{title}</p>
                      <p className="text-muted-foreground max-w-48 truncate text-[11px]">
                        {preview}
                      </p>
                    </TooltipContent>
                  </Tooltip>

                  <button
                    type="button"
                    aria-label={t("messages.close")}
                    onClick={() => closeWindow(conv.id)}
                    className="border-border-strong bg-surface text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring absolute -top-1 -left-1 hidden size-4.5 cursor-pointer items-center justify-center rounded-full border shadow-sm group-focus-within:flex group-hover:flex focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <X className="size-2.5" aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Expanded mini windows extend leftward */}
        {visibleWindows.map((conv) => (
          <FloatingChatWindow
            key={conv.id}
            conversation={conv}
            currentUserId={currentUser.id}
            isActive={focusedWindowId === conv.id}
            onActivate={() => setFocusedWindowId(conv.id)}
            onMinimize={() => minimizeWindow(conv.id)}
            onClose={() => closeWindow(conv.id)}
          />
        ))}
      </div>
    </TooltipProvider>
  );
}
