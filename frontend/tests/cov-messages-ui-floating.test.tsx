import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FloatingChatDock } from "@/components/messages/floating-chat-dock";
import { FloatingChatWindow } from "@/components/messages/floating-chat-window";
import type { StreamEventListener } from "@/components/messages/messages-provider";
import { ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage, ChatUser, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  pathname: "/spaces/ENG",
  chatEnabled: true,
  currentUser: null as Me | null,
  conversations: [] as ChatConversation[],
  openWindowIds: [] as string[],
  minimizedIds: [] as string[],
  typingByConversation: {} as Record<
    string,
    { user_id: string; username: string; full_name: string; expiresAt: number }[]
  >,
  openConversation: vi.fn(),
  minimizeWindow: vi.fn(),
  closeWindow: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  sendTyping: vi.fn(),
  upsertConversation: vi.fn(),
  listeners: new Set<StreamEventListener>(),
  listMessages: vi.fn(),
  searchMessages: vi.fn(),
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  unsendMessage: vi.fn(),
  toggleReaction: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => m.pathname,
}));

vi.mock("sonner", () => ({
  toast: { error: m.toastError, success: vi.fn() },
}));

vi.mock("@/lib/messages/api", () => ({
  listMessages: m.listMessages,
  searchMessages: m.searchMessages,
  sendMessage: m.sendMessage,
  editMessage: m.editMessage,
  unsendMessage: m.unsendMessage,
  toggleReaction: m.toggleReaction,
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/components/messages/messages-provider")
    >();
  return {
    ...actual,
    useMessages: () => ({
      chatEnabled: m.chatEnabled,
      currentUser: m.currentUser,
      conversations: m.conversations,
      openWindowIds: m.openWindowIds,
      minimizedIds: m.minimizedIds,
      typingByConversation: m.typingByConversation,
      openConversation: m.openConversation,
      minimizeWindow: m.minimizeWindow,
      closeWindow: m.closeWindow,
      markConversationRead: m.markConversationRead,
      sendTyping: m.sendTyping,
      upsertConversation: m.upsertConversation,
      subscribeEvents: (fn: StreamEventListener) => {
        m.listeners.add(fn);
        return () => {
          m.listeners.delete(fn);
        };
      },
    }),
  };
});

const ME_USER: Me = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  avatar_url: null,
} as Me;

const ALICE: ChatUser = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const BOB: ChatUser = {
  id: "u-bob",
  username: "bob",
  full_name: "Bob Tran",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const DIRECT_CONV: ChatConversation = {
  id: "c-dm",
  kind: "direct",
  title: null,
  avatar_url: null,
  avatar_updated_at: null,
  is_muted: false,
  muted_until: null,
  unread_count: 2,
  last_message_at: "2026-12-10T04:10:00Z",
  created_at: "2026-12-10T03:00:00Z",
  last_message: null,
  participants: [
    {
      user: ALICE,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
    {
      user: BOB,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
  ],
};

const GROUP_CONV: ChatConversation = {
  ...DIRECT_CONV,
  id: "c-group",
  kind: "group",
  title: "Alpha Squad",
  unread_count: 150,
};

const MSG_BOB: ChatMessage = {
  id: "m1",
  conversation_id: "c-dm",
  sender_id: "u-bob",
  sender: BOB,
  kind: "text",
  body: "Hello Alice",
  system_event: null,
  reply_to_id: null,
  reply_to: {
    id: "m0",
    sender_id: "u-me",
    sender_name: "Alice Nguyen",
    body: "Older quoted text",
    is_deleted: false,
    attachment_count: 0,
  },
  shared_page: null,
  attachments: [],
  reactions: [],
  created_at: "2026-12-10T04:10:00Z",
  edited_at: null,
  deleted_at: null,
};

const MSG_MINE: ChatMessage = {
  id: "m2",
  conversation_id: "c-dm",
  sender_id: "u-me",
  sender: ALICE,
  kind: "text",
  body: "Hi Bob!",
  system_event: null,
  reply_to_id: null,
  reply_to: null,
  shared_page: null,
  attachments: [],
  reactions: [],
  created_at: "2026-12-10T04:11:00Z",
  edited_at: null,
  deleted_at: null,
};

function emitStream(event: Parameters<StreamEventListener>[0]) {
  act(() => {
    for (const fn of m.listeners) fn(event);
  });
}

describe("FloatingChatWindow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.listeners.clear();
    m.currentUser = ME_USER;
    m.chatEnabled = true;
    m.typingByConversation = {};
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    m.listMessages.mockResolvedValue({
      items: [MSG_BOB, MSG_MINE],
      has_more_before: true,
    });
    m.searchMessages.mockResolvedValue([]);
    m.sendMessage.mockResolvedValue({
      ...MSG_MINE,
      id: "m3",
      body: "Sent from mini",
    });
    m.editMessage.mockResolvedValue({
      ...MSG_MINE,
      body: "Edited Hi Bob!",
      edited_at: "2026-12-10T04:12:00Z",
    });
    m.unsendMessage.mockResolvedValue({
      ...MSG_MINE,
      body: "",
      deleted_at: "2026-12-10T04:13:00Z",
    });
    m.toggleReaction.mockResolvedValue([
      {
        emoji: "👍",
        count: 1,
        reacted_by_me: true,
        users: [{ user_id: "u-me", username: "alice", full_name: "Alice Nguyen" }],
      },
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("loads messages, marks unread read, handles SSE events, loadOlder, and search/jump", async () => {
    const user = userEvent.setup();
    const onMinimize = vi.fn();
    const onClose = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={DIRECT_CONV}
          currentUserId="u-me"
          onMinimize={onMinimize}
          onClose={onClose}
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Hello Alice")).toBeInTheDocument();
    expect(screen.getByText("Active now")).toBeInTheDocument();
    expect(m.markConversationRead).toHaveBeenCalledWith("c-dm", "m2");

    // SSE ignores non-conv events and other conversations
    emitStream({ type: "connected" });
    emitStream({
      type: "message.new",
      conversation_id: "c-other",
      message: { ...MSG_BOB, id: "m-other", conversation_id: "c-other", body: "Other conv" },
    });
    expect(screen.queryByText("Other conv")).not.toBeInTheDocument();

    // SSE message.new adds new message, skips duplicate, marks read when from other & visible
    const incoming: ChatMessage = {
      ...MSG_BOB,
      id: "m-sse",
      body: "SSE ping",
    };
    emitStream({ type: "message.new", conversation_id: "c-dm", message: incoming });
    emitStream({ type: "message.new", conversation_id: "c-dm", message: incoming });
    expect(screen.getByText("SSE ping")).toBeInTheDocument();
    expect(m.markConversationRead).toHaveBeenCalledWith("c-dm", "m-sse");

    // SSE message.updated & reaction.updated & message.deleted
    emitStream({
      type: "message.updated",
      conversation_id: "c-dm",
      message: { ...incoming, body: "SSE edited" },
    });
    expect(screen.getByText("SSE edited")).toBeInTheDocument();

    emitStream({
      type: "reaction.updated",
      conversation_id: "c-dm",
      message_id: "m-sse",
      reactions: [
        { emoji: "❤️", count: 1, reacted_by_me: false, users: [] },
      ],
    });
    expect(screen.getByText("❤️")).toBeInTheDocument();

    emitStream({
      type: "message.deleted",
      conversation_id: "c-dm",
      message: { ...incoming, body: "", deleted_at: "2026-12-10T04:15:00Z" },
    });
    expect(screen.getByText("Message unsent")).toBeInTheDocument();

    // SSE resync reloads messages
    m.listMessages.mockResolvedValueOnce({
      items: [MSG_BOB, MSG_MINE],
      has_more_before: true,
    });
    emitStream({ type: "resync" });
    await waitFor(() => expect(m.listMessages).toHaveBeenCalledTimes(2));

    // Load older messages
    m.listMessages.mockResolvedValueOnce({
      items: [
        { ...MSG_BOB, id: "m0", body: "Older msg" },
        MSG_BOB, // duplicate ignored
      ],
      has_more_before: false,
    });
    await user.click(screen.getByRole("button", { name: "Load older messages" }));
    expect(await screen.findByText("Older msg")).toBeInTheDocument();

    // Header minimize and close
    await user.click(screen.getByRole("button", { name: "Minimize" }));
    expect(onMinimize).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("handles search, jumping to existing & remote messages, highlight timer & unmount cleanup", async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={GROUP_CONV}
          currentUserId="u-me"
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Hello Alice")).toBeInTheDocument();
    expect(screen.getByText("2 members")).toBeInTheDocument();

    // Open search and handle search error first
    await user.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    m.searchMessages.mockRejectedValueOnce(new Error("search err"));
    await user.type(
      screen.getByPlaceholderText("Search messages in this conversation..."),
      "hello",
    );
    await waitFor(() =>
      expect(m.searchMessages).toHaveBeenCalledWith("hello", "c-group", 12),
    );

    // Search returns hit for remote message m-far (not in current messages)
    m.searchMessages.mockResolvedValueOnce([
      {
        conversation_title: "Alpha Squad",
        message: { ...MSG_BOB, id: "m-far", body: "Far message" },
      },
    ]);
    await user.clear(
      screen.getByPlaceholderText("Search messages in this conversation..."),
    );
    await user.type(
      screen.getByPlaceholderText("Search messages in this conversation..."),
      "far",
    );
    expect(await screen.findByText("Far message")).toBeInTheDocument();

    // Jump to remote message fails gracefully
    m.listMessages.mockRejectedValueOnce(new Error("missing"));
    await user.click(screen.getByText("Far message"));
    await waitFor(() =>
      expect(m.listMessages).toHaveBeenCalledWith("c-group", {
        around: "m-far",
        limit: 40,
      }),
    );

    // Reopen search, return hit for m-far, jump successfully
    await user.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    m.listMessages.mockResolvedValueOnce({
      items: [
        { ...MSG_BOB, id: "m0", reply_to_id: null, reply_to: null, body: "Older quoted text" },
        { ...MSG_BOB, id: "m-far", body: "Far message loaded" },
      ],
      has_more_before: false,
    });
    await user.click(screen.getByText("Far message"));
    expect(await screen.findByText("Far message loaded")).toBeInTheDocument();

    // Jump to existing message ("m0") already in timeline twice (resets timer), expire 2000ms timer, and unmount with active timer
    vi.useFakeTimers();
    const replyQuoteBtn = screen.getByRole("button", {
      name: /Replied to Alice Nguyen/,
    });
    fireEvent.click(replyQuoteBtn);
    fireEvent.click(replyQuoteBtn);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    fireEvent.click(replyQuoteBtn);
    unmount();
  });

  it("handles send, reply, edit, unsend, reactions, typing, and non-throwing API errors", async () => {
    const user = userEvent.setup();
    m.listMessages.mockRejectedValueOnce(new Error("initial fail"));

    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={DIRECT_CONV}
          currentUserId="u-me"
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );

    // Wait for initial load catch to finish
    await waitFor(() => expect(m.listMessages).toHaveBeenCalled());

    // Emit resync to populate messages
    m.listMessages.mockResolvedValueOnce({
      items: [MSG_BOB, MSG_MINE],
      has_more_before: false,
    });
    emitStream({ type: "resync" });
    expect(await screen.findByText("Hi Bob!")).toBeInTheDocument();

    // Reply then cancel reply
    await user.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    expect(screen.getByText("Replying to Bob Tran")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Replying to Bob Tran")).not.toBeInTheDocument();

    // Send success + duplicate id protection
    const input = screen.getByLabelText("Aa");
    await user.type(input, "Sent from mini");
    expect(m.sendTyping).toHaveBeenCalledWith("c-dm", true);

    m.sendMessage.mockResolvedValueOnce({
      ...MSG_MINE,
      id: "m3",
      body: "Sent from mini",
    });
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Sent from mini")).toBeInTheDocument();
    expect(m.upsertConversation).toHaveBeenCalled();

    // If sendMessage returns an already-present message id (via SSE race)
    m.sendMessage.mockResolvedValueOnce({
      ...MSG_MINE,
      id: "m3",
      body: "Sent from mini",
    });
    await user.type(input, "Dup check");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(m.sendMessage).toHaveBeenCalledTimes(2));

    // Edit success
    const mineNode = document.querySelector(
      '[data-message-id="m2"]',
    ) as HTMLElement;
    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const editBox = screen.getByLabelText("Aa");
    await user.clear(editBox);
    await user.type(editBox, "Edited Hi Bob!");
    m.editMessage.mockResolvedValueOnce({
      ...MSG_MINE,
      body: "Edited Hi Bob!",
      edited_at: "2026-12-10T04:12:00Z",
    });
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Edited Hi Bob!")).toBeInTheDocument();

    // Reaction error + success
    await user.click(within(mineNode).getByRole("button", { name: "React" }));
    m.toggleReaction.mockRejectedValueOnce(
      new ApiError(500, "err", "React failed"),
    );
    await user.click(screen.getByRole("button", { name: "👍" }));
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("React failed"),
    );

    await user.click(within(mineNode).getByRole("button", { name: "React" }));
    await user.click(screen.getByRole("button", { name: "👍" }));
    await waitFor(() => expect(screen.getByText("👍")).toBeInTheDocument());

    // Unsend error + success
    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Unsend" }));
    m.unsendMessage.mockRejectedValueOnce(
      new ApiError(500, "err", "Unsend failed"),
    );
    await user.click(screen.getAllByRole("button", { name: "Unsend" }).at(-1)!);
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Unsend failed"),
    );

    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Unsend" }));
    await user.click(screen.getAllByRole("button", { name: "Unsend" }).at(-1)!);
    expect(await screen.findByText("Message unsent")).toBeInTheDocument();
  });

  it("defers marking read when unfocused until pointerDown and applies welcome-effect header theme", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const themedConv: ChatConversation = {
      ...DIRECT_CONV,
      unread_count: 1,
      participants: DIRECT_CONV.participants.map((p) =>
        p.user.id === "u-bob"
          ? { ...p, user: { ...p.user, welcome_effect: "sakura" } }
          : p,
      ),
    };

    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={themedConv}
          currentUserId="u-me"
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Hello Alice")).toBeInTheDocument();
    expect(m.markConversationRead).not.toHaveBeenCalled();

    const section = screen.getByLabelText("Bob Tran");
    expect(section.querySelector("header")).toHaveAttribute(
      "data-welcome-theme",
      "sakura",
    );
    fireEvent.pointerDown(section);
    expect(m.markConversationRead).toHaveBeenCalledWith("c-dm", "m2");
  });

  it("has nothing to mark when a read chat is clicked", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={{ ...DIRECT_CONV, unread_count: 0 }}
          currentUserId="u-me"
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );
    expect(await screen.findByText("Hello Alice")).toBeInTheDocument();
    m.markConversationRead.mockClear();

    fireEvent.pointerDown(screen.getByLabelText("Bob Tran"));
    expect(m.markConversationRead).not.toHaveBeenCalled();
  });
});

describe("FloatingChatDock (unmocked FloatingChatWindow)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.pathname = "/spaces/ENG";
    m.chatEnabled = true;
    m.currentUser = ME_USER;
    m.listMessages.mockResolvedValue({ items: [], has_more_before: false });
    m.conversations = [
      DIRECT_CONV,
      GROUP_CONV,
      { ...GROUP_CONV, id: "c3", title: "Beta", unread_count: 0 },
      { ...GROUP_CONV, id: "c4", title: "Gamma", unread_count: 5 },
    ];
  });

  it("renders nothing when disabled or empty, and handles <1024, >=1440, 99+ badge, and no-bubbles state", async () => {
    m.chatEnabled = false;
    m.openWindowIds = ["c-dm"];
    m.minimizedIds = [];
    const { container, rerender } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();

    // Re-enable with no open or minimized windows
    m.chatEnabled = true;
    m.openWindowIds = [];
    m.minimizedIds = [];
    rerender(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();

    // Open 1 window with NO minimized bubbles at <1024px (covers maxWindowsForWidth <1024 & bubbleConvs.length === 0)
    act(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: 800,
      });
      window.dispatchEvent(new Event("resize"));
    });
    m.openWindowIds = ["c-dm"];
    m.minimizedIds = [];
    rerender(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    expect(await screen.findByLabelText("Bob Tran")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Alpha Squad" })).not.toBeInTheDocument();

    // Resize to >= 1440 (maxOpen = 3) with 4 open windows -> 3 open, 1 overflow bubble + 99+ badge
    m.openWindowIds = ["c-group", "c-dm", "c3", "c4"];
    m.minimizedIds = [];
    rerender(
      <LocaleProvider initialLocale="en">
        <FloatingChatDock />
      </LocaleProvider>,
    );
    act(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: 1500,
      });
      window.dispatchEvent(new Event("resize"));
    });
    const bubbleBtn = screen.getByRole("button", { name: "Alpha Squad" });
    expect(bubbleBtn).toHaveTextContent("99+");
    expect(await screen.findByLabelText("Gamma")).toBeInTheDocument();

    // Click close X on minimized bubble
    const user = userEvent.setup();
    const bubbleWrapper = bubbleBtn.closest(".group") as HTMLElement;
    const bubbleCloseBtn = bubbleWrapper.querySelector(
      'button[aria-label="Close"]',
    ) as HTMLElement;
    await user.click(bubbleCloseBtn);
    expect(m.closeWindow).toHaveBeenCalledWith("c-group");
  });
});
