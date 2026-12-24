import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SearchHistoryPanel } from "@/components/search/search-history-panel";
import { api, ApiError } from "@/lib/api-client";
import type { SearchHistoryItem } from "@/types/api";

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

function item(overrides: Partial<SearchHistoryItem> = {}): SearchHistoryItem {
  return {
    id: "h1",
    query: "vpn",
    mode: "smart",
    case_sensitive: false,
    whole_word: false,
    space_key: null,
    result_count: 4,
    has_more: false,
    pinned: false,
    run_count: 1,
    searched_at: "2026-01-02T01:00:00Z",
    created_at: "2026-01-02T01:00:00Z",
    ...overrides,
  };
}

/** What the server has; pinning and forgetting change it, as they would there. */
let stored: SearchHistoryItem[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  stored = [
    item({
      id: "h/1",
      query: "INC-\\d+",
      mode: "regex",
      space_key: "OPS",
      has_more: true,
    }),
    item({ id: "h2", query: "vpn" }),
  ];
  mocked.get.mockImplementation(async (path: string) => {
    const q = new URLSearchParams(path.split("?")[1]).get("q") ?? "";
    const items = stored.filter((entry) => entry.query.includes(q));
    return { items, total: items.length };
  });
  mocked.patch.mockImplementation(async (path: string, body: unknown) => {
    const id = decodeURIComponent(path.split("/").pop()!);
    stored = stored.map((entry) =>
      entry.id === id
        ? { ...entry, ...(body as Partial<SearchHistoryItem>) }
        : entry,
    );
    return stored.find((entry) => entry.id === id);
  });
  mocked.delete.mockImplementation(async (path: string) => {
    const id = decodeURIComponent(path.split("/").pop()!);
    stored = id === "history" ? [] : stored.filter((entry) => entry.id !== id);
    return { deleted: 1 };
  });
});

async function mount(activeId: string | null = null) {
  const onSelect = vi.fn();
  const onRemoved = vi.fn();
  render(
    <SearchHistoryPanel
      activeId={activeId}
      onSelect={onSelect}
      onRemoved={onRemoved}
    />,
  );
  await waitFor(() => expect(screen.queryByText("Loading...")).toBeNull());
  return { actor: userEvent.setup(), onSelect, onRemoved };
}

const row = (text: string) => screen.getByText(text).closest("li")!;

describe("SearchHistoryPanel", () => {
  it("lists past searches in short, marks the open one and opens another", async () => {
    const { actor, onSelect } = await mount("h2");

    expect(row("INC-\\d+")).toHaveTextContent("Regex · OPS · 4+ results");
    expect(row("vpn")).toHaveTextContent("Smart · 4 results");
    const opener = (text: string) => screen.getByText(text).closest("button")!;
    expect(opener("vpn")).toHaveAttribute("aria-current", "true");
    expect(opener("INC-\\d+")).not.toHaveAttribute("aria-current");
    // Nothing is pinned, so there is nothing to tell "Recent" apart from.
    expect(screen.queryByRole("heading", { name: "Recent" })).toBeNull();

    await actor.click(opener("INC-\\d+"));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "h/1" }),
    );
  });

  it("pins a search above the recent ones, and unpins it", async () => {
    const { actor } = await mount();

    await actor.click(
      within(row("INC-\\d+")).getByRole("button", {
        name: "Pin - keep this search",
      }),
    );
    expect(mocked.patch).toHaveBeenCalledWith("/api/v1/search/history/h%2F1", {
      pinned: true,
    });
    const pinned = (await screen.findByRole("heading", { name: "Pinned" }))
      .parentElement!;
    expect(within(pinned).getByText("INC-\\d+")).toBeInTheDocument();
    expect(within(pinned).queryByText("vpn")).toBeNull();
    expect(screen.getByRole("heading", { name: "Recent" })).toBeInTheDocument();

    await actor.click(
      within(row("INC-\\d+")).getByRole("button", { name: "Unpin" }),
    );
    expect(mocked.patch).toHaveBeenLastCalledWith(
      "/api/v1/search/history/h%2F1",
      {
        pinned: false,
      },
    );
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Pinned" })).toBeNull(),
    );
  });

  it("has nothing to clear when every search is pinned", async () => {
    stored = [item({ pinned: true })];
    await mount();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
  });

  it("forgets one search and tells the page", async () => {
    const { actor, onRemoved } = await mount();

    await actor.click(
      within(row("vpn")).getByRole("button", { name: "Remove from history" }),
    );
    await waitFor(() => expect(screen.queryByText("vpn")).toBeNull());
    expect(mocked.delete).toHaveBeenCalledWith("/api/v1/search/history/h2");
    expect(onRemoved).toHaveBeenCalledWith("h2");
    expect(screen.getByText("(1)")).toBeInTheDocument();
  });

  it("keeps a search it could not pin or forget, saying why", async () => {
    const { actor, onRemoved } = await mount();

    mocked.patch.mockRejectedValueOnce(
      new ApiError(409, "limit", "Too many pinned searches."),
    );
    await actor.click(
      within(row("vpn")).getByRole("button", {
        name: "Pin - keep this search",
      }),
    );
    expect(
      await screen.findByText("Too many pinned searches."),
    ).toBeInTheDocument();

    mocked.delete.mockRejectedValueOnce(new TypeError("offline"));
    await actor.click(
      within(row("vpn")).getByRole("button", { name: "Remove from history" }),
    );
    expect(
      await screen.findByText("That didn't work. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByText("vpn")).toBeInTheDocument();
    expect(onRemoved).not.toHaveBeenCalled();
  });

  it("clears after confirmation, and keeps asking when that fails", async () => {
    const { actor, onRemoved } = await mount();
    mocked.delete.mockRejectedValueOnce(new TypeError("offline"));

    await actor.click(screen.getByRole("button", { name: "Clear" }));
    const confirm = await screen.findByRole("button", {
      name: "Clear history",
    });
    await actor.click(confirm);
    expect(
      await screen.findByText("That didn't work. Please try again."),
    ).toBeInTheDocument();
    expect(onRemoved).not.toHaveBeenCalled();
    await waitFor(() => expect(confirm).toBeEnabled());

    await actor.click(confirm);
    expect(
      await screen.findByText(
        "Your searches will appear here, with what they found.",
      ),
    ).toBeInTheDocument();
    expect(onRemoved).toHaveBeenCalledWith(null);
    expect(screen.queryByRole("button", { name: "Clear history" })).toBeNull();
  });

  it("filters the history, and says when nothing in it matches", async () => {
    const { actor } = await mount();
    const filter = screen.getByRole("textbox", {
      name: "Filter your searches",
    });

    await actor.type(filter, " vpn");
    await waitFor(() => expect(screen.queryByText("INC-\\d+")).toBeNull());
    expect(mocked.get).toHaveBeenLastCalledWith(
      "/api/v1/search/history?q=vpn&limit=100",
    );
    expect(screen.getByText("vpn")).toBeInTheDocument();

    await actor.type(filter, "zz");
    expect(
      await screen.findByText("No search in your history matches."),
    ).toBeInTheDocument();
  });

  it("says so when the history cannot be loaded, and recovers when a search is recorded", async () => {
    mocked.get.mockRejectedValueOnce(new TypeError("offline"));
    await mount();
    expect(
      screen.getByText("Couldn't load your search history."),
    ).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("wikihub:search-history-changed"));
    });
    expect(await screen.findByText("vpn")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your search history.")).toBeNull();
  });

  it("keeps the list on screen when refreshing it fails", async () => {
    await mount();
    mocked.get.mockRejectedValueOnce(new TypeError("offline"));
    act(() => {
      window.dispatchEvent(new Event("wikihub:search-history-changed"));
    });
    expect(
      await screen.findByText("Couldn't load your search history."),
    ).toBeInTheDocument();
    expect(screen.getByText("vpn")).toBeInTheDocument();
  });
});
