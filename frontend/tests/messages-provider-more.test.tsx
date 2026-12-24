import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  formatSystemEvent,
  MessagesProvider,
  useMessages,
} from "@/components/messages/messages-provider";
import { LocaleProvider, useTranslation } from "@/lib/i18n/context";
import type { ChatConversation, ChatMessage, Me } from "@/types/api";

const m = vi.hoisted(() => ({
  emit: null as ((env: unknown) => void) | null,
  listConversations: vi.fn(),
  getConversation: vi.fn(),
  markConversationRead: vi.fn(),
  notify: vi.fn((_n: { onClick: () => void }) => true),
  permission: vi.fn(),
  enabled: vi.fn(),
  requestPermission: vi.fn(),
  setEnabled: vi.fn(),
  refreshNotifications: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/messages/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/messages/api")>()),
  fetchChatSummary: vi.fn(),
  listConversations: m.listConversations,
  getConversation: m.getConversation,
  markConversationRead: m.markConversationRead,
  sendPresenceHeartbeat: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/messages/desktop-notify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/messages/desktop-notify")>()),
  getDesktopNotificationEnabled: m.enabled,
  getDesktopNotificationPermission: m.permission,
  requestDesktopNotificationPermission: m.requestPermission,
  setDesktopNotificationEnabled: m.setEnabled,
  showMessageDesktopNotification: m.notify,
}));

vi.mock("@/lib/messages/sound", () => ({
  getChatSoundEnabled: () => false,
  setChatSoundEnabled: vi.fn(),
  playMessageSound: vi.fn(),
}));

vi.mock("@/components/layout/notifications-provider", () => ({
  useNotifications: () => ({ refresh: m.refreshNotifications }),
}));

vi.mock("@/lib/messages/stream", () => ({
  connectMessagesStream: (cb: (env: unknown) => void) => {
    m.emit = cb;
    return { broadcastDockSync: vi.fn(), close: vi.fn() };
  },
}));

const ME = {
  id: "alice",
  username: "alice",
  full_name: "Alice Nguyen",
} as unknown as Me;

const user = (id: string, full_name: string) => ({
  id,
  username: id,
  full_name,
  avatar_url: null,
  is_online: true,
  last_active_at: null,
});

function conv(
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
    participants: [user("alice", "Alice Nguyen"), user("bob", "Bob Tran")].map(
      (u) => ({
        user: u,
        role: "member" as const,
        joined_at: "2026-12-10T03:00:00Z",
        last_read_message_id: null,
        last_read_at: null,
      }),
    ),
    ...overrides,
  };
}

function msg(id: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    conversation_id: "c1",
    sender_id: "bob",
    sender: user("bob", "Bob Tran"),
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

let ctx: ReturnType<typeof useMessages>;
function Probe() {
  const value = useMessages();
  useEffect(() => {
    ctx = value;
  });
  return <span data-testid="loaded">{String(value.conversationsLoaded)}</span>;
}

const SUMMARY = {
  chat_enabled: true,
  unread_conversations: 0,
  unread_messages: 0,
};

async function start(conversations = [conv("c1")]) {
  m.listConversations.mockResolvedValue(conversations);
  render(
    <LocaleProvider initialLocale="en">
      <MessagesProvider user={ME} initial={SUMMARY}>
        <Probe />
      </MessagesProvider>
    </LocaleProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("loaded")).toHaveTextContent("true"),
  );
  await waitFor(() => expect(m.emit).not.toBeNull());
}
const emit = (event: Record<string, unknown>) =>
  act(async () => m.emit!({ kind: "event", event }));
const receive = (message: ChatMessage) =>
  emit({
    type: "message.new",
    conversation_id: message.conversation_id,
    message,
  });
const find = (id: string) => ctx.conversations.find((c) => c.id === id);

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  m.emit = null;
  m.permission.mockReturnValue("granted");
  m.enabled.mockReturnValue(true);
  m.markConversationRead.mockResolvedValue(undefined);
  m.getConversation.mockResolvedValue(conv("c1"));
  vi.spyOn(document, "hasFocus").mockReturnValue(false);
});

describe("system event texts", () => {
  function Line({ event }: { event: Record<string, unknown> }) {
    const { t } = useTranslation();
    return <p data-testid="line">{formatSystemEvent(t, event)}</p>;
  }

  it.each([
    [
      { action: "theme_changed", theme_key: "ocean" },
      "Bob changed the theme to Ocean",
    ],
    [
      { action: "theme_changed", theme_key: null },
      "Bob reset the conversation theme to default",
    ],
    [
      { action: "nickname_changed", target_name: "Alice", nickname: "Al" },
      "Bob set the nickname for Alice to Al",
    ],
    [
      { action: "nickname_cleared", target_name: "Alice" },
      "Bob cleared the nickname for Alice",
    ],
    [{ action: "message_pinned" }, "Bob pinned a message"],
    [{ action: "message_unpinned" }, "Bob unpinned a message"],
    [{ action: "something_new" }, ""],
  ])("describes %o", (event, text) => {
    render(
      <LocaleProvider initialLocale="en">
        <Line event={{ actor_name: "Bob", ...event }} />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("line").textContent).toBe(text);
  });
});

describe("MessagesProvider", () => {
  it("picks up a permission changed in the browser when the tab gets focus", async () => {
    await start();
    expect(ctx.desktopNotifyPermission).toBe("granted");
    m.permission.mockReturnValue("denied");
    m.enabled.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(ctx.desktopNotifyPermission).toBe("denied");
    expect(ctx.desktopNotifyEnabled).toBe(false);
  });

  it("asks for permission on the first toggle, and only then switches on", async () => {
    m.permission.mockReturnValue("default");
    m.requestPermission.mockResolvedValueOnce("denied");
    await start();
    await act(async () => {
      await expect(ctx.toggleDesktopNotify()).resolves.toBe("denied");
    });
    expect(ctx.desktopNotifyPermission).toBe("denied");
    expect(m.setEnabled).not.toHaveBeenCalled();

    m.requestPermission.mockResolvedValueOnce("granted");
    await act(async () => {
      await expect(ctx.toggleDesktopNotify()).resolves.toBe("granted");
    });
    expect(m.setEnabled).toHaveBeenCalledWith(true);
  });

  it("counts pins of the right conversation and never below zero", async () => {
    await start([conv("c1"), conv("c2", { pinned_count: 4 })]);
    const pin = (is_pinned: boolean) =>
      emit({
        type: "pin.updated",
        conversation_id: "c1",
        message_id: "m1",
        is_pinned,
      });
    await pin(true);
    expect(find("c1")!.pinned_count).toBe(1);
    await pin(false);
    await pin(false);
    expect(find("c1")!.pinned_count).toBe(0);
    expect(find("c2")!.pinned_count).toBe(4);
  });

  it("applies a new theme at once, before the refreshed conversation arrives", async () => {
    await start([conv("c1", { theme_key: "berry" }), conv("c2")]);
    m.getConversation.mockRejectedValue(new Error("offline"));
    await emit({
      type: "conversation.updated",
      conversation_id: "c1",
      theme_key: "ocean",
    });
    expect(find("c1")!.theme_key).toBe("ocean");
    expect(find("c2")!.theme_key).toBeUndefined();
    await emit({
      type: "conversation.updated",
      conversation_id: "c1",
      theme_key: null,
    });
    expect(find("c1")!.theme_key).toBeNull();
    expect(m.getConversation).toHaveBeenCalledTimes(2);
  });

  it("reloads the list when a message arrives from a chat that cannot be loaded", async () => {
    await start();
    m.getConversation.mockRejectedValue(new Error("offline"));
    m.listConversations.mockResolvedValue([conv("c1"), conv("c9")]);
    await receive(msg("m1", { conversation_id: "c9" }));
    await waitFor(() => expect(find("c9")).toBeDefined());
    expect(m.notify).not.toHaveBeenCalled();
  });

  it("does not count my own message from another tab as unread", async () => {
    await start();
    await receive(
      msg("m1", { sender_id: "alice", sender: user("alice", "Alice") }),
    );
    expect(find("c1")).toMatchObject({
      unread_count: 0,
      last_message: { id: "m1" },
    });
    expect(m.notify).not.toHaveBeenCalled();
  });

  it("keeps an open, focused chat read, and counts once focus is lost", async () => {
    await start([conv("c1", { unread_count: 2 })]);
    act(() => ctx.openConversation("c1"));
    vi.mocked(document.hasFocus).mockReturnValue(true);
    await receive(msg("m1"));
    expect(find("c1")!.unread_count).toBe(0);
    expect(m.notify).not.toHaveBeenCalled();

    vi.mocked(document.hasFocus).mockReturnValue(false);
    await receive(msg("m2"));
    expect(find("c1")!.unread_count).toBe(1);
    expect(m.notify).toHaveBeenCalledTimes(1);
  });

  const GROUP = { kind: "group" as const, title: "Core" };
  const attachment = { id: "a1" } as ChatMessage["attachments"][number];
  it.each<
    [string, Partial<ChatConversation>, Partial<ChatMessage>, string, string]
  >([
    ["a direct message", {}, {}, "Bob Tran", "Hello there"],
    ["a group message", GROUP, {}, "Bob Tran · Core", "Hello there"],
    [
      "a mention in a direct chat",
      {},
      { mentions: ["alice"] },
      "Bob Tran mentioned you",
      "Hello there",
    ],
    [
      "a mention in a group",
      GROUP,
      { mentions: ["Alice"] },
      "Bob Tran mentioned you in Core",
      "Hello there",
    ],
    [
      "a mention of everyone",
      GROUP,
      { mentions: ["all"] },
      "Bob Tran mentioned everyone in Core",
      "Hello there",
    ],
    [
      "a sender without a name",
      {},
      { sender: user("bob", "") },
      "bob",
      "Hello there",
    ],
    ["an unknown sender", {}, { sender: null }, "Bob Tran", "Hello there"],
    [
      "a poll",
      {},
      { body: "", poll: { question: "Lunch?" } as ChatMessage["poll"] },
      "Bob Tran",
      "Lunch?",
    ],
    [
      "attachments",
      {},
      { body: "", attachments: [attachment] },
      "Bob Tran",
      "[1]",
    ],
    [
      "a NAS file",
      {},
      { body: "", nas_share: { name: "a.pdf" } as ChatMessage["nas_share"] },
      "Bob Tran",
      "a.pdf",
    ],
    [
      "a wiki page",
      {},
      {
        body: "",
        shared_page: { title: "Runbook" } as ChatMessage["shared_page"],
      },
      "Bob Tran",
      "Runbook",
    ],
    ["an empty message", {}, { body: "" }, "Bob Tran", "WikiHub"],
  ])("announces %s", async (_name, conversation, message, title, body) => {
    await start([conv("c1", conversation)]);
    await receive(msg("m1", message));
    expect(m.notify).toHaveBeenCalledTimes(1);
    expect(m.notify).toHaveBeenCalledWith(
      expect.objectContaining({ messageId: "m1", title, body }),
    );
    expect(m.refreshNotifications).toHaveBeenCalledTimes(
      message.mentions ? 1 : 0,
    );
  });

  it("opens the chat from the desktop notification", async () => {
    await start();
    await receive(msg("m1"));
    act(() => ctx.minimizeWindow("c1"));
    expect(ctx.openWindowIds).toEqual([]);
    act(() => m.notify.mock.calls[0]![0].onClick());
    expect(ctx.openWindowIds).toEqual(["c1"]);
    expect(ctx.minimizedIds).toEqual([]);
  });
});
