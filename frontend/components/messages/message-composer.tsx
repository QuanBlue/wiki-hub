"use client";

import {
  BarChart3,
  HardDrive,
  FileText,
  Paperclip,
  Plus,
  SendHorizontal,
  Smile,
  ThumbsUp,
  Users,
  X,
} from "lucide-react";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import {
  ChatEmojiPicker,
  recordRecentEmoji,
} from "@/components/messages/chat-emoji-picker";
import { WikiPagePickerPanel } from "@/components/messages/wiki-page-picker";
import { useNasStatus } from "@/components/nas/nas-common";
import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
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
import { mentionQueryAt } from "@/lib/comments";
import { useTranslation } from "@/lib/i18n/context";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  MAX_CHAT_ATTACHMENT_MB,
} from "@/lib/messages/api";
import { cn } from "@/lib/utils";
import type { ChatMessage, ChatUser, SearchResultPage } from "@/types/api";

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

export interface MessageComposerHandle {
  addFiles: (incoming: FileList | File[]) => void;
  focus: () => void;
}

export interface MessageComposerProps {
  replyTo?: ChatMessage | null;
  editingMessage?: ChatMessage | null;
  participants?: ChatUser[];
  participantNicknames?: Record<string, string | null | undefined>;
  currentUserId?: string;
  conversationKind?: "direct" | "group";
  themed?: boolean;
  quickEmoji?: string;
  onCancelReplyOrEdit: () => void;
  onSend: (payload: {
    body: string;
    replyToId?: string | null;
    sharedPageId?: string | null;
    files: File[];
  }) => Promise<void>;
  onSaveEdit: (messageId: string, body: string) => Promise<void>;
  onEditLastMessage?: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  onCreatePoll?: () => void;
  /** Opens the "From NAS" picker; shown only to people who may share from a NAS. */
  onShareFromNas?: () => void;
  compact?: boolean;
  themeCssVars?: CSSProperties;
  disableDropZone?: boolean;
}

function hasDraggedFiles(dt: DataTransfer | null | undefined): boolean {
  if (!dt) return true;
  if (dt.files && dt.files.length > 0) return true;
  const types = dt.types ? Array.from(dt.types) : [];
  if (types.length === 0) return true;
  return types.includes("Files") || types.includes("application/x-moz-file");
}

type MentionOption =
  | { kind: "all"; username: "all"; memberCount: number }
  | { kind: "user"; user: ChatUser };

export const MessageComposer = forwardRef<
  MessageComposerHandle,
  MessageComposerProps
>(function MessageComposer(
  {
    replyTo,
    editingMessage,
    participants,
    participantNicknames,
    currentUserId,
    conversationKind,
    themed = false,
    quickEmoji,
    onCancelReplyOrEdit,
    onSend,
    onSaveEdit,
    onEditLastMessage,
    onTypingChange,
    onCreatePoll,
    onShareFromNas,
    compact = false,
    themeCssVars,
    disableDropZone = false,
  },
  ref,
) {
  const { t } = useTranslation();
  const nasStatus = useNasStatus();
  const canShareFromNas = Boolean(onShareFromNas && nasStatus?.enabled && nasStatus.can_use);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [sharedPage, setSharedPage] = useState<SearchResultPage | null>(null);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [moreMode, setMoreMode] = useState<"closed" | "menu" | "wiki">("closed");
  const moreModeRef = useRef(moreMode);
  moreModeRef.current = moreMode;
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [mention, setMention] = useState<{
    query: string;
    start: number;
  } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const blurTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);
  const lastCaretRef = useRef<{ start: number; end: number } | null>(null);
  const emojiPickedRef = useRef(false);
  const pendingCaretRef = useRef<number | null>(null);
  const pendingMentionCaretRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);

  useLayoutEffect(() => {
    const pos = pendingMentionCaretRef.current;
    if (pos === null) return;
    pendingMentionCaretRef.current = null;
    const box = textareaRef.current;
    if (box) {
      box.focus();
      box.setSelectionRange(pos, pos);
    }
  }, [body]);

  const mentionableMembers = useMemo(
    () => (participants ?? []).filter((u) => u.id !== currentUserId),
    [participants, currentUserId],
  );

  const mentionCandidates = useMemo<MentionOption[]>(() => {
    if (!mention || mentionableMembers.length === 0) return [];
    const q = mention.query.trim().toLowerCase();
    const options: MentionOption[] = [];
    if (
      conversationKind === "group" &&
      (!q || "all".includes(q) || "everyone".includes(q))
    ) {
      options.push({
        kind: "all",
        username: "all",
        memberCount: mentionableMembers.length,
      });
    }
    for (const u of mentionableMembers) {
      if (
        !q ||
        u.username.toLowerCase().includes(q) ||
        u.full_name.toLowerCase().includes(q)
      ) {
        options.push({ kind: "user", user: u });
      }
    }
    return options.slice(0, 8);
  }, [conversationKind, mention, mentionableMembers]);

  const activeMentionIndex =
    mentionCandidates.length > 0
      ? Math.min(mentionIndex, mentionCandidates.length - 1)
      : 0;
  const [trackedEditingId, setTrackedEditingId] = useState<string | null>(
    editingMessage?.id ?? null,
  );
  const [trackedEditingBody, setTrackedEditingBody] = useState<string | null>(
    editingMessage ? editingMessage.body : null,
  );

  const currentEditingId = editingMessage?.id ?? null;
  if (currentEditingId !== trackedEditingId) {
    setTrackedEditingId(currentEditingId);
    if (editingMessage) {
      setTrackedEditingBody(editingMessage.body);
      setBody(editingMessage.body);
    } else {
      const prevEdited = trackedEditingBody;
      setTrackedEditingBody(null);
      setBody((prev) => (prevEdited !== null && prev === prevEdited ? "" : prev));
    }
  }

  useEffect(() => {
    if (editingMessage) {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        const end = el.value.length;
        el.setSelectionRange(end, end);
      }
    }
  }, [editingMessage]);

  useEffect(() => {
    if (replyTo) {
      textareaRef.current?.focus();
    }
  }, [replyTo]);

  // Clean up object URLs on unmount.
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => {
    return () => {
      for (const item of filesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
    };
  }, []);

  // Grow with the text until the input box reaches 3/5 of the chat area
  // (timeline + composer), then scroll inside the box.
  function resizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    const surfaceHeight = rootRef.current?.parentElement?.clientHeight ?? 0;
    // The box adds 8px of vertical padding around the textarea.
    const maxHeight =
      surfaceHeight > 0
        ? Math.max(Math.floor(surfaceHeight * 0.6) - 8, 40)
        : compact
          ? 96
          : 132;
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }

  useEffect(() => {
    resizeTextarea();
  });

  useEffect(() => {
    const surface = rootRef.current?.parentElement;
    if (!surface || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => resizeTextarea());
    observer.observe(surface);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopTypingSignal() {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
  }

  function notifyTyping() {
    if (editingMessage) return;
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange?.(true);
    }
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      isTypingRef.current = false;
      onTypingChange?.(false);
      typingTimerRef.current = null;
    }, 2500);
  }

  function addFiles(incoming: FileList | File[]) {
    const next: QueuedFile[] = [];
    let rejectedOversize = false;
    for (const file of Array.from(incoming)) {
      if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
        rejectedOversize = true;
        continue;
      }
      const isImage = file.type.startsWith("image/") && file.type !== "image/svg+xml";
      next.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
      });
    }
    if (rejectedOversize) {
      toast.error(
        t("messages.fileTooLarge", { maxMb: MAX_CHAT_ATTACHMENT_MB }),
      );
    }
    if (next.length > 0) {
      setFiles((prev) => [...prev, ...next].slice(0, 10));
    }
  }

  useImperativeHandle(ref, () => ({
    addFiles,
    focus: () => textareaRef.current?.focus(),
  }));

  function removeQueuedFile(id: string) {
    setFiles((prev) => {
      const found = prev.find((f) => f.id === id);
      if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (editingMessage) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      addFiles(pastedFiles);
    }
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    if (disableDropZone || editingMessage) return;
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (disableDropZone || editingMessage) return;
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDragging(true);
  }

  function handleDragLeave() {
    if (disableDropZone) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (disableDropZone || editingMessage) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    if (event.dataTransfer?.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  }

  const hasContent =
    body.trim().length > 0 || files.length > 0 || sharedPage !== null;
  // While typing, secondary actions fold away so the input can widen.
  const actionsCollapsed = body.length > 0;

  async function submitMessage(overrideBody?: string) {
    if (sending) return;
    setMention(null);

    if (editingMessage) {
      const clean = body.trim();
      if (!clean) return;
      setSending(true);
      try {
        await onSaveEdit(editingMessage.id, clean);
        setBody("");
        onCancelReplyOrEdit();
      } finally {
        setSending(false);
      }
      return;
    }

    const textToSend = overrideBody ?? body;
    if (
      !textToSend.trim() &&
      files.length === 0 &&
      sharedPage === null
    ) {
      return;
    }

    setSending(true);
    stopTypingSignal();
    const attachedFiles = files.map((f) => f.file);
    const pageId = sharedPage?.id ?? null;
    const replyId = replyTo?.id ?? null;
    try {
      await onSend({
        body: textToSend.trim(),
        replyToId: replyId,
        sharedPageId: pageId,
        files: attachedFiles,
      });
      if (!overrideBody) {
        setBody("");
        lastCaretRef.current = null;
      }
      for (const item of files) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      setFiles([]);
      setSharedPage(null);
      if (replyTo) onCancelReplyOrEdit();
    } finally {
      setSending(false);
    }
  }

  function trackMention(nextBody: string, caret: number | null) {
    if (mentionableMembers.length === 0) {
      setMention(null);
      return;
    }
    const found = mentionQueryAt(nextBody, caret ?? nextBody.length);
    setMention(found);
    setMentionIndex(0);
  }

  function pickMention(candidate: MentionOption) {
    const el = textareaRef.current;
    if (!el || !mention) return;
    const username =
      candidate.kind === "all" ? candidate.username : candidate.user.username;
    const caret = el.selectionStart ?? body.length;
    const next = `${body.slice(0, mention.start)}@${username} ${body.slice(caret)}`;
    const nextPos = mention.start + username.length + 2;
    pendingMentionCaretRef.current = nextPos;
    lastCaretRef.current = { start: nextPos, end: nextPos };
    setBody(next);
    setMention(null);
    setMentionIndex(0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (mention !== null) {
      if (mentionCandidates.length > 0 && event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionCandidates.length);
        return;
      }
      if (mentionCandidates.length > 0 && event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIndex(
          (i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length,
        );
        return;
      }
      if (
        mentionCandidates.length > 0 &&
        ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab")
      ) {
        event.preventDefault();
        const chosen = mentionCandidates[activeMentionIndex];
        if (chosen) pickMention(chosen);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMention(null);
        return;
      }
    }
    if (event.key === "Escape" && (replyTo || editingMessage)) {
      event.preventDefault();
      if (editingMessage) setBody("");
      onCancelReplyOrEdit();
      return;
    }
    if (
      event.key === "ArrowUp" &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !editingMessage &&
      !replyTo &&
      body.length === 0 &&
      files.length === 0 &&
      sharedPage === null &&
      onEditLastMessage
    ) {
      event.preventDefault();
      onEditLastMessage();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (hasContent) {
        void submitMessage();
      }
    }
  }

  const replySenderName = replyTo
    ? (replyTo.sender_id && participantNicknames?.[replyTo.sender_id]?.trim()) ||
      replyTo.sender?.full_name.trim() ||
      replyTo.sender?.username ||
      ""
    : "";

  const replyOrEditPreview = editingMessage
    ? editingMessage.body
    : replyTo
      ? replyTo.body.trim() ||
        (replyTo.attachments.length > 0
          ? t("messages.attachmentLabel")
          : replyTo.nas_share?.name
            ? t("nas.chat.preview", { name: replyTo.nas_share.name })
            : replyTo.shared_page?.title || t("messages.sharedPagePreview"))
      : "";

  function insertEmoji(emoji: string) {
    recordRecentEmoji(emoji);
    const current = body;
    const caret = lastCaretRef.current;
    let nextBody: string;
    let nextPos: number;
    if (caret && caret.start <= current.length && caret.end <= current.length) {
      nextBody = `${current.slice(0, caret.start)}${emoji}${current.slice(caret.end)}`;
      nextPos = caret.start + emoji.length;
    } else {
      nextBody = current + emoji;
      nextPos = nextBody.length;
    }
    setBody(nextBody);
    lastCaretRef.current = { start: nextPos, end: nextPos };
    pendingCaretRef.current = nextPos;
    emojiPickedRef.current = true;
    setEmojiOpen(false);
    const box = textareaRef.current;
    if (box) {
      box.focus();
    }
  }

  return (
    <TooltipProvider delayDuration={200} skipDelayDuration={300} disableHoverableContent>
      <div
        ref={rootRef}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative z-10 shrink-0 border-t transition-colors duration-200",
          themed ? "wh-chat-composer" : "border-border bg-surface",
          compact ? "p-2" : "px-4 py-3",
        )}
      >
        {!disableDropZone && dragging ? (
          <div className="wh-chat-accent-border wh-chat-accent-text bg-surface/92 pointer-events-none absolute inset-1 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed text-xs font-medium backdrop-blur-[1px]">
            {t("messages.dropFilesHint")}
          </div>
        ) : null}

        {mention !== null ? (
          <ul
            role="listbox"
            aria-label={t("messages.mentionPickerAria")}
            className={cn(
              "border-border bg-surface absolute bottom-full z-30 mb-1.5 max-h-52 w-64 overflow-y-auto rounded-2xl border p-1 shadow-lg",
              compact ? "left-2 max-w-[calc(100%-1rem)]" : "left-4 max-w-[calc(100%-2rem)]",
            )}
          >
            {mentionCandidates.length === 0 ? (
              <li className="text-muted-foreground px-2.5 py-1.5 text-xs">
                {t("messages.mentionNoMatch")}
              </li>
            ) : (
              mentionCandidates.map((candidate, index) => {
                if (candidate.kind === "all") {
                  return (
                    <li
                      key="__all__"
                      role="option"
                      aria-selected={index === activeMentionIndex}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickMention(candidate)}
                        className={cn(
                          "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          index === activeMentionIndex
                            ? "bg-surface-selected text-foreground"
                            : "hover:bg-foreground/[0.06] active:bg-foreground/[0.10] dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]",
                        )}
                      >
                        <span className="wh-chat-accent-bg flex size-6 shrink-0 items-center justify-center rounded-full">
                          <Users className="size-3.5" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {t("messages.mentionAllLabel")}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-[11px]">
                          @all · {candidate.memberCount}
                        </span>
                      </button>
                    </li>
                  );
                }
                const memberUser = candidate.user;
                const displayName =
                  participantNicknames?.[memberUser.id]?.trim() ||
                  memberUser.full_name.trim() ||
                  memberUser.username;
                return (
                  <li
                    key={memberUser.id}
                    role="option"
                    aria-selected={index === activeMentionIndex}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickMention(candidate)}
                      className={cn(
                        "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                        index === activeMentionIndex
                          ? "bg-surface-selected text-foreground"
                          : "hover:bg-foreground/[0.06] active:bg-foreground/[0.10] dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]",
                      )}
                    >
                      <Avatar
                        name={memberUser.full_name}
                        username={memberUser.username}
                        src={versionedAvatarUrl(
                          memberUser.avatar_url,
                          memberUser.avatar_updated_at,
                        )}
                        crop={memberUser.avatar_crop}
                        contentType={memberUser.avatar_content_type}
                        className="size-6 shrink-0 text-[10px]"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {displayName}
                      </span>
                      <span className="text-muted-foreground shrink-0 truncate text-[11px]">
                        @{memberUser.username}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        ) : null}

        {/* Clean borderless Reply or Edit context banner */}
        {editingMessage || replyTo ? (
          <div className="mb-2 flex items-start justify-between gap-2 pb-1">
            <div className="min-w-0 flex-1">
              <p className="text-foreground truncate text-xs font-semibold">
                {editingMessage
                  ? t("messages.editingBanner")
                  : t("messages.replyingToBanner", { name: replySenderName })}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {replyOrEditPreview}
              </p>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("messages.cancel")}
                  onClick={() => {
                    if (editingMessage) setBody("");
                    onCancelReplyOrEdit();
                  }}
                  className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring shrink-0 cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("messages.cancel")}</TooltipContent>
            </Tooltip>
          </div>
        ) : null}

      {/* Pending attachments / shared Wiki page preview */}
      {!editingMessage && (files.length > 0 || sharedPage) ? (
        <div className="mb-2 flex flex-wrap items-center gap-2 pt-1 pl-1">
          {files.map((item) =>
            item.previewUrl ? (
              <div key={item.id} className="relative inline-flex shrink-0">
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="border-border/60 size-12 rounded-xl border object-cover"
                />
                <button
                  type="button"
                  aria-label={t("messages.removeAttachment")}
                  onClick={() => removeQueuedFile(item.id)}
                  className="bg-surface/95 border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring absolute -top-1.5 -left-1.5 flex size-4.5 cursor-pointer items-center justify-center rounded-full border shadow-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <X className="size-2.5" aria-hidden />
                </button>
              </div>
            ) : (
              <div
                key={item.id}
                className="border-border bg-surface-sunken relative flex items-center gap-1.5 rounded-xl border p-1 pr-6 text-xs"
              >
                <span className="text-muted-foreground max-w-32 truncate px-1.5 py-1">
                  {item.file.name}
                </span>
                <button
                  type="button"
                  aria-label={t("messages.removeAttachment")}
                  onClick={() => removeQueuedFile(item.id)}
                  className="bg-surface border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring absolute top-1 right-1 cursor-pointer rounded-full border p-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </div>
            ),
          )}
          {sharedPage ? (
            <div className="wh-chat-accent-border wh-chat-accent-tint relative flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 pr-7 text-xs">
              <FileText className="wh-chat-accent-text size-3.5 shrink-0" aria-hidden />
              <span className="max-w-44 truncate font-medium">
                {sharedPage.title}
              </span>
              <button
                type="button"
                aria-label={t("messages.removeAttachment")}
                onClick={() => setSharedPage(null)}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1.5 right-1.5 cursor-pointer rounded-full p-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-3" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-end gap-1.5">
        {!editingMessage ? (
          <>
            <Popover
              open={moreMode !== "closed"}
              onOpenChange={(next) => setMoreMode(next ? "menu" : "closed")}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("messages.moreActions")}
                      className="wh-chat-accent-text wh-chat-accent-hover focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <Plus
                        className={cn(
                          "size-4 transition-transform duration-150",
                          moreMode !== "closed" && "rotate-45",
                        )}
                        aria-hidden
                      />
                    </button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>{t("messages.moreActions")}</TooltipContent>
              </Tooltip>
              <PopoverContent
                side="top"
                align="start"
                sideOffset={10}
                style={themeCssVars}
                className={cn(
                  "rounded-2xl shadow-lg",
                  moreMode === "wiki" ? "w-72 p-2" : "w-60 p-1.5",
                )}
              >
                {moreMode === "wiki" ? (
                  <WikiPagePickerPanel
                    open
                    onSelect={(page) => {
                      setSharedPage(page);
                      setMoreMode("closed");
                    }}
                  />
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {onCreatePoll ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMode("closed");
                          onCreatePoll();
                        }}
                        className="focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
                      >
                        <span className="wh-chat-accent-bg flex size-7 shrink-0 items-center justify-center rounded-full">
                          <BarChart3 className="size-3.5" aria-hidden />
                        </span>
                        <span className="truncate">{t("messages.createPoll")}</span>
                      </button>
                    ) : null}
                    {actionsCollapsed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMode("closed");
                          fileInputRef.current?.click();
                        }}
                        className="focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
                      >
                        <span className="wh-chat-accent-bg flex size-7 shrink-0 items-center justify-center rounded-full">
                          <Paperclip className="size-3.5" aria-hidden />
                        </span>
                        <span className="truncate">{t("messages.attachFile")}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setMoreMode("wiki")}
                      className="focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
                    >
                      <span className="wh-chat-accent-bg flex size-7 shrink-0 items-center justify-center rounded-full">
                        <FileText className="size-3.5" aria-hidden />
                      </span>
                      <span className="truncate">{t("messages.shareWikiPage")}</span>
                    </button>
                    {canShareFromNas ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMode("closed");
                          onShareFromNas?.();
                        }}
                        className="focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
                      >
                        <span className="wh-chat-accent-bg flex size-7 shrink-0 items-center justify-center rounded-full">
                          <HardDrive className="size-3.5" aria-hidden />
                        </span>
                        <span className="truncate">{t("nas.chat.fromNas")}</span>
                      </button>
                    ) : null}
                  </div>
                )}
              </PopoverContent>
            </Popover>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <div
              inert={actionsCollapsed}
              data-collapsed={actionsCollapsed ? "true" : "false"}
              className={cn(
                // Padding + negative margin leave room for the focus ring
                // inside the clipped box; when folded, -mr cancels the row gap.
                "flex shrink-0 overflow-hidden transition-[max-width,opacity,margin,padding] duration-200 ease-out motion-reduce:transition-none",
                actionsCollapsed
                  ? "pointer-events-none -mr-1.5 max-w-0 p-0 opacity-0"
                  : "-m-0.5 max-w-9 p-0.5 opacity-100",
              )}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("messages.attachFile")}
                    onClick={() => fileInputRef.current?.click()}
                    className="wh-chat-accent-text wh-chat-accent-hover focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Paperclip className="size-4" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("messages.attachFile")}</TooltipContent>
              </Tooltip>
            </div>
          </>
        ) : null}

        <div
          className={cn(
            "flex min-w-0 flex-1 items-end rounded-[18px] border px-3.5 py-1 transition-colors duration-150",
            themed
              ? "wh-chat-composer-input"
              : "bg-surface-hover/85 focus-within:bg-surface-hover border-transparent",
          )}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={body}
            onChange={(e) => {
              if (e.target.selectionStart > 0 || e.target.value.length === 0) {
                lastCaretRef.current = {
                  start: e.target.selectionStart,
                  end: e.target.selectionEnd ?? e.target.selectionStart,
                };
              }
              setBody(e.target.value);
              notifyTyping();
              trackMention(e.target.value, e.target.selectionStart);
            }}
            onClick={(e) => {
              lastCaretRef.current = {
                start: e.currentTarget.selectionStart ?? e.currentTarget.value.length,
                end: e.currentTarget.selectionEnd ?? e.currentTarget.value.length,
              };
              trackMention(body, e.currentTarget.selectionStart);
            }}
            onSelect={(e) => {
              if (document.activeElement === e.currentTarget) {
                lastCaretRef.current = {
                  start: e.currentTarget.selectionStart ?? 0,
                  end: e.currentTarget.selectionEnd ?? 0,
                };
              }
            }}
            onKeyUp={(e) => {
              lastCaretRef.current = {
                start: e.currentTarget.selectionStart ?? 0,
                end: e.currentTarget.selectionEnd ?? 0,
              };
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                trackMention(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart,
                );
              }
            }}
            onBlur={() => {
              if (blurTimerRef.current !== null) {
                window.clearTimeout(blurTimerRef.current);
              }
              blurTimerRef.current = window.setTimeout(() => {
                setMention(null);
              }, 120);
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={t("messages.composerPlaceholder")}
            aria-label={t("messages.composerPlaceholder")}
            className="placeholder:text-muted-foreground w-full resize-none overflow-y-hidden bg-transparent py-1 text-sm leading-5 focus:outline-none"
          />

          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("messages.insertEmoji")}
                    className="wh-chat-accent-text wh-chat-accent-hover focus-visible:ring-ring ml-1 shrink-0 cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Smile className="size-4" aria-hidden />
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("messages.insertEmoji")}</TooltipContent>
            </Tooltip>
            <PopoverContent
              align="end"
              side="top"
              style={themeCssVars}
              onCloseAutoFocus={(event) => {
                if (moreModeRef.current !== "closed") {
                  emojiPickedRef.current = false;
                  pendingCaretRef.current = null;
                  event.preventDefault();
                  return;
                }
                if (!emojiPickedRef.current) return;
                emojiPickedRef.current = false;
                event.preventDefault();
                const box = textareaRef.current;
                if (box) {
                  box.focus();
                  const pos = pendingCaretRef.current;
                  pendingCaretRef.current = null;
                  if (pos !== null && typeof box.setSelectionRange === "function") {
                    box.setSelectionRange(pos, pos);
                  }
                }
              }}
              className="w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl p-0 shadow-lg"
            >
              <ChatEmojiPicker onSelect={insertEmoji} />
            </PopoverContent>
          </Popover>
        </div>

        {hasContent || editingMessage ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={sending || (editingMessage ? !body.trim() : false)}
                onClick={() => void submitMessage()}
                aria-label={t("messages.send")}
                className="wh-chat-accent-bg focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity duration-150 hover:opacity-85 active:opacity-75 focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
              >
                <SendHorizontal className="size-4" aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("messages.send")}</TooltipContent>
          </Tooltip>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={sending}
                onClick={() => void submitMessage(quickEmoji ?? "👍")}
                aria-label={
                  quickEmoji
                    ? t("messages.sendQuickEmoji", { emoji: quickEmoji })
                    : t("messages.sendThumbsUp")
                }
                className="wh-chat-accent-text wh-chat-accent-hover focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[color,background-color,transform] duration-150 active:scale-95 focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
              >
                {quickEmoji ? (
                  <span aria-hidden className="text-[18px] leading-none">
                    {quickEmoji}
                  </span>
                ) : (
                  <ThumbsUp className="size-4" aria-hidden />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {quickEmoji
                ? t("messages.sendQuickEmoji", { emoji: quickEmoji })
                : t("messages.sendThumbsUp")}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      </div>
    </TooltipProvider>
  );
});
