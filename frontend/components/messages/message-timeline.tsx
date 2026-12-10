"use client";

import {
  ArrowDown,
  Copy,
  Download,
  File as FileIcon,
  Loader2,
  MoreVertical,
  Pencil,
  Reply,
  Smile,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import {
  formatSystemEvent,
  type TypingUserInfo,
} from "@/components/messages/messages-provider";
import { MessageImageLightbox } from "@/components/messages/message-image-lightbox";
import { WikiPageCard } from "@/components/messages/wiki-page-card";
import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const MENTION_MATCH_RE = /(^|[^\w@.])(@[A-Za-z0-9][A-Za-z0-9_.-]{0,63})/g;

function renderMessageBody(
  body: string,
  mentions: readonly string[] | undefined,
  currentUsername: string | undefined,
  isMine: boolean,
): ReactNode {
  if (!mentions || mentions.length === 0 || !body.includes("@")) {
    return body;
  }
  const valid = new Set(mentions.map((name) => name.toLowerCase()));
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let idx = 0;

  for (const match of body.matchAll(MENTION_MATCH_RE)) {
    const start = match.index ?? 0;
    const prefix = match[1] ?? "";
    const token = match[2] ?? "";
    const rawName = token.slice(1);
    const trimmedName = rawName.replace(/[.-]+$/, "");
    const trailingPunct = rawName.slice(trimmedName.length);
    const lower = trimmedName.toLowerCase();
    if (!trimmedName || !valid.has(lower)) {
      continue;
    }
    const tokenStart = start + prefix.length;
    if (tokenStart > lastIndex) {
      parts.push(body.slice(lastIndex, tokenStart));
    }
    const isMe = Boolean(currentUsername && lower === currentUsername);
    parts.push(
      <span
        key={`mention-${idx}`}
        data-mention={lower}
        className={cn(
          "inline-block rounded px-1 font-semibold",
          isMine
            ? "bg-white/20 text-primary-foreground"
            : isMe
              ? "bg-primary-subtle text-primary ring-primary/30 ring-1"
              : "bg-primary/10 text-primary",
        )}
      >
        @{trimmedName}
      </span>,
    );
    idx += 1;
    lastIndex = tokenStart + 1 + trimmedName.length;
    if (trailingPunct) {
      parts.push(trailingPunct);
      lastIndex += trailingPunct.length;
    }
  }

  if (parts.length === 0) return body;
  if (lastIndex < body.length) {
    parts.push(body.slice(lastIndex));
  }
  return parts;
}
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
import { cn } from "@/lib/utils";
import type {
  ChatAttachment,
  ChatConversation,
  ChatMessage,
  ChatUser,
} from "@/types/api";

export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "😡"] as const;

const GROUP_GAP_MS = 5 * 60 * 1000;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatDayLabel(
  iso: string,
  locale: string,
  t: (key: string) => string,
): string {
  const date = new Date(iso);
  const now = new Date();
  if (sameDay(date, now)) return t("messages.today");
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return t("messages.yesterday");
  return date.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatTime(iso: string, locale: string): string {
  return new Date(iso).toLocaleTimeString(
    locale === "vi" ? "vi-VN" : "en-US",
    { hour: "2-digit", minute: "2-digit", hour12: false },
  );
}

export function MessageTimeline({
  conversation,
  messages,
  currentUserId,
  typingUsers = [],
  loading = false,
  loadingOlder = false,
  hasMoreBefore = false,
  highlightedMessageId = null,
  compact = false,
  onLoadOlder,
  onReply,
  onEdit,
  onUnsend,
  onToggleReaction,
  onJumpToMessage,
}: {
  conversation: ChatConversation;
  messages: ChatMessage[];
  currentUserId: string;
  typingUsers?: TypingUserInfo[];
  loading?: boolean;
  loadingOlder?: boolean;
  hasMoreBefore?: boolean;
  highlightedMessageId?: string | null;
  compact?: boolean;
  onLoadOlder?: () => Promise<void> | void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onUnsend: (message: ChatMessage) => Promise<void> | void;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void> | void;
  onJumpToMessage?: (messageId: string) => void;
}) {
  const { t, locale } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevScrollHeightRef = useRef<number>(0);
  const prevOldestIdRef = useRef<string | null>(null);
  const prevNewestIdRef = useRef<string | null>(null);
  const isNearBottomRef = useRef(true);

  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [unsendTarget, setUnsendTarget] = useState<ChatMessage | null>(null);
  const [unsendPending, setUnsendPending] = useState(false);
  const [reactPopoverId, setReactPopoverId] = useState<string | null>(null);
  const [moreMenuId, setMoreMenuId] = useState<string | null>(null);

  async function handleCopyMessage(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("messages.copied"));
    } catch {
      // ignore clipboard restrictions
    }
  }
  const [lightboxState, setLightboxState] = useState<{
    images: ChatAttachment[];
    index: number;
  } | null>(null);

  const allImages = useMemo(
    () =>
      messages.flatMap((m) =>
        m.deleted_at ? [] : m.attachments.filter((a) => a.is_image),
      ),
    [messages],
  );

  const currentUsername = useMemo(
    () =>
      conversation.participants
        .find((p) => p.user.id === currentUserId)
        ?.user.username?.toLowerCase(),
    [conversation.participants, currentUserId],
  );

  // Compute Messenger-style "Seen" avatars: place each other participant's
  // small avatar under the latest message they have read up to.
  const seenByMessageId = useMemo(() => {
    const map: Record<string, ChatUser[]> = {};
    if (messages.length === 0) return map;
    for (const part of conversation.participants) {
      if (part.user.id === currentUserId || !part.last_read_at) continue;
      let targetId: string | null = null;
      if (
        part.last_read_message_id &&
        messages.some((m) => m.id === part.last_read_message_id)
      ) {
        targetId = part.last_read_message_id;
      } else {
        const readTime = new Date(part.last_read_at).getTime();
        for (let i = messages.length - 1; i >= 0; i -= 1) {
          if (new Date(messages[i]!.created_at).getTime() <= readTime) {
            targetId = messages[i]!.id;
            break;
          }
        }
      }
      if (targetId) {
        map[targetId] = [...(map[targetId] ?? []), part.user];
      }
    }
    return map;
  }, [conversation.participants, currentUserId, messages]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const oldestId = messages[0]?.id ?? null;
    const newestId = messages[messages.length - 1]?.id ?? null;

    if (
      prevOldestIdRef.current &&
      oldestId &&
      oldestId !== prevOldestIdRef.current &&
      prevScrollHeightRef.current > 0
    ) {
      // Prepending older messages: preserve current viewport scroll position.
      const delta = el.scrollHeight - prevScrollHeightRef.current;
      el.scrollTop = Math.max(0, el.scrollTop + delta);
    } else if (newestId && newestId !== prevNewestIdRef.current) {
      const lastMsg = messages[messages.length - 1];
      if (
        !prevNewestIdRef.current ||
        isNearBottomRef.current ||
        lastMsg?.sender_id === currentUserId
      ) {
        el.scrollTop = el.scrollHeight;
        setShowJumpToBottom(false);
      } else {
        setShowJumpToBottom(true);
      }
    } else if (typingUsers.length > 0 && isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }

    prevOldestIdRef.current = oldestId;
    prevNewestIdRef.current = newestId;
    prevScrollHeightRef.current = el.scrollHeight;
  }, [messages, typingUsers.length, currentUserId]);

  useEffect(() => {
    if (!highlightedMessageId) return;
    const node = scrollRef.current?.querySelector<HTMLElement>(
      `[data-message-id="${highlightedMessageId}"]`,
    );
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedMessageId, messages]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 96;
    if (isNearBottomRef.current) setShowJumpToBottom(false);

    if (el.scrollTop < 48 && hasMoreBefore && !loadingOlder && onLoadOlder) {
      prevScrollHeightRef.current = el.scrollHeight;
      void onLoadOlder();
    }
  }

  function scrollToBottom() {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setShowJumpToBottom(false);
  }

  function openImageLightbox(att: ChatAttachment) {
    const idx = allImages.findIndex((img) => img.id === att.id);
    setLightboxState({
      images: allImages.length > 0 ? allImages : [att],
      index: idx >= 0 ? idx : 0,
    });
  }

  if (loading && messages.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <Loader2
          className="text-muted-foreground size-5 animate-spin"
          aria-hidden
        />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={250}>
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto",
            compact ? "px-3 py-2.5" : "px-4 py-4",
          )}
        >
          {loadingOlder ? (
            <div className="flex justify-center py-2">
              <Loader2
                className="text-muted-foreground size-4 animate-spin"
                aria-hidden
              />
            </div>
          ) : hasMoreBefore && onLoadOlder ? (
            <div className="mb-2 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  if (scrollRef.current) {
                    prevScrollHeightRef.current = scrollRef.current.scrollHeight;
                  }
                  void onLoadOlder();
                }}
                className="text-primary hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                {t("messages.loadOlder")}
              </button>
            </div>
          ) : null}

          {messages.length === 0 ? (
            <div className="text-muted-foreground flex h-full min-h-36 flex-col items-center justify-center px-4 text-center text-xs">
              <p className="font-medium text-foreground">
                {t("messages.emptyTimelineTitle")}
              </p>
              <p className="mt-1">{t("messages.emptyTimelineHint")}</p>
            </div>
          ) : null}

          {messages.map((msg, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const next = idx < messages.length - 1 ? messages[idx + 1] : null;
            const curDate = new Date(msg.created_at);

            const showDateDivider =
              !prev || !sameDay(curDate, new Date(prev.created_at));

            if (msg.kind === "system") {
              const systemText = formatSystemEvent(t, msg.system_event);
              return (
                <div key={msg.id} data-message-id={msg.id}>
                  {showDateDivider ? (
                    <div className="my-3 flex items-center justify-center">
                      <span className="bg-surface-sunken text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                        {formatDayLabel(msg.created_at, locale, t)}
                      </span>
                    </div>
                  ) : null}
                  {systemText ? (
                    <p className="text-muted-foreground my-2 px-4 text-center text-[11px]">
                      {systemText}
                    </p>
                  ) : null}
                </div>
              );
            }

            const isMine = msg.sender_id === currentUserId;
            const isDeleted = msg.deleted_at !== null;
            const groupedWithPrev =
              Boolean(prev) &&
              prev!.kind === "text" &&
              prev!.sender_id === msg.sender_id &&
              !showDateDivider &&
              curDate.getTime() - new Date(prev!.created_at).getTime() <=
                GROUP_GAP_MS;

            const nextSameDay =
              Boolean(next) &&
              sameDay(curDate, new Date(next!.created_at));
            const groupedWithNext =
              Boolean(next) &&
              next!.kind === "text" &&
              next!.sender_id === msg.sender_id &&
              nextSameDay &&
              new Date(next!.created_at).getTime() - curDate.getTime() <=
                GROUP_GAP_MS;

            const images = msg.attachments.filter((a) => a.is_image);
            const files = msg.attachments.filter((a) => !a.is_image);
            const seenUsers = seenByMessageId[msg.id] ?? [];
            const isHighlighted = highlightedMessageId === msg.id;

            const senderName =
              msg.sender?.full_name.trim() || msg.sender?.username || "";
            const replyPreview = msg.reply_to
              ? msg.reply_to.is_deleted
                ? t("messages.unsentLabel")
                : msg.reply_to.body ||
                  t("messages.attachmentCount", {
                    count: msg.reply_to.attachment_count,
                  })
              : "";

            const bubbleRadius = isMine
              ? cn(
                  "rounded-[18px]",
                  groupedWithPrev && "rounded-tr-[5px]",
                  groupedWithNext && "rounded-br-[5px]",
                )
              : cn(
                  "rounded-[18px]",
                  groupedWithPrev && "rounded-tl-[5px]",
                  groupedWithNext && "rounded-bl-[5px]",
                );

            return (
              <div
                key={msg.id}
                data-message-id={msg.id}
                className={cn(groupedWithPrev ? "mt-0.5" : "mt-2.5")}
              >
                {showDateDivider ? (
                  <div className="my-3 flex items-center justify-center">
                    <span className="bg-surface-sunken text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                      {formatDayLabel(msg.created_at, locale, t)}
                    </span>
                  </div>
                ) : null}

                {!isMine && !groupedWithPrev && conversation.kind === "group" && senderName ? (
                  <p className="text-muted-foreground mb-0.5 pl-9 text-[11px] font-medium">
                    {senderName}
                  </p>
                ) : null}

                <div className="group/msg relative">
                  {/* Tucked Messenger-style reply quote above the bubble+toolbar row */}
                  {!isDeleted && msg.reply_to ? (
                    <div
                      className={cn(
                        "relative z-0 -mb-2.5 flex flex-col",
                        isMine ? "items-end" : "items-start pl-9",
                      )}
                    >
                      <span className="text-muted-foreground mb-1 flex items-center gap-1 px-1 text-[11px] leading-none">
                        <Reply className="size-3 shrink-0" aria-hidden />
                        <span className="max-w-52 truncate">
                          {t("messages.repliedTo", {
                            name: msg.reply_to.sender_name,
                          })}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onJumpToMessage?.(msg.reply_to!.id)}
                        aria-label={`${t("messages.repliedTo", {
                          name: msg.reply_to.sender_name,
                        })}: ${replyPreview}`}
                        className={cn(
                          "bg-surface-hover/85 text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring max-w-[74%] cursor-pointer rounded-[16px] px-3 pt-1.5 pb-3.5 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none sm:max-w-[70%]",
                          isMine ? "rounded-br-[6px]" : "rounded-bl-[6px]",
                        )}
                      >
                        <span className="line-clamp-2 break-words">
                          {replyPreview}
                        </span>
                      </button>
                    </div>
                  ) : null}

                  <div
                    className={cn(
                      "relative z-10 flex w-full items-center gap-1.5",
                      isMine ? "justify-end" : "justify-start",
                    )}
                  >
                    {!isMine ? (
                      <div className="w-7 shrink-0 self-end">
                        {!groupedWithNext && msg.sender ? (
                          <Avatar
                            name={msg.sender.full_name}
                            username={msg.sender.username}
                            src={versionedAvatarUrl(
                              msg.sender.avatar_url,
                              msg.sender.avatar_updated_at,
                            )}
                            crop={msg.sender.avatar_crop}
                            contentType={msg.sender.avatar_content_type}
                            className="size-7"
                          />
                        ) : null}
                      </div>
                    ) : null}

                    {/* Centered 3-button toolbar: ⋮  ↩  ☺ (mirrored on incoming side) */}
                    {!isDeleted ? (
                      <div
                        className={cn(
                          "flex shrink-0 items-center gap-0.5 transition-opacity duration-150",
                          isMine ? "order-first" : "order-last flex-row-reverse",
                          reactPopoverId === msg.id || moreMenuId === msg.id
                            ? "opacity-100"
                            : "opacity-0 group-focus-within/msg:opacity-100 group-hover/msg:opacity-100",
                        )}
                      >
                        {Boolean(msg.body) || isMine ? (
                          <DropdownMenu
                            open={moreMenuId === msg.id}
                            onOpenChange={(open) =>
                              setMoreMenuId(open ? msg.id : null)
                            }
                          >
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={t("messages.moreActions")}
                                title={t("messages.moreActions")}
                                className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                              >
                                <MoreVertical className="size-3.5" aria-hidden />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              side="top"
                              align={isMine ? "end" : "start"}
                              className="min-w-36"
                            >
                              {msg.body ? (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    void handleCopyMessage(msg.body)
                                  }
                                >
                                  <Copy className="size-3.5" aria-hidden />
                                  {t("messages.copy")}
                                </DropdownMenuItem>
                              ) : null}
                              {isMine ? (
                                <>
                                  <DropdownMenuItem onSelect={() => onEdit(msg)}>
                                    <Pencil className="size-3.5" aria-hidden />
                                    {t("messages.edit")}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    destructive
                                    onSelect={() => setUnsendTarget(msg)}
                                  >
                                    <Trash2 className="size-3.5" aria-hidden />
                                    {t("messages.unsend")}
                                  </DropdownMenuItem>
                                </>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => onReply(msg)}
                          aria-label={t("messages.reply")}
                          title={t("messages.reply")}
                          className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <Reply className="size-3.5" aria-hidden />
                        </button>

                        <Popover
                          open={reactPopoverId === msg.id}
                          onOpenChange={(open) =>
                            setReactPopoverId(open ? msg.id : null)
                          }
                        >
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label={t("messages.react")}
                              title={t("messages.react")}
                              className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <Smile className="size-3.5" aria-hidden />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent
                            side="top"
                            align="center"
                            className="flex w-auto items-center gap-1 rounded-full px-2 py-1 shadow-md"
                          >
                            {REACTION_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  setReactPopoverId(null);
                                  void onToggleReaction(msg.id, emoji);
                                }}
                                className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full text-base transition-transform duration-150 hover:scale-125 focus-visible:ring-2 focus-visible:outline-none"
                              >
                                {emoji}
                              </button>
                            ))}
                          </PopoverContent>
                        </Popover>
                      </div>
                    ) : null}

                    <div
                      className={cn(
                        "flex min-w-0 max-w-[74%] flex-col sm:max-w-[70%]",
                        isMine ? "items-end" : "items-start",
                      )}
                    >
                      {/* Bubble */}
                      {isDeleted ? (
                        <div
                          className={cn(
                            "border-border bg-surface/60 text-muted-foreground border border-dashed px-3 py-1.5 text-xs italic transition-shadow duration-300",
                            isHighlighted && "ring-ring ring-2 ring-offset-2",
                            bubbleRadius,
                          )}
                        >
                          <span>{t("messages.unsentLabel")}</span>
                        </div>
                      ) : msg.body ? (
                        <div
                          className={cn(
                            "max-w-full px-3.5 py-2 text-[13.5px] leading-[1.4] break-words whitespace-pre-wrap transition-shadow duration-300",
                            isHighlighted && "ring-ring ring-2 ring-offset-2",
                            isMine
                              ? "wh-chat-bubble-mine text-primary-foreground shadow-xs"
                              : "bg-surface-hover text-foreground",
                            bubbleRadius,
                          )}
                        >
                          <div>
                            {renderMessageBody(
                              msg.body,
                              msg.mentions,
                              currentUsername,
                              isMine,
                            )}
                          </div>
                          {msg.edited_at ? (
                            <span
                              className={cn(
                                "mt-0.5 block text-[10px]",
                                isMine
                                  ? "text-primary-foreground/80"
                                  : "text-muted-foreground",
                              )}
                            >
                              {t("messages.edited")}
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Attached images grid */}
                      {!isDeleted && images.length > 0 ? (
                        <div
                          className={cn(
                            msg.body && "mt-1",
                            "grid gap-1 overflow-hidden rounded-xl",
                            !msg.body &&
                              isHighlighted &&
                              "ring-ring ring-2 ring-offset-2",
                            images.length === 1
                              ? "max-w-60 grid-cols-1"
                              : "max-w-64 grid-cols-2",
                          )}
                        >
                          {images.map((img) => (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() => openImageLightbox(img)}
                              className="hover:opacity-90 focus-visible:ring-ring block cursor-pointer overflow-hidden rounded-lg transition-opacity duration-150 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <img
                                src={img.content_url}
                                alt={img.filename}
                                className="max-h-52 w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {/* Attached non-image files */}
                      {!isDeleted && files.length > 0 ? (
                        <div
                          className={cn(
                            (msg.body || images.length > 0) && "mt-1",
                            "w-full max-w-64 space-y-1",
                            !msg.body &&
                              isHighlighted &&
                              "ring-ring rounded-xl ring-2 ring-offset-2",
                          )}
                        >
                          {files.map((file) => (
                            <a
                              key={file.id}
                              href={file.content_url}
                              download={file.filename}
                              className="border-border bg-surface hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-1.5 text-xs shadow-2xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <FileIcon
                                className="text-primary size-4 shrink-0"
                                aria-hidden
                              />
                              <span className="min-w-0 flex-1 overflow-hidden">
                                <span className="block truncate font-medium">
                                  {file.filename}
                                </span>
                                <span className="text-muted-foreground block text-[10px]">
                                  {formatBytes(file.size_bytes)}
                                </span>
                              </span>
                              <Download
                                className="text-muted-foreground size-3.5 shrink-0"
                                aria-hidden
                              />
                            </a>
                          ))}
                        </div>
                      ) : null}

                      {/* Shared WikiHub page card */}
                      {!isDeleted && msg.shared_page ? (
                        <div
                          className={cn(
                            (msg.body || images.length > 0 || files.length > 0) &&
                              "mt-1",
                            "w-full max-w-68",
                            !msg.body &&
                              isHighlighted &&
                              "ring-ring rounded-xl ring-2 ring-offset-2",
                          )}
                        >
                          <WikiPageCard
                            page={msg.shared_page}
                            isMine={isMine}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Overlapping corner reaction badges (omit count when count === 1) */}
                  {!isDeleted && msg.reactions.length > 0 ? (
                    <div
                      className={cn(
                        "relative z-20 -mt-2 mb-0.5 flex flex-wrap gap-1",
                        isMine ? "justify-end pr-1.5" : "justify-start pl-10",
                      )}
                    >
                      {msg.reactions.map((react) => (
                        <Tooltip key={react.emoji}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() =>
                                void onToggleReaction(msg.id, react.emoji)
                              }
                              className={cn(
                                "ring-surface focus-visible:ring-ring inline-flex h-[22px] min-w-[22px] cursor-pointer items-center justify-center gap-0.5 rounded-full border px-1.5 text-[12px] leading-none shadow-sm ring-2 transition-transform duration-150 hover:scale-110 focus-visible:ring-2 focus-visible:outline-none",
                                react.reacted_by_me
                                  ? "border-primary/30 bg-primary-subtle text-primary font-semibold"
                                  : "border-border bg-surface text-foreground hover:bg-surface-hover",
                              )}
                            >
                              <span>{react.emoji}</span>
                              {react.count > 1 ? (
                                <span className="text-[11px] font-medium tabular-nums">
                                  {react.count}
                                </span>
                              ) : null}
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {react.users
                              .map((u) => u.full_name.trim() || u.username)
                              .join(", ") || react.emoji}
                          </TooltipContent>
                        </Tooltip>
                      ))}
                    </div>
                  ) : null}

                  {/* Timestamp (shown on last message of group) */}
                  {!groupedWithNext ? (
                    <div
                      className={cn(
                        "mt-0.5 flex",
                        isMine ? "justify-end pr-1" : "justify-start pl-9",
                      )}
                    >
                      <span className="text-muted-foreground text-[10px]">
                        {formatTime(msg.created_at, locale)}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Seen avatars under the newest read message */}
                {seenUsers.length > 0 ? (
                  <div className="mt-1 flex justify-end gap-1 pr-1">
                    {seenUsers.map((viewer) => {
                      const viewerName =
                        viewer.full_name.trim() || viewer.username;
                      return (
                        <Tooltip key={viewer.id}>
                          <TooltipTrigger asChild>
                            <span className="inline-flex">
                              <Avatar
                                name={viewer.full_name}
                                username={viewer.username}
                                src={versionedAvatarUrl(
                                  viewer.avatar_url,
                                  viewer.avatar_updated_at,
                                )}
                                crop={viewer.avatar_crop}
                                contentType={viewer.avatar_content_type}
                                className="size-3.5 text-[8px]"
                              />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("messages.seenBy", { name: viewerName })}
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}

          {/* Typing indicator */}
          {typingUsers.length > 0 ? (
            <div className="mt-2.5 flex items-end gap-1.5">
              <div className="flex shrink-0 -space-x-2 self-end">
                {typingUsers.slice(0, 2).map((tu) => {
                  const participant = conversation.participants.find(
                    (p) => p.user.id === tu.user_id,
                  )?.user;
                  return (
                    <Avatar
                      key={tu.user_id}
                      name={participant?.full_name ?? tu.full_name}
                      username={participant?.username ?? tu.username}
                      src={
                        participant
                          ? versionedAvatarUrl(
                              participant.avatar_url,
                              participant.avatar_updated_at,
                            )
                          : undefined
                      }
                      crop={participant?.avatar_crop}
                      contentType={participant?.avatar_content_type}
                      className="ring-surface size-7 ring-2"
                    />
                  );
                })}
              </div>
              <div className="flex flex-col items-start gap-0.5">
                <span
                  className={cn(
                    conversation.kind === "group"
                      ? "text-muted-foreground px-1 text-[11px]"
                      : "sr-only",
                  )}
                >
                  {t("messages.typingIndicator", {
                    names: typingUsers
                      .map((u) => u.full_name || u.username)
                      .join(", "),
                  })}
                </span>
                <div className="bg-surface-hover inline-flex items-center gap-1 rounded-[18px] rounded-bl-[5px] px-3 py-2.5">
                  <span className="wh-typing-dot" />
                  <span className="wh-typing-dot [animation-delay:160ms]" />
                  <span className="wh-typing-dot [animation-delay:320ms]" />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {showJumpToBottom ? (
          <button
            type="button"
            onClick={scrollToBottom}
            className="bg-surface border-border text-primary hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring absolute bottom-3 left-1/2 flex -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium shadow-md transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            <ArrowDown className="size-3.5" aria-hidden />
            {t("messages.newMessages")}
          </button>
        ) : null}

        <ConfirmDialog
          open={Boolean(unsendTarget)}
          onOpenChange={(open) => {
            if (!open && !unsendPending) setUnsendTarget(null);
          }}
          title={t("messages.unsendConfirmTitle")}
          description={t("messages.unsendConfirmDescription")}
          confirmLabel={t("messages.unsend")}
          cancelLabel={t("messages.cancel")}
          destructive
          pending={unsendPending}
          onConfirm={() => {
            if (!unsendTarget) return;
            setUnsendPending(true);
            void Promise.resolve(onUnsend(unsendTarget)).finally(() => {
              setUnsendPending(false);
              setUnsendTarget(null);
            });
          }}
        />

        <MessageImageLightbox
          images={lightboxState?.images ?? []}
          activeIndex={lightboxState?.index ?? null}
          onChangeIndex={(index) =>
            setLightboxState((prev) => (prev ? { ...prev, index } : null))
          }
          onClose={() => setLightboxState(null)}
        />
      </div>
    </TooltipProvider>
  );
}
