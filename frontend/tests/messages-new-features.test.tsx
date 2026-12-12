import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getChatHeaderTheme } from "@/components/messages/chat-header-theme";
import { ChatNicknamesDialog } from "@/components/messages/chat-nicknames-dialog";
import { ChatThemeDialog } from "@/components/messages/chat-theme-dialog";
import { CreatePollDialog } from "@/components/messages/create-poll-dialog";
import { FloatingChatWindow } from "@/components/messages/floating-chat-window";
import { ForwardMessageDialog } from "@/components/messages/forward-message-dialog";
import {
  GroupMembersRosterDialog,
  GroupRenameDialog,
} from "@/components/messages/group-manage-dialogs";
import { MessageComposer } from "@/components/messages/message-composer";
import { MessageTimeline } from "@/components/messages/message-timeline";
import type { StreamEventListener } from "@/components/messages/messages-provider";
import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { PinnedMessagesBar } from "@/components/messages/pinned-messages-bar";
import { PinnedMessagesDialog } from "@/components/messages/pinned-messages-dialog";
import { LocaleProvider } from "@/lib/i18n/context";
import { MAX_CHAT_ATTACHMENT_BYTES } from "@/lib/messages/api";
import { CHAT_THEMES } from "@/lib/messages/chat-themes";
import type {
  ChatConversation,
  ChatMessage,
  ChatPinnedMessage,
  ChatUser,
  Me,
} from "@/types/api";

const m = vi.hoisted(() => ({
  pathname: "/spaces/ENG",
  currentUser: null as Me | null,
  conversations: [] as ChatConversation[],
  openWindowIds: [] as string[],
  minimizedIds: [] as string[],
  listeners: new Set<StreamEventListener>(),
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
  upsertConversation: vi.fn(),
  removeConversation: vi.fn(),
  setActiveWorkspaceConversationId: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  toggleMute: vi.fn().mockResolvedValue(undefined),
  sendTyping: vi.fn(),
  openConversation: vi.fn(),
  openDirectChat: vi.fn(),
  minimizeWindow: vi.fn(),
  closeWindow: vi.fn(),
  setSoundEnabled: vi.fn(),
  toggleDesktopNotify: vi.fn().mockResolvedValue("granted"),
  requestDesktopNotify: vi.fn().mockResolvedValue("granted"),
  toastError: vi.fn(),
  updateConversationTheme: vi.fn(),
  updateParticipantNickname: vi.fn(),
  listPinnedMessages: vi.fn(),
  pinMessage: vi.fn(),
  unpinMessage: vi.fn(),
  forwardMessage: vi.fn(),
  renameGroup: vi.fn(),
  uploadGroupAvatar: vi.fn(),
  addGroupMembers: vi.fn(),
  removeOrLeaveGroupMember: vi.fn(),
  searchChatUsers: vi.fn(),
  getConversation: vi.fn(),
  listMessages: vi.fn(),
  listConversationLinks: vi.fn(),
  listConversationMedia: vi.fn(),
  searchMessages: vi.fn(),
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  unsendMessage: vi.fn(),
  toggleReaction: vi.fn(),
  createPoll: vi.fn(),
  togglePollVote: vi.fn(),
  addPollOption: vi.fn(),
  closePoll: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => m.pathname,
  useRouter: () => ({ push: m.routerPush, replace: m.routerReplace }),
}));

vi.mock("sonner", () => ({
  toast: { error: m.toastError, success: vi.fn() },
}));

vi.mock("@/lib/messages/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/messages/api")>()),
  updateConversationTheme: m.updateConversationTheme,
  updateParticipantNickname: m.updateParticipantNickname,
  listPinnedMessages: m.listPinnedMessages,
  pinMessage: m.pinMessage,
  unpinMessage: m.unpinMessage,
  forwardMessage: m.forwardMessage,
  renameGroup: m.renameGroup,
  uploadGroupAvatar: m.uploadGroupAvatar,
  addGroupMembers: m.addGroupMembers,
  removeOrLeaveGroupMember: m.removeOrLeaveGroupMember,
  searchChatUsers: m.searchChatUsers,
  getConversation: m.getConversation,
  listMessages: m.listMessages,
  listConversationLinks: m.listConversationLinks,
  listConversationMedia: m.listConversationMedia,
  searchMessages: m.searchMessages,
  sendMessage: m.sendMessage,
  editMessage: m.editMessage,
  unsendMessage: m.unsendMessage,
  toggleReaction: m.toggleReaction,
  createPoll: m.createPoll,
  togglePollVote: m.togglePollVote,
  addPollOption: m.addPollOption,
  closePoll: m.closePoll,
}));

vi.mock("@/components/messages/messages-provider", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/messages/messages-provider")
  >()),
  useMessages: () => ({
    chatEnabled: true,
    isImpersonating: false,
    currentUser: m.currentUser,
    summary: { unread_messages: 3, unread_conversations: 1 },
    conversations: m.conversations,
    conversationsLoaded: true,
    presence: {},
    typingByConversation: {},
    openWindowIds: m.openWindowIds,
    minimizedIds: m.minimizedIds,
    activeWorkspaceConversationId: m.conversations[0]?.id ?? null,
    setActiveWorkspaceConversationId: m.setActiveWorkspaceConversationId,
    soundEnabled: true,
    setSoundEnabled: m.setSoundEnabled,
    desktopNotifyEnabled: false,
    desktopNotifyPermission: "default" as const,
    toggleDesktopNotify: m.toggleDesktopNotify,
    requestDesktopNotify: m.requestDesktopNotify,
    openDirectChat: m.openDirectChat,
    openConversation: m.openConversation,
    minimizeWindow: m.minimizeWindow,
    closeWindow: m.closeWindow,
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
}));

const ALICE: ChatUser = {
  id: "u-alice",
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
  full_name: "Charlie Le",
  avatar_url: null,
  is_online: false,
  last_active_at: null,
};

const ME_ALICE: Me = {
  id: ALICE.id,
  username: ALICE.username,
  full_name: ALICE.full_name,
  email: "alice@example.com",
  avatar_url: null,
} as Me;

function makeGroupConversation(
  overrides: Partial<ChatConversation> = {},
): ChatConversation {
  return {
    id: "c-group",
    kind: "group",
    title: "Design Guild",
    avatar_url: null,
    avatar_updated_at: null,
    theme_key: null,
    is_muted: false,
    muted_until: null,
    unread_count: 0,
    last_message_at: "2026-12-10T10:00:00Z",
    created_at: "2026-12-01T00:00:00Z",
    last_message: null,
    participants: [
      {
        user: ALICE,
        role: "owner",
        nickname: null,
        joined_at: "2026-12-01T00:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
        seen_at: null,
      },
      {
        user: BOB,
        role: "member",
        nickname: null,
        joined_at: "2026-12-01T00:00:00Z",
        last_read_message_id: "m-seen",
        last_read_at: "2026-12-10T10:05:00Z",
        seen_at: "2026-12-10T10:06:00Z",
      },
    ],
    ...overrides,
  };
}

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "m-1",
    conversation_id: "c-group",
    sender_id: ALICE.id,
    sender: ALICE,
    kind: "text",
    body: "Hello team",
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    link_preview: null,
    attachments: [],
    reactions: [],
    mentions: [],
    is_pinned: false,
    is_forwarded: false,
    edited_at: null,
    deleted_at: null,
    created_at: "2026-12-10T10:00:00Z",
    ...overrides,
  };
}

describe("Chat v2 new features & Messenger UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.currentUser = ME_ALICE;
    m.pathname = "/spaces/ENG";
    m.openWindowIds = [];
    m.minimizedIds = [];
    m.conversations = [makeGroupConversation()];
    m.listPinnedMessages.mockResolvedValue([]);
    m.listMessages.mockResolvedValue({ items: [], has_more_before: false });
    m.listConversationMedia.mockResolvedValue([]);
    m.listConversationLinks.mockResolvedValue([]);
    m.searchChatUsers.mockResolvedValue([CHARLIE]);
    m.searchMessages.mockResolvedValue({ items: [] });
  });

  it("renders emoji-only messages borderless, auto-linkifies safe URLs with LinkPreviewEmbed, shows seen_at tooltips, and has zero DOM title attributes", () => {
    const conv = makeGroupConversation();
    const emojiSingle = makeMessage({ id: "m-e1", body: "👍" });
    const emojiDouble = makeMessage({ id: "m-e2", body: "❤️🔥" });
    const mixedEmoji = makeMessage({ id: "m-mix", body: "Hello 👍" });
    const fourEmojis = makeMessage({ id: "m-4e", body: "😀😃😄😁" });
    const unsafeText = makeMessage({
      id: "m-unsafe",
      body: "Do not link javascript:alert(1)",
    });
    const linkMsg = makeMessage({
      id: "m-seen",
      body: "Check https://example.com/guide @bob",
      mentions: ["bob"],
      is_forwarded: true,
      is_pinned: true,
      link_preview: {
        url: "https://example.com/guide",
        title: "Architecture Guide",
        description: "Deep dive into messaging.",
        site_name: "WikiDocs",
        image_url: "https://example.com/og.png",
        favicon_url: null,
      },
    });

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessageTimeline
          conversation={conv}
          messages={[
            emojiSingle,
            emojiDouble,
            mixedEmoji,
            fourEmojis,
            unsafeText,
            linkMsg,
          ]}
          currentUserId={ALICE.id}
          onReply={vi.fn()}
          onEdit={vi.fn()}
          onUnsend={vi.fn()}
          onToggleReaction={vi.fn()}
        />
      </LocaleProvider>,
    );

    // 1–3 emojis render borderless via [data-emoji-only="true"], mixed & 4+ stay in bubbles
    const emojiNodes = container.querySelectorAll('[data-emoji-only="true"]');
    expect(emojiNodes).toHaveLength(2);
    expect(emojiNodes[0]).toHaveTextContent("👍");
    expect(emojiNodes[0]!.className).not.toContain("wh-chat-bubble-mine");
    expect(emojiNodes[1]).toHaveTextContent("❤️🔥");

    const mixRow = container.querySelector('[data-message-id="m-mix"]')!;
    expect(mixRow.querySelector('[data-emoji-only="true"]')).toBeNull();
    expect(mixRow.querySelector(".wh-chat-bubble-mine")).not.toBeNull();

    const fourRow = container.querySelector('[data-message-id="m-4e"]')!;
    expect(fourRow.querySelector('[data-emoji-only="true"]')).toBeNull();
    expect(fourRow.querySelector(".wh-chat-bubble-mine")).not.toBeNull();

    // Auto-linkified safe URL & no javascript: links
    const extLink = screen.getByRole("link", {
      name: "https://example.com/guide",
    });
    expect(extLink).toHaveAttribute("href", "https://example.com/guide");
    expect(extLink).toHaveAttribute("target", "_blank");
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();

    // LinkPreviewEmbed card, no-referrer policy & broken image fallback
    expect(screen.getByText("Architecture Guide")).toBeInTheDocument();
    expect(screen.getByText("WikiDocs")).toBeInTheDocument();
    const ogImg = container.querySelector(
      'img[src="https://example.com/og.png"]',
    ) as HTMLImageElement;
    expect(ogImg).not.toBeNull();
    expect(ogImg).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(ogImg);
    expect(
      container.querySelector('img[src="https://example.com/og.png"]'),
    ).toBeNull();

    // Forwarded & Pinned tags
    expect(screen.getByText("Forwarded")).toBeInTheDocument();
    expect(screen.getByText("Pinned")).toBeInTheDocument();

    // Per-user seen_at accessible label (no native title attribute)
    expect(
      screen.getByLabelText(/^Seen by Bob Tran at /),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[title]")).toHaveLength(0);
  });

  it("renders borderless composer reply banner, enforces 5 MB file limit, and avoids DOM title tooltips", () => {
    const replyTarget = makeMessage({
      id: "m-rep",
      sender: BOB,
      sender_id: BOB.id,
      body: "",
      attachments: [
        {
          id: "att-1",
          message_id: "m-rep",
          filename: "spec.pdf",
          content_type: "application/pdf",
          size_bytes: 100,
          is_image: false,
          content_url: "/att-1",
          created_at: "2026-12-10T00:00:00Z",
        },
      ],
    });

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessageComposer
          replyTo={replyTarget}
          onSend={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onCancelReplyOrEdit={vi.fn()}
        />
      </LocaleProvider>,
    );

    const bannerTitle = screen.getByText("Replying to Bob Tran");
    expect(bannerTitle.parentElement!.parentElement!.className).not.toMatch(
      /\bborder-l/,
    );
    expect(screen.getByText("Attachment")).toBeInTheDocument();

    // > 5 MB file rejected with toast error and not queued
    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const huge = new File(["x"], "huge.zip", { type: "application/zip" });
    Object.defineProperty(huge, "size", {
      value: MAX_CHAT_ATTACHMENT_BYTES + 1,
    });
    fireEvent.change(fileInput, { target: { files: [huge] } });
    expect(m.toastError).toHaveBeenCalledWith(
      "Each file must be 5 MB or smaller",
    );
    expect(screen.queryByText("huge.zip")).not.toBeInTheDocument();
    expect(container.querySelectorAll("[title]")).toHaveLength(0);
  });

  it("supports PinnedMessagesBar and PinnedMessagesDialog jump, unpin, and modal actions", async () => {
    const user = userEvent.setup();
    const conv = makeGroupConversation();
    const pin1: ChatPinnedMessage = {
      id: "p-1",
      conversation_id: conv.id,
      message_id: "m-1",
      message: makeMessage({ id: "m-1", body: "Important release note" }),
      pinned_by: ALICE,
      pinned_at: "2026-12-10T10:10:00Z",
    };
    const pin2: ChatPinnedMessage = {
      id: "p-2",
      conversation_id: conv.id,
      message_id: "m-2",
      message: makeMessage({ id: "m-2", body: "Older pin" }),
      pinned_by: ALICE,
      pinned_at: "2026-12-10T09:10:00Z",
    };

    const onJump = vi.fn();
    const onOpenAll = vi.fn();
    const onUnpin = vi.fn();

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <PinnedMessagesBar
          pins={[pin1]}
          onJumpToMessage={onJump}
          onOpenAll={onOpenAll}
          onUnpin={onUnpin}
        />
      </LocaleProvider>,
    );

    await user.click(screen.getByText("Important release note"));
    expect(onJump).toHaveBeenCalledWith("m-1");
    await user.click(screen.getByRole("button", { name: "Unpin" }));
    expect(onUnpin).toHaveBeenCalledWith(pin1.message);
    await user.click(screen.getByRole("button", { name: "View all" }));
    expect(onOpenAll).toHaveBeenCalledTimes(1);

    rerender(
      <LocaleProvider initialLocale="en">
        <>
          <PinnedMessagesBar
            pins={[pin1, pin2]}
            onJumpToMessage={onJump}
            onOpenAll={onOpenAll}
            onUnpin={onUnpin}
          />
          <PinnedMessagesDialog
            conversation={conv}
            pins={[pin1, pin2]}
            open
            onOpenChange={vi.fn()}
            onJumpToMessage={onJump}
            onUnpin={onUnpin}
          />
        </>
      </LocaleProvider>,
    );

    expect(screen.getByText("2 pinned")).toBeInTheDocument();
    const dlg = screen.getByRole("dialog", { name: "Pinned messages" });
    await user.click(within(dlg).getByText("Older pin"));
    expect(onJump).toHaveBeenCalledWith("m-2");
    await user.click(within(dlg).getAllByRole("button", { name: "Unpin" })[0]!);
    expect(onUnpin).toHaveBeenCalledWith(pin1.message);
  });

  it("supports ChatThemeDialog, ChatNicknamesDialog, ForwardMessageDialog, and GroupManageDialogs", async () => {
    const user = userEvent.setup();
    const conv = makeGroupConversation({ theme_key: "berry" });
    const themedConv = makeGroupConversation({ theme_key: "ocean" });
    m.updateConversationTheme.mockResolvedValue(themedConv);

    const onOpenChange = vi.fn();
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <ChatThemeDialog
          conversation={conv}
          open
          onOpenChange={onOpenChange}
        />
      </LocaleProvider>,
    );

    // 26 theme buttons + 1 Default button = 27 choices across filter tabs
    expect(CHAT_THEMES).toHaveLength(26);
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "berry",
    );

    // Filter to Pride & Festive, preview Pride inside modal only, then revert on Cancel
    await user.click(screen.getByRole("tab", { name: "Pride & Festive" }));
    await user.click(screen.getByRole("button", { name: "Pride" }));
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "pride",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Switch to Tech & Minimal -> preview light-header Monochrome theme + test error toast
    await user.click(screen.getByRole("tab", { name: "Tech & Minimal" }));
    await user.click(screen.getByRole("button", { name: "Monochrome" }));
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "monochrome",
    );
    m.updateConversationTheme.mockRejectedValueOnce(new Error("save failed"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(m.updateConversationTheme).toHaveBeenCalledTimes(1));

    // Switch back to All, pick Ocean, and Save
    m.updateConversationTheme.mockResolvedValue(themedConv);
    await user.click(screen.getByRole("tab", { name: "All" }));
    await user.click(screen.getByRole("button", { name: "Ocean" }));
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "ocean",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.updateConversationTheme).toHaveBeenCalledWith("c-group", "ocean"),
    );

    await user.click(screen.getByRole("button", { name: "Default" }));
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "default",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.updateConversationTheme).toHaveBeenCalledWith("c-group", null),
    );

    // Closing dialog clears prevOpen cleanly
    rerender(
      <LocaleProvider initialLocale="en">
        <ChatThemeDialog
          conversation={conv}
          open={false}
          onOpenChange={onOpenChange}
        />
      </LocaleProvider>,
    );

    // Nicknames dialog: list -> click Edit -> pill input + save + clear
    const nickUpdated = makeGroupConversation({
      participants: [
        conv.participants[0]!,
        { ...conv.participants[1]!, nickname: "Bobby" },
      ],
    });
    m.updateParticipantNickname.mockResolvedValue(nickUpdated);
    rerender(
      <LocaleProvider initialLocale="en">
        <ChatNicknamesDialog
          conversation={nickUpdated}
          open
          onOpenChange={vi.fn()}
        />
      </LocaleProvider>,
    );

    // Display mode hides inputs until Edit is clicked
    expect(
      screen.queryByLabelText("Nickname for Bob Tran"),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    const bobInput = screen.getByLabelText("Nickname for Bob Tran");
    await user.clear(bobInput);
    await user.type(bobInput, "Bobster{enter}");
    await waitFor(() =>
      expect(m.updateParticipantNickname).toHaveBeenCalledWith(
        "c-group",
        "u-bob",
        "Bobster",
      ),
    );

    // Escape cancels editing row cleanly without saving
    await user.click(
      screen.getByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    expect(screen.getByLabelText("Nickname for Bob Tran")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByLabelText("Nickname for Bob Tran"),
    ).not.toBeInTheDocument();

    // Clear nickname via inline clear button + Save
    await user.click(
      screen.getByRole("button", { name: "Edit nickname for Bob Tran" }),
    );
    await user.click(screen.getByRole("button", { name: "Clear nickname" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.updateParticipantNickname).toHaveBeenCalledWith(
        "c-group",
        "u-bob",
        null,
      ),
    );

    // CreatePollDialog submits trimmed question + distinct options
    m.createPoll.mockResolvedValue(makeMessage({ id: "m-poll" }));
    rerender(
      <LocaleProvider initialLocale="en">
        <CreatePollDialog conversationId="c-group" open onOpenChange={vi.fn()} />
      </LocaleProvider>,
    );
    await user.type(
      screen.getByPlaceholderText("Ask a question..."),
      "Friday deploy?",
    );
    await user.type(screen.getByLabelText("Option 1"), "Yes");
    await user.type(screen.getByLabelText("Option 2"), "Wait");
    await user.click(screen.getByRole("button", { name: "Create poll" }));
    await waitFor(() =>
      expect(m.createPoll).toHaveBeenCalledWith("c-group", {
        question: "Friday deploy?",
        options: ["Yes", "Wait"],
        allowMultiple: true,
        allowAddOptions: true,
      }),
    );

    // Forward message dialog: forward to conversation and searched user
    const msg = makeMessage({ id: "m-fwd", body: "Please share" });
    m.forwardMessage.mockResolvedValue([makeMessage({ id: "m-copy" })]);
    m.getConversation.mockResolvedValue(makeGroupConversation({ id: "c-new" }));
    rerender(
      <LocaleProvider initialLocale="en">
        <ForwardMessageDialog message={msg} open onOpenChange={vi.fn()} />
      </LocaleProvider>,
    );

    await user.click(screen.getAllByRole("button", { name: "Send" })[0]!);
    await waitFor(() =>
      expect(m.forwardMessage).toHaveBeenCalledWith("m-fwd", {
        conversationIds: ["c-group"],
      }),
    );
    expect(screen.getByText("Sent")).toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText("Search people..."),
      "charlie",
    );
    expect(await screen.findByText("Charlie Le")).toBeInTheDocument();
    const charlieRow = screen.getByText("Charlie Le").closest("div")!;
    await user.click(within(charlieRow).getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(m.forwardMessage).toHaveBeenCalledWith("m-fwd", {
        userIds: ["u-charlie"],
      }),
    );

    // GroupRenameDialog & GroupMembersRosterDialog (rendered sequentially so Radix modals don't stack)
    m.renameGroup.mockResolvedValue(
      makeGroupConversation({ title: "Platform Guild" }),
    );
    rerender(
      <LocaleProvider initialLocale="en">
        <GroupRenameDialog conversation={conv} open onOpenChange={vi.fn()} />
      </LocaleProvider>,
    );

    const nameBox = screen.getByPlaceholderText("Group name (optional)");
    await user.clear(nameBox);
    await user.type(nameBox, "Platform Guild");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.renameGroup).toHaveBeenCalledWith("c-group", "Platform Guild"),
    );

    const onKick = vi.fn();
    rerender(
      <LocaleProvider initialLocale="en">
        <GroupMembersRosterDialog
          conversation={conv}
          currentUserId={ALICE.id}
          open
          onOpenChange={vi.fn()}
          onOpenAddMembers={vi.fn()}
          onRemoveMember={onKick}
        />
      </LocaleProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Remove member" }));
    expect(onKick).toHaveBeenCalledWith({ id: "u-bob", name: "Bob Tran" });
  });

  it("opens FloatingChatWindow badge dropdown cleanly with no standalone maximize button", async () => {
    const user = userEvent.setup();
    const conv = makeGroupConversation({ theme_key: "berry" });
    m.conversations = [conv];
    m.listPinnedMessages.mockResolvedValue([
      {
        id: "p-1",
        conversation_id: conv.id,
        message_id: "m-1",
        message: makeMessage({ id: "m-1", body: "Pinned announcement" }),
        pinned_by: ALICE,
        pinned_at: "2026-12-10T10:10:00Z",
      },
    ]);

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={conv}
          currentUserId={ALICE.id}
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(
      await screen.findByText("Pinned announcement"),
    ).toBeInTheDocument();
    // Standalone Maximize2 header link button was moved inside badge dropdown
    expect(
      screen.queryByRole("link", { name: "Open in Messages" }),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("[title]")).toHaveLength(0);

    await user.click(
      screen.getByRole("button", { name: "Conversation settings" }),
    );
    const openInMsgs = await screen.findByRole("menuitem", {
      name: "Open in Messages",
    });
    expect(openInMsgs).toBeInTheDocument();
    const menuEl = openInMsgs.closest('[role="menu"]') as HTMLElement;
    expect(menuEl.getAttribute("data-side")).toBe("left");
    expect(
      screen.getByRole("menuitem", { name: "Change theme" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Nicknames" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: /Pinned messages/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "View members" }),
    ).toBeInTheDocument();

    // Opening Change theme from FloatingChatWindow previews inside modal only without altering outer chatbox until Save
    await user.click(screen.getByRole("menuitem", { name: "Change theme" }));
    await user.click(screen.getByRole("button", { name: "Pride" }));
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "pride",
    );
    expect(
      container.querySelector('[data-chat-theme="berry"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-chat-theme="pride"]'),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      container.querySelector('[data-chat-theme="berry"]'),
    ).not.toBeNull();

    // All 26 chat themes keep solid utility fallback classes on headers
    for (const theme of CHAT_THEMES) {
      expect(theme.headerBgClass).not.toMatch(/gradient/i);
    }
    for (const preset of ["phoenix", "hacker", "sakura", "ocean", "cyberpunk", "kawaii"]) {
      const hdr = getChatHeaderTheme(preset);
      expect(hdr?.headerBgClass).not.toMatch(/gradient/i);
      expect(hdr?.decorClass).not.toMatch(/gradient/i);
    }
  });

  it("renders MessengerTopBarButton with MessageCircleMore icon and standard Popover rounding", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <MessengerTopBarButton />
      </LocaleProvider>,
    );

    const trigger = screen.getByRole("button", {
      name: /1 unread conversation/,
    });
    expect(
      trigger.querySelector(".lucide-message-circle-more"),
    ).not.toBeNull();

    await user.click(trigger);
    const popover = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(popover).not.toBeNull();
    expect(popover.className).toContain("rounded-2xl");
  });

  it("renders 3-card /messages workspace layout and switches Shared media/files without extra fetches or flicker", async () => {
    const user = userEvent.setup();
    m.listConversationMedia.mockImplementation(
      async (_id: string, kind: "images" | "files") =>
        kind === "images"
          ? [
              {
                id: "img-1",
                message_id: "m-img",
                filename: "mockup.png",
                content_type: "image/png",
                size_bytes: 1024,
                is_image: true,
                content_url: "/img-1",
                created_at: "2026-12-10T10:00:00Z",
              },
            ]
          : [
              {
                id: "file-1",
                message_id: "m-file",
                filename: "budget.xlsx",
                content_type:
                  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                size_bytes: 2048,
                is_image: false,
                content_url: "/file-1",
                created_at: "2026-12-10T10:00:00Z",
              },
            ],
    );

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-group" />
      </LocaleProvider>,
    );

    expect(
      container.querySelector('[data-workspace-card="list"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-workspace-card="chat"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-workspace-card="info"]'),
    ).not.toBeNull();

    // Wait for initial media prefetch + message load to settle
    expect(await screen.findByAltText("mockup.png")).toBeInTheDocument();
    const listMsgsBefore = m.listMessages.mock.calls.length;

    // Even while background silent refresh stays pending, switching tabs shows cached items immediately without flicker or message refetch
    m.listConversationMedia.mockImplementation(() => new Promise(() => {}));
    await user.click(screen.getByRole("button", { name: "Files" }));
    expect(screen.getByText("budget.xlsx")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Media" }));
    expect(screen.getByAltText("mockup.png")).toBeInTheDocument();

    expect(m.listMessages).toHaveBeenCalledTimes(listMsgsBefore);
    expect(container.querySelectorAll("[title]")).toHaveLength(0);

    // App-matched bg-background workspace wrapper
    expect(container.firstElementChild?.className).toContain("bg-background");

    // Theme preview in MessagesWorkspace updates modal preview only, leaving center card unchanged until Save
    await user.click(screen.getByRole("button", { name: "Change theme" }));
    await user.click(screen.getByRole("button", { name: "Pride" }));
    expect(screen.getByTestId("theme-preview-card")).toHaveAttribute(
      "data-preview-theme",
      "pride",
    );
    expect(
      container
        .querySelector('[data-workspace-card="chat"]')
        ?.getAttribute("data-chat-theme"),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      container
        .querySelector('[data-workspace-card="chat"]')
        ?.getAttribute("data-chat-theme"),
    ).toBeNull();

    // Selecting Pride and clicking Save calls updateConversationTheme and upsertConversation
    m.updateConversationTheme.mockResolvedValue({
      ...makeGroupConversation({ id: "c-group", theme_key: "pride" }),
    });
    await user.click(screen.getByRole("button", { name: "Change theme" }));
    await user.click(screen.getByRole("button", { name: "Pride" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.updateConversationTheme).toHaveBeenCalledWith("c-group", "pride"),
    );
    expect(m.upsertConversation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c-group", theme_key: "pride" }),
    );
  });

  it("renders direct chat clickable profile header, 3 right-panel circular actions, and no desktop info toggle", async () => {
    const dmConv: ChatConversation = {
      id: "c-direct-ui",
      kind: "direct",
      title: null,
      avatar_url: null,
      avatar_updated_at: null,
      participants: [
        {
          user: ALICE,
          role: "member",
          joined_at: "2026-12-10T10:00:00Z",
          last_read_message_id: null,
          last_read_at: null,
        },
        {
          user: BOB,
          role: "member",
          joined_at: "2026-12-10T10:00:00Z",
          last_read_message_id: null,
          last_read_at: null,
        },
      ],
      last_message: null,
      last_message_at: "2026-12-10T10:00:00Z",
      unread_count: 0,
      muted_until: null,
      is_muted: false,
      created_at: "2026-12-10T10:00:00Z",
    };
    m.conversations = [dmConv];
    m.listConversationMedia.mockResolvedValue([]);
    m.listConversationLinks.mockResolvedValue([]);

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-direct-ui" />
      </LocaleProvider>,
    );

    const chatCard = container.querySelector('[data-workspace-card="chat"]') as HTMLElement;
    const headerLink = within(chatCard).getByRole("link", { name: /Bob Tran/ });
    expect(headerLink).toHaveAttribute("href", "/users/bob");

    const infoCard = container.querySelector('[data-workspace-card="info"]') as HTMLElement;
    expect(within(infoCard).getByRole("link", { name: "View profile" })).toHaveAttribute("href", "/users/bob");
    expect(within(infoCard).getByRole("button", { name: "Mute notifications" })).toBeInTheDocument();
    expect(within(infoCard).getByRole("button", { name: "Search" })).toBeInTheDocument();

    const desktopInfoBtn = within(chatCard).getByRole("button", {
      name: "Conversation info",
    });
    expect(desktopInfoBtn.className).toContain("lg:hidden");
  });

  it("loads and renders Shared links tab in the Right Panel with previews, empty state, and SSE link refresh", async () => {
    const user = userEvent.setup();
    const conv = makeGroupConversation({ id: "c-links" });
    m.conversations = [conv];
    m.listConversationMedia.mockResolvedValue([]);
    m.listConversationLinks.mockResolvedValue([
      {
        message_id: "m-l1",
        url: "https://instagram.com/reel/123",
        title: "Reel Video",
        description: "Desc",
        image_url: "https://cdn.example.com/reel.jpg",
        site_name: "Instagram",
        favicon_url: null,
        sender: ALICE,
        created_at: "2026-12-10T10:00:00Z",
      },
      {
        message_id: "m-l2",
        url: "https://github.com/QuanBlue/wiki-hub",
        title: null,
        description: null,
        image_url: null,
        site_name: null,
        favicon_url: "https://github.com/favicon.ico",
        sender: null,
        created_at: "2026-12-10T09:59:00Z",
      },
      {
        message_id: "m-l-thumb-no-title",
        url: "https://media.example.com/item",
        title: null,
        description: null,
        image_url: "https://media.example.com/thumb.png",
        site_name: null,
        favicon_url: null,
        sender: null,
        created_at: "2026-12-10T09:58:30Z",
      },
      {
        message_id: "m-l3",
        url: "https://plain.example.com/path",
        title: null,
        description: null,
        image_url: null,
        site_name: null,
        favicon_url: null,
        sender: null,
        created_at: "2026-12-10T09:58:00Z",
      },
      {
        message_id: "m-l-bad",
        url: "javascript:alert(1)",
        title: "Unsafe",
        description: null,
        image_url: null,
        site_name: null,
        favicon_url: null,
        sender: null,
        created_at: "2026-12-10T09:57:00Z",
      },
    ]);

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-links" />
      </LocaleProvider>,
    );

    const infoAside = container.querySelector(
      'aside[data-workspace-card="info"]',
    ) as HTMLElement;
    const linksTab = within(infoAside).getByRole("button", { name: "Links" });
    const tabsRow = linksTab.parentElement as HTMLElement;
    expect(tabsRow.className).toContain("grid-cols-3");
    expect(tabsRow.className).not.toContain("flex-wrap");
    await user.click(linksTab);

    const reelLink = await within(infoAside).findByRole("link", {
      name: /Reel Video/,
    });
    expect(reelLink).toHaveAttribute("href", "https://instagram.com/reel/123");
    expect(reelLink).toHaveAttribute("target", "_blank");
    expect(within(infoAside).getByAltText("Reel Video")).toBeInTheDocument();
    expect(
      within(infoAside).getByRole("link", { name: /github\.com/ }),
    ).toHaveAttribute("href", "https://github.com/QuanBlue/wiki-hub");
    expect(
      within(infoAside).getByRole("link", { name: /plain\.example\.com/ }),
    ).toBeInTheDocument();
    expect(
      within(infoAside).getByAltText("media.example.com"),
    ).toBeInTheDocument();
    expect(
      within(infoAside).queryByRole("link", { name: /Unsafe/ }),
    ).toBeNull();

    // Sending a message with a URL via composer triggers Shared links refresh
    const chatSection = container.querySelector(
      '[data-workspace-card="chat"]',
    ) as HTMLElement;
    const sentMsg = makeMessage({
      id: "m-sent-url",
      conversation_id: "c-links",
      body: "See https://sent.example.com",
    });
    m.sendMessage.mockResolvedValueOnce(sentMsg);
    m.listConversationLinks.mockResolvedValueOnce([
      {
        message_id: "m-sent-url",
        url: "https://sent.example.com",
        title: "Sent Link",
        description: null,
        image_url: null,
        site_name: "sent.example.com",
        favicon_url: null,
        sender: ALICE,
        created_at: "2026-12-10T10:01:00Z",
      },
    ]);
    const textbox = within(chatSection).getByRole("textbox");
    await user.type(textbox, "See https://sent.example.com{Enter}");
    expect(
      await within(infoAside).findByRole("link", { name: /Sent Link/ }),
    ).toBeInTheDocument();

    // SSE message.new with a URL refreshes Shared links without calling listConversationMedia again
    const mediaCallsBefore = m.listConversationMedia.mock.calls.length;
    m.listConversationLinks.mockResolvedValueOnce([]);
    const newUrlMsg = makeMessage({
      id: "m-sse-url",
      conversation_id: "c-links",
      body: "Updated https://docs.example.com/new",
    });
    for (const listener of m.listeners) {
      listener({
        type: "message.new",
        conversation_id: "c-links",
        message: newUrlMsg,
      });
    }
    expect(
      await within(infoAside).findByText("No shared links yet"),
    ).toBeInTheDocument();
    expect(m.listConversationMedia.mock.calls.length).toBe(mediaCallsBefore);
  });

  it("supports ArrowUp quick-editing of own messages within 5 minutes in workspace and floating chat window", async () => {
    const user = userEvent.setup();
    const conv = makeGroupConversation({ id: "c-quick-edit" });
    m.conversations = [conv];
    const recentMsg = makeMessage({
      id: "m-recent-own",
      conversation_id: conv.id,
      sender_id: ALICE.id,
      body: "Initial typo",
      created_at: new Date(Date.now() - 60_000).toISOString(),
    });
    const oldMsg = makeMessage({
      id: "m-old-own",
      conversation_id: conv.id,
      sender_id: ALICE.id,
      body: "Too old to quick edit",
      created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    });

    // 1. MessagesWorkspace: ArrowUp loads recent (<5m) own message into edit mode
    m.listMessages.mockResolvedValue({ items: [recentMsg], has_more: false });
    m.editMessage.mockResolvedValue({
      ...recentMsg,
      body: "Fixed in workspace",
      edited_at: new Date().toISOString(),
    });
    const { container, unmount } = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId={conv.id} />
      </LocaleProvider>,
    );
    expect(await screen.findByText("Initial typo")).toBeInTheDocument();
    const chatCard = container.querySelector('[data-workspace-card="chat"]') as HTMLElement;
    const wsInput = within(chatCard).getByLabelText("Aa") as HTMLTextAreaElement;
    wsInput.focus();
    fireEvent.keyDown(wsInput, { key: "ArrowUp" });
    expect(wsInput).toHaveValue("Initial typo");
    await user.clear(wsInput);
    await user.type(wsInput, "Fixed in workspace{Enter}");
    await waitFor(() =>
      expect(m.editMessage).toHaveBeenCalledWith("m-recent-own", "Fixed in workspace"),
    );

    // 2. When newest own message is > 5 minutes old, ArrowUp does nothing
    m.listMessages.mockResolvedValue({ items: [oldMsg], has_more: false });
    unmount();
    const wsExpired = render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId={conv.id} />
      </LocaleProvider>,
    );
    expect(await wsExpired.findByText("Too old to quick edit")).toBeInTheDocument();
    const wsExpiredInput = within(
      wsExpired.container.querySelector('[data-workspace-card="chat"]') as HTMLElement,
    ).getByLabelText("Aa") as HTMLTextAreaElement;
    wsExpiredInput.focus();
    fireEvent.keyDown(wsExpiredInput, { key: "ArrowUp" });
    expect(wsExpiredInput).toHaveValue("");
    wsExpired.unmount();

    // 3. FloatingChatWindow: ArrowUp quick-edits recent (<5m) own message and skips expired
    m.listMessages.mockResolvedValue({ items: [recentMsg], has_more: false });
    m.editMessage.mockResolvedValue({
      ...recentMsg,
      body: "Fixed in floating",
      edited_at: new Date().toISOString(),
    });
    const floatView = render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={conv}
          currentUserId={ALICE.id}
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );
    expect(await screen.findByText("Initial typo")).toBeInTheDocument();
    const floatInput = screen.getByLabelText("Aa") as HTMLTextAreaElement;
    floatInput.focus();
    fireEvent.keyDown(floatInput, { key: "ArrowUp" });
    expect(floatInput).toHaveValue("Initial typo");
    await user.clear(floatInput);
    await user.type(floatInput, "Fixed in floating{Enter}");
    await waitFor(() =>
      expect(m.editMessage).toHaveBeenCalledWith("m-recent-own", "Fixed in floating"),
    );

    // Expired in FloatingChatWindow also leaves input empty cleanly
    m.listMessages.mockResolvedValue({ items: [oldMsg], has_more: false });
    floatView.unmount();
    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={conv}
          currentUserId={ALICE.id}
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );
    expect(await screen.findByText("Too old to quick edit")).toBeInTheDocument();
    const floatOldInput = screen.getByLabelText("Aa") as HTMLTextAreaElement;
    floatOldInput.focus();
    fireEvent.keyDown(floatOldInput, { key: "ArrowUp" });
    expect(floatOldInput).toHaveValue("");
  });
});
