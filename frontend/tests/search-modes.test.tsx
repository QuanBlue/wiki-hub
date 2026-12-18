import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { postMock } = vi.hoisted(() => ({ postMock: vi.fn() }));
vi.mock("@/lib/api-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-client")>("@/lib/api-client");
  return { ...actual, api: { ...actual.api, post: postMock } };
});

import { SearchHighlightText } from "@/components/ui/search-highlight-text";
import { ApiError } from "@/lib/api-client";
import {
  DEFAULT_SEARCH_OPTIONS,
  loadSearchOptions,
  readSearchPageParams,
  recordSearch,
  saveSearchOptions,
  searchErrorMessage,
  searchPageHref,
  searchParams,
} from "@/lib/search-api";

describe("search URLs", () => {
  it("leaves a smart search's switches out", () => {
    const params = searchParams(
      "vpn",
      { mode: "smart", caseSensitive: true, wholeWord: true },
      { limit: 20 },
    );
    expect(params.toString()).toBe("q=vpn&limit=20");
  });

  it("sends the mode, switches and space of an exact or regex search", () => {
    const params = searchParams("INC-\\d+", {
      mode: "regex",
      caseSensitive: true,
      wholeWord: true,
      spaceKey: "OPS",
    });
    expect(Object.fromEntries(params)).toEqual({
      q: "INC-\\d+",
      mode: "regex",
      case_sensitive: "true",
      whole_word: "true",
      space: "OPS",
    });
  });

  it("round-trips a search through the search page's address", () => {
    const options = { mode: "exact" as const, caseSensitive: true, wholeWord: false, spaceKey: "ENG" };
    const href = searchPageHref("Tài khoản", options);
    expect(href).toBe("/search?q=T%C3%A0i+kho%E1%BA%A3n&mode=exact&case=1&space=ENG");
    const back = readSearchPageParams(new URLSearchParams(href.split("?")[1]));
    expect(back).toEqual({ query: "Tài khoản", options });
  });

  it("reads an unknown mode as smart", () => {
    expect(readSearchPageParams(new URLSearchParams("q=x&mode=fuzzy")).options.mode).toBe("smart");
  });
});

describe("remembered options", () => {
  beforeEach(() => window.localStorage.clear());

  it("keeps the mode and switches, never the space", () => {
    saveSearchOptions({ mode: "regex", caseSensitive: true, wholeWord: false, spaceKey: "OPS" });
    expect(loadSearchOptions()).toEqual({
      mode: "regex",
      caseSensitive: true,
      wholeWord: false,
      spaceKey: null,
    });
  });

  it("falls back to smart on anything unreadable", () => {
    window.localStorage.setItem("wikihub:search-options", "{not json");
    expect(loadSearchOptions()).toEqual(DEFAULT_SEARCH_OPTIONS);
  });
});

describe("recording a search", () => {
  afterEach(() => postMock.mockReset());

  it("sends the query, options and a trimmed snapshot", async () => {
    postMock.mockResolvedValue({ id: "h1" });
    await recordSearch(
      "  vpn ",
      { mode: "smart", caseSensitive: true, wholeWord: true },
      {
        query: "vpn",
        pages: [
          {
            id: "p1",
            title: "VPN",
            slug: "vpn",
            space_key: "ENG",
            space_name: "Eng",
            snippet: "x".repeat(900),
            updated_at: null,
          },
        ],
        spaces: [],
        has_more: true,
      },
    );
    const [path, body] = postMock.mock.calls[0];
    expect(path).toBe("/api/v1/search/history");
    expect(body).toMatchObject({
      query: "vpn",
      mode: "smart",
      case_sensitive: false,
      whole_word: false,
      has_more: true,
    });
    expect(body.results.pages[0].snippet).toHaveLength(600);
  });

  it("never throws when the history cannot be saved", async () => {
    postMock.mockRejectedValue(new Error("offline"));
    await expect(recordSearch("vpn", DEFAULT_SEARCH_OPTIONS, null)).resolves.toBeNull();
  });
});

describe("search errors", () => {
  const t = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}:${Object.values(vars).join(",")}` : key;

  it("explains an invalid regular expression in the database's words", () => {
    const error = new ApiError(
      400,
      "invalid_pattern",
      "Invalid regular expression: parentheses () not balanced",
    );
    expect(searchErrorMessage(error, t)).toBe(
      "searchPage.invalidPattern:parentheses () not balanced",
    );
  });

  it("names the other refusals", () => {
    expect(searchErrorMessage(new ApiError(400, "pattern_timeout", ""), t)).toBe(
      "searchPage.patternTimeout",
    );
    expect(searchErrorMessage(new Error("boom"), t)).toBe("searchPage.searchError");
  });
});

describe("highlighting exact matches", () => {
  it("marks the server's ranges, not the typed expression", () => {
    const { container } = render(
      <SearchHighlightText text="see INC-1 and INC-2" query="INC-\d" ranges={[[4, 9], [14, 19]]} />,
    );
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual([
      "INC-1",
      "INC-2",
    ]);
  });

  it("marks nothing when the server found nothing in this text", () => {
    const { container } = render(<SearchHighlightText text="INC" query="INC" ranges={[]} />);
    expect(container.querySelectorAll("mark")).toHaveLength(0);
  });

  it("tidies ranges out of order, overlapping or past the end", () => {
    const { container } = render(
      <SearchHighlightText text="abcdef" query="" ranges={[[4, 99], [0, 2], [1, 3]]} />,
    );
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual([
      "ab",
      "c",
      "ef",
    ]);
  });
});
