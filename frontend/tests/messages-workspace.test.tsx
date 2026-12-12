import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  chatEnabled: true,
  conversations: [] as ChatConversation[],
  routerReplace: vi.fn(),
  routerPush: vi.fn(),
  setActiveWorkspaceConversationId: vi.fn(),
  setSoundEnabled: vi.fn(),
  desktopNotifyEnabled: true,
  desktopNotifyPermission: "granted" as "granted" | "default" | "denied" | "unsupported",
  toggleDesktopNotify: vi.fn().mockResolvedValue("granted"),
  requestDesktopNotify: vi.fn().mockResolvedValue("granted"),
  openDirectChat: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  toggleMute: vi.fn(),
  sendTyping: vi.fn(),
  upsertConversation: vi.fn(),
  removeConversation: vi.fn(),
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
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: m.routerReplace, push: m.routerPush }),
  usePathname: () => "/messages",
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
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
}));

vi.mock("@/components/messages/new-chat-dialog", () => ({
  NewChatDialog: () => null,
}));
vi.mock("@/components/messages/group-members-dialog", () => ({
  GroupMembersDialog: () => null,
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
        unread_conversations: 0,
        unread_messages: 0,
      },
      conversations: m.conversations,
      conversationsLoaded: true,
      typingByConversation: {},
      presenceByUser: {},
      openWindowIds: [],
      minimizedIds: [],
      soundEnabled: true,
      desktopNotifyEnabled: m.desktopNotifyEnabled,
      desktopNotifyPermission: m.desktopNotifyPermission,
      activeWorkspaceConversationId: null,
      setActiveWorkspaceConversationId: m.setActiveWorkspaceConversationId,
      setSoundEnabled: m.setSoundEnabled,
      toggleDesktopNotify: m.toggleDesktopNotify,
      requestDesktopNotify: m.requestDesktopNotify,
      openDirectChat: m.openDirectChat,
      openConversation: vi.fn(),
      minimizeWindow: vi.fn(),
      closeWindow: vi.fn(),
      markConversationRead: m.markConversationRead,
      toggleMute: m.toggleMute,
      sendTyping: m.sendTyping,
      refreshConversations: vi.fn().mockResolvedValue(undefined),
      refreshSummary: vi.fn().mockResolvedValue(undefined),
      upsertConversation: m.upsertConversation,
      removeConversation: m.removeConversation,
      subscribeEvents: () => () => undefined,
    }),
  };
});

const ALICE_USER = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const BOB_USER = {
  id: "u-bob",
  username: "bob",
  full_name: "Bob Tran",
  avatar_url: null,
  is_online: true,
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
      user: ALICE_USER,
      role: "owner",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
    {
      user: BOB_USER,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
  ],
};

const MSG_LIST: ChatMessage[] = [
  {
    id: "m1",
    conversation_id: "c-group",
    sender_id: "u-bob",
    sender: BOB_USER,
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
  },
];

describe("MessagesWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.chatEnabled = true;
    m.desktopNotifyEnabled = true;
    m.desktopNotifyPermission = "granted";
    m.conversations = [GROUP_CONV];
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });
    m.listMessages.mockResolvedValue({
      items: MSG_LIST,
      has_more_before: false,
    });
    m.listConversationMedia.mockResolvedValue([]);
    m.searchMessages.mockResolvedValue([]);
    m.searchChatUsers.mockResolvedValue([]);
    m.sendMessage.mockResolvedValue({
      ...MSG_LIST[0]!,
      id: "m2",
      sender_id: "u-me",
      sender: ALICE_USER,
      body: "On it!",
    });
    m.renameGroup.mockResolvedValue({
      ...GROUP_CONV,
      title: "Platform Squad",
    });
    m.toggleMute.mockResolvedValue({
      ...GROUP_CONV,
      is_muted: true,
    });
    m.removeOrLeaveGroupMember.mockResolvedValue(null);
  });

  it("renders disabled notice when chat is disabled", () => {
    m.chatEnabled = false;
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace />
      </LocaleProvider>,
    );
    expect(screen.getByText("Messaging is disabled")).toBeInTheDocument();
  });

  it("loads active conversation, sends messages, searches in chat, renames group, and confirms leaving", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-group" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Sprint deploy today")).toBeInTheDocument();

    // Send a new message
    await user.type(screen.getByLabelText("Aa"), "On it!");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(m.sendMessage).toHaveBeenCalledWith(
        "c-group",
        expect.objectContaining({ body: "On it!" }),
      ),
    );
    expect(await screen.findByText("On it!")).toBeInTheDocument();

    // In-conversation search
    m.searchMessages.mockResolvedValue([
      {
        conversation_title: "Core Engineering",
        message: MSG_LIST[0]!,
      },
    ]);
    await user.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    await user.type(
      screen.getByPlaceholderText("Search messages in this conversation..."),
      "deploy",
    );
    await waitFor(() =>
      expect(m.searchMessages).toHaveBeenCalledWith("deploy", "c-group", 15),
    );

    // Rename group in info pane
    await user.click(screen.getByRole("button", { name: "Rename group" }));
    const renameInput = screen.getByDisplayValue("Core Engineering");
    await user.clear(renameInput);
    await user.type(renameInput, "Platform Squad");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.renameGroup).toHaveBeenCalledWith("c-group", "Platform Squad"),
    );

    // Leave group via ConfirmDialog
    await user.click(screen.getByRole("button", { name: "Leave group" }));
    expect(screen.getByText("Leave this group?")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Leave group" }).at(-1)!);
    await waitFor(() =>
      expect(m.removeOrLeaveGroupMember).toHaveBeenCalledWith("c-group", "u-me"),
    );
    expect(m.removeConversation).toHaveBeenCalledWith("c-group");
  });

  it("resolves ?u= deep-link by searching user and opening direct chat", async () => {
    m.searchChatUsers.mockResolvedValue([BOB_USER]);
    m.openDirectChat.mockResolvedValue(GROUP_CONV);

    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialUsername="bob" />
      </LocaleProvider>,
    );

    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("bob", 10),
    );
    await waitFor(() => expect(m.openDirectChat).toHaveBeenCalledWith("u-bob"));
  });

  it("styles 1-1 chat header by partner welcome_effect and handles desktop notification prompt", async () => {
    m.desktopNotifyPermission = "default";
    m.conversations = [
      {
        id: "c-sakura",
        kind: "direct",
        title: null,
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
            user: ALICE_USER,
            role: "member",
            joined_at: "2026-12-10T03:00:00Z",
            last_read_message_id: null,
            last_read_at: null,
          },
          {
            user: { ...BOB_USER, welcome_effect: "sakura" },
            role: "member",
            joined_at: "2026-12-10T03:00:00Z",
            last_read_message_id: null,
            last_read_at: null,
          },
        ],
      },
    ];
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-sakura" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Sprint deploy today")).toBeInTheDocument();
    const centerHeader = document.querySelector("[data-welcome-theme]");
    expect(centerHeader).toHaveAttribute("data-welcome-theme", "sakura");

    await user.click(screen.getByRole("button", { name: "Allow" }));
    expect(m.requestDesktopNotify).toHaveBeenCalledTimes(1);

    const leftCard = document.querySelector('[data-workspace-card="list"]') as HTMLElement;
    const moreBtn = leftCard.querySelector('button[aria-label="More actions"]') as HTMLElement;
    await user.click(moreBtn);
    await user.click(
      await screen.findByRole("menuitem", { name: "Enable desktop notifications" }),
    );
    expect(m.toggleDesktopNotify).toHaveBeenCalledTimes(1);
  });

  it("styles denied desktop notification banner as soft warning and keeps left search input crisp", async () => {
    m.desktopNotifyPermission = "denied";
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-group" />
      </LocaleProvider>,
    );

    const bannerText = await screen.findByText(/Desktop notifications are blocked/i);
    const banner = bannerText.closest("div") as HTMLElement;
    expect(banner.className).toContain("bg-warning-bg");
    expect(banner.className).toContain("text-warning");

    const searchInput = screen.getByPlaceholderText(/Search conversations/i);
    const searchWrapper = searchInput.parentElement as HTMLElement;
    expect(searchWrapper.className).toContain("bg-surface-sunken/70");
    expect(searchWrapper.className).toContain("border-border");
    expect(searchWrapper.className).not.toContain("bg-surface-hover/85");
  });
});
