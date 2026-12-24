import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  ChatAttachment,
  ChatConversation,
  ChatMessage,
  ChatUser,
  Me,
} from "@/types/api";

const m = vi.hoisted(() => ({
  conversations: [] as ChatConversation[],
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
  createGroupConversation: vi.fn(),
  addGroupMembers: vi.fn(),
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
  createGroupConversation: m.createGroupConversation,
  addGroupMembers: m.addGroupMembers,
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/components/messages/messages-provider")
    >();
  return {
    ...actual,
    useMessages: () => ({
      chatEnabled: true,
      currentUser: {
        id: "u-me",
        username: "alice",
        full_name: "Alice Nguyen",
        avatar_url: null,
      } as Me,
      summary: {
        chat_enabled: true,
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

const DAVE: ChatUser = {
  id: "u-dave",
  username: "dave",
  full_name: "Dave Pham",
  avatar_url: null,
  is_online: false,
  last_active_at: null,
};

const EVE: ChatUser = {
  id: "u-eve",
  username: "eve",
  full_name: "Eve Vo",
  avatar_url: null,
  is_online: true,
  last_active_at: null,
};

const ADMIN_GROUP: ChatConversation = {
  id: "c-admin-group",
  kind: "group",
  title: "Platform Team",
  avatar_url: null,
  avatar_updated_at: null,
  is_muted: false,
  muted_until: null,
  unread_count: 3,
  last_message_at: "2026-12-10T04:10:00Z",
  created_at: "2026-12-10T03:00:00Z",
  last_message: null,
  participants: [
    {
      user: BOB,
      role: "owner",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
    {
      user: ALICE,
      role: "admin",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
    {
      user: DAVE,
      role: "member",
      joined_at: "2026-12-10T03:00:00Z",
      last_read_message_id: null,
      last_read_at: null,
    },
  ],
};

const MEMBER_GROUP: ChatConversation = {
  ...ADMIN_GROUP,
  id: "c-member-group",
  participants: [
    { ...ADMIN_GROUP.participants[0]! },
    { ...ADMIN_GROUP.participants[1]!, role: "member" },
    { ...ADMIN_GROUP.participants[2]! },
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
  unread_count: 0,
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

const MSG_REPLY: ChatMessage = {
  id: "m1",
  conversation_id: "c-admin-group",
  sender_id: "u-bob",
  sender: BOB,
  kind: "text",
  body: "Initial note",
  system_event: null,
  reply_to_id: "m0",
  reply_to: {
    id: "m0",
    sender_id: "u-me",
    sender_name: "Alice Nguyen",
    body: "Original quote",
    is_deleted: false,
    attachment_count: 0,
  },
  shared_page: null,
  attachments: [],
  reactions: [],
  created_at: "2026-12-10T04:05:00Z",
  edited_at: null,
  deleted_at: null,
};

const MSG_MINE: ChatMessage = {
  id: "m2",
  conversation_id: "c-admin-group",
  sender_id: "u-me",
  sender: ALICE,
  kind: "text",
  body: "My message",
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

const SHARED_IMAGES: ChatAttachment[] = [
  {
    id: "img1",
    message_id: "m2",
    filename: "shot1.png",
    content_type: "image/png",
    size_bytes: 1024,
    is_image: true,
    content_url: "/media/shot1.png",
    created_at: "2026-12-10T04:10:00Z",
  },
  {
    id: "img2",
    message_id: "m2",
    filename: "shot2.png",
    content_type: "image/png",
    size_bytes: 2048,
    is_image: true,
    content_url: "/media/shot2.png",
    created_at: "2026-12-10T04:11:00Z",
  },
];

const SHARED_FILES: ChatAttachment[] = [
  {
    id: "f1",
    message_id: "m2",
    filename: "report.pdf",
    content_type: "application/pdf",
    size_bytes: 4096,
    is_image: false,
    content_url: "/media/report.pdf",
    created_at: "2026-12-10T04:10:00Z",
  },
];

describe("MessagesWorkspace - timeline actions, info pane, media, and dialogs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.conversations = [ADMIN_GROUP, DM_CONV, MEMBER_GROUP];
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });
    m.listMessages.mockResolvedValue({
      items: [MSG_REPLY, MSG_MINE],
      has_more_before: true,
    });
    m.listConversationMedia.mockImplementation(
      async (_convId: string, kind: "images" | "files") =>
        kind === "images" ? SHARED_IMAGES : SHARED_FILES,
    );
    m.searchMessages.mockResolvedValue([]);
    m.searchChatUsers.mockResolvedValue([EVE]);
    m.sendMessage.mockResolvedValue({
      ...MSG_MINE,
      id: "m3",
      body: "Attached",
      attachments: SHARED_FILES,
    });
    m.editMessage.mockResolvedValue({
      ...MSG_MINE,
      body: "Edited message",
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
    m.renameGroup.mockRejectedValue(
      new ApiError(400, "bad_title", "Rename failed"),
    );
    m.uploadGroupAvatar.mockResolvedValue(ADMIN_GROUP);
    m.removeOrLeaveGroupMember.mockResolvedValue(null);
    m.getConversation.mockResolvedValue(ADMIN_GROUP);
    m.createGroupConversation.mockResolvedValue(ADMIN_GROUP);
    m.addGroupMembers.mockResolvedValue(ADMIN_GROUP);
    m.toggleMute.mockResolvedValue(ADMIN_GROUP);
  });

  it("handles loadOlder, reply/edit/cancel, jumpToMessage, attachments, unsend, reactions, and errors", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-admin-group" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("My message")).toBeInTheDocument();

    // Load older messages
    m.listMessages.mockResolvedValueOnce({
      items: [
        { ...MSG_REPLY, id: "m0", reply_to_id: null, reply_to: null, body: "Original quote" },
        MSG_REPLY, // duplicate skipped
      ],
      has_more_before: false,
    });
    await user.click(screen.getByRole("button", { name: "Load older messages" }));
    expect(await screen.findAllByText("Original quote")).toHaveLength(2);

    // Click reply quote chip -> jumpToMessage
    await user.click(screen.getByRole("button", { name: /Replied to Alice Nguyen/ }));

    // Reply then Edit then Cancel
    const mineNode = document.querySelector(
      '[data-message-id="m2"]',
    ) as HTMLElement;
    await user.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    expect(screen.getByText("Replying to Bob Tran")).toBeInTheDocument();
    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    expect(screen.getByText("Editing message")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Editing message")).not.toBeInTheDocument();

    // Edit & save
    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const box = screen.getByLabelText("Aa");
    await user.clear(box);
    await user.type(box, "Edited message");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Edited message")).toBeInTheDocument();

    // Send message with attachment -> calls loadMedia
    await user.type(box, "With attachment");
    expect(m.sendTyping).toHaveBeenCalledWith("c-admin-group", true);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(m.sendMessage).toHaveBeenCalled());
    await waitFor(() => expect(m.listConversationMedia).toHaveBeenCalledTimes(4));

    // Reaction error + success
    await user.click(within(mineNode).getByRole("button", { name: "React" }));
    m.toggleReaction.mockRejectedValueOnce(
      new ApiError(500, "err", "React error"),
    );
    await user.click(screen.getByRole("button", { name: "👍" }));
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("React error"),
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
      new ApiError(500, "err", "Unsend error"),
    );
    await user.click(screen.getAllByRole("button", { name: "Unsend" }).at(-1)!);
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Unsend error"),
    );

    await user.click(
      within(mineNode).getByRole("button", { name: "More actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Unsend" }));
    await user.click(screen.getAllByRole("button", { name: "Unsend" }).at(-1)!);
    expect(await screen.findByText("Message unsent")).toBeInTheDocument();
  });

  it("handles group info pane (admin roles, kick, rename cancel/error, avatar upload, media tabs, lightbox, dialogs)", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-admin-group" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("My message")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    // Admin can kick member Dave, but not owner Bob
    expect(screen.getAllByRole("button", { name: "Remove member" })).toHaveLength(
      1,
    );

    // Rename cancel + error
    await user.click(screen.getByRole("button", { name: "Rename group" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Rename group" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Rename failed"),
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // Upload group avatar: click camera button + change file input (success & error)
    await user.click(screen.getByRole("button", { name: "Change group photo" }));
    const avatarInput = document.querySelector(
      'input[accept="image/jpeg,image/png,image/gif,image/webp"]',
    ) as HTMLInputElement;
    const png = new File(["img"], "group.png", { type: "image/png" });
    fireEvent.change(avatarInput, { target: { files: [png] } });
    await waitFor(() =>
      expect(m.toastSuccess).toHaveBeenCalledWith("Group photo updated"),
    );

    m.uploadGroupAvatar.mockRejectedValueOnce(
      new ApiError(400, "err", "Bad photo"),
    );
    fireEvent.change(avatarInput, { target: { files: [png] } });
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Bad photo"),
    );

    // Remove member: cancel dialog first, then confirm with error, then confirm with success
    await user.click(screen.getByRole("button", { name: "Remove member" }));
    expect(screen.getByText("Remove member?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Remove member?")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove member" }));
    m.removeOrLeaveGroupMember.mockRejectedValueOnce(
      new ApiError(500, "err", "Kick failed"),
    );
    await user.click(
      screen.getAllByRole("button", { name: "Remove member" }).at(-1)!,
    );
    await waitFor(() =>
      expect(m.toastError).toHaveBeenCalledWith("Kick failed"),
    );

    m.removeOrLeaveGroupMember.mockResolvedValueOnce(null);
    await user.click(
      screen.getAllByRole("button", { name: "Remove member" }).at(-1)!,
    );
    await waitFor(() =>
      expect(m.getConversation).toHaveBeenCalledWith("c-admin-group"),
    );
    expect(m.upsertConversation).toHaveBeenCalledWith(ADMIN_GROUP);

    // Mute options in dropdown (15m, 1h, 8h, 24h, forever)
    for (const label of [
      "For 15 minutes",
      "For 1 hour",
      "For 8 hours",
      "For 24 hours",
      "Until I turn it back on",
    ]) {
      await user.click(screen.getByRole("button", { name: "Mute notifications" }));
      await user.click(screen.getByRole("menuitem", { name: label }));
    }
    expect(m.toggleMute).toHaveBeenCalledTimes(5);

    // Shared images & lightbox open, navigate, close
    const imgBtn = screen.getByAltText("shot1.png").closest("button")!;
    await user.click(imgBtn);
    expect(
      screen.getByRole("dialog", { name: "shot1.png" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next image" }));
    expect(
      screen.getByRole("dialog", { name: "shot2.png" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));

    // Files tab: non-empty list, then empty state
    await user.click(screen.getByRole("button", { name: "Files" }));
    expect(await screen.findByText("report.pdf")).toBeInTheDocument();
    m.listConversationMedia.mockResolvedValue([]);
    await user.click(screen.getByRole("button", { name: "Media" }));
    await user.click(screen.getByRole("button", { name: "Files" }));
    expect(await screen.findByText("No shared files yet")).toBeInTheDocument();
    m.listConversationMedia.mockImplementation(
      async (_convId: string, kind: "images" | "files") =>
        kind === "images" ? SHARED_IMAGES : SHARED_FILES,
    );

    // Open Add members dialog -> add member -> triggers onUpdated
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Eve Vo")).toBeInTheDocument();
    await user.click(screen.getByText("Eve Vo"));
    await user.click(screen.getByRole("button", { name: "Add selected" }));
    await waitFor(() =>
      expect(m.addGroupMembers).toHaveBeenCalledWith("c-admin-group", ["u-eve"]),
    );

    // Open New group chat & New message dialogs -> create group triggers onCreated
    const leftCard = document.querySelector('[data-workspace-card="list"]') as HTMLElement;
    await user.click(within(leftCard).getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "New group chat" }));
    await user.type(
      screen.getByPlaceholderText("Group name (optional)"),
      "New Squad",
    );
    await user.click(await screen.findByText("Eve Vo"));
    await user.click(screen.getByRole("button", { name: "Create group" }));
    await waitFor(() =>
      expect(m.routerReplace).toHaveBeenCalledWith("/messages?c=c-admin-group"),
    );

    await user.click(screen.getAllByRole("button", { name: "New message" })[0]!);
    await user.click(screen.getByRole("button", { name: "Close" }));
  });

  it("drops the files of a conversation that was left while they loaded", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-admin-group" />
      </LocaleProvider>,
    );
    expect(await screen.findByAltText("shot1.png")).toBeInTheDocument();

    let deliver!: (files: ChatAttachment[]) => void;
    m.listConversationMedia.mockImplementationOnce(
      () => new Promise((resolve) => (deliver = resolve)),
    );
    await user.click(screen.getByRole("button", { name: "Files" }));
    m.listConversationMedia.mockResolvedValue([]);
    const list = document.querySelector('[data-workspace-card="list"]') as HTMLElement;
    await user.click(within(list).getByText("Bob Tran"));
    expect(await screen.findByText("No shared files yet")).toBeInTheDocument();

    await act(async () =>
      deliver([{ ...SHARED_FILES[0]!, id: "late", filename: "late.pdf" }]),
    );
    expect(screen.queryByText("late.pdf")).not.toBeInTheDocument();
    expect(screen.getByText("No shared files yet")).toBeInTheDocument();
  });

  it("handles direct conversation info pane, unmute, non-manager group view, and responsive info pane", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-dm" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("My message")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View profile" })[0]).toHaveAttribute(
      "href",
      "/users/bob",
    );

    // Unmute muted DM
    await user.click(
      screen.getByRole("button", { name: "Unmute notifications" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Unmute notifications" }),
    );
    expect(m.toggleMute).toHaveBeenCalledWith("c-dm", null);

    // Info button is only for narrow viewports (lg:hidden); right panel stays mounted on desktop
    const infoBtn = screen.getByRole("button", { name: "Conversation info" });
    expect(infoBtn.className).toContain("lg:hidden");
    expect(
      document.querySelector('[data-workspace-card="info"]'),
    ).toBeInTheDocument();

    // Narrow viewport (<1024px): Conversation info switches mobilePanel to "info", Back returns to "chat", Back returns to "list"
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 800,
    });
    await user.click(
      screen.getByRole("button", { name: "Conversation info" }),
    );
    const backButtons = screen.getAllByRole("button", { name: "Back" });
    await user.click(backButtons[1]!);
    await user.click(backButtons[0]!);
    unmount();

    // Non-manager group member cannot see rename, avatar upload, or add button
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-member-group" />
      </LocaleProvider>,
    );
    expect(
      (await screen.findAllByRole("heading", { name: "Platform Team" })).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByRole("button", { name: "Rename group" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Change group photo" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add" }),
    ).not.toBeInTheDocument();
  });
});
