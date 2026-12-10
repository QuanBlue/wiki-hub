"use client";

import {
  ArrowDown,
  CornerUpLeft,
  Download,
  File as FileIcon,
  Loader2,
  Pencil,
  SmilePlus,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  formatSystemEvent,
  type TypingUserInfo,
} from "@/components/messages/messages-provider";
import { MessageImageLightbox } from "@/components/messages/message-image-lightbox";
import { WikiPageCard } from "@/components/messages/wiki-page-card";
import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
      <div className="flex flex-1 items-center justify-center p-6">
        <Loader2
          className="text-muted-foreground size-5 animate-spin"
          aria-hidden
        />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={250}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={cn(
            "flex-1 overflow-y-auto",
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

            const bubbleRadius = isMine
              ? cn(
                  "rounded-2xl",
                  groupedWithPrev && "rounded-tr-md",
                  groupedWithNext && "rounded-br-md",
                )
              : cn(
                  "rounded-2xl",
                  groupedWithPrev && "rounded-tl-md",
                  groupedWithNext && "rounded-bl-md",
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

                <div
                  className={cn(
                    "group relative flex items-end gap-2",
                    isMine ? "justify-end" : "justify-start",
                  )}
                >
                  {!isMine ? (
                    <div className="w-7 shrink-0">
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

                  {/* Message actions toolbar (hover / keyboard focus) */}
                  {!isDeleted ? (
                    <div
                      className={cn(
                        "flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100",
                        isMine ? "order-first" : "order-last",
                      )}
                    >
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
                            className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <SmilePlus className="size-3.5" aria-hidden />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          side="top"
                          align="center"
                          className="flex w-auto items-center gap-1 rounded-full px-2 py-1"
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

                      <button
                        type="button"
                        onClick={() => onReply(msg)}
                        aria-label={t("messages.reply")}
                        title={t("messages.reply")}
                        className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <CornerUpLeft className="size-3.5" aria-hidden />
                      </button>

                      {isMine ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEdit(msg)}
                            aria-label={t("messages.edit")}
                            title={t("messages.edit")}
                            className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setUnsendTarget(msg)}
                            aria-label={t("messages.unsend")}
                            title={t("messages.unsend")}
                            className="text-muted-foreground hover:bg-danger-bg hover:text-danger active:bg-surface-selected focus-visible:ring-ring cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </>
                      ) : null}
                    </div>
                  ) : null}

                  <div
                    className={cn(
                      "flex max-w-[78%] flex-col",
                      isMine ? "items-end" : "items-start",
                    )}
                  >
                    {/* Reply quote chip */}
                    {!isDeleted && msg.reply_to ? (
                      <button
                        type="button"
                        onClick={() => onJumpToMessage?.(msg.reply_to!.id)}
                        className={cn(
                          "border-border bg-surface-sunken hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring mb-1 max-w-full cursor-pointer rounded-xl border px-2.5 py-1 text-left text-[11px] transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                        )}
                      >
                        <span className="text-muted-foreground block font-medium">
                          {t("messages.repliedTo", {
                            name: msg.reply_to.sender_name,
                          })}
                        </span>
                        <span className="text-foreground/85 line-clamp-1 block">
                          {msg.reply_to.is_deleted
                            ? t("messages.unsentLabel")
                            : msg.reply_to.body ||
                              t("messages.attachmentCount", {
                                count: msg.reply_to.attachment_count,
                              })}
                        </span>
                      </button>
                    ) : null}

                    {/* Bubble */}
                    <div
                      className={cn(
                        "relative space-y-2 transition-shadow duration-300",
                        isHighlighted && "ring-ring ring-2 ring-offset-2",
                        isDeleted
                          ? cn(
                              "border-border text-muted-foreground border border-dashed px-3 py-1.5 text-xs italic",
                              bubbleRadius,
                            )
                          : msg.body
                            ? cn(
                                "px-3 py-2 text-[13px] leading-[1.45] break-words whitespace-pre-wrap",
                                isMine
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-surface-sunken text-foreground border-border border",
                                bubbleRadius,
                              )
                            : "",
                      )}
                    >
                      {isDeleted ? (
                        <span>{t("messages.unsentLabel")}</span>
                      ) : (
                        <>
                          {msg.body ? <div>{msg.body}</div> : null}

                          {msg.edited_at && msg.body ? (
                            <span
                              className={cn(
                                "block text-[10px]",
                                isMine
                                  ? "text-primary-foreground/80"
                                  : "text-muted-foreground",
                              )}
                            >
                              {t("messages.edited")}
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>

                    {/* Attached images grid */}
                    {!isDeleted && images.length > 0 ? (
                      <div
                        className={cn(
                          "mt-1 grid gap-1 overflow-hidden rounded-xl",
                          images.length === 1
                            ? "grid-cols-1 max-w-60"
                            : "grid-cols-2 max-w-64",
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
                      <div className="mt-1 space-y-1">
                        {files.map((file) => (
                          <a
                            key={file.id}
                            href={file.content_url}
                            download={file.filename}
                            className="border-border bg-surface hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <FileIcon
                              className="text-primary size-4 shrink-0"
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1">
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
                      <div className="mt-1 w-full max-w-72">
                        <WikiPageCard
                          page={msg.shared_page}
                          isMine={isMine}
                        />
                      </div>
                    ) : null}

                    {/* Reactions row */}
                    {!isDeleted && msg.reactions.length > 0 ? (
                      <div className="-mt-1 flex flex-wrap gap-1 pt-1.5">
                        {msg.reactions.map((react) => (
                          <Tooltip key={react.emoji}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() =>
                                  void onToggleReaction(msg.id, react.emoji)
                                }
                                className={cn(
                                  "focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] shadow-2xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                  react.reacted_by_me
                                    ? "border-primary bg-primary-subtle text-primary font-semibold"
                                    : "border-border bg-surface text-foreground hover:bg-surface-hover",
                                )}
                              >
                                <span>{react.emoji}</span>
                                <span>{react.count}</span>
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
                      <span className="text-muted-foreground mt-0.5 px-1 text-[10px]">
                        {formatTime(msg.created_at, locale)}
                      </span>
                    ) : null}
                  </div>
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
            <div className="mt-2.5 flex items-center gap-2">
              <div className="bg-surface-sunken border-border inline-flex items-center gap-1 rounded-2xl border px-3 py-2">
                <span className="bg-muted-foreground size-1.5 rounded-full motion-safe:animate-bounce" />
                <span className="bg-muted-foreground size-1.5 rounded-full motion-safe:animate-bounce [animation-delay:150ms]" />
                <span className="bg-muted-foreground size-1.5 rounded-full motion-safe:animate-bounce [animation-delay:300ms]" />
              </div>
              <span className="text-muted-foreground text-[11px]">
                {t("messages.typingIndicator", {
                  names: typingUsers
                    .map((u) => u.full_name || u.username)
                    .join(", "),
                })}
              </span>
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
