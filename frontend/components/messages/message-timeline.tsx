"use client";

import {
  ArrowDown,
  Copy,
  Download,
  File as FileIcon,
  Forward,
  Loader2,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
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
  type CSSProperties,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import {
  ChatCanvasBackdrop,
} from "@/components/messages/chat-canvas-backdrop";
import {
  ChatEmojiPicker,
  recordRecentEmoji,
} from "@/components/messages/chat-emoji-picker";
import type { HeaderMotifVariant } from "@/components/messages/chat-header-theme";
import { ChatPollCard } from "@/components/messages/chat-poll-card";
import {
  formatSystemEvent,
  getParticipantDisplayName,
  type TypingUserInfo,
} from "@/components/messages/messages-provider";
import { MessageImageLightbox } from "@/components/messages/message-image-lightbox";
import { WikiPageCard } from "@/components/messages/wiki-page-card";
import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { UserProfileTrigger } from "@/components/users/user-profile-trigger";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { cn } from "@/lib/utils";
import type {
  ChatAttachment,
  ChatConversation,
  ChatLinkPreview,
  ChatMessage,
  ChatUser,
} from "@/types/api";

export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "😡"] as const;

const GROUP_GAP_MS = 5 * 60 * 1000;
const MENTION_MATCH_RE = /(^|[^\w@.])(@[A-Za-z0-9][A-Za-z0-9_.-]{0,63})/g;
const URL_IN_TEXT_RE = /https?:\/\/[^\s<>'"`]+/gi;
const EMOJI_CHAR_RE = /\p{Extended_Pictographic}/u;
const KEYCAP_EMOJI_RE = /^[0-9#*]\uFE0F?\u20E3$/u;

function graphemeSegments(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
      (s) => s.segment,
    ).filter((s) => s.trim().length > 0);
  }
  return Array.from(text.replace(/\s+/g, ""));
}

export function isEmojiOnlyMessage(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed) return false;
  const segments = graphemeSegments(trimmed);
  if (segments.length === 0 || segments.length > 3) return false;
  return segments.every(
    (seg) => EMOJI_CHAR_RE.test(seg) || KEYCAP_EMOJI_RE.test(seg),
  );
}

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    // invalid url
  }
  return null;
}

function splitUrlAndTrailingPunct(raw: string): { url: string; trailing: string } {
  let url = raw.replace(/[.,;:!?]+$/, "");
  const pairs: readonly [string, string][] = [
    ["(", ")"],
    ["[", "]"],
    ["{", "}"],
  ];
  for (const [opener, closer] of pairs) {
    while (
      url.endsWith(closer) &&
      url.split(closer).length > url.split(opener).length
    ) {
      url = url.slice(0, -1).replace(/[.,;:!?]+$/, "");
    }
  }
  return { url, trailing: raw.slice(url.length) };
}

function renderMentionsSegment(
  segment: string,
  mentions: readonly string[] | undefined,
  currentUsername: string | undefined,
  participantsByUsername: ReadonlyMap<string, ChatUser> | undefined,
  isMine: boolean,
  keyPrefix: string,
): ReactNode {
  if (!mentions || mentions.length === 0 || !segment.includes("@")) {
    return segment;
  }
  const valid = new Set(mentions.map((name) => name.toLowerCase()));
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let idx = 0;

  for (const match of segment.matchAll(MENTION_MATCH_RE)) {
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
      parts.push(segment.slice(lastIndex, tokenStart));
    }
    const isAllMention = lower === "all" || lower === "everyone";
    if (isAllMention) {
      parts.push(
        <span
          key={`${keyPrefix}-m-${idx}`}
          data-mention={lower}
          className={cn(
            "inline-block rounded px-1 font-bold",
            isMine
              ? "bg-white/20 text-inherit"
              : "wh-chat-accent-tint wh-chat-accent-text",
          )}
        >
          @{trimmedName}
        </span>,
      );
    } else {
      const isMe = Boolean(currentUsername && lower === currentUsername);
      const matchedUser = participantsByUsername?.get(lower);
      parts.push(
        <UserProfileTrigger
          key={`${keyPrefix}-m-${idx}`}
          variant="name"
          openOnHover={false}
          username={matchedUser?.username ?? trimmedName}
          fullName={matchedUser?.full_name}
          avatarUrl={matchedUser?.avatar_url}
          avatarCrop={matchedUser?.avatar_crop}
          avatarContentType={matchedUser?.avatar_content_type}
          popoverAlign={isMine ? "end" : "start"}
          className={cn(
            "inline cursor-pointer rounded-none text-inherit underline-offset-2 hover:text-inherit hover:underline focus-visible:rounded-sm",
            isMine ? "focus-visible:ring-white/80" : "focus-visible:ring-ring",
          )}
        >
          <span
            data-mention={lower}
            className={cn(
              isMine
                ? "font-bold text-inherit"
                : isMe
                  ? "wh-chat-accent-text font-bold"
                  : "wh-chat-accent-text font-semibold",
            )}
          >
            @{trimmedName}
          </span>
        </UserProfileTrigger>,
      );
    }
    idx += 1;
    lastIndex = tokenStart + 1 + trimmedName.length;
    if (trailingPunct) {
      parts.push(trailingPunct);
      lastIndex += trailingPunct.length;
    }
  }

  if (parts.length === 0) return segment;
  if (lastIndex < segment.length) {
    parts.push(segment.slice(lastIndex));
  }
  return parts;
}

function renderMessageBody(
  body: string,
  mentions: readonly string[] | undefined,
  currentUsername: string | undefined,
  participantsByUsername: ReadonlyMap<string, ChatUser> | undefined,
  isMine: boolean,
): ReactNode {
  if (!body) return body;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let idx = 0;

  for (const match of body.matchAll(URL_IN_TEXT_RE)) {
    const start = match.index ?? 0;
    const rawToken = match[0] ?? "";
    const { url, trailing } = splitUrlAndTrailingPunct(rawToken);
    const safeHref = safeHttpUrl(url);
    if (!safeHref) continue;

    if (start > lastIndex) {
      parts.push(
        renderMentionsSegment(
          body.slice(lastIndex, start),
          mentions,
          currentUsername,
          participantsByUsername,
          isMine,
          `seg-${idx}`,
        ),
      );
    }
    parts.push(
      <a
        key={`url-${idx}`}
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "underline underline-offset-2 break-all transition-opacity duration-150 hover:opacity-80",
          isMine ? "text-inherit" : "wh-chat-accent-text",
        )}
      >
        {url}
      </a>,
    );
    if (trailing) {
      parts.push(trailing);
    }
    idx += 1;
    lastIndex = start + rawToken.length;
  }

  if (parts.length === 0) {
    return renderMentionsSegment(
      body,
      mentions,
      currentUsername,
      participantsByUsername,
      isMine,
      "root",
    );
  }
  if (lastIndex < body.length) {
    parts.push(
      renderMentionsSegment(
        body.slice(lastIndex),
        mentions,
        currentUsername,
        participantsByUsername,
        isMine,
        `tail-${idx}`,
      ),
    );
  }
  return parts;
}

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

function formatSeenAt(
  iso: string,
  locale: string,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const date = new Date(iso);
  const now = new Date();
  const time = formatTime(iso, locale);
  if (sameDay(date, now)) return time;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) {
    return t("messages.yesterdayAt", { time });
  }
  const day = date.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    month: "short",
    day: "numeric",
  });
  return `${day} ${time}`;
}

function LinkPreviewEmbed({ preview }: { preview: ChatLinkPreview }) {
  const [imgFailed, setImgFailed] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);
  const href = safeHttpUrl(preview.url);
  if (!href) return null;

  const imageHref = safeHttpUrl(preview.image_url);
  const faviconHref = safeHttpUrl(preview.favicon_url);
  let fallbackHost = "";
  try {
    fallbackHost = new URL(href).hostname.replace(/^www\./, "");
  } catch {
    fallbackHost = "";
  }
  const siteLabel = preview.site_name || fallbackHost;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="bg-surface-sunken/85 hover:bg-surface-hover border-border/60 focus-visible:ring-ring block border-t text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
    >
      {siteLabel ? (
        <div className="flex items-center gap-2 px-3 py-2">
          {faviconHref && !faviconFailed ? (
            <img
              key={faviconHref}
              src={faviconHref}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setFaviconFailed(true)}
              className="size-4 shrink-0 rounded-full object-cover"
            />
          ) : null}
          <span className="text-foreground truncate text-xs font-semibold">
            {siteLabel}
          </span>
        </div>
      ) : null}

      {imageHref && !imgFailed ? (
        <img
          key={imageHref}
          src={imageHref}
          alt={preview.title || siteLabel || ""}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="bg-surface-hover block h-auto max-h-[340px] w-full object-cover"
        />
      ) : null}

      {preview.title || preview.description ? (
        <div className="bg-surface-sunken/70 dark:bg-surface-hover/55 px-3 py-2.5">
          {preview.title ? (
            <p className="text-foreground line-clamp-2 text-[13px] leading-snug font-semibold">
              {preview.title}
            </p>
          ) : null}
          {preview.description ? (
            <p className="text-muted-foreground mt-0.5 line-clamp-2 text-[11px]">
              {preview.description}
            </p>
          ) : null}
        </div>
      ) : null}
    </a>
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
  welcomeMotif = null,
  hideBackdrop = false,
  themeCssVars,
  onLoadOlder,
  onReply,
  onEdit,
  onUnsend,
  onToggleReaction,
  onTogglePin,
  onForward,
  onJumpToMessage,
  onVotePoll,
  onAddPollOption,
  onClosePoll,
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
  welcomeMotif?: HeaderMotifVariant | null;
  hideBackdrop?: boolean;
  themeCssVars?: CSSProperties;
  onLoadOlder?: () => Promise<void> | void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onUnsend: (message: ChatMessage) => Promise<void> | void;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void> | void;
  onTogglePin?: (message: ChatMessage) => Promise<void> | void;
  onForward?: (message: ChatMessage) => void;
  onJumpToMessage?: (messageId: string) => void;
  onVotePoll?: (pollId: string, optionId: string) => Promise<void> | void;
  onAddPollOption?: (pollId: string, text: string) => Promise<void> | void;
  onClosePoll?: (pollId: string) => Promise<void> | void;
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
  const [expandedReactId, setExpandedReactId] = useState<string | null>(null);
  const [moreMenuId, setMoreMenuId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    images: ChatAttachment[];
    index: number;
  } | null>(null);

  async function handleCopyMessage(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("messages.copied"));
    } catch {
      // ignore clipboard restrictions
    }
  }

  const participantById = useMemo(() => {
    const map = new Map<string, ChatConversation["participants"][number]>();
    for (const p of conversation.participants) {
      map.set(p.user.id, p);
    }
    return map;
  }, [conversation.participants]);

  const participantsByUsername = useMemo(() => {
    const map = new Map<string, ChatUser>();
    for (const p of conversation.participants) {
      map.set(p.user.username.toLowerCase(), p.user);
    }
    return map;
  }, [conversation.participants]);

  const currentParticipant = participantById.get(currentUserId);
  const isGroupAdmin =
    conversation.kind === "group" &&
    (currentParticipant?.role === "owner" ||
      currentParticipant?.role === "admin");

  function displayNameForUser(
    userId: string | null | undefined,
    fallbackFullName?: string | null,
    fallbackUsername?: string | null,
  ): string {
    if (userId) {
      const part = participantById.get(userId);
      if (part) return getParticipantDisplayName(part);
    }
    return (fallbackFullName ?? "").trim() || fallbackUsername || "";
  }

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
  // small avatar under the latest message they have read up to, along with seen_at.
  const seenByMessageId = useMemo(() => {
    const map: Record<
      string,
      { user: ChatUser; seenAt: string | null; displayName: string }[]
    > = {};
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
        const entry = {
          user: part.user,
          seenAt: part.seen_at ?? null,
          displayName: getParticipantDisplayName(part),
        };
        map[targetId] = [...(map[targetId] ?? []), entry];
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
      <div
        className={cn(
          "relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-6",
          hideBackdrop ? "z-10 bg-transparent" : "wh-chat-canvas",
        )}
      >
        {!hideBackdrop ? (
          <ChatCanvasBackdrop
            themeKey={conversation.theme_key}
            welcomeMotif={!conversation.theme_key ? welcomeMotif : null}
          />
        ) : null}
        <Loader2
          className="text-muted-foreground relative z-10 size-5 animate-spin"
          aria-hidden
        />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={200} skipDelayDuration={300} disableHoverableContent>
      <div
        className={cn(
          "relative flex min-h-0 flex-1 flex-col overflow-hidden",
          hideBackdrop ? "z-10 bg-transparent" : "wh-chat-canvas",
        )}
      >
        {!hideBackdrop ? (
          <ChatCanvasBackdrop
            themeKey={conversation.theme_key}
            welcomeMotif={!conversation.theme_key ? welcomeMotif : null}
          />
        ) : null}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={cn(
            "relative z-10 min-h-0 flex-1 overflow-y-auto",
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
                className="wh-chat-accent-text focus-visible:ring-ring cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
              >
                {t("messages.loadOlder")}
              </button>
            </div>
          ) : null}

          {messages.length === 0 ? (
            <div className="text-muted-foreground flex h-full min-h-36 flex-col items-center justify-center px-4 text-center text-xs">
              <p className="text-foreground font-medium">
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
                      <span className="bg-foreground/[0.055] text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-[2px] dark:bg-white/[0.08]">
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

            const senderName = displayNameForUser(
              msg.sender_id,
              msg.sender?.full_name,
              msg.sender?.username,
            );
            const replyTargetName = msg.reply_to
              ? displayNameForUser(
                  msg.reply_to.sender_id,
                  msg.reply_to.sender_name,
                  msg.reply_to.sender_name,
                )
              : "";
            const replyPreview = msg.reply_to
              ? msg.reply_to.is_deleted
                ? t("messages.unsentLabel")
                : msg.reply_to.body ||
                  t("messages.attachmentCount", {
                    count: msg.reply_to.attachment_count,
                  })
              : "";

            const hasPoll = !isDeleted && Boolean(msg.poll);
            const hasLinkPreview =
              !isDeleted && !hasPoll && !msg.shared_page && Boolean(msg.link_preview);
            const isEmojiOnly =
              !isDeleted &&
              !hasPoll &&
              images.length === 0 &&
              files.length === 0 &&
              !msg.shared_page &&
              !hasLinkPreview &&
              isEmojiOnlyMessage(msg.body);
            const emojiCount = isEmojiOnly
              ? graphemeSegments(msg.body.trim()).length
              : 0;

            const bubbleRadius = isMine
              ? cn(
                  "rounded-lg",
                  groupedWithPrev && "rounded-tr-[3px]",
                  groupedWithNext && "rounded-br-[3px]",
                )
              : cn(
                  "rounded-lg",
                  groupedWithPrev && "rounded-tl-[3px]",
                  groupedWithNext && "rounded-bl-[3px]",
                );

            const reactionTotalCount = msg.reactions.reduce(
              (acc, r) => acc + r.count,
              0,
            );
            const hasMyReaction = msg.reactions.some((r) => r.reacted_by_me);

            return (
              <div
                key={msg.id}
                data-message-id={msg.id}
                className={cn(groupedWithPrev ? "mt-0.5" : "mt-2.5")}
              >
                {showDateDivider ? (
                  <div className="my-3 flex items-center justify-center">
                    <span className="bg-foreground/[0.055] text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-[2px] dark:bg-white/[0.08]">
                      {formatDayLabel(msg.created_at, locale, t)}
                    </span>
                  </div>
                ) : null}

                {!isMine && !groupedWithPrev && conversation.kind === "group" && senderName ? (
                  <p className="text-muted-foreground mb-0.5 pl-9 text-[11px] font-medium">
                    {senderName}
                  </p>
                ) : null}

                <div className="group/msg relative flex flex-col">
                  {/* Forwarded / Pinned meta tags */}
                  {!isDeleted && (msg.is_forwarded || msg.is_pinned) ? (
                    <div
                      className={cn(
                        "text-muted-foreground mb-0.5 flex items-center gap-2 text-[10px]",
                        isMine ? "justify-end pr-1" : "justify-start pl-9",
                      )}
                    >
                      {msg.is_forwarded ? (
                        <span className="inline-flex items-center gap-1">
                          <Forward className="size-2.5" aria-hidden />
                          {t("messages.forwardedTag")}
                        </span>
                      ) : null}
                      {msg.is_pinned ? (
                        <span className="wh-chat-accent-text inline-flex items-center gap-1 font-medium">
                          <Pin className="size-2.5" aria-hidden />
                          {t("messages.pinnedTag")}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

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
                            name: replyTargetName,
                          })}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onJumpToMessage?.(msg.reply_to!.id)}
                        aria-label={`${t("messages.repliedTo", {
                          name: replyTargetName,
                        })}: ${replyPreview}`}
                        className={cn(
                          "bg-surface-hover/85 text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring max-w-[74%] cursor-pointer rounded-lg px-3 pt-1.5 pb-3.5 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none sm:max-w-[70%]",
                          isMine ? "rounded-br-[3px]" : "rounded-bl-[3px]",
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
                        <DropdownMenu
                          open={moreMenuId === msg.id}
                          onOpenChange={(open) =>
                            setMoreMenuId(open ? msg.id : null)
                          }
                        >
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={t("messages.moreActions")}
                                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.07] active:bg-foreground/[0.11] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.10] dark:active:bg-white/[0.15]"
                                >
                                  <MoreVertical className="size-3.5" aria-hidden />
                                </button>
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent>
                              {t("messages.moreActions")}
                            </TooltipContent>
                          </Tooltip>
                          <DropdownMenuContent
                            side="top"
                            align={isMine ? "end" : "start"}
                            className="min-w-40"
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
                            {onForward && !hasPoll ? (
                              <DropdownMenuItem onSelect={() => onForward(msg)}>
                                <Forward className="size-3.5" aria-hidden />
                                {t("messages.forward")}
                              </DropdownMenuItem>
                            ) : null}
                            {onTogglePin ? (
                              <DropdownMenuItem
                                onSelect={() => void onTogglePin(msg)}
                              >
                                {msg.is_pinned ? (
                                  <PinOff className="size-3.5" aria-hidden />
                                ) : (
                                  <Pin className="size-3.5" aria-hidden />
                                )}
                                {msg.is_pinned
                                  ? t("messages.unpinMessage")
                                  : t("messages.pinMessage")}
                              </DropdownMenuItem>
                            ) : null}
                            {isMine ? (
                              <>
                                {!hasPoll ? (
                                  <DropdownMenuItem onSelect={() => onEdit(msg)}>
                                    <Pencil className="size-3.5" aria-hidden />
                                    {t("messages.edit")}
                                  </DropdownMenuItem>
                                ) : null}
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

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => onReply(msg)}
                              aria-label={t("messages.reply")}
                              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.07] active:bg-foreground/[0.11] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.10] dark:active:bg-white/[0.15]"
                            >
                              <Reply className="size-3.5" aria-hidden />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>{t("messages.reply")}</TooltipContent>
                        </Tooltip>

                        <Popover
                          open={reactPopoverId === msg.id}
                          onOpenChange={(open) => {
                            setReactPopoverId(open ? msg.id : null);
                            if (!open) setExpandedReactId(null);
                          }}
                        >
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={t("messages.react")}
                                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.07] active:bg-foreground/[0.11] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.10] dark:active:bg-white/[0.15]"
                                >
                                  <Smile className="size-3.5" aria-hidden />
                                </button>
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent>{t("messages.react")}</TooltipContent>
                          </Tooltip>
                          <PopoverContent
                            side="top"
                            align="center"
                            style={themeCssVars}
                            className={
                              expandedReactId === msg.id
                                ? "w-[320px] max-w-[calc(100vw-2rem)] rounded-lg p-0 shadow-lg"
                                : "flex w-auto items-center gap-1 rounded-full px-2 py-1 shadow-md"
                            }
                          >
                            {expandedReactId === msg.id ? (
                              <ChatEmojiPicker
                                onSelect={(emoji) => {
                                  setReactPopoverId(null);
                                  setExpandedReactId(null);
                                  void onToggleReaction(msg.id, emoji);
                                }}
                              />
                            ) : (
                              <>
                                {REACTION_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      recordRecentEmoji(emoji);
                                      setReactPopoverId(null);
                                      setExpandedReactId(null);
                                      void onToggleReaction(msg.id, emoji);
                                    }}
                                    className="focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full text-base transition-transform duration-150 hover:scale-125 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  aria-label={t("messages.moreReactions")}
                                  onClick={() => setExpandedReactId(msg.id)}
                                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.07] active:bg-foreground/[0.11] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.10]"
                                >
                                  <Plus className="size-3.5" aria-hidden />
                                </button>
                              </>
                            )}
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
                      {/* Bubble / Poll / Emoji-only / Unified Link Preview Card */}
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
                      ) : hasPoll && msg.poll ? (
                        <ChatPollCard
                          poll={msg.poll}
                          canClose={isMine || isGroupAdmin}
                          isHighlighted={isHighlighted}
                          onVote={onVotePoll}
                          onAddOption={onAddPollOption}
                          onClosePoll={onClosePoll}
                        />
                      ) : isEmojiOnly ? (
                        <div
                          data-emoji-only="true"
                          className={cn(
                            "select-text px-1 py-0.5 transition-shadow duration-300",
                            isHighlighted && "ring-ring rounded-lg ring-2 ring-offset-2",
                          )}
                        >
                          <span
                            className={cn(
                              "block select-text",
                              emojiCount <= 1
                                ? "text-[40px] leading-none"
                                : "text-[32px] leading-tight",
                            )}
                          >
                            {msg.body.trim()}
                          </span>
                          {msg.edited_at ? (
                            <span
                              className={cn(
                                "text-muted-foreground mt-0.5 block text-[10px]",
                                isMine ? "text-right" : "text-left",
                              )}
                            >
                              {t("messages.edited")}
                            </span>
                          ) : null}
                        </div>
                      ) : msg.body && hasLinkPreview && msg.link_preview ? (
                        <div
                          data-link-preview-card="true"
                          className={cn(
                            "border-border/70 bg-surface w-[272px] max-w-full overflow-hidden border shadow-xs transition-shadow duration-300 sm:w-[292px]",
                            isHighlighted && "ring-ring ring-2 ring-offset-2",
                            bubbleRadius,
                          )}
                        >
                          <div
                            className={cn(
                              "px-3.5 py-2 text-[13.5px] leading-[1.4] break-words whitespace-pre-wrap",
                              isMine
                                ? "wh-chat-bubble-mine"
                                : "bg-surface-hover text-foreground",
                            )}
                          >
                            <div>
                              {renderMessageBody(
                                msg.body,
                                msg.mentions,
                                currentUsername,
                                participantsByUsername,
                                isMine,
                              )}
                            </div>
                            {msg.edited_at ? (
                              <span
                                className={cn(
                                  "mt-0.5 block text-[10px]",
                                  isMine
                                    ? "opacity-80"
                                    : "text-muted-foreground",
                                )}
                              >
                                {t("messages.edited")}
                              </span>
                            ) : null}
                          </div>
                          <LinkPreviewEmbed preview={msg.link_preview} />
                        </div>
                      ) : msg.body ? (
                        <div
                          className={cn(
                            "max-w-full px-3.5 py-2 text-[13.5px] leading-[1.4] break-words whitespace-pre-wrap transition-shadow duration-300",
                            isHighlighted && "ring-ring ring-2 ring-offset-2",
                            isMine
                              ? "wh-chat-bubble-mine shadow-xs"
                              : "bg-surface-hover text-foreground",
                            bubbleRadius,
                          )}
                        >
                          <div>
                            {renderMessageBody(
                              msg.body,
                              msg.mentions,
                              currentUsername,
                              participantsByUsername,
                              isMine,
                            )}
                          </div>
                          {msg.edited_at ? (
                            <span
                              className={cn(
                                "mt-0.5 block text-[10px]",
                                isMine ? "opacity-80" : "text-muted-foreground",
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
                            "grid gap-1 overflow-hidden rounded-lg",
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
                              "ring-ring rounded-lg ring-2 ring-offset-2",
                          )}
                        >
                          {files.map((file) => (
                            <a
                              key={file.id}
                              href={file.content_url}
                              download={file.filename}
                              className="border-border bg-surface hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-lg border px-2.5 py-1.5 text-xs shadow-2xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <FileIcon
                                className="wh-chat-accent-text size-4 shrink-0"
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
                              "ring-ring rounded-lg ring-2 ring-offset-2",
                          )}
                        >
                          <WikiPageCard
                            page={msg.shared_page}
                            isMine={isMine}
                          />
                        </div>
                      ) : null}

                      {/* Unified Messenger-style overlapping reaction capsule */}
                      {!isDeleted && msg.reactions.length > 0 ? (
                        <div
                          data-reaction-capsule="true"
                          className={cn(
                            "bg-surface ring-surface relative z-20 -mt-2 mr-1 inline-flex h-[20px] items-center self-end rounded-full border px-1 text-[12px] leading-none shadow-sm ring-2",
                            hasMyReaction
                              ? "wh-chat-accent-border"
                              : "border-border/80",
                          )}
                        >
                          <span className="inline-flex items-center -space-x-0.5">
                            {msg.reactions.map((react) => (
                              <Tooltip key={react.emoji}>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={react.emoji}
                                    onClick={() =>
                                      void onToggleReaction(msg.id, react.emoji)
                                    }
                                    className="focus-visible:ring-ring inline-flex size-[16px] cursor-pointer items-center justify-center rounded-full p-0 text-[12px] leading-none transition-transform duration-150 hover:scale-125 focus-visible:ring-2 focus-visible:outline-none"
                                  >
                                    {react.emoji}
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {react.users
                                    .map((u) =>
                                      displayNameForUser(
                                        u.user_id,
                                        u.full_name,
                                        u.username,
                                      ),
                                    )
                                    .join(", ") || react.emoji}
                                </TooltipContent>
                              </Tooltip>
                            ))}
                          </span>
                          {reactionTotalCount > 1 ? (
                            <span className="text-muted-foreground ml-1 pr-0.5 text-[11px] font-medium tabular-nums">
                              {reactionTotalCount}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>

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
                      const seenText = viewer.seenAt
                        ? t("messages.seenByAt", {
                            name: viewer.displayName,
                            time: formatSeenAt(viewer.seenAt, locale, t),
                          })
                        : t("messages.seenBy", { name: viewer.displayName });
                      return (
                        <Tooltip key={viewer.user.id}>
                          <TooltipTrigger asChild>
                            <span
                              tabIndex={0}
                              aria-label={seenText}
                              className="focus-visible:ring-ring inline-flex cursor-default rounded-full transition-transform duration-150 hover:scale-125 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <Avatar
                                name={viewer.user.full_name}
                                username={viewer.user.username}
                                src={versionedAvatarUrl(
                                  viewer.user.avatar_url,
                                  viewer.user.avatar_updated_at,
                                )}
                                crop={viewer.user.avatar_crop}
                                contentType={viewer.user.avatar_content_type}
                                className="size-3.5 text-[8px]"
                              />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent className="pointer-events-none">
                            {seenText}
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
                      .map((u) =>
                        displayNameForUser(u.user_id, u.full_name, u.username),
                      )
                      .join(", "),
                  })}
                </span>
                <div className="bg-surface-hover inline-flex items-center gap-1 rounded-lg rounded-bl-[3px] px-3 py-2.5">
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
            className="bg-surface border-border wh-chat-accent-text hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium shadow-md transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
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
