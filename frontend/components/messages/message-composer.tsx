"use client";

import {
  FileText,
  Paperclip,
  SendHorizontal,
  Smile,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";

import { WikiPagePicker } from "@/components/messages/wiki-page-picker";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { ChatMessage, SearchResultPage } from "@/types/api";

const QUICK_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🙏",
  "🎉",
  "🔥",
  "👏",
  "✨",
  "💯",
  "👀",
];

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

export function MessageComposer({
  replyTo,
  editingMessage,
  onCancelReplyOrEdit,
  onSend,
  onSaveEdit,
  onTypingChange,
  compact = false,
}: {
  replyTo?: ChatMessage | null;
  editingMessage?: ChatMessage | null;
  onCancelReplyOrEdit: () => void;
  onSend: (payload: {
    body: string;
    replyToId?: string | null;
    sharedPageId?: string | null;
    files: File[];
  }) => Promise<void>;
  onSaveEdit: (messageId: string, body: string) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [sharedPage, setSharedPage] = useState<SearchResultPage | null>(null);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pagePickerOpen, setPagePickerOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);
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
      textareaRef.current?.focus();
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
    };
  }, []);

  function resizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 96 : 132)}px`;
  }

  useEffect(() => {
    resizeTextarea();
  });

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
    for (const file of Array.from(incoming)) {
      const isImage = file.type.startsWith("image/") && file.type !== "image/svg+xml";
      next.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
      });
    }
    if (next.length > 0) {
      setFiles((prev) => [...prev, ...next].slice(0, 10));
    }
  }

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

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (editingMessage) return;
    event.preventDefault();
    setDragging(true);
  }

  function handleDragLeave() {
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (editingMessage) return;
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer?.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  }

  const hasContent =
    body.trim().length > 0 || files.length > 0 || sharedPage !== null;

  async function submitMessage(overrideBody?: string) {
    if (sending) return;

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
      if (!overrideBody) setBody("");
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

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape" && (replyTo || editingMessage)) {
      event.preventDefault();
      if (editingMessage) setBody("");
      onCancelReplyOrEdit();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (hasContent) {
        void submitMessage();
      }
    }
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "border-border bg-surface relative border-t",
        compact ? "p-2" : "px-4 py-3",
      )}
    >
      {dragging ? (
        <div className="border-primary bg-primary-subtle/90 text-primary pointer-events-none absolute inset-1 z-20 flex items-center justify-center rounded-lg border-2 border-dashed text-xs font-medium">
          {t("messages.dropFilesHint")}
        </div>
      ) : null}

      {/* Reply or Edit context banner */}
      {editingMessage || replyTo ? (
        <div className="border-border bg-surface-sunken mb-2 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs">
          <div className="min-w-0 flex-1">
            <p className="text-primary font-medium">
              {editingMessage
                ? t("messages.editingBanner")
                : t("messages.replyingToBanner", {
                    name:
                      replyTo?.sender?.full_name.trim() ||
                      replyTo?.sender?.username ||
                      "",
                  })}
            </p>
            <p className="text-muted-foreground truncate text-[11px]">
              {editingMessage?.body ||
                replyTo?.body ||
                t("messages.attachmentCount", {
                  count: replyTo?.attachments.length ?? 0,
                })}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("messages.cancel")}
            onClick={() => {
              if (editingMessage) setBody("");
              onCancelReplyOrEdit();
            }}
            className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-md p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ) : null}

      {/* Pending attachments / shared Wiki page preview */}
      {!editingMessage && (files.length > 0 || sharedPage) ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {files.map((item) => (
            <div
              key={item.id}
              className="border-border bg-surface-sunken relative flex items-center gap-1.5 rounded-lg border p-1 pr-6 text-xs"
            >
              {item.previewUrl ? (
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="size-10 rounded object-cover"
                />
              ) : (
                <span className="text-muted-foreground max-w-32 truncate px-1.5 py-1">
                  {item.file.name}
                </span>
              )}
              <button
                type="button"
                aria-label={t("messages.removeAttachment")}
                onClick={() => removeQueuedFile(item.id)}
                className="bg-surface border-border text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1 right-1 cursor-pointer rounded-full border p-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-3" aria-hidden />
              </button>
            </div>
          ))}
          {sharedPage ? (
            <div className="border-primary/40 bg-primary-subtle relative flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 pr-7 text-xs">
              <FileText className="text-primary size-3.5 shrink-0" aria-hidden />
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("messages.attachFile")}
              title={t("messages.attachFile")}
              onClick={() => fileInputRef.current?.click()}
              className="shrink-0"
            >
              <Paperclip className="size-4" aria-hidden />
            </Button>

            <WikiPagePicker
              open={pagePickerOpen}
              onOpenChange={setPagePickerOpen}
              onSelect={(page) => setSharedPage(page)}
              trigger={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("messages.shareWikiPage")}
                  title={t("messages.shareWikiPage")}
                  className="shrink-0"
                >
                  <FileText className="size-4" aria-hidden />
                </Button>
              }
            />
          </>
        ) : null}

        <div className="border-border bg-surface-sunken focus-within:border-border-strong focus-within:ring-ring flex min-w-0 flex-1 items-end rounded-2xl border px-3 py-1.5 transition-[border-color,box-shadow] duration-150 focus-within:ring-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              notifyTyping();
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={t("messages.composerPlaceholder")}
            aria-label={t("messages.composerPlaceholder")}
            className="placeholder:text-muted-foreground max-h-32 w-full resize-none bg-transparent py-1 text-sm leading-5 focus:outline-none"
          />

          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={t("messages.insertEmoji")}
                title={t("messages.insertEmoji")}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring ml-1 shrink-0 cursor-pointer rounded-full p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <Smile className="size-4" aria-hidden />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              side="top"
              className="grid w-48 grid-cols-6 gap-1 p-2"
            >
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setBody((prev) => prev + emoji);
                    setEmojiOpen(false);
                    textareaRef.current?.focus();
                  }}
                  className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded text-base transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  {emoji}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>

        {hasContent || editingMessage ? (
          <Button
            type="button"
            variant="primary"
            size="icon"
            disabled={sending || (editingMessage ? !body.trim() : false)}
            onClick={() => void submitMessage()}
            aria-label={t("messages.send")}
            title={t("messages.send")}
            className="shrink-0 rounded-full"
          >
            <SendHorizontal className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={sending}
            onClick={() => void submitMessage("👍")}
            aria-label={t("messages.sendThumbsUp")}
            title={t("messages.sendThumbsUp")}
            className="text-primary shrink-0 rounded-full"
          >
            <ThumbsUp className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}
