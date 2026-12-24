import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SearchModal } from "@/components/layout/search-modal";
import { ThemeColorProvider } from "@/components/theme-color-provider";
import { CHEAT_SHEET_OPEN_EVENT, triggerOpenSearch } from "@/lib/cheat-sheet";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import { resetAllShortcuts, setBindings } from "@/lib/keyboard-shortcuts";
import { markLocalFindActive } from "@/lib/local-find-registry";
import type { Me, SearchResults } from "@/types/api";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@/components/layout/navigation-progress", () => ({
  useNavigate: () => navigate,
}));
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

const RESULTS: SearchResults = {
  query: "ops",
  spaces: [
    { id: "s1", key: "OPS", name: "Operations", description: "Ops handbook" },
    { id: "s2", key: "BARE", name: "Bare ops", description: "" },
  ],
  pages: [
    {
      id: "p1",
      title: "Ops runbook",
      slug: "ops-runbook",
      space_key: "OPS",
      space_name: "Operations",
      snippet: "How to run ops (really) [fast]",
      updated_at: null,
    },
    {
      id: "p2",
      title: "No snippet",
      slug: "no snippet",
      space_key: "OPS",
      space_name: "Operations",
      snippet: "",
      updated_at: null,
    },
  ],
};

const USER = { is_superuser: false, global_permissions: [] } as unknown as Me;

function Harness({ initialOpen = true, user }: { initialOpen?: boolean; user?: Me }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      <span data-testid="state">{open ? "open" : "closed"}</span>
      <SearchModal open={open} onOpenChange={setOpen} user={user} />
    </>
  );
}

// The box loads the Help guides on first use. They are large: compiling them can outlast a
// `findBy` on a busy machine, so have them ready before any test asks for one.
beforeAll(async () => {
  await Promise.all([
    import("@/components/help/help-content.en"),
    import("@/components/help/help-content.vi"),
  ]);
});

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  mocked.get.mockResolvedValue(RESULTS);
});

/** Calls that ran a search, leaving out the recent-history list fetched on open. */
const searchCalls = () =>
  mocked.get.mock.calls.filter(([path]) => String(path).startsWith("/api/v1/search?"));

/** Wait for the recent-history request made on open, so one-off mocks reach the search. */
const historyLoaded = () =>
  waitFor(() =>
    expect(mocked.get).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/search/history"),
    ),
  );

describe("SearchModal", () => {
  it("shows the quick-search prompt until something is typed", async () => {
    render(<Harness />);
    expect(screen.getByText("Quick Search WikiHub")).toBeInTheDocument();
    // The input takes focus shortly after opening.
    await waitFor(() =>
      expect(screen.getByPlaceholderText("Search WikiHub...")).toHaveFocus(),
    );
    // Opening asks whether the AI assistant is on (for the "Ask AI" row) and for the recent
    // searches, but searches nothing.
    expect(mocked.get).not.toHaveBeenCalledWith(
      expect.stringMatching(/^\/api\/v1\/search\?/),
    );
    expect(mocked.get).toHaveBeenCalledWith("/api/v1/search/history?limit=5");
  });

  it("searches after a pause and lists spaces and pages with highlights", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), " ops ");

    expect(await screen.findByText("Spaces (2)")).toBeInTheDocument();
    expect(screen.getByText("Pages (2)")).toBeInTheDocument();
    expect(mocked.get).toHaveBeenCalledWith("/api/v1/search?q=ops");
    expect(document.querySelectorAll("mark").length).toBeGreaterThan(3);
    expect(document.body.textContent).toContain("— Ops handbook");
    expect(screen.getAllByText("OPS").length).toBeGreaterThan(0);
  });

  it("lists people by name and opens a profile, with the name marked however typed", async () => {
    mocked.get.mockResolvedValue({
      query: "quan nguyen",
      spaces: [{ id: "s1", key: "DMS10", name: "dms1.0", description: "" }],
      pages: [],
      users: [
        {
          id: "u1",
          username: "quannv",
          full_name: "Nguyễn Văn Quân",
          avatar_url: null,
          avatar_updated_at: null,
        },
        { id: "u2", username: "bot.dms", full_name: "", avatar_url: "/a.png" },
      ],
    } satisfies SearchResults);
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "quân");

    expect(await screen.findByText("People (2)")).toBeInTheDocument();
    // Accents aside, the typed name is marked inside the stored one.
    expect(
      [...document.querySelectorAll("mark")].map((m) => m.textContent),
    ).toContain("Quân");
    // A person without a full name is shown by their username.
    expect(screen.getAllByText("bot.dms").length).toBeGreaterThan(0);

    // People first in keyboard order, ahead of the space: one step down is the second person.
    const input = screen.getByPlaceholderText("Search WikiHub...");
    const headings = screen.getAllByText(/^(People|Spaces) \(/).map((node) => node.textContent);
    expect(headings).toEqual(["People (2)", "Spaces (1)"]);
    const quan = screen
      .getAllByRole("button")
      .find((button) => button.textContent?.includes("@quannv"));
    fireEvent.mouseEnter(quan!);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(navigate).toHaveBeenCalledWith("/users/bot.dms");
  });

  it("marks a name typed with other breaks than the stored one", async () => {
    mocked.get.mockResolvedValue({
      query: "DMS10",
      spaces: [{ id: "s1", key: "DMS10", name: "dms1.0", description: "" }],
      pages: [],
      terms: ["dms10"],
    } satisfies SearchResults);
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "DMS10");

    await screen.findByText("Spaces (1)");
    // The server's term "dms10" is no word of "dms1.0"; the squashed query marks the name.
    expect(
      [...document.querySelectorAll("mark")].map((m) => m.textContent),
    ).toContain("dms1.0");
  });

  it("keeps the last results on screen while the next search runs", async () => {
    let finish: (value: SearchResults) => void = () => undefined;
    const actor = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.type(input, "ops");
    await screen.findByText("Pages (2)");

    mocked.get.mockImplementationOnce(
      () => new Promise<SearchResults>((resolve) => (finish = resolve)),
    );
    await actor.type(input, "x");
    await waitFor(() => expect(searchCalls()).toHaveLength(2));
    // Still the old list, with the spinner in the box instead of an empty panel.
    expect(screen.getByText("Pages (2)")).toBeInTheDocument();
    expect(screen.getByLabelText("Searching WikiHub...")).toBeInTheDocument();

    await act(async () => finish({ query: "opsx", spaces: [], pages: [] }));
    expect(
      await screen.findByText(/No spaces, pages or people matched/),
    ).toBeInTheDocument();
  });

  it("escapes regex characters in the query when highlighting", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(
      screen.getByPlaceholderText("Search WikiHub..."),
      "(really)",
    );
    await screen.findByText("Pages (2)");
    expect(document.querySelector("mark")).toHaveTextContent("(really)");
  });

  it("marks the words the server searched for, ignoring accents and including synonyms", async () => {
    mocked.get.mockResolvedValue({
      query: "tài khoản nord",
      spaces: [],
      terms: ["tai khoan", "account", "nord"],
      pages: [
        {
          id: "p1",
          title: "Account NovaCloud",
          slug: "account",
          space_key: "OPS",
          space_name: "Operations",
          snippet: "...đăng nhập tài khoản NORDWIND_ops...",
          updated_at: null,
        },
      ],
    } satisfies SearchResults);
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(
      screen.getByPlaceholderText("Search WikiHub..."),
      "tài khoản nord",
    );
    await screen.findByText("Pages (1)");

    expect(
      [...document.querySelectorAll("mark")].map((m) => m.textContent),
    ).toEqual(["Account", "tài khoản", "NORDWIND"]);
  });

  it("says when the words were found in a file attached to the page", async () => {
    mocked.get.mockResolvedValue({
      query: "zircon",
      spaces: [],
      terms: ["zircon"],
      pages: [
        {
          id: "p1",
          title: "Sales",
          slug: "sales",
          space_key: "OPS",
          space_name: "Operations",
          snippet: "The zircon licence costs 4200",
          updated_at: null,
          file_id: "f1",
          file_name: "prices.pdf",
        },
      ],
    } satisfies SearchResults);
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "zircon");

    expect(
      await screen.findByText("In the attached file prices.pdf"),
    ).toBeInTheDocument();
  });

  it("navigates with the arrow keys and Enter", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.type(input, "ops");
    await screen.findByText("Spaces (2)");

    // Wrap upwards from the first entry to the last page, then back down.
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(navigate).toHaveBeenCalledWith("/spaces/OPS/pages/ops-runbook");
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
  });

  it("opens a space or an encoded page by clicking", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "ops");
    await screen.findByText("Spaces (2)");

    await actor.hover(screen.getByRole("button", { name: /Bare ops/ }));
    await actor.click(screen.getByRole("button", { name: /Operations/ }));
    expect(navigate).toHaveBeenCalledWith("/spaces/OPS");
  });

  it("encodes the page slug when opening a page", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "ops");
    await screen.findByText("Spaces (2)");
    await actor.click(screen.getByRole("button", { name: /No snippet/ }));
    expect(navigate).toHaveBeenCalledWith("/spaces/OPS/pages/no%20snippet");
  });

  it("ignores keys when there is nothing to pick", async () => {
    render(<Harness />);
    fireEvent.keyDown(screen.getByPlaceholderText("Search WikiHub..."), {
      key: "Enter",
    });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("shows an empty state, and treats a failed search as no results", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await historyLoaded();
    mocked.get.mockResolvedValueOnce({ query: "zzz", spaces: [], pages: [] });
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.type(input, "zzz");
    expect(
      await screen.findByText(/No spaces, pages or people matched/),
    ).toBeInTheDocument();

    mocked.get.mockRejectedValueOnce(new Error("offline"));
    await actor.type(input, "y");
    await waitFor(() => expect(searchCalls()).toHaveLength(2));
    expect(
      await screen.findByText(/No spaces, pages or people matched/),
    ).toBeInTheDocument();
  });

  it("shows a searching indicator while the request is in flight", async () => {
    let resolve: (value: SearchResults) => void = () => {};
    const actor = userEvent.setup();
    render(<Harness />);
    await historyLoaded();
    mocked.get.mockReturnValueOnce(
      new Promise<SearchResults>((r) => (resolve = r)),
    );
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "ops");
    expect(await screen.findByText("Searching WikiHub...")).toBeInTheDocument();
    await act(async () => resolve(RESULTS));
    expect(await screen.findByText("Pages (2)")).toBeInTheDocument();
  });

  it("keeps the answer to the latest question when an earlier, slower one arrives afterwards", async () => {
    const slowEarlier: SearchResults = {
      ...RESULTS,
      query: "ops",
      pages: [
        {
          ...RESULTS.pages[0]!,
          id: "old",
          title: "Answer to the earlier question",
        },
      ],
    };
    const latest: SearchResults = {
      ...RESULTS,
      query: "ops runbook",
      pages: [
        {
          ...RESULTS.pages[0]!,
          id: "new",
          title: "Answer to the latest question",
        },
      ],
    };
    let resolveEarlier: (value: SearchResults) => void = () => {};
    mocked.get
      .mockReturnValueOnce(
        new Promise<SearchResults>((r) => (resolveEarlier = r)),
      )
      .mockResolvedValueOnce(latest);
    const actor = userEvent.setup();
    render(<Harness />);
    const box = screen.getByPlaceholderText("Search WikiHub...");

    await actor.type(box, "ops");
    await waitFor(() => expect(mocked.get).toHaveBeenCalledTimes(1)); // the first is still pending
    await actor.type(box, " runbook");
    expect(
      await screen.findByText("Answer to the latest question"),
    ).toBeInTheDocument();

    // The slow answer to "ops" lands now: it must not replace what is shown.
    await act(async () => resolveEarlier(slowEarlier));
    expect(
      screen.getByText("Answer to the latest question"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Answer to the earlier question")).toBeNull();
  });

  it("clears the query from the clear button", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.type(input, "ops");
    await screen.findByText("Spaces (2)");
    await actor.click(
      screen.getByRole("button", { name: "Clear search query" }),
    );
    expect(input).toHaveValue("");
    expect(screen.getByText("Quick Search WikiHub")).toBeInTheDocument();
  });

  it("toggles from the global shortcut, unless a local find owns Ctrl+F", async () => {
    render(<Harness initialOpen={false} />);
    expect(screen.getByTestId("state")).toHaveTextContent("closed");

    act(() => {
      fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    });
    expect(screen.getByTestId("state")).toHaveTextContent("open");
    act(() => {
      fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    });
    expect(screen.getByTestId("state")).toHaveTextContent("closed");

    // An unrelated key does nothing.
    act(() => {
      fireEvent.keyDown(window, { key: "x" });
    });
    expect(screen.getByTestId("state")).toHaveTextContent("closed");

    // Ctrl+F is no longer a default quick-search chord: it stays the browser's.
    act(() => {
      fireEvent.keyDown(window, { key: "f", ctrlKey: true });
    });
    expect(screen.getByTestId("state")).toHaveTextContent("closed");

    // A user who binds it themselves still yields to a local find.
    setBindings("search.open", ["Mod+K", "Mod+F"]);
    const release = markLocalFindActive();
    act(() => {
      fireEvent.keyDown(window, { key: "f", ctrlKey: true });
    });
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
    release();
    act(() => {
      fireEvent.keyDown(window, { key: "f", ctrlKey: true });
    });
    expect(screen.getByTestId("state")).toHaveTextContent("open");
    resetAllShortcuts();
  });

  it("forgets the query once closed", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "ops");
    await screen.findByText("Spaces (2)");
    await actor.keyboard("{Escape}");
    expect(screen.getByTestId("state")).toHaveTextContent("closed");

    act(() => {
      fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    });
    expect(screen.getByPlaceholderText("Search WikiHub...")).toHaveValue("");
  });

  it("searches the Help guides for the words after :help instead of the wiki", async () => {
    const actor = userEvent.setup();
    navigate.mockClear();
    render(<Harness />);
    await actor.type(
      screen.getByPlaceholderText("Search WikiHub..."),
      ":help change password",
    );

    expect(await screen.findByText("Help guides")).toBeInTheDocument();
    expect(searchCalls()).toHaveLength(0);
    await actor.keyboard("{Enter}");
    expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/^\/help\/[a-z]+#/));
  });

  it("runs the first command after typing narrows the list, wherever the mouse rested", async () => {
    const actor = userEvent.setup();
    navigate.mockClear();
    render(<Harness user={USER} />);
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.type(input, ":");
    // The pointer rests on a row further down the long list of commands.
    const rows = await screen.findAllByRole("button", { name: /^(Home|Spaces|Recent|Favorites|Saved)/ });
    await actor.hover(rows[3]!);
    await actor.type(input, "help");
    await actor.keyboard("{Enter}");
    expect(navigate).toHaveBeenCalledWith("/help");
  });

  it("lists pages named by the query before the ones that only mention it", async () => {
    mocked.get.mockResolvedValue({
      ...RESULTS,
      spaces: [],
      pages: [
        { ...RESULTS.pages[0]!, title_match: true },
        { ...RESULTS.pages[1]!, title_match: false },
      ],
    });
    const actor = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.type(input, "ops");

    expect(await screen.findByText("Pages (1)")).toBeInTheDocument();
    expect(screen.getByText("Found in page content (1)")).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(navigate).toHaveBeenCalledWith("/spaces/OPS/pages/no%20snippet");
  });

  it("offers the Help guides named by a plain search, after the app pages", async () => {
    mocked.get.mockResolvedValue({ query: "change password", spaces: [], pages: [] });
    const actor = userEvent.setup();
    render(<Harness user={USER} />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "change password");

    const guides = await screen.findByText("Help guides");
    const goTo = screen.getByText("Go to");
    expect(
      goTo.compareDocumentPosition(guides) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("offers no filters, and searches a former filter as plain text", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByRole("button", { name: /^(space|author|label|type):/ })).toBeNull();

    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "author:qa");
    await waitFor(() =>
      expect(mocked.get).toHaveBeenCalledWith("/api/v1/search?q=author%3Aqa"),
    );
    expect(screen.queryByText("Author:")).toBeNull();
  });

  it("opens with a query from another part of the app", async () => {
    render(<Harness initialOpen={false} />);
    act(() => triggerOpenSearch({ query: "runbook" }));
    expect(screen.getByTestId("state")).toHaveTextContent("open");
    expect(screen.getByPlaceholderText("Search WikiHub...")).toHaveValue("runbook");
  });

  it("inserts AI and Help commands from the empty prompt", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText("Search WikiHub...");
    await actor.click(screen.getByRole("button", { name: /^:ask$/ }));
    expect(input).toHaveValue(":ask ");
    await actor.clear(input);
    await actor.click(screen.getByRole("button", { name: /^:help$/ }));
    expect(input).toHaveValue(":help ");
  });

  it("opens the search shortcuts guide from the empty prompt", async () => {
    const opened = vi.fn();
    window.addEventListener(CHEAT_SHEET_OPEN_EVENT, opened);
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: /shortcuts/i }));
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
    expect((opened.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ initialTab: "search" });
    window.removeEventListener(CHEAT_SHEET_OPEN_EVENT, opened);
  });
});

describe("SearchModal modes and history", () => {
  beforeEach(() => window.localStorage.clear());

  it("searches a regular expression and marks where the server found it", async () => {
    mocked.get.mockImplementation(async (path: string) =>
      path.startsWith("/api/v1/search/history")
        ? { items: [], total: 0 }
        : {
            query: "INC-\\d+",
            mode: "regex",
            spaces: [],
            users: [],
            pages: [
              {
                id: "p1",
                title: "Incidents",
                slug: "incidents",
                space_key: "OPS",
                space_name: "Ops",
                snippet: "see INC-42 now",
                updated_at: null,
                title_match: false,
                match_count: 3,
                title_ranges: [],
                snippet_ranges: [[4, 10]],
              },
            ],
          },
    );
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.click(screen.getByRole("radio", { name: /Regex/ }));
    expect(screen.getByRole("radio", { name: /Regex/ })).toHaveAttribute("aria-checked", "true");
    await actor.click(screen.getByRole("button", { name: /Match case/ }));
    await actor.type(screen.getByRole("textbox"), "INC-\\d+");

    expect(await screen.findByText("3 matches")).toBeInTheDocument();
    expect(mocked.get).toHaveBeenCalledWith(
      "/api/v1/search?q=INC-%5Cd%2B&mode=regex&case_sensitive=true",
    );
    expect([...document.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["INC-42"]);
    // The choice is remembered for the next visit.
    expect(JSON.parse(window.localStorage.getItem("wikihub:search-options") ?? "{}")).toMatchObject({
      mode: "regex",
      caseSensitive: true,
    });
  });

  it("shows why a regular expression was refused", async () => {
    const { ApiError } = await vi.importActual<typeof import("@/lib/api-client")>(
      "@/lib/api-client",
    );
    window.localStorage.setItem(
      "wikihub:search-options",
      JSON.stringify({ mode: "regex", caseSensitive: false, wholeWord: false }),
    );
    mocked.get.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/v1/search/history")) return { items: [], total: 0 };
      throw new ApiError(400, "invalid_pattern", "Invalid regular expression: parentheses () not balanced");
    });
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByRole("textbox"), "(oops");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That regular expression isn't valid: parentheses () not balanced",
    );
  });

  it("keeps a search in the history when one of its results is opened", async () => {
    mocked.post.mockResolvedValue({ id: "h1" });
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "ops");
    await actor.click(await screen.findByText("Operations"));

    expect(mocked.post).toHaveBeenCalledWith(
      "/api/v1/search/history",
      expect.objectContaining({
        query: "ops",
        mode: "smart",
        results: expect.objectContaining({
          pages: expect.arrayContaining([expect.objectContaining({ id: "p1" })]),
        }),
      }),
    );
  });

  it("offers recent searches while the box is empty, and runs one again", async () => {
    mocked.get.mockImplementation(async (path: string) =>
      path.startsWith("/api/v1/search/history")
        ? {
            total: 1,
            items: [
              {
                id: "h1",
                query: "vpn setup",
                mode: "exact",
                case_sensitive: false,
                whole_word: true,
                space_key: null,
                result_count: 2,
                has_more: false,
                pinned: false,
                run_count: 1,
                searched_at: "2026-12-18T00:00:00Z",
                created_at: "2026-12-18T00:00:00Z",
              },
            ],
          }
        : RESULTS,
    );
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.click(await screen.findByRole("button", { name: /vpn setup/ }));

    expect(screen.getByRole("textbox")).toHaveValue("vpn setup");
    expect(screen.getByRole("radio", { name: /Exact/ })).toHaveAttribute("aria-checked", "true");
    await waitFor(() =>
      expect(mocked.get).toHaveBeenCalledWith(
        "/api/v1/search?q=vpn+setup&mode=exact&whole_word=true",
      ),
    );
  });

  it("opens every result on the search page", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    await actor.type(screen.getByPlaceholderText("Search WikiHub..."), "ops");
    await screen.findByText("Operations");
    await actor.click(screen.getByRole("button", { name: /All results/ }));

    expect(navigate).toHaveBeenCalledWith("/search?q=ops");
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
  });

  it("opens every result with Alt+Enter, but not for an empty box or a command", async () => {
    const actor = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText("Search WikiHub...");

    await actor.type(input, "{Alt>}{Enter}{/Alt}");
    await actor.type(input, ":help{Alt>}{Enter}{/Alt}");
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByTestId("state")).toHaveTextContent("open");

    await actor.clear(input);
    await actor.type(input, "ops{Alt>}{Enter}{/Alt}");
    expect(navigate).toHaveBeenCalledWith("/search?q=ops");
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
  });

  it("marks people where an exact search found them, and opens one by clicking", async () => {
    window.localStorage.setItem("wikihub:search-options", JSON.stringify({ mode: "exact" }));
    mocked.get.mockResolvedValue({
      query: "van",
      mode: "exact",
      spaces: [],
      pages: [],
      users: [
        {
          id: "u1",
          username: "van.anh",
          full_name: "Anh Van",
          name_ranges: [[4, 7]],
          username_ranges: [[0, 3]],
        },
        { id: "u2", username: "vancouver", full_name: "", username_ranges: [[0, 3]] },
        // An older server gives no ranges: nothing is guessed.
        { id: "u3", username: "evan", full_name: "Evan" },
      ],
    } satisfies SearchResults);
    const actor = userEvent.setup();
    try {
      render(<Harness />);
      await actor.type(screen.getByRole("textbox"), "van");

      const row = async (username: string) =>
        (await screen.findAllByRole("button")).find((button) =>
          button.textContent?.endsWith(`@${username}`),
        )!;
      await screen.findByText("People (3)");
      const marks = (element: HTMLElement) =>
        [...element.querySelectorAll("mark")].map((mark) => mark.textContent);
      expect(marks(await row("van.anh"))).toEqual(["Van", "van"]);
      expect(marks(await row("vancouver"))).toEqual(["van", "van"]);
      expect(marks(await row("evan"))).toEqual([]);

      await actor.click(await row("van.anh"));
      expect(navigate).toHaveBeenCalledWith("/users/van.anh");
      expect(screen.getByTestId("state")).toHaveTextContent("closed");
    } finally {
      window.localStorage.clear();
    }
  });

  it("names the mode only of recent searches that had one, and leads to all of them", async () => {
    const past = (id: string, query: string, mode: "smart" | "regex") => ({
      id,
      query,
      mode,
      case_sensitive: mode === "regex",
      whole_word: false,
      space_key: null,
      result_count: 2,
      has_more: false,
      pinned: false,
      run_count: 1,
      searched_at: "2026-12-18T00:00:00Z",
      created_at: "2026-12-18T00:00:00Z",
    });
    mocked.get.mockImplementation(async (path: string) =>
      path.startsWith("/api/v1/search/history")
        ? { total: 2, items: [past("h1", "INC-1", "regex"), past("h2", "wifi", "smart")] }
        : RESULTS,
    );
    const actor = userEvent.setup();
    render(<Harness />);

    expect((await screen.findByText("INC-1")).closest("button")).toHaveTextContent(
      "INC-1Regex · Aa",
    );
    expect(screen.getByText("wifi").closest("button")!.textContent).toBe("wifi");

    await actor.click(screen.getByRole("button", { name: "All history" }));
    expect(navigate).toHaveBeenCalledWith("/search");
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
  });
});

describe("SearchModal on the edges", () => {
  it("calls the site WikiHub when it has no name", () => {
    render(
      <ThemeColorProvider initialSiteName="">
        <Harness />
      </ThemeColorProvider>,
    );
    expect(screen.getByPlaceholderText("Search WikiHub...")).toBeInTheDocument();
  });

  it("ignores the answer, and the failure, of a search that was typed past", async () => {
    const waiting = new Map<string, { resolve: (value: unknown) => void; reject: (e: Error) => void }>();
    mocked.get.mockImplementation((path: string) => {
      if (!path.startsWith("/api/v1/search?")) return Promise.resolve({ items: [] }) as never;
      return new Promise((resolve, reject) => waiting.set(path, { resolve, reject })) as never;
    });
    const search = (words: string) => waiting.get(`/api/v1/search?q=${words}`);
    render(<Harness />);
    const box = screen.getByPlaceholderText("Search WikiHub...");
    for (const words of ["one", "two", "ops"]) {
      fireEvent.change(box, { target: { value: words } });
      await waitFor(() => expect(search(words)).toBeDefined());
    }

    await act(async () => search("ops")!.resolve(RESULTS));
    expect(await screen.findByText("Pages (2)")).toBeInTheDocument();
    await act(async () => {
      search("one")!.resolve({ query: "one", spaces: [], pages: [] });
      search("two")!.reject(new Error("offline"));
    });

    expect(screen.getByText("Pages (2)")).toBeInTheDocument();
    expect(screen.queryByText(/No spaces, pages or people matched/)).toBeNull();
  });

  it("offers the Vietnamese guides to a Vietnamese reader", async () => {
    const actor = userEvent.setup();
    render(
      <LocaleProvider initialLocale="vi">
        <Harness user={USER} />
      </LocaleProvider>,
    );
    await actor.type(screen.getByRole("textbox"), ":help backup and restore");

    const { sectionsVi } = await import("@/components/help/help-content.vi");
    const own = sectionsVi.find((section) => section.id === "backup-and-restore")!;
    expect(await screen.findByText(own.title, { exact: false })).toBeInTheDocument();
  });

  it("leaves the keys pressed on the mode switches to them", async () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("Search WikiHub...");
    fireEvent.change(box, { target: { value: "ops" } });
    await screen.findByText("Pages (2)");

    const mode = document.querySelector("[data-search-options] button")!;
    fireEvent.keyDown(mode, { key: "Enter" });
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
