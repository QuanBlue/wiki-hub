import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FloatingChatWindow } from "@/components/messages/floating-chat-window";
import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { ApiError } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage, ChatUser, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  toastError: vi.fn(),
  listMessages: vi.fn(),
  listConversationMedia: vi.fn(),
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  capturedComposerProps: null as null | {
    onSend: (payload: {
      body: string;
      replyToId?: string | null;
      sharedPageId?: string | null;
      files: File[];
    }) => Promise<void>;
    onSaveEdit: (messageId: string, body: string) => Promise<void>;
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/messages",
}));

vi.mock("sonner", () => ({
  toast: { error: m.toastError, success: vi.fn() },
}));

vi.mock("@/lib/messages/api", () => ({
  listMessages: m.listMessages,
  listConversationMedia: m.listConversationMedia,
  searchMessages: vi.fn().mockResolvedValue([]),
  searchChatUsers: vi.fn().mockResolvedValue([]),
  sendMessage: m.sendMessage,
  editMessage: m.editMessage,
  unsendMessage: vi.fn(),
  toggleReaction: vi.fn(),
  renameGroup: vi.fn(),
  uploadGroupAvatar: vi.fn(),
  removeOrLeaveGroupMember: vi.fn(),
  getConversation: vi.fn(),
  createGroupConversation: vi.fn(),
  addGroupMembers: vi.fn(),
}));

vi.mock("@/components/messages/message-composer", () => ({
  MessageComposer: (props: {
    onSend: (payload: {
      body: string;
      replyToId?: string | null;
      sharedPageId?: string | null;
      files: File[];
    }) => Promise<void>;
    onSaveEdit: (messageId: string, body: string) => Promise<void>;
  }) => {
    m.capturedComposerProps = props;
    return <div data-testid="composer-stub" />;
  },
}));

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

const CONV: ChatConversation = {
  id: "c-1",
  kind: "group",
  title: "Core",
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
  ],
};

const MSG: ChatMessage = {
  id: "m1",
  conversation_id: "c-1",
  sender_id: "u-me",
  sender: ALICE,
  kind: "text",
  body: "Hello",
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
      conversations: [CONV],
      conversationsLoaded: true,
      typingByConversation: {},
      presenceByUser: {},
      openWindowIds: [],
      minimizedIds: [],
      soundEnabled: true,
      activeWorkspaceConversationId: null,
      setActiveWorkspaceConversationId: vi.fn(),
      setSoundEnabled: vi.fn(),
      openDirectChat: vi.fn(),
      openConversation: vi.fn(),
      minimizeWindow: vi.fn(),
      closeWindow: vi.fn(),
      markConversationRead: vi.fn().mockResolvedValue(undefined),
      toggleMute: vi.fn(),
      sendTyping: vi.fn(),
      refreshConversations: vi.fn().mockResolvedValue(undefined),
      refreshSummary: vi.fn().mockResolvedValue(undefined),
      upsertConversation: vi.fn(),
      removeConversation: vi.fn(),
      subscribeEvents: () => () => undefined,
    }),
  };
});

describe("Composer error rethrows in FloatingChatWindow and MessagesWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.capturedComposerProps = null;
    m.listMessages.mockResolvedValue({ items: [MSG], has_more_before: false });
    m.listConversationMedia.mockResolvedValue([]);
  });

  it("toasts and rethrows send/edit errors in FloatingChatWindow", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <FloatingChatWindow
          conversation={CONV}
          currentUserId="u-me"
          onMinimize={vi.fn()}
          onClose={vi.fn()}
        />
      </LocaleProvider>,
    );

    await waitFor(() => expect(m.capturedComposerProps).not.toBeNull());
    const { onSend, onSaveEdit } = m.capturedComposerProps!;

    m.sendMessage.mockRejectedValueOnce(
      new ApiError(500, "err", "Mini send failed"),
    );
    await expect(
      onSend({ body: "hi", files: [] }),
    ).rejects.toThrow("Mini send failed");
    expect(m.toastError).toHaveBeenCalledWith("Mini send failed");

    m.editMessage.mockRejectedValueOnce(
      new ApiError(400, "err", "Mini edit failed"),
    );
    await expect(onSaveEdit("m1", "updated")).rejects.toThrow(
      "Mini edit failed",
    );
    expect(m.toastError).toHaveBeenCalledWith("Mini edit failed");
  });

  it("toasts and rethrows send/edit errors in MessagesWorkspace", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <MessagesWorkspace initialConversationId="c-1" />
      </LocaleProvider>,
    );

    expect(await screen.findByText("Hello")).toBeInTheDocument();
    await waitFor(() => expect(m.capturedComposerProps).not.toBeNull());
    const { onSend, onSaveEdit } = m.capturedComposerProps!;

    m.sendMessage.mockRejectedValueOnce(
      new ApiError(500, "err", "Workspace send failed"),
    );
    await expect(
      onSend({ body: "hi", files: [] }),
    ).rejects.toThrow("Workspace send failed");
    expect(m.toastError).toHaveBeenCalledWith("Workspace send failed");

    m.editMessage.mockRejectedValueOnce(
      new ApiError(400, "err", "Workspace edit failed"),
    );
    await expect(onSaveEdit("m1", "updated")).rejects.toThrow(
      "Workspace edit failed",
    );
    expect(m.toastError).toHaveBeenCalledWith("Workspace edit failed");
  });
});
