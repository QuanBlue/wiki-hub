"use client";

import {
  BellOff,
  CheckCheck,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Search,
  SquarePen,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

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
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslation } from "@/lib/i18n/context";
import { searchChatUsers, type ConversationFilter } from "@/lib/messages/api";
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
            p.user.full_name.toLowerCase().includes(term)),
      );
    });
  }, [conversations, currentUser?.id, filter, query]);

  if (!chatEnabled) return null;

  const unread = summary.unread_conversations;
  const ariaLabel =
    unread > 0
      ? t("messages.topBarUnreadAria", { count: unread })
      : t("messages.title");

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={ariaLabel}
            title={ariaLabel}
          >
            <MessageCircle className="size-4" aria-hidden />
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

        <PopoverContent
          align="end"
          className="w-[24rem] max-w-[calc(100vw-1.5rem)] overflow-hidden p-0"
        >
          <div className="border-border flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
            <h2 className="text-sm font-semibold">{t("messages.title")}</h2>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => setSoundEnabled(!soundEnabled)}
                aria-label={
                  soundEnabled
                    ? t("messages.soundOn")
                    : t("messages.soundOff")
                }
                title={
                  soundEnabled
                    ? t("messages.soundOn")
                    : t("messages.soundOff")
                }
              >
                {soundEnabled ? (
                  <Volume2 className="size-3.5" aria-hidden />
                ) : (
                  <VolumeX className="size-3.5" aria-hidden />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => {
                  setOpen(false);
                  setNewChatTab("group");
                  setNewChatOpen(true);
                }}
                aria-label={t("messages.newGroup")}
                title={t("messages.newGroup")}
              >
                <Users className="size-3.5" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => {
                  setOpen(false);
                  setNewChatTab("direct");
                  setNewChatOpen(true);
                }}
                aria-label={t("messages.newMessage")}
                title={t("messages.newMessage")}
              >
                <SquarePen className="size-3.5" aria-hidden />
              </Button>
            </div>
          </div>

          <div className="border-border space-y-2 border-b px-3 py-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("messages.searchConversationsPlaceholder")}
              leadingIcon={<Search className="size-3.5" />}
              className="h-8 text-xs"
            />
            <div className="flex items-center gap-1">
              {(["all", "unread", "groups"] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setFilter(tabKey)}
                  className={cn(
                    "focus-visible:ring-ring cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                    filter === tabKey
                      ? "bg-primary-subtle text-primary"
                      : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                  )}
                >
                  {t(`messages.filter_${tabKey}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto">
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
              <ul className="divide-border divide-y">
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
                          setOpen(false);
                          openConversation(conv.id);
                        }}
                        className={cn(
                          "hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3 py-2.5 pr-10 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                          isUnread && "bg-primary-subtle/35",
                        )}
                      >
                        <ConversationAvatar
                          conversation={conv}
                          currentUserId={currentUser?.id}
                          size="md"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "truncate text-xs",
                                isUnread ? "font-semibold" : "font-medium",
                              )}
                            >
                              {title}
                            </span>
                            {timeLabel ? (
                              <span className="text-muted-foreground shrink-0 text-[10px]">
                                {timeLabel}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5">
                            <span
                              className={cn(
                                "min-w-0 flex-1 truncate text-[11px]",
                                isUnread
                                  ? "text-foreground font-medium"
                                  : "text-muted-foreground",
                              )}
                            >
                              {preview}
                            </span>
                            {conv.is_muted ? (
                              <BellOff
                                className="text-muted-foreground size-3 shrink-0"
                                aria-label={t("messages.muted")}
                              />
                            ) : null}
                            {isUnread ? (
                              <span
                                aria-hidden
                                className="bg-primary size-2 shrink-0 rounded-full"
                              />
                            ) : null}
                          </span>
                        </span>
                      </button>

                      <div className="absolute right-2 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-7 rounded-full"
                              aria-label={t("messages.conversationActions")}
                            >
                              <MoreHorizontal className="size-3.5" aria-hidden />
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
                                onClick={() => setOpen(false)}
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
                  <li className="bg-surface-sunken/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("messages.peopleSection")}
                  </li>
                ) : null}

                {activePeopleResults.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        void openDirectChat(person.id);
                      }}
                      className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <ChatUserAvatar user={person} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">
                          {person.full_name.trim() || person.username}
                        </span>
                        <span className="text-muted-foreground block truncate text-[11px]">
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
            onClick={() => setOpen(false)}
            className="border-border text-primary hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex items-center justify-center border-t px-4 py-2 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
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
    </>
  );
}
