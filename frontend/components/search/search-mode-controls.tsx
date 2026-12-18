"use client";

import { CaseSensitive, Regex, Sparkles, TextQuote, WholeWord } from "lucide-react";
import { useRef } from "react";

import { useTranslation } from "@/lib/i18n/context";
import { SEARCH_MODES, type SearchOptions } from "@/lib/search-api";
import { cn } from "@/lib/utils";
import type { SearchMode } from "@/types/api";

const MODE_ICONS: Record<SearchMode, typeof Sparkles> = {
  smart: Sparkles,
  exact: TextQuote,
  regex: Regex,
};

const MODE_LABELS: Record<SearchMode, string> = {
  smart: "searchMode.smart",
  exact: "searchMode.exact",
  regex: "searchMode.regex",
};

const MODE_HINTS: Record<SearchMode, string> = {
  smart: "searchMode.smartHint",
  exact: "searchMode.exactHint",
  regex: "searchMode.regexHint",
};

/**
 * How a search reads what is typed: by meaning (smart), as the exact phrase, or as a
 * regular expression - and, for the last two, whether capitals and whole words matter.
 */
export function SearchModeControls({
  options,
  onChange,
  size = "md",
  className,
}: {
  options: SearchOptions;
  onChange: (next: SearchOptions) => void;
  /** `sm` for the quick-search box, `md` for the search page. */
  size?: "sm" | "md";
  className?: string;
}) {
  const { t } = useTranslation();
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const literal = options.mode !== "smart";
  const compact = size === "sm";

  const pick = (mode: SearchMode) => onChange({ ...options, mode });

  // Arrow keys move along the modes, as in any radio group.
  const onRadioKey = (event: React.KeyboardEvent, index: number) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const next = (index + step + SEARCH_MODES.length) % SEARCH_MODES.length;
    pick(SEARCH_MODES[next]);
    radios.current[next]?.focus();
  };

  const toggleClass = (pressed: boolean) =>
    cn(
      "focus-visible:ring-ring inline-flex cursor-pointer items-center justify-center rounded-md border transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40",
      compact ? "size-7" : "size-8",
      pressed
        ? "border-primary/50 bg-primary-subtle text-primary [&:not(:disabled)]:hover:bg-primary/15"
        : "border-border text-muted-foreground [&:not(:disabled)]:hover:bg-surface-hover [&:not(:disabled)]:hover:text-foreground active:bg-surface-selected",
    );

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <div
        role="radiogroup"
        aria-label={t("searchMode.label")}
        className="border-border bg-surface-sunken inline-flex items-center rounded-md border p-0.5"
      >
        {SEARCH_MODES.map((mode, index) => {
          const Icon = MODE_ICONS[mode];
          const checked = options.mode === mode;
          return (
            <button
              key={mode}
              ref={(element) => {
                radios.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              title={t(MODE_HINTS[mode])}
              onClick={() => pick(mode)}
              onKeyDown={(event) => onRadioKey(event, index)}
              className={cn(
                "focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1 rounded-[5px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                compact ? "h-6 px-2 text-[11px]" : "h-7 px-2.5 text-xs",
                checked
                  ? "bg-surface text-primary shadow-xs"
                  : "text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected",
              )}
            >
              <Icon className={compact ? "size-3" : "size-3.5"} aria-hidden />
              {t(MODE_LABELS[mode])}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-pressed={literal && options.caseSensitive}
        disabled={!literal}
        title={t("searchMode.caseSensitive")}
        aria-label={t("searchMode.caseSensitive")}
        onClick={() => onChange({ ...options, caseSensitive: !options.caseSensitive })}
        className={toggleClass(literal && options.caseSensitive)}
      >
        <CaseSensitive className={compact ? "size-3.5" : "size-4"} aria-hidden />
      </button>
      <button
        type="button"
        aria-pressed={literal && options.wholeWord}
        disabled={!literal}
        title={t("searchMode.wholeWord")}
        aria-label={t("searchMode.wholeWord")}
        onClick={() => onChange({ ...options, wholeWord: !options.wholeWord })}
        className={toggleClass(literal && options.wholeWord)}
      >
        <WholeWord className={compact ? "size-3.5" : "size-4"} aria-hidden />
      </button>
    </div>
  );
}

/** A short badge naming a non-smart search's mode and switches ("Regex · Aa · ab"). */
export function searchModeSummary(
  t: (key: string) => string,
  options: { mode: SearchMode; caseSensitive?: boolean; wholeWord?: boolean },
): string {
  if (options.mode === "smart") return t("searchMode.smart");
  return [
    t(MODE_LABELS[options.mode]),
    options.caseSensitive ? "Aa" : null,
    options.wholeWord ? "ab" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
