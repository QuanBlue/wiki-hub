import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError } from "@/lib/api-client";
import {
  clearSearchHistory,
  DEFAULT_SEARCH_OPTIONS,
  deleteSearchHistory,
  listSearchHistory,
  loadSearchOptions,
  pinSearchHistory,
  recordSearch,
  saveSearchOptions,
  SEARCH_HISTORY_EVENT,
  searchErrorMessage,
  searchPageHref,
  useStoredSearchOptions,
} from "@/lib/search-api";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const mocked = vi.mocked(api);
const REGEX = {
  mode: "regex" as const,
  caseSensitive: true,
  wholeWord: false,
  spaceKey: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("the remembered search mode", () => {
  it("follows a choice made elsewhere on the page and in another tab", () => {
    const { result, unmount } = renderHook(() => useStoredSearchOptions());
    expect(result.current).toEqual(DEFAULT_SEARCH_OPTIONS);

    act(() => saveSearchOptions(REGEX));
    expect(result.current).toEqual(REGEX);

    act(() => {
      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage"));
    });
    expect(result.current).toEqual(DEFAULT_SEARCH_OPTIONS);
    unmount();
  });

  it("falls back to smart, without failing, where the browser blocks storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const { result } = renderHook(() => useStoredSearchOptions());

    act(() => saveSearchOptions(REGEX));
    expect(result.current).toEqual(DEFAULT_SEARCH_OPTIONS);
  });
});

describe("refused searches", () => {
  it.each([
    ["pattern_matches_empty", "searchPage.patternMatchesEmpty"],
    ["pattern_too_long", "searchPage.patternTooLong"],
    ["something_new", "searchPage.searchError"],
  ])("explains %s", (code, key) => {
    expect(
      searchErrorMessage(new ApiError(400, code, "server text"), (k) => k),
    ).toBe(key);
  });
});

describe("search history requests", () => {
  it("asks for the whole list, or the part wanted", async () => {
    mocked.get.mockResolvedValue({ items: [], total: 0 });
    await listSearchHistory();
    await listSearchHistory({ q: "a b", limit: 5, pinned: false });
    expect(mocked.get.mock.calls.map(([path]) => path)).toEqual([
      "/api/v1/search/history",
      "/api/v1/search/history?q=a+b&limit=5&pinned=false",
    ]);
  });

  it("announces each change to the history, but not a failed one", async () => {
    const changed = vi.fn();
    window.addEventListener(SEARCH_HISTORY_EVENT, changed);
    try {
      mocked.patch.mockResolvedValueOnce({ id: "a/b", pinned: true });
      await expect(pinSearchHistory("a/b", true)).resolves.toEqual({
        id: "a/b",
        pinned: true,
      });
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/search/history/a%2Fb",
        { pinned: true },
      );
      expect(changed).toHaveBeenCalledTimes(1);

      mocked.delete.mockResolvedValueOnce(undefined);
      await deleteSearchHistory("a/b");
      expect(mocked.delete).toHaveBeenLastCalledWith(
        "/api/v1/search/history/a%2Fb",
      );
      expect(changed).toHaveBeenCalledTimes(2);

      mocked.delete.mockResolvedValueOnce({ deleted: 7 });
      await expect(clearSearchHistory(true)).resolves.toBe(7);
      expect(mocked.delete).toHaveBeenLastCalledWith(
        "/api/v1/search/history?include_pinned=true",
      );
      expect(changed).toHaveBeenCalledTimes(3);

      mocked.delete.mockRejectedValueOnce(new Error("offline"));
      await expect(deleteSearchHistory("a/b")).rejects.toThrow("offline");
      expect(changed).toHaveBeenCalledTimes(3);
    } finally {
      window.removeEventListener(SEARCH_HISTORY_EVENT, changed);
    }
  });

  it("does not record an empty search", async () => {
    await expect(
      recordSearch("   ", DEFAULT_SEARCH_OPTIONS, null),
    ).resolves.toBeNull();
    expect(mocked.post).not.toHaveBeenCalled();
  });

  it("trims long space descriptions in the saved results", async () => {
    mocked.post.mockResolvedValue({ id: "h1" });
    await recordSearch("ops", DEFAULT_SEARCH_OPTIONS, {
      query: "ops",
      pages: [],
      spaces: [
        { id: "s1", key: "OPS", name: "Ops", description: "x".repeat(900) },
      ],
    });
    const body = mocked.post.mock.calls[0][1] as {
      results: { spaces: { description: string }[] };
    };
    expect(body.results.spaces[0].description).toHaveLength(600);
  });
});

describe("loadSearchOptions", () => {
  it("gives the defaults on the server, when nothing is kept and when the mode is unknown", () => {
    expect(loadSearchOptions()).toEqual(DEFAULT_SEARCH_OPTIONS);
    window.localStorage.setItem(
      "wikihub:search-options",
      JSON.stringify({ mode: "fuzzy", caseSensitive: true }),
    );
    expect(loadSearchOptions()).toEqual(DEFAULT_SEARCH_OPTIONS);

    saveSearchOptions(REGEX);
    expect(loadSearchOptions()).toEqual(REGEX);
    vi.stubGlobal("window", undefined);
    try {
      expect(loadSearchOptions()).toEqual(DEFAULT_SEARCH_OPTIONS);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("searchPageHref", () => {
  it("carries only what differs from an ordinary search", () => {
    expect(searchPageHref("", DEFAULT_SEARCH_OPTIONS)).toBe("/search");
    expect(
      searchPageHref("port", { ...REGEX, caseSensitive: false, wholeWord: true }),
    ).toBe("/search?q=port&mode=regex&word=1");
  });
});
