import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatUser, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  chatEnabled: true,
  unreadConversations: 2,
  soundEnabled: true,
  conversations: [] as ChatConversation[],
  setSoundEnabled: vi.fn(),
  openConversation: vi.fn(),
  openDirectChat: vi.fn(),
  markConversationRead: vi.fn(),
  toggleMute: vi.fn(),
  refreshConversations: vi.fn().mockResolvedValue(undefined),
  searchChatUsers: vi.fn().mockResolvedValue([] as ChatUser[]),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

vi.mock("@/lib/messages/api", () => ({
  searchChatUsers: m.searchChatUsers,
}));

vi.mock("@/components/messages/new-chat-dialog", () => ({
  NewChatDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="new-chat-dialog">new-chat</div> : null,
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/messages/messages-provider")>();
  return {
    ...actual,
    useMessages: () => ({
      chatEnabled: m.chatEnabled,
      currentUser: {
        id: "u-me",
        username: "alice",
        full_name: "Alice Nguyen",
        avatar_url: null,
      } as Me,
      summary: {
        chat_enabled: m.chatEnabled,
        unread_conversations: m.unreadConversations,
        unread_messages: m.unreadConversations,
      },
      conversations: m.conversations,
      conversationsLoaded: true,
      typingByConversation: {},
      presenceByUser: {},
      openWindowIds: [],
      minimizedIds: [],
      soundEnabled: m.soundEnabled,
      activeWorkspaceConversationId: null,
      setActiveWorkspaceConversationId: vi.fn(),
      setSoundEnabled: m.setSoundEnabled,
      openDirectChat: m.openDirectChat,
      openConversation: m.openConversation,
      minimizeWindow: vi.fn(),
      closeWindow: vi.fn(),
      markConversationRead: m.markConversationRead,
      toggleMute: m.toggleMute,
      sendTyping: vi.fn(),
      refreshConversations: m.refreshConversations,
      refreshSummary: vi.fn(),
      upsertConversation: vi.fn(),
      removeConversation: vi.fn(),
      subscribeEvents: () => () => undefined,
    }),
  };
});

function makeDirect(id: string, name: string, unread: number): ChatConversation {
  return {
    id,
    kind: "direct",
    title: null,
    avatar_url: null,
    avatar_updated_at: null,
    is_muted: false,
    muted_until: null,
    unread_count: unread,
    last_message_at: "2026-12-10T04:00:00Z",
    created_at: "2026-12-10T03:00:00Z",
    last_message: null,
    participants: [
      {
        user: {
          id: "u-me",
          username: "alice",
          full_name: "Alice Nguyen",
          avatar_url: null,
          is_online: true,
          last_active_at: null,
        },
        role: "member",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
      {
        user: {
          id: `u-${id}`,
          username: name.toLowerCase(),
          full_name: name,
          avatar_url: null,
          is_online: true,
          last_active_at: null,
        },
        role: "member",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
    ],
  };
}

function makeGroup(id: string, title: string): ChatConversation {
  return {
    id,
    kind: "group",
    title,
    avatar_url: null,
    avatar_updated_at: null,
    is_muted: false,
    muted_until: null,
    unread_count: 0,
    last_message_at: "2026-12-10T04:00:00Z",
    created_at: "2026-12-10T03:00:00Z",
    last_message: null,
    participants: [
      {
        user: {
          id: "u-me",
          username: "alice",
          full_name: "Alice Nguyen",
          avatar_url: null,
          is_online: true,
          last_active_at: null,
        },
        role: "owner",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
    ],
  };
}

describe("MessengerTopBarButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.chatEnabled = true;
    m.unreadConversations = 2;
    m.soundEnabled = true;
    m.conversations = [
      makeDirect("c-bob", "Bob Tran", 2),
      makeGroup("c-team", "Platform Team"),
    ];
    m.searchChatUsers.mockResolvedValue([]);
  });

  it("hides completely when messaging is disabled", () => {
    m.chatEnabled = false;
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("caps badge display at 99+ and opens filtered popover", async () => {
    m.unreadConversations = 120;
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );

    const trigger = screen.getByRole("button", {
      name: "120 unread conversations",
    });
    expect(trigger).toHaveTextContent("99+");

    await user.click(trigger);
    expect(m.refreshConversations).toHaveBeenCalled();
    expect(screen.getByText("Bob Tran")).toBeInTheDocument();
    expect(screen.getByText("Platform Team")).toBeInTheDocument();

    // Filter to Groups only
    await user.click(screen.getByRole("button", { name: "Groups" }));
    expect(screen.queryByText("Bob Tran")).not.toBeInTheDocument();
    expect(screen.getByText("Platform Team")).toBeInTheDocument();

    // Filter to Unread only
    await user.click(screen.getByRole("button", { name: "Unread" }));
    expect(screen.getByText("Bob Tran")).toBeInTheDocument();
    expect(screen.queryByText("Platform Team")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "All" }));
    await user.click(screen.getByRole("button", { name: /Bob Tran/ }));
    expect(m.openConversation).toHaveBeenCalledWith("c-bob");
  });

  it("searches people, toggles sound, and links to /messages", async () => {
    m.searchChatUsers.mockResolvedValue([
      {
        id: "u-chi",
        username: "chi",
        full_name: "Chi Le",
        avatar_url: null,
        is_online: true,
        last_active_at: null,
      },
    ]);
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: "2 unread conversations" }),
    );

    await user.click(screen.getByRole("button", { name: "Message sound on" }));
    expect(m.setSoundEnabled).toHaveBeenCalledWith(false);

    const fullLink = screen.getByRole("link", { name: "Open full Messenger" });
    expect(fullLink).toHaveAttribute("href", "/messages");

    await user.type(
      screen.getByPlaceholderText("Search conversations and people..."),
      "chi",
    );

    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("chi", 6),
    );
    await user.click(await screen.findByRole("button", { name: /Chi Le/ }));
    expect(m.openDirectChat).toHaveBeenCalledWith("u-chi");
  });
});
