"use client";

import { Check, Loader2, Palette } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ChatThemeSwatchArtwork } from "@/components/messages/chat-canvas-backdrop";
import { useMessages } from "@/components/messages/messages-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { CHAT_THEMES } from "@/lib/messages/chat-themes";
import { updateConversationTheme } from "@/lib/messages/api";
import { cn } from "@/lib/utils";
import type { ChatConversation } from "@/types/api";

export function ChatThemeDialog({
  conversation,
  open,
  onOpenChange,
  onUpdated,
}: {
  conversation: ChatConversation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (updated: ChatConversation) => void;
}) {
  const { t } = useTranslation();
  const { upsertConversation } = useMessages();
  const [selected, setSelected] = useState<string | null>(
    conversation.theme_key ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setSelected(conversation.theme_key ?? null);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await updateConversationTheme(conversation.id, selected);
      upsertConversation(updated);
      onUpdated?.(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.themeSaveError")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("messages.changeThemeTitle")} className="max-w-md">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className={cn(
              "focus-visible:ring-ring flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-2.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
              selected === null
                ? "border-primary bg-primary-subtle/70 text-primary font-semibold"
                : "border-border hover:bg-surface-hover text-foreground",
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

          {CHAT_THEMES.map((theme) => {
            const active = selected === theme.key;
            return (
              <button
                key={theme.key}
                type="button"
                onClick={() => setSelected(theme.key)}
                className={cn(
                  "focus-visible:ring-ring flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-2.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                  active
                    ? "border-primary bg-primary-subtle/70 text-primary font-semibold"
                    : "border-border hover:bg-surface-hover text-foreground",
                )}
              >
                <span
                  className="relative flex size-8 items-center justify-center rounded-full shadow-xs"
                  style={{ backgroundColor: theme.swatchBackground }}
                >
                  {active ? (
                    <Check className="size-4 text-white" aria-hidden />
                  ) : (
                    <ChatThemeSwatchArtwork pattern={theme.pattern} />
                  )}
                </span>
                <span className="max-w-full truncate">{t(theme.labelKey)}</span>
              </button>
            );
          })}
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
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
