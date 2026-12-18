import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SearchPage } from "@/components/search/search-page";
import { api } from "@/lib/api-client";
import type { SearchHistoryDetail, SearchHistoryItem, SearchResults } from "@/types/api";

const { push, replace, params } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: { value: new URLSearchParams() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => params.value,
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mocked = vi.mocked(api);

const ITEM: SearchHistoryItem = {
  id: "h1",
  query: "INC-\\d+",
  mode: "regex",
  case_sensitive: true,
  whole_word: false,
  space_key: "OPS",
  result_count: 1,
  has_more: false,
  pinned: false,
  run_count: 2,
  searched_at: "2026-12-18T01:00:00Z",
  created_at: "2026-12-18T01:00:00Z",
};

const RESULTS: SearchResults = {
  query: "vpn",
  mode: "exact",
  spaces: [],
  users: [],
  has_more: true,
  pages: [
    {
      id: "p1",
      title: "VPN setup",
      slug: "vpn-setup",
      space_key: "ENG",
      space_name: "Engineering",
      snippet: "the VPN client",
      updated_at: null,
      title_match: true,
      match_count: 2,
      title_ranges: [[0, 3]],
      snippet_ranges: [[4, 7]],
    },
  ],
};

function respond(detail?: SearchHistoryDetail) {
  mocked.get.mockImplementation(async (path: string) => {
    if (path.startsWith("/api/v1/search/history/")) {
      if (!detail) throw new Error("gone");
      return detail;
    }
    if (path.startsWith("/api/v1/search/history")) return { items: [ITEM], total: 1 };
    return RESULTS;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  params.value = new URLSearchParams();
  mocked.post.mockResolvedValue({ id: "h2" });
});

describe("SearchPage", () => {
  it("submits a search into the address, with its mode and space", async () => {
    respond();
    const actor = userEvent.setup();
    render(<SearchPage spaces={[{ key: "ENG", name: "Engineering" }]} />);

    await actor.click(screen.getByRole("radio", { name: /Exact/ }));
    await actor.type(screen.getByRole("textbox", { name: "Search" }), "vpn{Enter}");

    expect(push).toHaveBeenCalledWith("/search?q=vpn&mode=exact");
    // The history column lists past searches next to it.
    expect(await screen.findByText("INC-\\d+")).toBeInTheDocument();
  });

  it("runs the search the address names, records it, and offers more", async () => {
    respond();
    params.value = new URLSearchParams("q=vpn&mode=exact&word=1");
    render(<SearchPage spaces={[]} />);

    expect(await screen.findByText("2 matches")).toBeInTheDocument();
    expect(mocked.get).toHaveBeenCalledWith(
      "/api/v1/search?q=vpn&mode=exact&whole_word=true&limit=30",
      expect.anything(),
    );
    expect(screen.getByText("First 1 results - there are more")).toBeInTheDocument();
    expect([...document.querySelectorAll("mark")].map((m) => m.textContent)).toEqual([
      "VPN",
      "VPN",
    ]);
    await waitFor(() =>
      expect(mocked.post).toHaveBeenCalledWith(
        "/api/v1/search/history",
        expect.objectContaining({ query: "vpn", mode: "exact", whole_word: true, has_more: true }),
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Show more" }));
    await waitFor(() =>
      expect(mocked.get).toHaveBeenCalledWith(
        "/api/v1/search?q=vpn&mode=exact&whole_word=true&limit=60",
        expect.anything(),
      ),
    );
  });

  it("shows a past search's saved results and runs it again", async () => {
    respond({
      ...ITEM,
      hidden_count: 1,
      results: { pages: RESULTS.pages, spaces: [], users: [] },
    });
    params.value = new URLSearchParams("history=h1");
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);

    expect(await screen.findByText(/Results saved/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /VPN setup/ })).toBeInTheDocument();
    expect(screen.getByText(/1 saved results are hidden/)).toBeInTheDocument();
    // A saved search is shown, not searched again.
    expect(mocked.get).not.toHaveBeenCalledWith(
      expect.stringMatching(/^\/api\/v1\/search\?/),
      expect.anything(),
    );

    await actor.click(screen.getByRole("button", { name: /Run again/ }));
    expect(push).toHaveBeenCalledWith("/search?q=INC-%5Cd%2B&mode=regex&case=1&space=OPS");
  });

  it("asks before clearing the history", async () => {
    respond();
    mocked.delete.mockResolvedValue({ deleted: 1 });
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);
    await screen.findByText("INC-\\d+");

    await actor.click(screen.getByRole("button", { name: "Clear" }));
    expect(mocked.delete).not.toHaveBeenCalled();
    await actor.click(await screen.findByRole("button", { name: "Clear history" }));

    await waitFor(() => expect(mocked.delete).toHaveBeenCalledWith("/api/v1/search/history"));
  });
});
