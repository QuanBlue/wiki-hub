import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatUser, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  chatEnabled: true,
  unreadConversations: 2,
  soundEnabled: true,
  desktopNotifyEnabled: true,
  desktopNotifyPermission: "granted" as "granted" | "default" | "denied" | "unsupported",
  conversations: [] as ChatConversation[],
  setSoundEnabled: vi.fn(),
  toggleDesktopNotify: vi.fn().mockResolvedValue("granted"),
  requestDesktopNotify: vi.fn().mockResolvedValue("granted"),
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
      desktopNotifyEnabled: m.desktopNotifyEnabled,
      desktopNotifyPermission: m.desktopNotifyPermission,
      activeWorkspaceConversationId: null,
      setActiveWorkspaceConversationId: vi.fn(),
      setSoundEnabled: m.setSoundEnabled,
      toggleDesktopNotify: m.toggleDesktopNotify,
      requestDesktopNotify: m.requestDesktopNotify,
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
    m.desktopNotifyEnabled = true;
    m.desktopNotifyPermission = "granted";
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

  it("finds a chat by its name or by a member's nickname", async () => {
    const team = makeGroup("c-team", "Platform Team");
    const guild = makeGroup("c-guild", "Guild");
    guild.participants.push({
      ...makeDirect("x", "Dana Vu", 0).participants[1]!,
      nickname: "Captain",
    });
    m.conversations = [team, guild];
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );
    await user.click(screen.getAllByRole("button")[0]!);
    const box = await screen.findByPlaceholderText(
      "Search conversations and people...",
    );
    await user.type(box, "platform");
    expect(screen.getByText("Platform Team")).toBeInTheDocument();
    expect(screen.queryByText("Guild")).not.toBeInTheDocument();
    await user.clear(box);
    await user.type(box, "captain");
    expect(screen.getByText("Guild")).toBeInTheDocument();
    expect(screen.queryByText("Platform Team")).not.toBeInTheDocument();
  });

  it("dismisses the notification offer, and closes when the full page opens", async () => {
    m.desktopNotifyPermission = "default";
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );
    await user.click(screen.getAllByRole("button")[0]!);
    const offer = await screen.findByText(
      "Get Windows/desktop popups for new messages",
    );
    await user.click(
      within(offer.parentElement!).getByRole("button", { name: "Close" }),
    );
    expect(offer).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Open in Messages" });
    link.addEventListener("click", (event) => event.preventDefault());
    await user.click(link);
    await waitFor(() => expect(link).not.toBeInTheDocument());
  });

  it("searches people, toggles sound & desktop notifications, and links to /messages", async () => {
    m.desktopNotifyPermission = "default";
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

    // Desktop notification Allow prompt inside popover
    await user.click(screen.getByRole("button", { name: "Allow" }));
    expect(m.requestDesktopNotify).toHaveBeenCalledTimes(1);

    // Sound toggle & desktop notify live inside header "More actions" dropdown
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Message sound on" }),
    );
    expect(m.setSoundEnabled).toHaveBeenCalledWith(false);

    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      await screen.findByRole("menuitem", {
        name: "Enable desktop notifications",
      }),
    );
    expect(m.toggleDesktopNotify).toHaveBeenCalledTimes(1);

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

    // Reopening the popover resets query, people results, and filter back to initial conversation list
    await user.click(
      screen.getByRole("button", { name: "2 unread conversations" }),
    );
    expect(
      screen.getByPlaceholderText("Search conversations and people..."),
    ).toHaveValue("");
    expect(screen.getByText("Bob Tran")).toBeInTheDocument();
    expect(screen.getByText("Platform Team")).toBeInTheDocument();
  });
});
