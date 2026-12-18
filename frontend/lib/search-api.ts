/**
 * Search modes (smart / exact / regex) and each member's search history.
 *
 * The search box and the search page share this: what is asked of the server, how a
 * search is written into a URL, and when a search is recorded - on purpose (Enter, a
 * result opened, the search page submitted), never on each keystroke.
 */

import { useMemo, useSyncExternalStore } from "react";

import { api, ApiError } from "@/lib/api-client";
import type {
  SearchHistoryDetail,
  SearchHistoryItem,
  SearchHistoryList,
  SearchMode,
  SearchResults,
} from "@/types/api";

export interface SearchOptions {
  mode: SearchMode;
  /** Exact / regex: capitals matter. */
  caseSensitive: boolean;
  /** Exact / regex: no match inside a longer word. */
  wholeWord: boolean;
  /** Only this space's pages (the search page's filter). */
  spaceKey?: string | null;
}

export const DEFAULT_SEARCH_OPTIONS: SearchOptions = {
  mode: "smart",
  caseSensitive: false,
  wholeWord: false,
  spaceKey: null,
};

export const SEARCH_MODES: SearchMode[] = ["smart", "exact", "regex"];

const OPTIONS_KEY = "wikihub:search-options";

export function isSearchMode(value: unknown): value is SearchMode {
  return value === "smart" || value === "exact" || value === "regex";
}

/** The mode and switches the search box was last left on (no space filter: that is per search). */
export function loadSearchOptions(): SearchOptions {
  if (typeof window === "undefined") return DEFAULT_SEARCH_OPTIONS;
  try {
    const raw = JSON.parse(window.localStorage.getItem(OPTIONS_KEY) ?? "null") as
      | Partial<SearchOptions>
      | null;
    if (!raw || !isSearchMode(raw.mode)) return DEFAULT_SEARCH_OPTIONS;
    return {
      mode: raw.mode,
      caseSensitive: raw.caseSensitive === true,
      wholeWord: raw.wholeWord === true,
      spaceKey: null,
    };
  } catch {
    return DEFAULT_SEARCH_OPTIONS;
  }
}

export function saveSearchOptions(options: SearchOptions): void {
  try {
    window.localStorage.setItem(
      OPTIONS_KEY,
      JSON.stringify({
        mode: options.mode,
        caseSensitive: options.caseSensitive,
        wholeWord: options.wholeWord,
      }),
    );
  } catch {
    // Private mode or a full store: the choice lasts for this visit only.
  }
  window.dispatchEvent(new Event(OPTIONS_EVENT));
}

const OPTIONS_EVENT = "wikihub:search-options-changed";

function subscribeOptions(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(OPTIONS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(OPTIONS_EVENT, onChange);
  };
}

function storedOptionsRaw(): string | null {
  try {
    return window.localStorage.getItem(OPTIONS_KEY);
  } catch {
    return null;
  }
}

/**
 * The mode and switches last chosen (smart on the server and before hydration), kept in step
 * with other tabs and with the search box.
 */
export function useStoredSearchOptions(): SearchOptions {
  const raw = useSyncExternalStore(subscribeOptions, storedOptionsRaw, () => null);
  // `raw` is the stored string: parsing it per change keeps the object stable between renders.
  return useMemo(() => (raw === null ? DEFAULT_SEARCH_OPTIONS : loadSearchOptions()), [raw]);
}

/** Query-string parameters for `/api/v1/search` (and the search page's own URL). */
export function searchParams(
  query: string,
  options: SearchOptions,
  extra: Record<string, string | number> = {},
): URLSearchParams {
  const params = new URLSearchParams({ q: query });
  if (options.mode !== "smart") {
    params.set("mode", options.mode);
    if (options.caseSensitive) params.set("case_sensitive", "true");
    if (options.wholeWord) params.set("whole_word", "true");
  }
  if (options.spaceKey) params.set("space", options.spaceKey);
  for (const [key, value] of Object.entries(extra)) params.set(key, String(value));
  return params;
}

export function runSearch(
  query: string,
  options: SearchOptions,
  limit = 20,
  signal?: AbortSignal,
): Promise<SearchResults> {
  // 20 is the server's own default: left out, the address stays as it always was.
  const extra: Record<string, number> = limit === 20 ? {} : { limit };
  const path = `/api/v1/search?${searchParams(query, options, extra).toString()}`;
  return signal ? api.get<SearchResults>(path, { signal }) : api.get<SearchResults>(path);
}

/** The message for a search the server refused (a bad expression, say), in the reader's words. */
export function searchErrorMessage(
  error: unknown,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "invalid_pattern":
        return t("searchPage.invalidPattern", {
          detail: error.message.replace(/^Invalid regular expression:\s*/i, ""),
        });
      case "pattern_timeout":
        return t("searchPage.patternTimeout");
      case "pattern_matches_empty":
        return t("searchPage.patternMatchesEmpty");
      case "pattern_too_long":
        return t("searchPage.patternTooLong");
    }
  }
  return t("searchPage.searchError");
}

/** The search page's URL for this search. */
export function searchPageHref(query: string, options: SearchOptions): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (options.mode !== "smart") params.set("mode", options.mode);
  if (options.mode !== "smart" && options.caseSensitive) params.set("case", "1");
  if (options.mode !== "smart" && options.wholeWord) params.set("word", "1");
  if (options.spaceKey) params.set("space", options.spaceKey);
  const tail = params.toString();
  return tail ? `/search?${tail}` : "/search";
}

/** The search a search-page URL describes. */
export function readSearchPageParams(params: URLSearchParams): {
  query: string;
  options: SearchOptions;
} {
  const mode = params.get("mode");
  return {
    query: params.get("q") ?? "",
    options: {
      mode: isSearchMode(mode) ? mode : "smart",
      caseSensitive: params.get("case") === "1",
      wholeWord: params.get("word") === "1",
      spaceKey: params.get("space") || null,
    },
  };
}

/** The options a past search ran with. */
export function historyOptions(item: SearchHistoryItem): SearchOptions {
  return {
    mode: item.mode,
    caseSensitive: item.case_sensitive,
    wholeWord: item.whole_word,
    spaceKey: item.space_key,
  };
}

// --------------------------------------------------------------------- history

export const SEARCH_HISTORY_EVENT = "wikihub:search-history-changed";

function announce(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SEARCH_HISTORY_EVENT));
}

/** Keep a search and what it showed. Never throws: history is a convenience, not the task. */
export async function recordSearch(
  query: string,
  options: SearchOptions,
  results: SearchResults | null,
): Promise<SearchHistoryItem | null> {
  const text = query.trim();
  if (!text) return null;
  try {
    const item = await api.post<SearchHistoryItem>("/api/v1/search/history", {
      query: text,
      mode: options.mode,
      case_sensitive: options.mode !== "smart" && options.caseSensitive,
      whole_word: options.mode !== "smart" && options.wholeWord,
      space_key: options.spaceKey || null,
      has_more: results?.has_more ?? false,
      results: {
        pages: (results?.pages ?? []).slice(0, 100).map((page) => ({
          ...page,
          snippet: page.snippet.slice(0, 600),
        })),
        spaces: (results?.spaces ?? []).slice(0, 20).map((space) => ({
          ...space,
          description: space.description.slice(0, 600),
        })),
        users: (results?.users ?? []).slice(0, 20),
        terms: (results?.terms ?? []).slice(0, 50),
      },
    });
    announce();
    return item;
  } catch {
    return null;
  }
}

export function listSearchHistory(
  params: { q?: string; limit?: number; pinned?: boolean } = {},
): Promise<SearchHistoryList> {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.limit) query.set("limit", String(params.limit));
  if (params.pinned !== undefined) query.set("pinned", String(params.pinned));
  const tail = query.toString();
  return api.get<SearchHistoryList>(`/api/v1/search/history${tail ? `?${tail}` : ""}`);
}

export function getSearchHistory(id: string): Promise<SearchHistoryDetail> {
  return api.get<SearchHistoryDetail>(`/api/v1/search/history/${encodeURIComponent(id)}`);
}

export async function pinSearchHistory(id: string, pinned: boolean): Promise<SearchHistoryItem> {
  const item = await api.patch<SearchHistoryItem>(
    `/api/v1/search/history/${encodeURIComponent(id)}`,
    { pinned },
  );
  announce();
  return item;
}

export async function deleteSearchHistory(id: string): Promise<void> {
  await api.delete<void>(`/api/v1/search/history/${encodeURIComponent(id)}`);
  announce();
}

export async function clearSearchHistory(includePinned = false): Promise<number> {
  const result = await api.delete<{ deleted: number }>(
    `/api/v1/search/history${includePinned ? "?include_pinned=true" : ""}`,
  );
  announce();
  return result.deleted;
}
