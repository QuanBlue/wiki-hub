"use client";

import { History, Loader2, Pin, PinOff, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { searchModeSummary } from "@/components/search/search-mode-controls";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { describeApiError } from "@/lib/api-client";
import { formatDateOrTime } from "@/lib/i18n/format";
import { useTranslation } from "@/lib/i18n/context";
import {
  clearSearchHistory,
  deleteSearchHistory,
  listSearchHistory,
  pinSearchHistory,
  SEARCH_HISTORY_EVENT,
} from "@/lib/search-api";
import { cn } from "@/lib/utils";
import type { SearchHistoryItem } from "@/types/api";

const iconButton =
  "focus-visible:ring-ring text-muted-foreground inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-2 focus-visible:outline-none";

/** The member's past searches: open one to read what it found then, pin it, or forget it. */
export function SearchHistoryPanel({
  activeId,
  onSelect,
  onRemoved,
  className,
}: {
  activeId: string | null;
  onSelect: (item: SearchHistoryItem) => void;
  /** An entry (or all) was forgotten: the page leaves a snapshot it no longer has. */
  onRemoved?: (id: string | null) => void;
  className?: string;
}) {
  const { t, locale } = useTranslation();
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState<SearchHistoryItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(
    async (q: string) => {
      try {
        const list = await listSearchHistory({ q: q.trim() || undefined, limit: 100 });
        setItems(list.items);
        setTotal(list.total);
        setError(null);
      } catch (err) {
        setError(describeApiError(err, t("searchHistory.loadError")));
        setItems((current) => current ?? []);
      }
    },
    [t],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(filter), filter ? 200 : 0);
    return () => clearTimeout(timer);
  }, [filter, load]);

  useEffect(() => {
    const refresh = () => void load(filter);
    window.addEventListener(SEARCH_HISTORY_EVENT, refresh);
    return () => window.removeEventListener(SEARCH_HISTORY_EVENT, refresh);
  }, [filter, load]);

  const togglePin = async (item: SearchHistoryItem) => {
    try {
      await pinSearchHistory(item.id, !item.pinned);
    } catch (err) {
      setError(describeApiError(err, t("searchHistory.actionError")));
    }
  };

  const remove = async (item: SearchHistoryItem) => {
    try {
      await deleteSearchHistory(item.id);
      onRemoved?.(item.id);
    } catch (err) {
      setError(describeApiError(err, t("searchHistory.actionError")));
    }
  };

  const clear = async () => {
    setClearing(true);
    try {
      await clearSearchHistory(false);
      onRemoved?.(null);
      setConfirmClear(false);
    } catch (err) {
      setError(describeApiError(err, t("searchHistory.actionError")));
    } finally {
      setClearing(false);
    }
  };

  const pinned = (items ?? []).filter((item) => item.pinned);
  const recent = (items ?? []).filter((item) => !item.pinned);

  const renderItem = (item: SearchHistoryItem) => {
    const active = item.id === activeId;
    const summary = searchModeSummary(t, {
      mode: item.mode,
      caseSensitive: item.case_sensitive,
      wholeWord: item.whole_word,
    });
    return (
      <li key={item.id} className="group relative">
        <button
          type="button"
          onClick={() => onSelect(item)}
          aria-current={active ? "true" : undefined}
          className={cn(
            "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-0.5 rounded-md py-2 pr-16 pl-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
            active
              ? "bg-surface-selected text-primary"
              : "hover:bg-surface-hover active:bg-surface-selected text-foreground",
          )}
        >
          <span
            className={cn(
              "truncate text-sm font-medium",
              item.mode === "regex" && "font-mono text-[13px]",
            )}
          >
            {item.query}
          </span>
          <span className="text-muted-foreground truncate text-[11px]">
            {[
              summary,
              item.space_key,
              t("searchHistory.resultCount", {
                count: item.has_more ? `${item.result_count}+` : item.result_count,
              }),
              formatDateOrTime(item.searched_at, locale),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </button>
        <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button
            type="button"
            className={cn(iconButton, item.pinned && "text-primary sm:opacity-100")}
            onClick={() => void togglePin(item)}
            aria-label={item.pinned ? t("searchHistory.unpin") : t("searchHistory.pin")}
            title={item.pinned ? t("searchHistory.unpin") : t("searchHistory.pin")}
          >
            {item.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
          </button>
          <button
            type="button"
            className={cn(iconButton, "hover:text-danger")}
            onClick={() => void remove(item)}
            aria-label={t("searchHistory.remove")}
            title={t("searchHistory.remove")}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </li>
    );
  };

  return (
    <aside
      aria-label={t("searchHistory.title")}
      className={cn("border-border bg-surface flex min-h-0 flex-col rounded-lg border", className)}
    >
      <div className="border-border flex items-center justify-between gap-2 border-b px-3 py-2.5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <History className="text-muted-foreground size-4" aria-hidden />
          {t("searchHistory.title")}
          {total ? (
            <span className="text-muted-foreground text-xs font-normal tabular-nums">({total})</span>
          ) : null}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          disabled={!recent.length}
          onClick={() => setConfirmClear(true)}
        >
          {t("searchHistory.clear")}
        </Button>
      </div>
      <div className="px-3 pt-2.5">
        <div className="relative">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
            aria-hidden
          />
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t("searchHistory.filter")}
            aria-label={t("searchHistory.filter")}
            className="h-8 pl-8 text-sm"
          />
        </div>
      </div>
      {error ? <p className="text-danger px-3 pt-2 text-xs">{error}</p> : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {items === null ? (
          <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            {t("searchHistory.loading")}
          </div>
        ) : items.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            {filter ? t("searchHistory.noMatch") : t("searchHistory.empty")}
          </p>
        ) : (
          <div className="space-y-3">
            {pinned.length ? (
              <div>
                <h3 className="text-muted-foreground px-2.5 py-1 text-[11px] font-semibold tracking-wider uppercase">
                  {t("searchHistory.pinned")}
                </h3>
                <ul className="space-y-0.5">{pinned.map(renderItem)}</ul>
              </div>
            ) : null}
            {recent.length ? (
              <div>
                {pinned.length ? (
                  <h3 className="text-muted-foreground px-2.5 py-1 text-[11px] font-semibold tracking-wider uppercase">
                    {t("searchHistory.recent")}
                  </h3>
                ) : null}
                <ul className="space-y-0.5">{recent.map(renderItem)}</ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title={t("searchHistory.clearTitle")}
        description={t("searchHistory.clearDescription")}
        confirmLabel={t("searchHistory.clearConfirm")}
        cancelLabel={t("common.cancel")}
        destructive
        pending={clearing}
        onConfirm={() => void clear()}
      />
    </aside>
  );
}
