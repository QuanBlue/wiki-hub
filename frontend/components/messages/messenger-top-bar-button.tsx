"use client";

import {
  Bell,
  BellOff,
  CheckCheck,
  Maximize2,
  MessageCircleMore,
  MoreHorizontal,
  Search,
  SquarePen,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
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
import { NewChatDialog } from "@/components/messages/new-chat-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/context";
import { searchChatUsers, type ConversationFilter } from "@/lib/messages/api";
import {
  getDesktopNotificationReason,
  type DesktopNotificationSupportReason,
} from "@/lib/messages/desktop-notify";
import { formatConversationPreview } from "@/lib/messages/format";
import { formatRelative } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import type { ChatUser } from "@/types/api";

export function formatMessageBadge(count: number): string {
  return count > 99 ? "99+" : String(count);
}

export function MessengerTopBarButton() {
  const { t, locale } = useTranslation();
  const {
    chatEnabled,
    currentUser,
    summary,
    conversations,
    soundEnabled,
    setSoundEnabled,
    desktopNotifyEnabled,
    desktopNotifyPermission,
    toggleDesktopNotify,
    requestDesktopNotify,
    openConversation,
    openDirectChat,
    markConversationRead,
    toggleMute,
    refreshConversations,
  } = useMessages();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [query, setQuery] = useState("");
  const [peopleResults, setPeopleResults] = useState<ChatUser[]>([]);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatTab, setNewChatTab] = useState<"direct" | "group">("direct");
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [desktopReason, setDesktopReason] =
    useState<DesktopNotificationSupportReason>("supported");

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setDesktopReason(getDesktopNotificationReason());
    });
    return () => {
      active = false;
    };
  }, [desktopNotifyPermission]);

  async function handleDesktopNotifyToggle() {
    const perm = await toggleDesktopNotify();
    if (perm === "denied") {
      toast.info(t("messages.desktopNotifyBlocked"));
    } else if (perm === "unsupported") {
      toast.info(t("messages.desktopNotifyUnsupported"));
    }
  }

  async function handleRequestDesktopNotify() {
    const perm = await requestDesktopNotify();
    if (perm === "granted") {
      toast.success(t("notifications.desktopNotifyEnabledToast"));
    } else if (perm === "denied") {
      toast.info(t("messages.desktopNotifyBlocked"));
    } else if (perm === "unsupported") {
      toast.info(t("messages.desktopNotifyUnsupported"));
    }
  }

  useEffect(() => {
    if (!open || !chatEnabled) return;
    void refreshConversations();
  }, [open, chatEnabled, refreshConversations]);

  useEffect(() => {
    if (!open || !query.trim()) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void searchChatUsers(query.trim(), 6)
        .then((res) => {
          if (active) setPeopleResults(res);
        })
        .catch(() => {
          if (active) setPeopleResults([]);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const activePeopleResults = open && query.trim() ? peopleResults : [];

  const filteredConversations = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filter === "unread" && conv.unread_count <= 0) return false;
      if (filter === "groups" && conv.kind !== "group") return false;
      if (!term) return true;
      const name = getConversationDisplayName(conv, currentUser?.id).toLowerCase();
      if (name.includes(term)) return true;
      return conv.participants.some(
        (p) =>
          p.user.id !== currentUser?.id &&
          (p.user.username.toLowerCase().includes(term) ||
            p.user.full_name.toLowerCase().includes(term) ||
            (p.nickname && p.nickname.toLowerCase().includes(term))),
      );
    });
  }, [conversations, currentUser?.id, filter, query]);

  function handlePopoverOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setPeopleResults([]);
      setFilter("all");
    }
  }

  if (!chatEnabled) return null;

  const unread = summary.unread_conversations;
  const ariaLabel =
    unread > 0
      ? t("messages.topBarUnreadAria", { count: unread })
      : t("messages.title");

  return (
    <TooltipProvider delayDuration={250}>
      <Popover open={open} onOpenChange={handlePopoverOpenChange}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                aria-label={ariaLabel}
              >
                <MessageCircleMore className="size-4" aria-hidden />
                {unread > 0 ? (
                  <span
                    aria-hidden
                    className="bg-danger text-danger-foreground ring-background absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-semibold ring-2"
                  >
                    {formatMessageBadge(unread)}
                  </span>
                ) : null}
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>{ariaLabel}</TooltipContent>
        </Tooltip>

        <PopoverContent
          align="end"
          className="w-[360px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl p-0"
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
            <h2 className="text-xl font-bold tracking-tight">
              {t("messages.title")}
            </h2>
            <div className="flex items-center gap-1">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                        aria-label={t("messages.moreActions")}
                      >
                        <MoreHorizontal className="size-4" aria-hidden />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t("messages.moreActions")}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" className="min-w-52">
                  <DropdownMenuItem
                    onSelect={() => void handleDesktopNotifyToggle()}
                  >
                    {desktopNotifyPermission === "granted" &&
                    desktopNotifyEnabled ? (
                      <Bell className="text-primary size-4" aria-hidden />
                    ) : (
                      <BellOff className="size-4" aria-hidden />
                    )}
                    {desktopNotifyPermission === "granted" &&
                    desktopNotifyEnabled
                      ? t("messages.desktopNotifyOn")
                      : desktopNotifyPermission === "granted"
                        ? t("messages.desktopNotifyOff")
                        : t("messages.desktopNotifyEnable")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setSoundEnabled(!soundEnabled)}
                  >
                    {soundEnabled ? (
                      <Volume2 className="size-4" aria-hidden />
                    ) : (
                      <VolumeX className="size-4" aria-hidden />
                    )}
                    {soundEnabled
                      ? t("messages.soundOn")
                      : t("messages.soundOff")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      handlePopoverOpenChange(false);
                      setNewChatTab("group");
                      setNewChatOpen(true);
                    }}
                  >
                    <Users className="size-4" aria-hidden />
                    {t("messages.newGroup")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/messages"
                    onClick={() => handlePopoverOpenChange(false)}
                    aria-label={t("messages.openFull")}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                  >
                    <Maximize2 className="size-4" aria-hidden />
                  </Link>
                </TooltipTrigger>
                <TooltipContent>{t("messages.openFull")}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                    onClick={() => {
                      handlePopoverOpenChange(false);
                      setNewChatTab("direct");
                      setNewChatOpen(true);
                    }}
                    aria-label={t("messages.newMessage")}
                  >
                    <SquarePen className="size-4" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("messages.newMessage")}</TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="space-y-2.5 px-4 pb-2.5">
            <div className="bg-surface-hover/85 focus-within:bg-surface-hover flex h-9 items-center gap-2 rounded-full border border-transparent px-3 transition-colors duration-150">
              <Search
                className="text-muted-foreground size-4 shrink-0"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("messages.searchConversationsPlaceholder")}
                aria-label={t("messages.searchConversationsPlaceholder")}
                className="placeholder:text-muted-foreground w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(["all", "unread", "groups"] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setFilter(tabKey)}
                  className={cn(
                    "focus-visible:ring-ring cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                    filter === tabKey
                      ? "bg-primary-subtle text-primary"
                      : "text-foreground/80 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] dark:hover:bg-white/[0.08]",
                  )}
                >
                  {t(`messages.filter_${tabKey}`)}
                </button>
              ))}
            </div>

            {desktopNotifyPermission === "default" && !promptDismissed ? (
              <div className="bg-primary-subtle/70 border-primary/20 flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs">
                <span className="text-foreground min-w-0 flex-1 leading-snug">
                  {t("messages.desktopNotifyPrompt")}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleRequestDesktopNotify()}
                    className="bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-ring cursor-pointer rounded-full px-2.5 py-0.5 font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {t("messages.desktopNotifyEnableBtn")}
                  </button>
                  <button
                    type="button"
                    aria-label={t("messages.close")}
                    onClick={() => setPromptDismissed(true)}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-full p-0.5 transition-colors duration-150 hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>
            ) : !promptDismissed &&
              (desktopNotifyPermission === "denied" ||
                (desktopNotifyPermission === "unsupported" &&
                  desktopReason === "insecure_context")) ? (
              <div className="bg-surface-sunken border-border/70 flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px]">
                <span className="text-muted-foreground min-w-0 flex-1 leading-snug">
                  {desktopNotifyPermission === "denied"
                    ? t("messages.desktopNotifyBlocked")
                    : t("messages.desktopNotifyUnsupported")}
                </span>
                <button
                  type="button"
                  aria-label={t("messages.close")}
                  onClick={() => setPromptDismissed(true)}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-150 hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            ) : null}
          </div>

          <div className="max-h-[420px] overflow-y-auto px-2 pb-2">
            {filteredConversations.length === 0 && activePeopleResults.length === 0 ? (
              <div className="px-6 py-8 text-center">
                <p className="text-sm font-medium">
                  {t("messages.emptyListTitle")}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {t("messages.emptyListHint")}
                </p>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {filteredConversations.map((conv) => {
                  const title = getConversationDisplayName(
                    conv,
                    currentUser?.id,
                  );
                  const preview = formatConversationPreview(
                    conv,
                    currentUser?.id,
                    t,
                  );
                  const isUnread = conv.unread_count > 0;
                  const timeLabel = conv.last_message_at
                    ? formatRelative(conv.last_message_at, locale)
                    : "";

                  return (
                    <li key={conv.id} className="group relative flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          handlePopoverOpenChange(false);
                          openConversation(conv.id);
                        }}
                        className="focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 pr-9 text-left transition-colors duration-150 hover:bg-foreground/[0.05] active:bg-foreground/[0.09] focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset dark:hover:bg-white/[0.07]"
                      >
                        <ConversationAvatar
                          conversation={conv}
                          currentUserId={currentUser?.id}
                          size="lg"
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "text-foreground block truncate text-[14px]",
                              isUnread ? "font-semibold" : "font-medium",
                            )}
                          >
                            {title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1 text-[13px]">
                            <span
                              className={cn(
                                "min-w-0 truncate",
                                isUnread
                                  ? "text-foreground font-semibold"
                                  : "text-muted-foreground",
                              )}
                            >
                              {preview}
                            </span>
                            {timeLabel ? (
                              <span className="text-muted-foreground shrink-0 text-xs">
                                · {timeLabel}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>

                      {conv.is_muted || isUnread ? (
                        <div className="pointer-events-none absolute right-3 flex items-center gap-1.5 transition-opacity duration-150 group-focus-within:opacity-0 group-hover:opacity-0">
                          {conv.is_muted ? (
                            <BellOff
                              className="text-muted-foreground size-3.5 shrink-0"
                              aria-label={t("messages.muted")}
                            />
                          ) : null}
                          {isUnread ? (
                            <span
                              aria-hidden
                              className="bg-primary size-2.5 shrink-0 rounded-full"
                            />
                          ) : null}
                        </div>
                      ) : null}

                      <div className="absolute right-2.5 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="border-border bg-surface hover:bg-surface-hover size-8 rounded-full border shadow-sm"
                              aria-label={t("messages.conversationActions")}
                            >
                              <MoreHorizontal className="size-4" aria-hidden />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {isUnread ? (
                              <DropdownMenuItem
                                onClick={() => void markConversationRead(conv.id)}
                              >
                                <CheckCheck className="size-3.5" aria-hidden />
                                {t("messages.markRead")}
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuItem
                              onClick={() =>
                                void toggleMute(
                                  conv.id,
                                  conv.is_muted
                                    ? null
                                    : new Date(
                                        Date.now() + 8 * 3600 * 1000,
                                      ).toISOString(),
                                )
                              }
                            >
                              <BellOff className="size-3.5" aria-hidden />
                              {conv.is_muted
                                ? t("messages.unmute")
                                : t("messages.mute8h")}
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link
                                href={`/messages?c=${encodeURIComponent(conv.id)}`}
                                onClick={() => handlePopoverOpenChange(false)}
                              >
                                <Maximize2 className="size-3.5" aria-hidden />
                                {t("messages.openFull")}
                              </Link>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </li>
                  );
                })}

                {activePeopleResults.length > 0 ? (
                  <li className="px-2.5 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {t("messages.peopleSection")}
                  </li>
                ) : null}

                {activePeopleResults.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => {
                        handlePopoverOpenChange(false);
                        void openDirectChat(person.id);
                      }}
                      className="focus-visible:ring-ring flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 hover:bg-foreground/[0.05] active:bg-foreground/[0.09] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.07]"
                    >
                      <ChatUserAvatar user={person} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {person.full_name.trim() || person.username}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          @{person.username}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/messages"
            onClick={() => handlePopoverOpenChange(false)}
            className="border-border/70 text-primary hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex items-center justify-center border-t py-2.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
          >
            {t("messages.seeAllInMessages")}
          </Link>
        </PopoverContent>
      </Popover>

      <NewChatDialog
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        initialTab={newChatTab}
      />
    </TooltipProvider>
  );
}
