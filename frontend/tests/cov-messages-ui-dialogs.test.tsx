import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import MessagesPage, { dynamic, metadata } from "@/app/messages/page";
import { GroupMembersDialog } from "@/components/messages/group-members-dialog";
import { NewChatDialog } from "@/components/messages/new-chat-dialog";
import { ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatUser, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
  routerReplace: vi.fn(),
  routerPush: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  searchChatUsers: vi.fn(),
  createGroupConversation: vi.fn(),
  addGroupMembers: vi.fn(),
  listMessages: vi.fn(),
  listConversationMedia: vi.fn(),
  searchMessages: vi.fn(),
  getConversation: vi.fn(),
  openDirectChat: vi.fn(),
  openConversation: vi.fn(),
  upsertConversation: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  setActiveWorkspaceConversationId: vi.fn(),
  chatEnabled: true,
  conversations: [] as ChatConversation[],
}));

vi.mock("next/navigation", () => ({
  redirect: m.redirect,
  useRouter: () => ({ replace: m.routerReplace, push: m.routerPush }),
  usePathname: () => "/messages",
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: m.getCurrentUser,
}));

vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({
    children,
    fullWidth,
    contentClassName,
  }: {
    children: ReactNode;
    fullWidth?: boolean;
    contentClassName?: string;
  }) => (
    <div
      data-testid="app-shell"
      data-full-width={String(Boolean(fullWidth))}
      data-content-class={contentClassName ?? ""}
    >
      {children}
    </div>
  ),
}));

vi.mock("sonner", () => ({
  toast: {
    error: m.toastError,
    success: m.toastSuccess,
  },
}));

vi.mock("@/lib/messages/api", () => ({
  searchChatUsers: m.searchChatUsers,
  createGroupConversation: m.createGroupConversation,
  addGroupMembers: m.addGroupMembers,
  listMessages: m.listMessages,
  listConversationMedia: m.listConversationMedia,
  searchMessages: m.searchMessages,
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  unsendMessage: vi.fn(),
  toggleReaction: vi.fn(),
  renameGroup: vi.fn(),
  uploadGroupAvatar: vi.fn(),
  removeOrLeaveGroupMember: vi.fn(),
  getConversation: m.getConversation,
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
      activeWorkspaceConversationId: null,
      setActiveWorkspaceConversationId: m.setActiveWorkspaceConversationId,
      setSoundEnabled: vi.fn(),
      openDirectChat: m.openDirectChat,
      openConversation: m.openConversation,
      minimizeWindow: vi.fn(),
      closeWindow: vi.fn(),
      markConversationRead: m.markConversationRead,
      toggleMute: vi.fn(),
      sendTyping: vi.fn(),
      refreshConversations: vi.fn().mockResolvedValue(undefined),
      refreshSummary: vi.fn().mockResolvedValue(undefined),
      upsertConversation: m.upsertConversation,
      removeConversation: vi.fn(),
      subscribeEvents: () => () => undefined,
    }),
  };
});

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
  username: "charlie",
  full_name: "",
  avatar_url: null,
  is_online: false,
  last_active_at: "2026-12-10T01:00:00Z",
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
  ],
};

const DM_CONV: ChatConversation = {
  ...GROUP_CONV,
  id: "c-dm",
  kind: "direct",
  title: null,
  participants: [
    ...GROUP_CONV.participants,
    {
      user: BOB,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
  ],
};

describe("MessagesPage route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.chatEnabled = true;
    m.conversations = [GROUP_CONV];
    m.getCurrentUser.mockResolvedValue({
      id: "u-me",
      username: "alice",
      full_name: "Alice Nguyen",
      avatar_url: null,
    } as Me);
    m.listMessages.mockResolvedValue({ items: [], has_more_before: false });
    m.listConversationMedia.mockResolvedValue([]);
    m.searchChatUsers.mockResolvedValue([BOB]);
    m.openDirectChat.mockResolvedValue(DM_CONV);
    m.getConversation.mockResolvedValue(DM_CONV);
  });

  it("exports metadata and dynamic config, and redirects unauthenticated users", async () => {
    expect(metadata).toEqual({ title: "Messages" });
    expect(dynamic).toBe("force-dynamic");

    m.getCurrentUser.mockResolvedValueOnce(null);
    await expect(
      MessagesPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("redirect:/login");
  });

  it("renders workspace with trimmed c and u query params or null when blank", async () => {
    const elWithC = await MessagesPage({
      searchParams: Promise.resolve({ c: "  c-group  ", u: "   " }),
    });
    const { unmount } = render(
      <LocaleProvider initialLocale="en">{elWithC}</LocaleProvider>,
    );
    expect(screen.getByTestId("app-shell")).toHaveAttribute(
      "data-full-width",
      "true",
    );
    await waitFor(() =>
      expect(m.listMessages).toHaveBeenCalledWith("c-group", { limit: 40 }),
    );
    unmount();

    const elWithU = await MessagesPage({
      searchParams: Promise.resolve({ u: " bob " }),
    });
    render(<LocaleProvider initialLocale="en">{elWithU}</LocaleProvider>);
    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("bob", 10),
    );
    await waitFor(() => expect(m.openDirectChat).toHaveBeenCalledWith("u-bob"));
  });
});

describe("NewChatDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.searchChatUsers.mockResolvedValue([BOB, CHARLIE]);
    m.openDirectChat.mockResolvedValue(DM_CONV);
    m.createGroupConversation.mockResolvedValue(GROUP_CONV);
  });

  it("searches people in direct mode, starts DM, handles null/error, and resets on close", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onCreated = vi.fn();

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <NewChatDialog
          open={false}
          onOpenChange={onOpenChange}
          onCreated={onCreated}
        />
      </LocaleProvider>,
    );
    expect(m.searchChatUsers).not.toHaveBeenCalled();

    rerender(
      <LocaleProvider initialLocale="en">
        <NewChatDialog
          open
          onOpenChange={onOpenChange}
          onCreated={onCreated}
        />
      </LocaleProvider>,
    );

    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("", 25),
    );
    expect(await screen.findByText("Bob Tran")).toBeInTheDocument();
    expect(screen.getByText("charlie")).toBeInTheDocument();

    // Direct chat creation error shows toast
    m.openDirectChat.mockRejectedValueOnce(
      new ApiError(500, "err", "DM failed"),
    );
    await user.click(screen.getByText("Bob Tran"));
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("DM failed"),
    );

    // Direct chat returning null closes without calling onCreated
    m.openDirectChat.mockResolvedValueOnce(null);
    await user.click(screen.getByText("charlie"));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onCreated).not.toHaveBeenCalled();

    // Direct chat returning a conversation calls onCreated and closes
    m.openDirectChat.mockResolvedValueOnce(DM_CONV);
    await user.click(screen.getByText("Bob Tran"));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(DM_CONV));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Search failure renders empty state
    m.searchChatUsers.mockRejectedValueOnce(new Error("network"));
    await user.type(
      screen.getByPlaceholderText("Search people..."),
      "nobody",
    );
    expect(
      await screen.findByText("No matching people found"),
    ).toBeInTheDocument();

    // Closing dialog via Dialog X button resets state
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("handles group tab switching, member chips, group creation, and error handling", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onCreated = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <NewChatDialog
          open
          initialTab="direct"
          onOpenChange={onOpenChange}
          onCreated={onCreated}
        />
      </LocaleProvider>,
    );

    await screen.findByText("Bob Tran");

    // Switch to Group tab and back to Direct tab, then back to Group
    await user.click(screen.getByRole("tab", { name: "Group chat" }));
    await user.click(screen.getByRole("tab", { name: "Direct message" }));
    await user.click(screen.getByRole("tab", { name: "Group chat" }));

    const createBtn = screen.getByRole("button", { name: "Create group" });
    expect(screen.getByRole("dialog").className).toContain("h-[520px]");
    expect(createBtn).toBeDisabled();

    // Select Bob and Charlie (both with and without full_name)
    await user.click(screen.getByText("Bob Tran"));
    await user.click(screen.getByText("charlie"));
    expect(screen.getAllByRole("button", { name: "Remove member" })).toHaveLength(
      2,
    );

    // Deselect Bob via chip X, then re-toggle Charlie off & on via row button
    await user.click(
      screen.getAllByRole("button", { name: "Remove member" })[0]!,
    );
    expect(screen.getAllByRole("button", { name: "Remove member" })).toHaveLength(
      1,
    );
    await user.click(screen.getByText("@charlie"));
    expect(
      screen.queryByRole("button", { name: "Remove member" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByText("Bob Tran"));

    await user.type(
      screen.getByPlaceholderText("Group name (optional)"),
      "Platform Team",
    );
    expect(createBtn).toBeEnabled();

    // Error creating group
    m.createGroupConversation.mockRejectedValueOnce(
      new ApiError(400, "bad_req", "Invalid group"),
    );
    await user.click(createBtn);
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Invalid group"),
    );

    // Success creating group
    m.createGroupConversation.mockResolvedValueOnce(GROUP_CONV);
    await user.click(createBtn);
    await waitFor(() =>
      expect(m.createGroupConversation).toHaveBeenCalledWith("Platform Team", [
        "u-bob",
      ]),
    );
    expect(m.upsertConversation).toHaveBeenCalledWith(GROUP_CONV);
    expect(m.openConversation).toHaveBeenCalledWith("c-group");
    expect(onCreated).toHaveBeenCalledWith(GROUP_CONV);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Cancel button in group footer
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("guards double submission, shows loading spinner, and cleans up timer on unmount", async () => {
    let resolveSearch!: (users: ChatUser[]) => void;
    m.searchChatUsers.mockImplementationOnce(
      () =>
        new Promise<ChatUser[]>((res) => {
          resolveSearch = res;
        }),
    );
    let resolveDirect!: (conv: ChatConversation) => void;
    m.openDirectChat.mockImplementation(
      () =>
        new Promise<ChatConversation>((res) => {
          resolveDirect = res;
        }),
    );

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <NewChatDialog open onOpenChange={vi.fn()} />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Loading...")).toBeInTheDocument();
    await act(async () => {
      resolveSearch([BOB, CHARLIE]);
    });

    await screen.findByText("Bob Tran");
    const rowBtn = screen.getByText("Bob Tran").closest("button")!;
    fireEvent.click(rowBtn);
    fireEvent.click(rowBtn);
    expect(m.openDirectChat).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveDirect(DM_CONV);
    });

    // Trigger debounce then unmount before timer fires
    fireEvent.change(screen.getByPlaceholderText("Search people..."), {
      target: { value: "abc" },
    });
    unmount();
  });
});

describe("GroupMembersDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Includes ALICE (already in GROUP_CONV -> filtered out), BOB, and CHARLIE
    m.searchChatUsers.mockResolvedValue([ALICE, BOB, CHARLIE]);
    m.addGroupMembers.mockResolvedValue(GROUP_CONV);
  });

  it("filters existing participants, shows loading state, toggles selection, adds members, and handles errors", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onUpdated = vi.fn();

    let resolveSearch!: (users: ChatUser[]) => void;
    m.searchChatUsers.mockImplementationOnce(
      () =>
        new Promise<ChatUser[]>((res) => {
          resolveSearch = res;
        }),
    );

    const { rerender, unmount } = render(
      <LocaleProvider initialLocale="en">
        <GroupMembersDialog
          conversation={GROUP_CONV}
          open={false}
          onOpenChange={onOpenChange}
          onUpdated={onUpdated}
        />
      </LocaleProvider>,
    );
    expect(m.searchChatUsers).not.toHaveBeenCalled();

    rerender(
      <LocaleProvider initialLocale="en">
        <GroupMembersDialog
          conversation={GROUP_CONV}
          open
          onOpenChange={onOpenChange}
          onUpdated={onUpdated}
        />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Loading...")).toBeInTheDocument();
    await act(async () => {
      resolveSearch([ALICE, BOB, CHARLIE]);
    });

    await waitFor(() =>
      expect(m.searchChatUsers).toHaveBeenCalledWith("", 25),
    );
    expect(await screen.findByText("Bob Tran")).toBeInTheDocument();
    expect(screen.getByText("charlie")).toBeInTheDocument();
    expect(screen.queryByText("Alice Nguyen")).not.toBeInTheDocument();

    const addBtn = screen.getByRole("button", { name: "Add selected" });
    expect(screen.getByRole("dialog").className).toContain("h-[460px]");
    expect(addBtn).toBeDisabled();

    // Toggle on and off
    await user.click(screen.getByText("Bob Tran"));
    await user.click(screen.getByText("Bob Tran"));
    expect(addBtn).toBeDisabled();

    // Select Bob & Charlie
    await user.click(screen.getByText("Bob Tran"));
    await user.click(screen.getByText("charlie"));
    expect(addBtn).toBeEnabled();

    // Error adding members
    m.addGroupMembers.mockRejectedValueOnce(
      new ApiError(403, "forbidden", "Forbidden"),
    );
    await user.click(addBtn);
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Forbidden"),
    );

    // Success adding members
    m.addGroupMembers.mockResolvedValueOnce(GROUP_CONV);
    await user.click(addBtn);
    await waitFor(() =>
      expect(m.addGroupMembers).toHaveBeenCalledWith("c-group", [
        "u-bob",
        "u-charlie",
      ]),
    );
    expect(m.upsertConversation).toHaveBeenCalledWith(GROUP_CONV);
    expect(onUpdated).toHaveBeenCalledWith(GROUP_CONV);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Search failure shows empty state
    m.searchChatUsers.mockRejectedValueOnce(new Error("fail"));
    await user.type(
      screen.getByPlaceholderText("Search people..."),
      "zzz",
    );
    expect(
      await screen.findByText("No matching people found"),
    ).toBeInTheDocument();

    // Cancel and Dialog X close, plus debounce cleanup on unmount
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    fireEvent.change(screen.getByPlaceholderText("Search people..."), {
      target: { value: "cleanup" },
    });
    unmount();
  });
});
