import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SearchPage } from "@/components/search/search-page";
import { api, ApiError } from "@/lib/api-client";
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

  it("applies a new mode or space to the search on screen, and remembers the mode", async () => {
    respond();
    params.value = new URLSearchParams("q=vpn");
    const actor = userEvent.setup();
    render(<SearchPage spaces={[{ key: "ENG", name: "Engineering" }]} />);
    await screen.findByRole("link", { name: /VPN setup/ });

    await actor.click(screen.getByRole("radio", { name: "Regex" }));
    expect(replace).toHaveBeenLastCalledWith("/search?q=vpn&mode=regex");
    expect(window.localStorage.getItem("wikihub:search-options")).toContain('"regex"');

    const space = screen.getByRole("button", { name: "Space" });
    space.focus();
    await actor.keyboard("{Enter}");
    await actor.click(await screen.findByRole("menuitemradio", { name: "Engineering" }));
    expect(replace).toHaveBeenLastCalledWith("/search?q=vpn&mode=regex&space=ENG");

    space.focus();
    await actor.keyboard("{Enter}");
    await actor.click(await screen.findByRole("menuitemradio", { name: "All spaces" }));
    expect(replace).toHaveBeenLastCalledWith("/search?q=vpn&mode=regex");
    expect(push).not.toHaveBeenCalled();
  });

  it("follows the address when going back to an earlier search", async () => {
    respond();
    params.value = new URLSearchParams("q=vpn&mode=exact");
    const view = render(<SearchPage spaces={[]} />);
    const box = screen.getByRole("textbox", { name: "Search" });
    expect(box).toHaveValue("vpn");

    params.value = new URLSearchParams("q=wifi&mode=regex");
    view.rerender(<SearchPage spaces={[]} />);
    expect(box).toHaveValue("wifi");
    expect(screen.getByRole("radio", { name: "Regex" })).toBeChecked();
    await waitFor(() =>
      expect(mocked.get).toHaveBeenCalledWith(
        "/api/v1/search?q=wifi&mode=regex&limit=30",
        expect.anything(),
      ),
    );

    params.value = new URLSearchParams();
    view.rerender(<SearchPage spaces={[]} />);
    expect(box).toHaveValue("");
    expect(screen.getByText("Type what you're looking for and press Enter")).toBeInTheDocument();
  });

  it("ignores the answer, or failure, of a search that was moved on from", async () => {
    const waiting: { resolve: (value: unknown) => void; reject: (reason: unknown) => void }[] = [];
    mocked.get.mockImplementation((path: string) =>
      path.startsWith("/api/v1/search?")
        ? new Promise((resolve, reject) => waiting.push({ resolve, reject }))
        : Promise.resolve({ items: [], total: 0 }),
    );
    const view = render(<SearchPage spaces={[]} />);
    for (const q of ["one", "two", "vpn"]) {
      params.value = new URLSearchParams({ q });
      view.rerender(<SearchPage spaces={[]} />);
    }
    expect(waiting).toHaveLength(3);

    await act(async () => {
      waiting[0].resolve({ ...RESULTS, pages: [{ ...RESULTS.pages[0], title: "Stale page" }] });
      waiting[1].reject(new Error("aborted"));
    });
    expect(screen.getByText("Searching...")).toBeInTheDocument();
    expect(screen.queryByText("Stale page")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mocked.post).not.toHaveBeenCalled();

    await act(async () => waiting[2].resolve(RESULTS));
    expect(screen.getByRole("link", { name: /VPN setup/ })).toBeInTheDocument();
  });

  it("explains why the server refused an expression", async () => {
    mocked.get.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/v1/search/history")) return { items: [], total: 0 };
      throw new ApiError(400, "invalid_pattern", "Invalid regular expression: missing )");
    });
    params.value = new URLSearchParams({ q: "(", mode: "regex" });
    render(<SearchPage spaces={[]} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That regular expression isn't valid: missing )",
    );
    expect(mocked.post).not.toHaveBeenCalled();
  });

  it("says when nothing matched", async () => {
    mocked.get.mockImplementation(async (path: string) =>
      path.startsWith("/api/v1/search/history")
        ? { items: [], total: 0 }
        : { query: "zzz", pages: [], spaces: [] },
    );
    params.value = new URLSearchParams("q=zzz");
    render(<SearchPage spaces={[]} />);
    expect(await screen.findByText("Nothing matches “zzz”.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("stops at the most a smart search lists, and suggests narrowing it", async () => {
    respond();
    params.value = new URLSearchParams("q=vpn");
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);

    await actor.click(await screen.findByRole("button", { name: "Show more" }));
    expect(await screen.findByText(/Narrow the search or pick a space/)).toBeInTheDocument();
    expect(mocked.get).toHaveBeenCalledWith("/api/v1/search?q=vpn&limit=50", expect.anything());
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("clears the box and submits nothing while it is empty", async () => {
    respond();
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);
    const box = screen.getByRole("textbox", { name: "Search" });
    await actor.type(box, "vpn");
    await actor.click(screen.getByRole("button", { name: "Clear search query" }));

    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(screen.getByRole("button", { name: "Search" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("search"));
    expect(push).not.toHaveBeenCalled();
  });

  it("opens a past search from the history", async () => {
    respond();
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);
    await actor.click(await screen.findByText("INC-\\d+"));
    expect(push).toHaveBeenCalledWith("/search?history=h1");
  });

  it("says when a past search is gone, and closes it", async () => {
    respond();
    params.value = new URLSearchParams("history=h9");
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);

    expect(
      await screen.findByText("This search is no longer in your history."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Run again/ })).toBeNull();
    await actor.click(screen.getByRole("button", { name: "Close" }));
    expect(push).toHaveBeenCalledWith("/search");
  });

  it("drops a past search that arrives after leaving it", async () => {
    let arrive: (value: unknown) => void = () => {};
    mocked.get.mockImplementation((path: string) =>
      path.startsWith("/api/v1/search/history/")
        ? new Promise((resolve) => (arrive = resolve))
        : Promise.resolve({ items: [], total: 0 }),
    );
    params.value = new URLSearchParams("history=h1");
    const view = render(<SearchPage spaces={[]} />);
    expect(screen.getByLabelText("Loading...")).toBeInTheDocument();
    params.value = new URLSearchParams();
    view.rerender(<SearchPage spaces={[]} />);
    await act(async () => arrive({ ...ITEM, hidden_count: 0, results: {} }));

    expect(screen.getByRole("textbox", { name: "Search" })).toHaveValue("");
    expect(screen.queryByText(/Results saved/)).toBeNull();
  });

  it.each([
    ["leaves", false],
    ["stays on", true],
  ])("%s the past search on screen when the history is cleared (pinned: %s)", async (_, pinned) => {
    respond({ ...ITEM, pinned, hidden_count: 0, results: {} });
    mocked.delete.mockResolvedValue({ deleted: 1 });
    params.value = new URLSearchParams("history=h1");
    const actor = userEvent.setup();
    render(<SearchPage spaces={[]} />);
    await screen.findByText(/Results saved/);
    expect(screen.getByText("Nothing matches “INC-\\d+”.")).toBeInTheDocument();

    await actor.click(await screen.findByRole("button", { name: "Clear" }));
    await actor.click(await screen.findByRole("button", { name: "Clear history" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    if (pinned) expect(push).not.toHaveBeenCalled();
    else expect(push).toHaveBeenCalledWith("/search");
  });

  it("names no space for a past search that covered all of them", async () => {
    respond({
      ...ITEM,
      space_key: null,
      hidden_count: 0,
      results: { pages: RESULTS.pages, spaces: [], users: [] },
    });
    params.value = new URLSearchParams("history=h1");
    render(<SearchPage spaces={[]} />);

    const summary = (await screen.findByText(/Results saved/)).parentElement!;
    expect(summary).toHaveTextContent(/Regex/);
    expect(summary).not.toHaveTextContent(/OPS|null/);
  });
});
