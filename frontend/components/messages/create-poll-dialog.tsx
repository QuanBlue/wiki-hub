"use client";

import { BarChart3, Loader2, Plus, X } from "lucide-react";
import { useState, type CSSProperties, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { describeApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { createPoll } from "@/lib/messages/api";
import type { ChatMessage } from "@/types/api";

const MAX_OPTIONS = 12;

export function CreatePollDialog({
  conversationId,
  open,
  onOpenChange,
  onCreated,
  themeCssVars,
}: {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (message: ChatMessage) => void;
  themeCssVars?: CSSProperties;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(true);
  const [allowAddOptions, setAllowAddOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setQuestion("");
    setOptions(["", ""]);
    setAllowMultiple(true);
    setAllowAddOptions(true);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const trimmedQuestion = question.trim();
  const distinctOptions = Array.from(
    new Map(
      options
        .map((o) => o.trim())
        .filter(Boolean)
        .map((o) => [o.toLowerCase(), o]),
    ).values(),
  );
  const canSubmit = Boolean(trimmedQuestion) && distinctOptions.length >= 2 && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const msg = await createPoll(conversationId, {
        question: trimmedQuestion,
        options: distinctOptions,
        allowMultiple,
        allowAddOptions,
      });
      onCreated?.(msg);
      onOpenChange(false);
    } catch (err) {
      toast.error(describeApiError(err, t("messages.pollCreateError")));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("messages.pollTitle")}
        headerCentered
        style={themeCssVars}
        className="max-w-md"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="wh-poll-question"
              className="text-foreground flex items-center gap-1.5 text-xs font-semibold"
            >
              <BarChart3 className="wh-chat-accent-text size-3.5" aria-hidden />
              {t("messages.pollQuestionLabel")}
            </label>
            <input
              id="wh-poll-question"
              type="text"
              value={question}
              maxLength={240}
              autoFocus
              placeholder={t("messages.pollQuestionPlaceholder")}
              onChange={(e) => setQuestion(e.target.value)}
              className="border-border bg-surface-sunken placeholder:text-muted-foreground focus:border-border-strong h-10 w-full rounded-md border px-3 text-sm outline-none transition-colors"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-foreground text-xs font-semibold">
                {t("messages.pollOptionsLabel")}
              </span>
              {options.length < MAX_OPTIONS ? (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, ""])}
                  className="wh-chat-accent-text wh-chat-accent-hover focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <Plus className="size-3.5" aria-hidden />
                  {t("messages.pollAddOption")}
                </button>
              ) : null}
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={opt}
                    maxLength={160}
                    placeholder={t("messages.pollOptionPlaceholder", {
                      index: idx + 1,
                    })}
                    aria-label={t("messages.pollOptionPlaceholder", {
                      index: idx + 1,
                    })}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setOptions((prev) =>
                        prev.map((item, i) => (i === idx ? nextVal : item)),
                      );
                    }}
                    className="border-border bg-surface-sunken placeholder:text-muted-foreground focus:border-border-strong h-9 min-w-0 flex-1 rounded-md border px-3 text-sm outline-none transition-colors"
                  />
                  {options.length > 2 ? (
                    <button
                      type="button"
                      aria-label={t("messages.pollRemoveOption")}
                      onClick={() =>
                        setOptions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08]"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="border-border/70 space-y-2 border-t pt-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-foreground/[0.05] dark:hover:bg-white/[0.07]">
              <input
                type="checkbox"
                checked={allowMultiple}
                onChange={(e) => setAllowMultiple(e.target.checked)}
                style={{ accentColor: "var(--wh-chat-accent, var(--primary))" }}
                className="size-4 cursor-pointer rounded"
              />
              <span className="font-medium">{t("messages.pollAllowMultiple")}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-foreground/[0.05] dark:hover:bg-white/[0.07]">
              <input
                type="checkbox"
                checked={allowAddOptions}
                onChange={(e) => setAllowAddOptions(e.target.checked)}
                style={{ accentColor: "var(--wh-chat-accent, var(--primary))" }}
                className="size-4 cursor-pointer rounded"
              />
              <span className="font-medium">
                {t("messages.pollAllowAddOptions")}
              </span>
            </label>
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
              type="submit"
              variant="primary"
              disabled={!canSubmit}
              className="wh-chat-accent-bg border-transparent hover:opacity-90"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : null}
              {t("messages.pollSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
