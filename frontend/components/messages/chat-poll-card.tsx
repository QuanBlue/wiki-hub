"use client";

import {
  BarChart3,
  Check,
  Lock,
  Plus,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { ChatPoll } from "@/types/api";

export function ChatPollCard({
  poll,
  canClose = false,
  isHighlighted = false,
  onVote,
  onAddOption,
  onClosePoll,
}: {
  poll: ChatPoll;
  canClose?: boolean;
  isHighlighted?: boolean;
  onVote?: (pollId: string, optionId: string) => Promise<void> | void;
  onAddOption?: (pollId: string, text: string) => Promise<void> | void;
  onClosePoll?: (pollId: string) => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const [newOptionText, setNewOptionText] = useState("");
  const [busyOptionId, setBusyOptionId] = useState<string | null>(null);
  const [addingOption, setAddingOption] = useState(false);
  const [closing, setClosing] = useState(false);

  const maxOptionVotes = Math.max(
    1,
    ...poll.options.map((opt) => opt.vote_count),
  );
  const summaryLabel =
    poll.total_votes === 1
      ? t("messages.pollSingleVote")
      : t("messages.pollVoteCount", { count: poll.total_votes });

  // The options are disabled without ``onVote``, once closed, and while a vote is being sent.
  async function handleVote(optionId: string) {
    setBusyOptionId(optionId);
    try {
      await onVote!(poll.id, optionId);
    } finally {
      setBusyOptionId(null);
    }
  }

  async function handleAddOption(e: FormEvent) {
    e.preventDefault();
    const trimmed = newOptionText.trim();
    if (!trimmed || addingOption || poll.is_closed || !onAddOption) return;
    setAddingOption(true);
    try {
      await onAddOption(poll.id, trimmed);
      setNewOptionText("");
    } catch {
      // The caller has said what went wrong; keep the text for another try.
    } finally {
      setAddingOption(false);
    }
  }

  // Its button is there only with ``onClosePoll``, and disabled while the poll is being closed.
  async function handleClose() {
    setClosing(true);
    try {
      await onClosePoll!(poll.id);
    } finally {
      setClosing(false);
    }
  }

  return (
    <div
      data-poll-card={poll.id}
      className={cn(
        "border-border bg-surface text-foreground w-[276px] max-w-full rounded-2xl border p-3.5 shadow-xs transition-shadow duration-300 sm:w-[304px]",
        isHighlighted && "ring-ring ring-2 ring-offset-2",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-muted-foreground mb-1 flex items-center gap-1.5 text-[11px] font-medium">
            <BarChart3 className="wh-chat-accent-text size-3.5 shrink-0" aria-hidden />
            <span>{t("messages.pollBadge")}</span>
            <span aria-hidden>·</span>
            <span>{summaryLabel}</span>
          </div>
          <p className="text-sm leading-snug font-semibold break-words">
            {poll.question}
          </p>
        </div>
        {poll.is_closed ? (
          <span className="bg-muted text-muted-foreground inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium">
            <Lock className="size-2.5" aria-hidden />
            {t("messages.pollClosed")}
          </span>
        ) : null}
      </div>

      <div className="mt-3 space-y-1.5">
        {poll.options.map((opt) => {
          const widthPct =
            poll.total_votes > 0
              ? Math.round((opt.vote_count / maxOptionVotes) * 100)
              : 0;
          const isBusy = busyOptionId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={poll.is_closed || !onVote || Boolean(busyOptionId)}
              onClick={() => void handleVote(opt.id)}
              aria-pressed={opt.voted_by_me}
              className={cn(
                "group focus-visible:ring-ring relative flex w-full items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                poll.is_closed
                  ? "border-border/70 bg-surface-sunken/50 cursor-default"
                  : opt.voted_by_me
                    ? "wh-chat-accent-border bg-foreground/[0.035] dark:bg-white/[0.05] cursor-pointer"
                    : "border-border/80 bg-surface cursor-pointer hover:bg-foreground/[0.05] active:bg-foreground/[0.08] dark:hover:bg-white/[0.07] dark:active:bg-white/[0.11]",
              )}
            >
              {/* Flat solid progress bar fill behind option content */}
              <span
                aria-hidden
                className="wh-chat-accent-tint pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-200"
                style={{ width: `${widthPct}%` }}
              />
              <span
                aria-hidden
                className={cn(
                  "relative z-10 flex size-4 shrink-0 items-center justify-center border text-[10px] transition-colors",
                  poll.allow_multiple ? "rounded" : "rounded-full",
                  opt.voted_by_me
                    ? "wh-chat-accent-bg border-transparent"
                    : "border-border-strong bg-surface",
                )}
              >
                {opt.voted_by_me ? (
                  <Check className="size-2.5 stroke-[2.75]" aria-hidden />
                ) : null}
              </span>

              <span className="relative z-10 min-w-0 flex-1 truncate font-medium">
                {opt.text}
              </span>

              <span className="relative z-10 flex shrink-0 items-center gap-1.5">
                {opt.voters.length > 0 ? (
                  <span className="flex -space-x-1">
                    {opt.voters.slice(0, 3).map((voter) => (
                      <Tooltip key={voter.user_id}>
                        <TooltipTrigger asChild>
                          <span className="ring-surface inline-flex rounded-full ring-1">
                            <Avatar
                              name={voter.full_name}
                              username={voter.username}
                              src={versionedAvatarUrl(
                                voter.avatar_url,
                                voter.avatar_updated_at,
                              )}
                              crop={voter.avatar_crop}
                              contentType={voter.avatar_content_type}
                              className="size-4 text-[8px]"
                            />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {voter.full_name.trim() || voter.username}
                        </TooltipContent>
                      </Tooltip>
                    ))}
                  </span>
                ) : null}
                <span
                  className={cn(
                    "min-w-[1.25rem] text-right text-[11px] font-semibold tabular-nums",
                    isBusy ? "opacity-50" : "text-muted-foreground",
                  )}
                >
                  {opt.vote_count}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {poll.allow_add_options && !poll.is_closed && onAddOption ? (
        <form onSubmit={(e) => void handleAddOption(e)} className="mt-2 flex items-center gap-1.5">
          <input
            type="text"
            value={newOptionText}
            maxLength={160}
            placeholder={t("messages.pollAddOptionPlaceholder")}
            aria-label={t("messages.pollAddOptionPlaceholder")}
            onChange={(e) => setNewOptionText(e.target.value)}
            className="bg-surface-sunken placeholder:text-muted-foreground h-8 min-w-0 flex-1 rounded-xl px-3 text-xs outline-none"
          />
          <button
            type="submit"
            disabled={!newOptionText.trim() || addingOption}
            aria-label={t("messages.pollAddOption")}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
          >
            <Plus className="size-3.5" aria-hidden />
          </button>
        </form>
      ) : null}

      {canClose && !poll.is_closed && onClosePoll ? (
        <div className="border-border/60 mt-2.5 flex justify-end border-t pt-2">
          <button
            type="button"
            disabled={closing}
            onClick={() => void handleClose()}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
          >
            {t("messages.pollClose")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
