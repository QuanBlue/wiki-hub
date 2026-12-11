"use client";

import { Check, Loader2, Palette, Plus, Smile, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  ChatCanvasBackdrop,
  ChatThemeHeaderDecor,
  ChatThemeSwatchArtwork,
} from "@/components/messages/chat-canvas-backdrop";
import { useMessages } from "@/components/messages/messages-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import {
  CHAT_THEME_CATEGORIES,
  CHAT_THEMES,
  getChatTheme,
  type ChatThemeCategory,
} from "@/lib/messages/chat-themes";
import { updateConversationTheme } from "@/lib/messages/api";
import { cn } from "@/lib/utils";
import type { ChatConversation } from "@/types/api";

type CategoryFilter = "all" | ChatThemeCategory;

export function ChatThemeDialog({
  conversation,
  open,
  onOpenChange,
  onUpdated,
  onPreviewChange,
}: {
  conversation: ChatConversation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (updated: ChatConversation) => void;
  onPreviewChange?: (themeKey: string | null | undefined) => void;
}) {
  const { t } = useTranslation();
  const { upsertConversation } = useMessages();
  const [selected, setSelected] = useState<string | null>(
    conversation.theme_key ?? null,
  );
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [saving, setSaving] = useState(false);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setSelected(conversation.theme_key ?? null);
    setCategory("all");
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const previewTheme = getChatTheme(selected);
  const showDefault = category === "all" || category === "core";
  const visibleThemes =
    category === "all"
      ? CHAT_THEMES
      : CHAT_THEMES.filter((theme) => theme.category === category);

  function selectTheme(nextKey: string | null) {
    setSelected(nextKey);
    onPreviewChange?.(nextKey);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      onPreviewChange?.(undefined);
    }
    onOpenChange(nextOpen);
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await updateConversationTheme(conversation.id, selected);
      upsertConversation(updated);
      onUpdated?.(updated);
      onPreviewChange?.(undefined);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.themeSaveError")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent title={t("messages.changeThemeTitle")} className="max-w-3xl">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          {/* Left column: category tabs + swatch grid */}
          <div className="flex min-w-0 flex-col gap-3">
            <div
              role="tablist"
              aria-label={t("messages.changeThemeTitle")}
              className="flex flex-wrap gap-1.5"
            >
              {(["all", ...CHAT_THEME_CATEGORIES] as const).map((cat) => {
                const isActive = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setCategory(cat)}
                    className={cn(
                      "focus-visible:ring-ring cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-surface-sunken text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected",
                    )}
                  >
                    {t(`messages.themeCategory_${cat}`)}
                  </button>
                );
              })}
            </div>

            <div className="grid max-h-[340px] grid-cols-3 gap-2 overflow-y-auto p-0.5">
              {showDefault ? (
                <button
                  type="button"
                  onClick={() => selectTheme(null)}
                  className={cn(
                    "focus-visible:ring-ring flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-2.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                    selected === null
                      ? "border-primary bg-primary-subtle/70 text-primary font-semibold"
                      : "border-border hover:bg-surface-hover active:bg-surface-selected text-foreground",
                  )}
                >
                  <span className="border-border bg-primary relative flex size-8 items-center justify-center rounded-full border shadow-xs">
                    {selected === null ? (
                      <Check className="text-primary-foreground size-4" aria-hidden />
                    ) : (
                      <Palette className="text-primary-foreground size-3.5" aria-hidden />
                    )}
                  </span>
                  <span className="truncate">{t("messages.themeDefault")}</span>
                </button>
              ) : null}

              {visibleThemes.map((theme) => {
                const active = selected === theme.key;
                return (
                  <button
                    key={theme.key}
                    type="button"
                    onClick={() => selectTheme(theme.key)}
                    className={cn(
                      "focus-visible:ring-ring flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-2.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      active
                        ? "border-primary bg-primary-subtle/70 text-primary font-semibold"
                        : "border-border hover:bg-surface-hover active:bg-surface-selected text-foreground",
                    )}
                  >
                    <span
                      className="relative flex size-8 items-center justify-center rounded-full shadow-xs"
                      style={{ background: theme.swatchBackground }}
                    >
                      {active ? (
                        <Check className="size-4 text-white" aria-hidden />
                      ) : (
                        <ChatThemeSwatchArtwork pattern={theme.pattern} />
                      )}
                    </span>
                    <span className="max-w-full truncate">
                      {t(theme.labelKey)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right column: continuous live chat preview */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-foreground font-semibold">
                {t("messages.themePreviewTitle")}
              </span>
              <span className="text-muted-foreground truncate text-[11px]">
                {previewTheme
                  ? t(previewTheme.labelKey)
                  : t("messages.themeDefault")}
              </span>
            </div>

            <div
              data-testid="theme-preview-card"
              data-preview-theme={previewTheme?.key ?? "default"}
              style={previewTheme?.cssVars}
              className="border-border bg-surface flex h-[306px] flex-col overflow-hidden rounded-xl border shadow-xs"
            >
              {/* Preview header */}
              <div
                className={cn(
                  "border-border relative flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b px-3 py-2",
                  previewTheme
                    ? cn(
                        previewTheme.headerBgClass,
                        previewTheme.headerTextLight
                          ? "border-black/10 dark:border-white/10"
                          : "border-white/15",
                      )
                    : "bg-surface text-foreground",
                )}
              >
                {previewTheme ? (
                  <ChatThemeHeaderDecor
                    themeKey={previewTheme.key}
                    isLightHeader={previewTheme.headerTextLight}
                  />
                ) : null}
                <div className="relative z-10 flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                      previewTheme && !previewTheme.headerTextLight
                        ? "bg-white/20 text-white"
                        : "bg-primary text-primary-foreground",
                    )}
                  >
                    W
                  </span>
                  <span className="truncate text-xs font-semibold">
                    {conversation.title?.trim() || "WikiHub"}
                  </span>
                </div>
                {previewTheme ? (
                  <span className="relative z-10 shrink-0 text-sm leading-none" aria-hidden>
                    {previewTheme.quickEmoji}
                  </span>
                ) : null}
              </div>

              {/* Preview body + seamless bottom composer */}
              <div
                className={cn(
                  "relative flex min-h-0 flex-1 flex-col overflow-hidden",
                  previewTheme && "wh-chat-canvas",
                )}
              >
                <ChatCanvasBackdrop themeKey={selected} />

                <div className="relative z-10 flex flex-1 flex-col justify-end gap-2 p-3">
                  <div className="bg-surface border-border/70 text-foreground max-w-[82%] self-start rounded-2xl rounded-bl-sm border px-3 py-1.5 text-xs shadow-2xs">
                    {t("messages.themePreviewIncoming")}
                  </div>
                  <div className="wh-chat-bubble-mine max-w-[82%] self-end rounded-2xl rounded-br-sm px-3 py-1.5 text-xs shadow-2xs">
                    {t("messages.themePreviewOutgoing")}
                  </div>
                </div>

                <div
                  className={cn(
                    "relative z-10 flex shrink-0 items-center gap-1.5 border-t px-2.5 py-2",
                    previewTheme
                      ? "wh-chat-composer"
                      : "border-border bg-surface",
                  )}
                >
                  <span
                    aria-hidden
                    className="wh-chat-accent-text flex size-6 shrink-0 items-center justify-center rounded-full"
                  >
                    <Plus className="size-3.5" />
                  </span>
                  <div
                    className={cn(
                      "flex min-w-0 flex-1 items-center justify-between rounded-full border px-2.5 py-1 text-[11px]",
                      previewTheme
                        ? "wh-chat-composer-input text-muted-foreground"
                        : "bg-surface-hover/85 text-muted-foreground border-transparent",
                    )}
                  >
                    <span>{t("messages.themePreviewInputPlaceholder")}</span>
                    <Smile className="wh-chat-accent-text size-3.5 shrink-0" aria-hidden />
                  </div>
                  <span
                    aria-hidden
                    className="wh-chat-accent-text flex size-6 shrink-0 items-center justify-center rounded-full"
                  >
                    {previewTheme ? (
                      <span className="text-sm leading-none">
                        {previewTheme.quickEmoji}
                      </span>
                    ) : (
                      <ThumbsUp className="size-3.5" />
                    )}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-muted-foreground text-[11px]">
              {t("messages.themePreviewHint")}
            </p>
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleOpenChange(false)}
          >
            {t("messages.cancel")}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : null}
            {t("messages.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
