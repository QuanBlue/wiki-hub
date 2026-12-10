import { useEffect } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  MessagesProvider,
  useMessages,
} from "@/components/messages/messages-provider";
import type {
  ChatConversation,
  ChatMessage,
  ChatSummary,
  Me,
} from "@/types/api";

const m = vi.hoisted(() => ({
  pathname: "/",
  routerPush: vi.fn(),
  streamCallback: null as ((env: unknown) => void) | null,
  streamClose: vi.fn(),
  broadcastDockSync: vi.fn(),
  fetchChatSummary: vi.fn(),
  listConversations: vi.fn(),
  getConversation: vi.fn(),
  openOrCreateDirect: vi.fn(),
  markConversationRead: vi.fn(),
  muteConversation: vi.fn(),
  sendPresenceHeartbeat: vi.fn(),
  sendTyping: vi.fn(),
  getChatSoundEnabled: vi.fn(() => true),
  setChatSoundEnabled: vi.fn(),
  playMessageSound: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => m.pathname,
  useRouter: () => ({ push: m.routerPush }),
}));

vi.mock("@/lib/messages/api", () => ({
  fetchChatSummary: m.fetchChatSummary,
  listConversations: m.listConversations,
  getConversation: m.getConversation,
  openOrCreateDirect: m.openOrCreateDirect,
  markConversationRead: m.markConversationRead,
  muteConversation: m.muteConversation,
  sendPresenceHeartbeat: m.sendPresenceHeartbeat,
  sendTyping: m.sendTyping,
}));

vi.mock("@/lib/messages/sound", () => ({
  getChatSoundEnabled: m.getChatSoundEnabled,
  setChatSoundEnabled: m.setChatSoundEnabled,
  playMessageSound: m.playMessageSound,
}));

vi.mock("@/lib/messages/stream", () => ({
  connectMessagesStream: (cb: (env: unknown) => void) => {
    m.streamCallback = cb;
    return {
      broadcastDockSync: m.broadcastDockSync,
      close: m.streamClose,
    };
  },
}));

const ME = {
  id: "u-me",
  username: "alice",
  full_name: "Alice Nguyen",
  email: "alice@example.com",
  is_superuser: false,
  is_active: true,
  avatar_url: null,
  global_permissions: [],
  impersonator: null,
} as unknown as Me;

function makeConv(
  id: string,
  overrides: Partial<ChatConversation> = {},
): ChatConversation {
  return {
    id,
    kind: "direct",
    title: null,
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
        role: "member",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
      {
        user: {
          id: "u-bob",
          username: "bob",
          full_name: "Bob Tran",
          avatar_url: null,
          is_online: false,
          last_active_at: "2026-12-10T03:50:00Z",
        },
        role: "member",
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      },
    ],
    ...overrides,
  };
}

function makeMsg(id: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    conversation_id: "c1",
    sender_id: "u-bob",
    sender: {
      id: "u-bob",
      username: "bob",
      full_name: "Bob Tran",
      avatar_url: null,
      is_online: true,
      last_active_at: null,
    },
    kind: "text",
    body: "Hello there",
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    attachments: [],
    reactions: [],
    created_at: "2026-12-10T04:05:00Z",
    edited_at: null,
    deleted_at: null,
    ...overrides,
  };
}

let apiRef: ReturnType<typeof useMessages>;

function Probe() {
  const ctx = useMessages();
  useEffect(() => {
    apiRef = ctx;
  });
  return (
    <div>
      <span data-testid="enabled">{String(ctx.chatEnabled)}</span>
      <span data-testid="unread">{ctx.summary.unread_conversations}</span>
      <span data-testid="open">{ctx.openWindowIds.join(",")}</span>
      <span data-testid="min">{ctx.minimizedIds.join(",")}</span>
      <span data-testid="conv-count">{ctx.conversations.length}</span>
      <span data-testid="typing">
        {(ctx.typingByConversation.c1 ?? []).map((u) => u.username).join(",")}
      </span>
      <span data-testid="bob-online">
        {String(ctx.presenceByUser["u-bob"]?.is_online ?? false)}
      </span>
    </div>
  );
}

const DEFAULT_SUMMARY: ChatSummary = {
  chat_enabled: true,
  unread_conversations: 0,
  unread_messages: 0,
};

describe("MessagesProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    m.pathname = "/";
    m.streamCallback = null;
    m.listConversations.mockResolvedValue([makeConv("c1")]);
    m.fetchChatSummary.mockResolvedValue(DEFAULT_SUMMARY);
    m.markConversationRead.mockResolvedValue(undefined);
    m.sendPresenceHeartbeat.mockResolvedValue(undefined);
    m.sendTyping.mockResolvedValue(undefined);
    m.openOrCreateDirect.mockResolvedValue(makeConv("c2"));
    m.getConversation.mockResolvedValue(makeConv("c2"));
  });

  it("skips stream and heartbeat when disabled or impersonating", async () => {
    render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY} disabled>
        <Probe />
      </MessagesProvider>,
    );

    expect(screen.getByTestId("enabled")).toHaveTextContent("false");
    expect(m.listConversations).not.toHaveBeenCalled();
    expect(m.sendPresenceHeartbeat).not.toHaveBeenCalled();
    expect(m.streamCallback).toBeNull();
  });

  it("loads conversations, opens direct chats in dock, and handles minimize/close", async () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });

    render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("conv-count")).toHaveTextContent("1"),
    );

    await act(async () => {
      await apiRef.openDirectChat("u-bob");
    });

    expect(m.openOrCreateDirect).toHaveBeenCalledWith("u-bob");
    expect(screen.getByTestId("open")).toHaveTextContent("c2");
    expect(m.broadcastDockSync).toHaveBeenCalledWith(["c2"], []);

    act(() => {
      apiRef.minimizeWindow("c2");
    });
    expect(screen.getByTestId("open")).toHaveTextContent("");
    expect(screen.getByTestId("min")).toHaveTextContent("c2");

    act(() => {
      apiRef.closeWindow("c2");
    });
    expect(screen.getByTestId("min")).toHaveTextContent("");
  });

  it("navigates to /messages on mobile viewports instead of opening dock windows", async () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 500,
    });

    render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );

    await waitFor(() => expect(m.listConversations).toHaveBeenCalled());

    act(() => {
      apiRef.openConversation("c1");
    });
    expect(m.routerPush).toHaveBeenCalledWith("/messages?c=c1");
  });

  it("processes stream presence, typing, and incoming message events", async () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });

    render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("conv-count")).toHaveTextContent("1"),
    );
    expect(m.streamCallback).not.toBeNull();

    act(() => {
      m.streamCallback?.({
        kind: "event",
        event: {
          type: "presence",
          user_id: "u-bob",
          is_online: true,
          last_active_at: null,
        },
      });
    });
    expect(screen.getByTestId("bob-online")).toHaveTextContent("true");

    act(() => {
      m.streamCallback?.({
        kind: "event",
        event: {
          type: "typing",
          conversation_id: "c1",
          user_id: "u-bob",
          username: "bob",
          full_name: "Bob Tran",
          is_typing: true,
        },
      });
    });
    expect(screen.getByTestId("typing")).toHaveTextContent("bob");

    act(() => {
      m.streamCallback?.({
        kind: "event",
        event: {
          type: "message.new",
          conversation_id: "c1",
          message: makeMsg("m1"),
        },
      });
    });

    expect(screen.getByTestId("typing")).toHaveTextContent("");
    expect(screen.getByTestId("unread")).toHaveTextContent("1");
    expect(screen.getByTestId("min")).toHaveTextContent("c1");
    expect(m.playMessageSound).toHaveBeenCalledTimes(1);

    await act(async () => {
      await apiRef.markConversationRead("c1", "m1");
    });
    expect(m.markConversationRead).toHaveBeenCalledWith("c1", "m1");
    expect(screen.getByTestId("unread")).toHaveTextContent("0");
  });
});
