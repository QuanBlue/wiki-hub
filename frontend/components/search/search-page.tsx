"use client";

import { AlertCircle, History, Loader2, RotateCcw, Search, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { SearchHistoryPanel } from "@/components/search/search-history-panel";
import {
  SearchModeControls,
  searchModeSummary,
} from "@/components/search/search-mode-controls";
import { SearchResultsList, type ResultsView } from "@/components/search/search-results-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/i18n/format";
import { useTranslation } from "@/lib/i18n/context";
import {
  getSearchHistory,
  historyOptions,
  readSearchPageParams,
  recordSearch,
  runSearch,
  saveSearchOptions,
  searchErrorMessage,
  searchPageHref,
  useStoredSearchOptions,
  type SearchOptions,
} from "@/lib/search-api";
import type { SearchHistoryDetail, SearchResults } from "@/types/api";

/** Results asked for at a time; "show more" asks for this many more, up to the mode's cap. */
const STEP = 30;
const MAX_SMART = 50;
const MAX_LITERAL = 100;
const ALL_SPACES = "__all__";

export interface SearchSpaceOption {
  key: string;
  name: string;
}

export function SearchPage({ spaces }: { spaces: SearchSpaceOption[] }) {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const params = useSearchParams();
  const paramString = params.toString();
  const fromUrl = useMemo(
    () => readSearchPageParams(new URLSearchParams(paramString)),
    [paramString],
  );
  const historyId = params.get("history");

  const stored = useStoredSearchOptions();
  const [input, setInput] = useState(fromUrl.query);
  // Options picked on this page; until then a link's own, or the mode last used.
  const [chosen, setChosen] = useState<SearchOptions | null>(
    fromUrl.query ? fromUrl.options : null,
  );
  const options: SearchOptions = chosen ?? {
    ...stored,
    spaceKey: fromUrl.options.spaceKey,
  };
  const [limit, setLimit] = useState(STEP);
  // A submit of the very same search still runs it again.
  const [runToken, setRunToken] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Back and forward move between searches: show the one the address names.
  const [syncedParams, setSyncedParams] = useState(paramString);
  if (syncedParams !== paramString) {
    setSyncedParams(paramString);
    if (!historyId) {
      setInput(fromUrl.query);
      if (fromUrl.query) setChosen(fromUrl.options);
      setLimit(STEP);
    }
  }

  const query = fromUrl.query.trim();
  const urlOptions = fromUrl.options;
  const cap = urlOptions.mode === "smart" ? MAX_SMART : MAX_LITERAL;
  const requested = Math.min(limit, cap);
  // What is to be shown now; an answer for anything else is out of date.
  const searchKey =
    historyId || !query
      ? null
      : JSON.stringify([query, urlOptions, requested, runToken]);
  const [outcome, setOutcome] = useState<{
    key: string;
    query: string;
    results: SearchResults | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!searchKey) return;
    const controller = new AbortController();
    runSearch(query, urlOptions, requested, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setOutcome({ key: searchKey, query, results: data, error: null });
        void recordSearch(query, urlOptions, data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setOutcome({ key: searchKey, query, results: null, error: searchErrorMessage(err, t) });
      });
    return () => controller.abort();
  }, [searchKey, query, urlOptions, requested, t]);

  const current = searchKey && outcome?.key === searchKey ? outcome : null;
  const loading = searchKey !== null && current === null;
  // While "show more" or a new mode loads, the list on screen stays (dimmed).
  const results =
    searchKey && outcome && outcome.query === query ? outcome.results : null;
  const error = current?.error ?? null;

  // A past search: what it found then.
  const [saved, setSaved] = useState<{
    id: string;
    detail: SearchHistoryDetail | null;
    error: string | null;
  } | null>(null);
  useEffect(() => {
    if (!historyId) return;
    let live = true;
    getSearchHistory(historyId)
      .then((detail) => {
        if (!live) return;
        setSaved({ id: historyId, detail, error: null });
        setInput(detail.query);
        setChosen(historyOptions(detail));
      })
      .catch(() => {
        if (live) setSaved({ id: historyId, detail: null, error: t("searchHistory.notFound") });
      });
    return () => {
      live = false;
    };
  }, [historyId, t]);
  const snapshot = saved && saved.id === historyId ? saved.detail : null;
  const snapshotError = saved && saved.id === historyId ? saved.error : null;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const go = useCallback(
    (text: string, next: SearchOptions, how: "push" | "replace" = "push") => {
      const href = searchPageHref(text.trim(), next);
      if (how === "push") router.push(href);
      else router.replace(href);
    },
    [router],
  );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!input.trim()) return;
    setLimit(STEP);
    setRunToken((n) => n + 1);
    go(input, options);
  };

  const changeOptions = (next: SearchOptions) => {
    setChosen(next);
    saveSearchOptions(next);
    // With a search on screen, the new mode applies to it straight away.
    if (!historyId && query && input.trim()) {
      setLimit(STEP);
      go(input, next, "replace");
    }
  };

  const view: ResultsView | null = useMemo(() => {
    if (historyId) {
      if (!snapshot) return null;
      return {
        pages: snapshot.results.pages ?? [],
        spaces: snapshot.results.spaces ?? [],
        users: snapshot.results.users ?? [],
        terms: snapshot.results.terms,
        literal: snapshot.mode !== "smart",
      };
    }
    if (!results) return null;
    return {
      pages: results.pages,
      spaces: results.spaces,
      users: results.users ?? [],
      terms: results.terms,
      literal: (results.mode ?? "smart") !== "smart",
    };
  }, [historyId, snapshot, results]);

  const shownQuery = historyId ? (snapshot?.query ?? "") : query;
  const count = view ? view.pages.length + view.spaces.length + view.users.length : 0;
  const canShowMore =
    !historyId && results?.has_more === true && limit < cap && !loading;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title={t("searchPage.title")}
        description={t("searchPage.description")}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="min-w-0 space-y-4" aria-label={t("searchPage.title")}>
          <form onSubmit={submit} className="space-y-3" role="search">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden
                />
                <Input
                  ref={inputRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={t(`searchPage.placeholder.${options.mode}`)}
                  aria-label={t("searchPage.title")}
                  className={
                    options.mode === "regex"
                      ? "h-10 pr-9 pl-9 font-mono text-sm"
                      : "h-10 pr-9 pl-9 text-sm"
                  }
                  maxLength={500}
                  spellCheck={options.mode === "smart"}
                />
                {input ? (
                  <button
                    type="button"
                    onClick={() => {
                      setInput("");
                      inputRef.current?.focus();
                    }}
                    className="text-muted-foreground hover:text-foreground hover:bg-surface-hover focus-visible:ring-ring absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                    aria-label={t("search.clearQuery")}
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>
              <Button type="submit" variant="primary" size="lg" disabled={!input.trim()}>
                {t("searchPage.submit")}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SearchModeControls options={options} onChange={changeOptions} />
              <div className="min-w-[12rem]">
                <Select
                  value={options.spaceKey ?? ALL_SPACES}
                  onValueChange={(value) =>
                    changeOptions({
                      ...options,
                      spaceKey: value === ALL_SPACES ? null : value,
                    })
                  }
                >
                  <SelectTrigger className="h-8 text-xs" aria-label={t("searchPage.space")}>
                    <SelectValue placeholder={t("searchPage.allSpaces")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_SPACES}>{t("searchPage.allSpaces")}</SelectItem>
                    {spaces.map((space) => (
                      <SelectItem key={space.key} value={space.key}>
                        {space.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-muted-foreground text-xs">{t(`searchMode.${options.mode}Hint`)}</p>
          </form>

          {historyId ? (
            <div className="border-border bg-surface-sunken flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <History className="text-muted-foreground size-4 shrink-0" aria-hidden />
                {snapshot ? (
                  <span className="min-w-0">
                    <span className="font-medium">
                      {t("searchHistory.savedAt", {
                        date: formatDateTime(snapshot.searched_at, locale),
                      })}
                    </span>
                    <span className="text-muted-foreground">
                      {" · "}
                      {searchModeSummary(t, {
                        mode: snapshot.mode,
                        caseSensitive: snapshot.case_sensitive,
                        wholeWord: snapshot.whole_word,
                      })}
                      {snapshot.space_key ? ` · ${snapshot.space_key}` : ""}
                    </span>
                  </span>
                ) : snapshotError ? (
                  <span className="text-danger">{snapshotError}</span>
                ) : (
                  <Loader2 className="size-4 animate-spin" aria-label={t("searchHistory.loading")} />
                )}
              </div>
              <div className="flex items-center gap-2">
                {snapshot ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setLimit(STEP);
                      setRunToken((n) => n + 1);
                      go(snapshot.query, historyOptions(snapshot));
                    }}
                  >
                    <RotateCcw aria-hidden />
                    {t("searchHistory.rerun")}
                  </Button>
                ) : null}
                <Button variant="ghost" size="sm" onClick={() => router.push("/search")}>
                  {t("searchHistory.close")}
                </Button>
              </div>
            </div>
          ) : null}

          {snapshot && snapshot.hidden_count > 0 ? (
            <p className="text-muted-foreground text-xs">
              {t("searchHistory.hidden", { count: snapshot.hidden_count })}
            </p>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="border-danger/40 bg-danger/5 text-danger flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="break-words">{error}</span>
            </div>
          ) : null}

          {!historyId && !query ? (
            <div className="border-border rounded-lg border border-dashed px-4 py-8 text-center">
              <p className="text-foreground text-sm font-medium">{t("searchPage.emptyTitle")}</p>
              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-xs">
                {t("searchPage.emptyHint")}
              </p>
            </div>
          ) : null}

          {(loading && !results && !historyId) || (historyId && !snapshot && !snapshotError) ? (
            <div className="text-muted-foreground flex items-center justify-center py-12 text-sm">
              <Loader2 className="text-primary mr-2 size-5 animate-spin" aria-hidden />
              {t("searchPage.searching")}
            </div>
          ) : null}

          {view ? (
            <div className={loading ? "opacity-60 transition-opacity" : undefined}>
              <p className="text-muted-foreground mb-2 px-3 text-xs" aria-live="polite">
                {count === 0
                  ? t("searchPage.noResults", { query: shownQuery })
                  : results?.has_more || snapshot?.has_more
                    ? t("searchPage.countMore", { count })
                    : t("searchPage.count", { count })}
              </p>
              <SearchResultsList view={view} query={shownQuery} />
              {canShowMore ? (
                <div className="mt-3 flex justify-center">
                  <Button
                    variant="secondary"
                    onClick={() => setLimit((current) => Math.min(current + STEP, cap))}
                  >
                    {t("searchPage.showMore")}
                  </Button>
                </div>
              ) : !historyId && results?.has_more && limit >= cap ? (
                <p className="text-muted-foreground mt-3 text-center text-xs">
                  {t("searchPage.narrowDown")}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        <SearchHistoryPanel
          activeId={historyId}
          onSelect={(item) => router.push(`/search?history=${encodeURIComponent(item.id)}`)}
          onRemoved={(id) => {
            // Clearing keeps pinned searches, so a pinned one on screen stays.
            if (historyId && (id === historyId || (id === null && !snapshot?.pinned))) {
              router.push("/search");
            }
          }}
          className="lg:sticky lg:top-[calc(var(--wh-topbar-height)+1.5rem)] lg:max-h-[calc(100vh-var(--wh-topbar-height)-3rem)]"
        />
      </div>
    </div>
  );
}
