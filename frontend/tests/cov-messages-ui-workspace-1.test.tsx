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

import type { StreamEventListener } from "@/components/messages/messages-provider";
import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage, ChatUser, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  chatEnabled: true,
  currentUser: null as Me | null,
  soundEnabled: true,
  conversations: [] as ChatConversation[],
  conversationsLoaded: true,
  routerReplace: vi.fn(),
  routerPush: vi.fn(),
  setActiveWorkspaceConversationId: vi.fn(),
  setSoundEnabled: vi.fn(),
  openDirectChat: vi.fn(),
  openConversation: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  toggleMute: vi.fn(),
  sendTyping: vi.fn(),
  upsertConversation: vi.fn(),
  removeConversation: vi.fn(),
  listeners: new Set<StreamEventListener>(),
  listMessages: vi.fn(),
  listConversationMedia: vi.fn(),
  searchMessages: vi.fn(),
  searchChatUsers: vi.fn(),
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  unsendMessage: vi.fn(),
  toggleReaction: vi.fn(),
  renameGroup: vi.fn(),
  uploadGroupAvatar: vi.fn(),
  removeOrLeaveGroupMember: vi.fn(),
  getConversation: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: m.routerReplace, push: m.routerPush }),
  usePathname: () => "/messages",
}));

vi.mock("sonner", () => ({
  toast: { success: m.toastSuccess, error: m.toastError, info: vi.fn() },
}));

vi.mock("@/lib/messages/api", () => ({
  listMessages: m.listMessages,
  listConversationMedia: m.listConversationMedia,
  searchMessages: m.searchMessages,
  searchChatUsers: m.searchChatUsers,
  sendMessage: m.sendMessage,
  editMessage: m.editMessage,
  unsendMessage: m.unsendMessage,
  toggleReaction: m.toggleReaction,
  renameGroup: m.renameGroup,
  uploadGroupAvatar: m.uploadGroupAvatar,
  removeOrLeaveGroupMember: m.removeOrLeaveGroupMember,
  getConversation: m.getConversation,
  createGroupConversation: vi.fn(),
  addGroupMembers: vi.fn(),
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
      summary: {
        chat_enabled: m.chatEnabled,
        unread_conversations: 0,
        unread_messages: 0,
      },
      conversations: m.conversations,
      conversationsLoaded: m.conversationsLoaded,
      typingByConversation: {},
      presenceByUser: {},
      openWindowIds: [],
      minimizedIds: [],
      soundEnabled: m.soundEnabled,
      desktopNotifyEnabled: true,
      desktopNotifyPermission: "granted" as const,
      activeWorkspaceConversationId: null,
      setActiveWorkspaceConversationId: m.setActiveWorkspaceConversationId,
      setSoundEnabled: m.setSoundEnabled,
      toggleDesktopNotify: vi.fn().mockResolvedValue("granted"),
      requestDesktopNotify: vi.fn().mockResolvedValue("granted"),
      openDirectChat: m.openDirectChat,
      openConversation: m.openConversation,
      minimizeWindow: vi.fn(),
      closeWindow: vi.fn(),
      markConversationRead: m.markConversationRead,
      toggleMute: m.toggleMute,
      sendTyping: m.sendTyping,
      refreshConversations: vi.fn().mockResolvedValue(undefined),
      refreshSummary: vi.fn().mockResolvedValue(undefined),
      upsertConversation: m.upsertConversation,
      removeConversation: m.removeConversation,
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

const CHARLIE: ChatUser = {
  id: "u-charlie",
  username: "charlie_u",
  full_name: "",
  avatar_url: null,
  is_online: false,
  last_active_at: null,
};

const GROUP_CONV: ChatConversation = {
  id: "c-group",
  kind: "group",
  title: "Core Engineering",
  avatar_url: null,
  avatar_updated_at: null,
  is_muted: false,
  muted_until: null,
  unread_count: 0,
  last_message_at: "2026-12-10T04:10:00Z",
  created_at: "2026-12-10T03:00:00Z",
  last_message: null,
  participants: [
    {
      user: ALICE,
      role: "owner",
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
    {
      user: CHARLIE,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
  ],
};

const DM_CONV: ChatConversation = {
  id: "c-dm",
  kind: "direct",
  title: null,
  avatar_url: null,
  avatar_updated_at: null,
  is_muted: true,
  muted_until: "9999-12-31T23:59:59Z",
  unread_count: 150,
  last_message_at: null,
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

const MSG_BOB: ChatMessage = {
  id: "m1",
  conversation_id: "c-group",
  sender_id: "u-bob",
  sender: BOB,
  kind: "text",
  body: "Sprint deploy today",
  system_event: null,
  reply_to_id: null,
  reply_to: null,
  shared_page: null,
  attachments: [],
  reactions: [],
  created_at: "2026-12-10T04:10:00Z",
  edited_at: null,
  deleted_at: null,
};

function emitStream(event: Parameters<StreamEventListener>[0]) {
  act(() => {
    for (const fn of m.listeners) fn(event);
  });
}

describe("MessagesWorkspace - state, search, SSE, and deep-links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.listeners.clear();
    m.chatEnabled = true;
    m.currentUser = ME_USER;
    m.soundEnabled = true;
    m.conversations = [GROUP_CONV, DM_CONV];
    m.conversationsLoaded = true;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    m.listMessages.mockResolvedValue({
      items: [MSG_BOB],
      has_more_before: false,
    });
    m.listConversationMedia.mockResolvedValue([]);
    m.searchMessages.mockResolvedValue([]);
    m.searchChatUsers.mockResolvedValue([]);
    m.getConversation.mockResolvedValue(DM_CONV);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns null when currentUser is missing and renders empty list / select conversation states", async () => {
    m.currentUser = null;
    const { container, rerender } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();

    // Re-render with user but empty conversations & muted sound
    m.currentUser = ME_USER;
    m.soundEnabled = false;
    m.conversations = [];
    rerender(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace />
      </LocaleProvider>,
    );
    expect(screen.getByText("No conversations yet")).toBeInTheDocument();
    expect(screen.getByText("Your conversations")).toBeInTheDocument();
    const user = userEvent.setup();
    const leftCard = document.querySelector('[data-workspace-card="list"]') as HTMLElement;
    await user.click(within(leftCard).getByRole("button", { name: "More actions" }));
    expect(
      await screen.findByRole("menuitem", { name: "Message sound off" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("menuitem", { name: "Message sound off" }),
    );
    expect(m.setSoundEnabled).toHaveBeenCalledWith(true);

    // Click New message buttons in empty list and empty center pane
    const newMsgButtons = screen.getAllByRole("button", { name: "New message" });
    await user.click(newMsgButtons[1]!);
    expect(
      await screen.findByRole("dialog", { name: "New conversation" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));

    await user.click(newMsgButtons[2]!);
    expect(
      await screen.findByRole("dialog", { name: "New conversation" }),
    ).toBeInTheDocument();
  });

  it("resolves ?u= deep-link edge cases (fallback first user, no users, search failure)", async () => {
    m.searchChatUsers.mockResolvedValueOnce([CHARLIE]);
    m.openDirectChat.mockResolvedValueOnce(null);
    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialUsername="unknown_name" />
      </LocaleProvider>,
    );
    await waitFor(() =>
      expect(m.openDirectChat).toHaveBeenCalledWith("u-charlie"),
    );
    unmount();

    m.searchChatUsers.mockResolvedValueOnce([]);
    const u2 = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialUsername="nobody" />
      </LocaleProvider>,
    );
    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("nobody", 10),
    );
    expect(m.openDirectChat).toHaveBeenCalledTimes(1);
    u2.unmount();

    m.searchChatUsers.mockRejectedValueOnce(new Error("search failed"));
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialUsername="err" />
      </LocaleProvider>,
    );
    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("err", 10),
    );
  });

  it("fetches missing initialConversationId via getConversation and handles API errors", async () => {
    m.conversations = [GROUP_CONV];
    m.getConversation.mockResolvedValueOnce({
      ...DM_CONV,
      id: "c-remote",
    });
    m.listMessages.mockRejectedValueOnce(new Error("msgs fail"));
    m.listConversationMedia.mockRejectedValueOnce(new Error("media fail"));

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-remote" />
      </LocaleProvider>,
    );

    await waitFor(() =>
      expect(m.getConversation).toHaveBeenCalledWith("c-remote"),
    );
    await waitFor(() =>
      expect(m.upsertConversation).toHaveBeenCalledWith(
        expect.objectContaining({ id: "c-remote" }),
      ),
    );
    expect(
      (await screen.findAllByRole("heading", { name: "Bob Tran" })).length,
    ).toBeGreaterThanOrEqual(1);
    unmount();

    // getConversation failure does not crash
    m.getConversation.mockRejectedValueOnce(new Error("404"));
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-404" />
      </LocaleProvider>,
    );
    await waitFor(() =>
      expect(m.getConversation).toHaveBeenCalledWith("c-404"),
    );
  });

  it("filters conversations, searches globally (hits + people + errors), and switches conversations", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace />
      </LocaleProvider>,
    );

    // Auto-selects first conversation (c-group)
    expect(await screen.findByText("Sprint deploy today")).toBeInTheDocument();
    expect(screen.getByLabelText("150")).toBeInTheDocument();
    expect(screen.getByLabelText("Muted")).toBeInTheDocument();

    // Filter tabs: Unread & Groups
    await user.click(screen.getByRole("button", { name: "Unread" }));
    expect(
      screen.queryByRole("button", { name: /Core Engineering/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Bob Tran/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Groups" }));
    expect(
      screen.getByRole("button", { name: /Core Engineering/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Bob Tran/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "All" }));

    // Search matching participant username & full_name inside group
    const searchInput = screen.getByPlaceholderText(
      "Search conversations, messages, people...",
    );
    await user.type(searchInput, "charlie_u");
    expect(
      screen.getByRole("button", { name: /Core Engineering/ }),
    ).toBeInTheDocument();

    await user.clear(searchInput);
    m.searchMessages.mockResolvedValueOnce([
      {
        conversation_title: "Bob Tran",
        message: { ...MSG_BOB, id: "m-dm-hit", conversation_id: "c-dm", body: "Ping in DM" },
      },
    ]);
    m.searchChatUsers.mockResolvedValueOnce([BOB, CHARLIE]);
    await user.type(searchInput, "Ping");

    expect(await screen.findByText("Ping in DM")).toBeInTheDocument();
    expect(screen.getByText("People")).toBeInTheDocument();
    expect(screen.getByText("@charlie_u")).toBeInTheDocument();

    // Click message match in another conversation (c-dm) -> jumpToMessage navigates & loads around
    m.listMessages.mockResolvedValueOnce({
      items: [{ ...MSG_BOB, id: "m-dm-hit", conversation_id: "c-dm", body: "Ping in DM" }],
      has_more_before: false,
    });
    await user.click(screen.getByText("Ping in DM"));
    await waitFor(() =>
      expect(m.routerReplace).toHaveBeenCalledWith("/messages?c=c-dm"),
    );

    // Click people hit when openDirectChat returns conv vs null
    m.openDirectChat.mockResolvedValueOnce(GROUP_CONV);
    await user.click(screen.getByText("@charlie_u"));
    await waitFor(() =>
      expect(m.openDirectChat).toHaveBeenCalledWith("u-charlie"),
    );

    m.openDirectChat.mockResolvedValueOnce(null);
    await user.click(screen.getByText("@bob"));
    await waitFor(() => expect(m.openDirectChat).toHaveBeenCalledWith("u-bob"));

    // Global search API errors resolve to empty lists
    m.searchMessages.mockRejectedValueOnce(new Error("msg search err"));
    m.searchChatUsers.mockRejectedValueOnce(new Error("user search err"));
    await user.clear(searchInput);
    await user.type(searchInput, "failquery");
    await waitFor(() =>
      expect(m.searchMessages).toHaveBeenCalledWith("failquery", undefined, 10),
    );

    // Click conversation in list directly
    await user.clear(searchInput);
    await user.click(
      screen.getAllByRole("button", { name: /Core Engineering/ })[0]!,
    );
    expect(m.routerReplace).toHaveBeenCalledWith("/messages?c=c-group");
  });

  it("handles in-chat search errors, empty state, close button, pulse timer, and SSE events", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-group" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Sprint deploy today")).toBeInTheDocument();

    // SSE ignores non-conversation events and other conversations
    emitStream({ type: "connected" });
    emitStream({
      type: "message.new",
      conversation_id: "c-dm",
      message: { ...MSG_BOB, id: "m-x", conversation_id: "c-dm", body: "Wrong conv" },
    });
    expect(screen.queryByText("Wrong conv")).not.toBeInTheDocument();

    // SSE message.new with attachment triggers loadMedia & markConversationRead, ignores duplicate
    const sseMsg: ChatMessage = {
      ...MSG_BOB,
      id: "m-sse",
      body: "SSE with file",
      attachments: [
        {
          id: "att1",
          message_id: "m-sse",
          filename: "spec.pdf",
          content_type: "application/pdf",
          size_bytes: 1200,
          is_image: false,
          content_url: "/att/1",
          created_at: "2026-12-10T04:12:00Z",
        },
      ],
    };
    emitStream({ type: "message.new", conversation_id: "c-group", message: sseMsg });
    emitStream({ type: "message.new", conversation_id: "c-group", message: sseMsg });
    expect(screen.getByText("SSE with file")).toBeInTheDocument();
    expect(m.markConversationRead).toHaveBeenCalledWith("c-group", "m-sse");
    expect(m.listConversationMedia.mock.calls.length).toBeGreaterThanOrEqual(2);

    // SSE message.updated & reaction.updated & message.deleted
    emitStream({
      type: "message.updated",
      conversation_id: "c-group",
      message: { ...sseMsg, body: "SSE updated text" },
    });
    expect(screen.getByText("SSE updated text")).toBeInTheDocument();

    emitStream({
      type: "reaction.updated",
      conversation_id: "c-group",
      message_id: "m-sse",
      reactions: [{ emoji: "🔥", count: 1, reacted_by_me: true, users: [] }],
    });
    expect(screen.getByText("🔥")).toBeInTheDocument();

    emitStream({
      type: "message.deleted",
      conversation_id: "c-group",
      message: { ...sseMsg, body: "", deleted_at: "2026-12-10T04:15:00Z" },
    });
    expect(screen.getByText("Message unsent")).toBeInTheDocument();

    // SSE resync reloads messages & media
    emitStream({ type: "resync" });
    await waitFor(() => expect(m.listMessages).toHaveBeenCalledTimes(2));

    // In-chat search error & empty text
    await user.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    const inChatInput = screen.getByPlaceholderText(
      "Search messages in this conversation...",
    );
    m.searchMessages.mockRejectedValueOnce(new Error("in-chat fail"));
    await user.type(inChatInput, "missing");
    await waitFor(() =>
      expect(m.searchMessages).toHaveBeenCalledWith("missing", "c-group", 15),
    );
    expect(await screen.findByText("No matching messages found")).toBeInTheDocument();

    // Close in-chat search via X button
    const closeButtons = screen.getAllByRole("button", { name: "Close" });
    await user.click(closeButtons[0]!);
    expect(
      screen.queryByPlaceholderText("Search messages in this conversation..."),
    ).not.toBeInTheDocument();

    // Reopen, find hit already in messages ("m1"), click twice to test pulseMessage timer clear & expiry
    await user.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    m.searchMessages.mockResolvedValue([
      { conversation_title: "Core Engineering", message: MSG_BOB },
    ]);
    await user.type(
      screen.getByPlaceholderText("Search messages in this conversation..."),
      "Sprint",
    );
    const hitBtn = (await screen.findAllByRole("button", { name: /Sprint deploy today/ }))[0]!;

    vi.useFakeTimers();
    fireEvent.click(hitBtn);
    fireEvent.click(hitBtn);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    // Trigger remote jump error & unmount with active timer
    fireEvent.click(hitBtn);
    unmount();
  });

  it("handles jumpToMessage error when remote target fails to load", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-group" />
      </LocaleProvider>,
    );
    expect(await screen.findByText("Sprint deploy today")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    m.searchMessages.mockResolvedValueOnce([
      {
        conversation_title: "Core Engineering",
        message: { ...MSG_BOB, id: "m-missing", body: "Vanished msg" },
      },
    ]);
    await user.type(
      screen.getByPlaceholderText("Search messages in this conversation..."),
      "Vanished",
    );
    m.listMessages.mockRejectedValueOnce(new Error("gone"));
    await user.click(await screen.findByText("Vanished msg"));
    await waitFor(() =>
      expect(m.listMessages).toHaveBeenCalledWith("c-group", {
        around: "m-missing",
        limit: 40,
      }),
    );
  });
});
