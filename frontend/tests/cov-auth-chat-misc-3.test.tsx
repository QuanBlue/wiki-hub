import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatQueue } from "@/components/chat/chat-queue";
import {
  ChatThreadList,
  ChatThreadRail,
} from "@/components/chat/chat-thread-list";
import { ChatWidget } from "@/components/chat/chat-widget";
import { useChat } from "@/components/chat/use-chat";
import type { AnswerResult } from "@/lib/ai-answer";
import { openChat, type ChatEntry } from "@/lib/ai-chat";
import {
  chatThreadKey,
  listThreads,
  saveThread,
  setActiveThread,
  type ThreadMeta,
} from "@/lib/ai-chat-store";
import { resetAiStatus } from "@/lib/ai-summary";
import { api } from "@/lib/api-client";
import { downloadMarkdown } from "@/lib/chat-export";

const streamChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai-chat", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai-chat")>()),
  streamChat,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/lib/chat-export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat-export")>()),
  downloadMarkdown: vi.fn(),
}));

const okAnswer = (text: string): AnswerResult => ({
  found: true,
  answer: text,
  reason: "",
  sources: [],
  related: [],
  cached: false,
});

function viewport(roomy: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: roomy && query.includes("min-width"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  resetAiStatus();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.mocked(api.get).mockResolvedValue({ enabled: true });
  vi.mocked(api.post).mockResolvedValue({ title: "AI Title" });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ChatQueue attachment badge", () => {
  it("renders file attachment indicator with concatenated filenames when queued items have files", () => {
    render(
      <ChatQueue
        queue={[
          {
            id: "q-files",
            content: "Summarize attached docs",
            files: [
              { id: "f1", filename: "notes.txt" },
              { id: "f2", filename: "plan.md" },
            ],
          },
        ]}
        held={false}
        onRemove={vi.fn()}
        onResume={vi.fn()}
      />,
    );

    expect(screen.getByText("Summarize attached docs")).toBeInTheDocument();
    expect(document.querySelector('[title="notes.txt, plan.md"]')).not.toBeNull();
  });
});

describe("useChat storage sync & non-pending cancelPlan", () => {
  it("reloads cached non-streaming threads on matching StorageEvent and ignores cancelPlan for non-pending plans", async () => {
    saveThread("u1", "t1", {
      entries: [
        { id: "q1", role: "user", content: "first" },
        { id: "a1", role: "assistant", content: "old reply", status: "done", found: true },
      ],
      slots: {},
    });
    saveThread("u1", "t2", {
      entries: [
        { id: "q2", role: "user", content: "second" },
        {
          id: "a2",
          role: "assistant",
          content: "done plan",
          status: "done",
          found: true,
          plan: { status: "done", steps: [], skipped: [], results: [] },
        },
      ],
      slots: {},
    });

    const { result, rerender } = renderHook(
      ({ threadId }: { threadId: string }) => useChat("u1", "normal", null, threadId),
      { initialProps: { threadId: "t1" } },
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.entries[1]?.content).toBe("old reply");

    // Switch to t2 so both t1 and t2 stay in threadsRef cache, with t2 active
    rerender({ threadId: "t2" });
    await waitFor(() => expect(result.current.entries[1]?.id).toBe("a2"));

    // Non-pending cancelPlan keeps plan unchanged
    act(() => result.current.cancelPlan("a2"));
    expect(result.current.entries[1]).toMatchObject({ plan: { status: "done" } });

    // Start streaming on t2 while sending storage events so both streaming skip and active reload run
    streamChat.mockImplementation(
      (_msgs, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );

    // Update t1 in storage directly (without local custom event) while t1 is NOT streaming and NOT active
    saveThread("u1", "t1", {
      entries: [
        { id: "q1", role: "user", content: "first" },
        { id: "a1", role: "assistant", content: "updated t1", status: "done", found: true },
      ],
      slots: {},
    });
    // Also switch back to t1 before firing storage event on t1 so tid === activeRef.current executes
    rerender({ threadId: "t1" });
    await waitFor(() => expect(result.current.entries[0]?.id).toBe("q1"));

    // Overwrite localStorage payload directly via storage event to update active t1
    const rawKey = chatThreadKey("u1", "t1");
    const rawVal = window.localStorage.getItem(rawKey)!;
    expect(rawVal).toBeTruthy();

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: rawKey }));
    });
    expect(result.current.entries[1]?.content).toBe("updated t1");

    // Trigger wildcard storage event (key: null -> "") while t2 is streaming and t1 is cached
    rerender({ threadId: "t2" });
    await act(async () => void result.current.send("hang stream"));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    act(() => result.current.stop());
  });
});

describe("ChatThreadList and ChatThreadRail edge paths", () => {
  const now = Date.now();
  const t1: ThreadMeta = {
    id: "t1",
    title: "Pinned Thread",
    titleSource: "manual",
    createdAt: now - 1000,
    updatedAt: now,
    pinned: true,
  };
  const t2: ThreadMeta = {
    id: "t2",
    title: "Regular Thread",
    titleSource: "manual",
    createdAt: now - 2000,
    updatedAt: now - 500,
  };

  it("handles localStorage failures gracefully for panel width", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("read denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("write denied");
    });

    render(
      <ChatThreadList
        userId="u1"
        threads={[t1]}
        activeId="t1"
        running={[]}
        unread={[]}
        onSelect={vi.fn()}
        onNew={vi.fn()}
        onAsk={vi.fn()}
        onRename={vi.fn()}
        onTogglePin={vi.fn()}
        onExport={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Chats" })).toHaveStyle({ width: "260px" });
  });

  it("covers ChatThreadRail unread badge and full ChatThreadList keyboard, menu, overlay Escape, search Escape/ArrowDown, and empty states", async () => {
    const actor = userEvent.setup();
    const onExpand = vi.fn();
    const onTogglePin = vi.fn();
    const onRename = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <>
        <ChatThreadRail unread onExpand={onExpand} onNew={vi.fn()} onSearch={vi.fn()} />
        <div data-chat-panel>
          <ChatThreadList
            userId="u1"
            threads={[t1, t2]}
            activeId="t1"
            running={["t1"]}
            unread={["t2"]}
            overlay
            onClose={onClose}
            onSelect={vi.fn()}
            onNew={vi.fn()}
            onAsk={vi.fn()}
            onRename={onRename}
            onTogglePin={onTogglePin}
            onExport={vi.fn()}
            onDelete={onDelete}
          />
        </div>
      </>,
    );

    // Rail unread dot + ThreadItem unread dot
    expect(screen.getAllByRole("img", { name: "New answer" })).toHaveLength(2);
    // Running thread indicator inside list
    expect(screen.getByLabelText("Answering…")).toBeInTheDocument();

    // Open menu on pinned t1 -> Unpin calls onTogglePin
    await actor.click(screen.getByRole("button", { name: "Options for Pinned Thread" }));
    await actor.click(await screen.findByRole("menuitem", { name: "Unpin" }));
    expect(onTogglePin).toHaveBeenCalledWith("t1");

    // Rename t2 via menu then blur to exercise RenameInput onBlur
    await actor.click(screen.getByRole("button", { name: "Options for Regular Thread" }));
    await actor.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const renameInput = screen.getByLabelText("Chat name");
    await actor.clear(renameInput);
    await actor.type(renameInput, "Renamed Chat");
    fireEvent.blur(renameInput);
    expect(onRename).toHaveBeenCalledWith("t2", "Renamed Chat");

    // Search box Escape clears query; ArrowDown focuses first thread item
    const searchInput = screen.getByRole("searchbox", { name: "Search chats" });
    await actor.type(searchInput, "Pinned");
    expect(searchInput).toHaveValue("Pinned");
    await actor.keyboard("{Escape}");
    expect(searchInput).toHaveValue("");
    await actor.keyboard("{ArrowDown}");
    const itemButtons = Array.from(
      document.querySelectorAll<HTMLElement>("[data-thread-item]"),
    );
    expect(itemButtons[0]).toHaveFocus();

    // ArrowDown and ArrowUp on list container walk items, plus ArrowDown when active element isn't an item
    fireEvent.keyDown(itemButtons[0]!, { key: "ArrowDown" });
    expect(itemButtons[1]).toHaveFocus();
    fireEvent.keyDown(itemButtons[1]!, { key: "ArrowUp" });
    expect(itemButtons[0]).toHaveFocus();
    const listScroller = itemButtons[0]!.closest(".overflow-y-auto")!;
    searchInput.focus();
    fireEvent.keyDown(listScroller, { key: "ArrowDown" });
    expect(itemButtons[0]).toHaveFocus();

    // Ctrl+K while focus is inside [data-chat-panel] moves focus to search input
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(searchInput).toHaveFocus();

    // Delete key on item opens ConfirmDialog; Cancel via Escape closes without deleting; Delete confirms
    itemButtons[1]!.focus();
    fireEvent.keyDown(itemButtons[1]!, { key: "Delete" });
    const dlg = await screen.findByRole("alertdialog", { name: "Delete this chat?" });
    await actor.click(within(dlg).getByRole("button", { name: "Cancel" }));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.keyDown(itemButtons[1]!, { key: "Delete" });
    const dlg2 = await screen.findByRole("alertdialog", { name: "Delete this chat?" });
    await actor.click(within(dlg2).getByRole("button", { name: "Delete chat" }));
    expect(onDelete).toHaveBeenCalledWith("t2");

    // Overlay Escape calls onClose
    const navs = screen.getAllByRole("navigation", { name: "Chats" });
    fireEvent.keyDown(navs[1]!, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Empty threads renders empty state and ArrowDown on empty list is a no-op
    rerender(
      <div data-chat-panel>
        <ChatThreadList
          userId="u1"
          threads={[]}
          activeId=""
          running={[]}
          unread={[]}
          onSelect={vi.fn()}
          onNew={vi.fn()}
          onAsk={vi.fn()}
          onRename={vi.fn()}
          onTogglePin={vi.fn()}
          onExport={vi.fn()}
          onDelete={vi.fn()}
        />
      </div>,
    );
    expect(screen.getByText("Your chats will appear here.")).toBeInTheDocument();
    const emptyScroller = screen.getByText("Your chats will appear here.").closest(".overflow-y-auto")!;
    fireEvent.keyDown(emptyScroller, { key: "ArrowDown" });
  });
});

describe("ChatWidget remaining uncovered UI paths", () => {
  it("handles CompactNote toggle, active onExport, showThreads localStorage catch, focusEntry search jump, and onAsk", async () => {
    viewport(true);
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    const entriesA: ChatEntry[] = [
      { id: "q-a", role: "user", content: "alpha question" },
      { id: "a-a", role: "assistant", content: "alpha answer", status: "done", found: true },
    ];
    saveThread("u1", "a", {
      entries: entriesA,
      slots: {},
      compact: { upTo: "a-a", summary: "Earlier summary text.", count: 4 },
    });
    saveThread("u1", "b", {
      entries: [
        { id: "q-b", role: "user", content: "billing chat" },
        {
          id: "a-target",
          role: "assistant",
          content: "Special invoice details in b",
          status: "done",
          found: true,
        },
      ],
      slots: {},
    });
    // Ensure thread "a" opens first
    setActiveThread("u1", "a");
    streamChat.mockResolvedValue(okAnswer("Asked directly"));

    render(<ChatWidget userId="u1" />);
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await act(async () => openChat());
    await screen.findByPlaceholderText("Ask a question…");

    const actor = userEvent.setup();

    // 1. CompactNote expand and collapse
    const compactBtn = await screen.findByRole("button", {
      name: /Earlier messages summarized for context \(4\)/i,
    });
    expect(compactBtn).toHaveAttribute("aria-expanded", "false");
    await actor.click(compactBtn);
    expect(compactBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Earlier summary text.")).toBeInTheDocument();
    await actor.click(compactBtn);
    expect(screen.queryByText("Earlier summary text.")).toBeNull();

    // 2. Export the currently active non-busy thread
    const listNav = screen.getByRole("navigation", { name: "Chats" });
    await actor.click(
      within(listNav).getByRole("button", { name: "Options for alpha question" }),
    );
    await actor.click(await screen.findByRole("menuitem", { name: "Export to a file" }));
    expect(downloadMarkdown).toHaveBeenCalledTimes(1);

    // 3. Toggling Hide chats catches localStorage.setItem errors
    const setItemSpy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("storage full");
      });
    await actor.click(within(listNav).getByRole("button", { name: "Hide chats" }));
    const expandBtn = await screen.findByRole("button", { name: "Show chats" });
    setItemSpy.mockRestore();

    // Re-expand list and search for snippet in inactive thread "b" -> click jumps & marks focusEntry
    await actor.click(expandBtn);
    const searchBox = screen.getByRole("searchbox", { name: "Search chats" });
    await actor.type(searchBox, "invoice");
    const snippetEl = await screen.findByText(/details in b/i);
    await actor.click(snippetEl.closest("[data-thread-item]")!);

    await waitFor(() => {
      const targetEl = document.querySelector('[data-entry="a-target"]');
      expect(targetEl).toHaveAttribute("data-found", "true");
    });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });

    // 4. Searching with no hits and clicking "Ask the assistant" calls onAsk -> new thread & send
    const countBefore = listThreads("u1").length;
    await actor.clear(searchBox);
    await actor.type(searchBox, "unmatched query phrase");
    const askBtn = await screen.findByRole("button", { name: "Ask the assistant" });
    await actor.click(askBtn);

    await waitFor(() => expect(streamChat).toHaveBeenCalled());
    expect(listThreads("u1").length).toBe(countBefore + 1);
    expect(await screen.findByText("Asked directly")).toBeInTheDocument();
  });
});
