import { useEffect } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  formatSystemEvent,
  getConversationDisplayName,
  getOtherDirectParticipant,
  getParticipantDisplayName,
  getParticipantReadSummary,
  MessagesProvider,
  useMessages,
} from "@/components/messages/messages-provider";
import type { ChatConversation, ChatMessage, ChatSummary, Me } from "@/types/api";

const navMock = vi.hoisted(() => ({
  pathname: "/",
  routerPush: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navMock.pathname,
  useRouter: () => ({ push: navMock.routerPush }),
}));

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  listeners = new Map<string, Set<(ev: MessageEvent<string>) => void>>();
  onerror: ((ev: Event) => void) | null = null;
  closed = false;

  constructor(_url: string, _init?: EventSourceInit) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, cb: (ev: MessageEvent<string>) => void) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(cb);
  }

  emit(type: string, payload: unknown) {
    const ev = { data: JSON.stringify(payload) } as MessageEvent<string>;
    for (const cb of this.listeners.get(type) ?? []) {
      cb(ev);
    }
  }

  close() {
    this.closed = true;
  }
}

class FakeBroadcastChannel {
  static channels: FakeBroadcastChannel[] = [];
  name: string;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  closed = false;

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.channels.push(this);
  }

  postMessage(data: unknown) {
    for (const ch of FakeBroadcastChannel.channels) {
      if (ch !== this && !ch.closed && ch.name === this.name) {
        ch.onmessage?.({ data } as MessageEvent);
      }
    }
  }

  close() {
    this.closed = true;
  }
}

function jsonRes(data: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: status === 204 ? undefined : { "content-type": "application/json" },
  });
}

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

const DEFAULT_SUMMARY: ChatSummary = {
  chat_enabled: true,
  unread_conversations: 0,
  unread_messages: 0,
};

function makeConv(id: string, overrides: Partial<ChatConversation> = {}): ChatConversation {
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
    body: "Hello",
    system_event: null,
    reply_to_id: null,
    reply_to: null,
    shared_page: null,
    attachments: [],
    reactions: [],
    edited_at: null,
    deleted_at: null,
    created_at: "2026-12-10T04:05:00Z",
    ...overrides,
  };
}

let ctxRef: ReturnType<typeof useMessages>;

function Probe() {
  const ctx = useMessages();
  useEffect(() => {
    ctxRef = ctx;
  });
  return (
    <div>
      <span data-testid="enabled">{String(ctx.chatEnabled)}</span>
      <span data-testid="loaded">{String(ctx.conversationsLoaded)}</span>
      <span data-testid="unread">{ctx.summary.unread_conversations}</span>
      <span data-testid="convs">{ctx.conversations.map((c) => c.id).join(",")}</span>
      <span data-testid="open">{ctx.openWindowIds.join(",")}</span>
      <span data-testid="min">{ctx.minimizedIds.join(",")}</span>
      <span data-testid="sound">{String(ctx.soundEnabled)}</span>
      <span data-testid="typing">
        {(ctx.typingByConversation.c1 ?? []).map((u) => u.username).join(",")}
      </span>
      <span data-testid="bob-online">
        {String(ctx.presenceByUser["u-bob"]?.is_online ?? false)}
      </span>
    </div>
  );
}

describe("MessagesProvider helpers and default context", () => {
  it("exercises default context fallback functions outside provider", async () => {
    render(<Probe />);
    ctxRef.setActiveWorkspaceConversationId("c1");
    ctxRef.setSoundEnabled(false);
    await expect(ctxRef.toggleDesktopNotify()).resolves.toBe("default");
    await expect(ctxRef.requestDesktopNotify()).resolves.toBe("default");
    await expect(ctxRef.openDirectChat("u2")).resolves.toBeNull();
    ctxRef.openConversation("c1");
    ctxRef.minimizeWindow("c1");
    ctxRef.closeWindow("c1");
    await ctxRef.markConversationRead("c1");
    await expect(ctxRef.toggleMute("c1", null)).resolves.toBeNull();
    ctxRef.sendTyping("c1", true);
    await ctxRef.refreshConversations();
    await ctxRef.refreshSummary();
    ctxRef.upsertConversation(makeConv("c1"));
    ctxRef.removeConversation("c1");
    const unsub = ctxRef.subscribeEvents(() => {});
    unsub();
    expect(screen.getByTestId("enabled")).toHaveTextContent("false");
  });

  it("covers participant, display name, system event, and read summary helpers", () => {
    const groupConv = makeConv("g1", { kind: "group", title: "  " });
    expect(getOtherDirectParticipant(groupConv, "u-me")).toBeNull();
    expect(getConversationDisplayName(groupConv, "u-me")).toBe("Group chat");
    expect(
      getConversationDisplayName(
        makeConv("g2", { kind: "group", title: "Platform" }),
        "u-me",
      ),
    ).toBe("Platform");

    const emptyDirect = makeConv("d-empty", { participants: [] });
    expect(getOtherDirectParticipant(emptyDirect, "u-me")).toBeNull();
    expect(getConversationDisplayName(emptyDirect, "u-me")).toBe("Conversation");

    const onlyMeDirect = makeConv("d-me", {
      participants: [
        {
          user: {
            id: "u-me",
            username: "alice",
            full_name: "",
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
    });
    expect(getOtherDirectParticipant(onlyMeDirect, "u-me")?.user.id).toBe("u-me");
    expect(getConversationDisplayName(onlyMeDirect, "u-me")).toBe("alice");

    const t = (key: string, vars?: Record<string, string | number>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key;

    expect(getParticipantDisplayName(null)).toBe("");
    // Events stored before a field existed still read as a sentence.
    for (const [event, expected] of [
      [{}, ""],
      [{ action: "group_created" }, 'messages.sysGroupCreated:{"actor":"","title":""}'],
      [{ action: "title_changed" }, 'messages.sysTitleChanged:{"actor":"","title":""}'],
      [{ action: "member_removed" }, 'messages.sysMemberRemoved:{"actor":"","name":""}'],
      [
        { action: "nickname_changed" },
        'messages.sysNicknameChanged:{"actor":"","target":"","nickname":""}',
      ],
      [{ action: "nickname_cleared" }, 'messages.sysNicknameCleared:{"actor":"","target":""}'],
    ] as const) {
      expect(formatSystemEvent(t, event)).toBe(expected);
    }
    expect(formatSystemEvent(t, null)).toBe("");
    expect(formatSystemEvent(t, { action: "unknown" })).toBe("");
    expect(
      formatSystemEvent(t, { action: "group_created", actor_name: "Alice", title: "Eng" }),
    ).toContain("messages.sysGroupCreated");
    expect(
      formatSystemEvent(t, { action: "title_changed", actor_name: "Alice", title: "Core" }),
    ).toContain("messages.sysTitleChanged");
    expect(
      formatSystemEvent(t, {
        action: "member_added",
        actor_name: "Alice",
        target_names: ["Bob", "Chi"],
      }),
    ).toContain("Bob, Chi");
    expect(
      formatSystemEvent(t, {
        action: "member_added",
        actor_name: "Alice",
        target_names: "not-an-array",
      }),
    ).toContain('names":""');
    expect(
      formatSystemEvent(t, {
        action: "member_removed",
        actor_name: "Alice",
        target_name: "Bob",
      }),
    ).toContain("messages.sysMemberRemoved");
    expect(
      formatSystemEvent(t, { action: "member_left", actor_name: "Bob" }),
    ).toContain("messages.sysMemberLeft");

    const readConv = makeConv("c-read", {
      participants: [
        {
          user: {
            id: "u-me",
            username: "alice",
            full_name: "Alice",
            avatar_url: null,
            is_online: true,
            last_active_at: null,
          },
          role: "member",
          joined_at: "2026-12-10T03:00:00Z",
          last_read_message_id: "m1",
          last_read_at: "2026-12-10T04:00:00Z",
        },
        {
          user: {
            id: "u-bob",
            username: "bob",
            full_name: "Bob",
            avatar_url: null,
            is_online: true,
            last_active_at: null,
          },
          role: "member",
          joined_at: "2026-12-10T03:00:00Z",
          last_read_message_id: "m1",
          last_read_at: "2026-12-10T04:00:00Z",
        },
      ],
    });
    expect(getParticipantReadSummary(readConv, "m1", "u-me")).toHaveLength(1);
  });
});

describe("MessagesProvider full integration (unmocked api/stream/sound)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    FakeEventSource.instances = [];
    FakeBroadcastChannel.channels = [];
    navMock.pathname = "/";
    navMock.routerPush.mockReset();
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("handles disabled state guards and quick unmount cleanup", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => jsonRes([]));
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY} disabled>
        <Probe />
      </MessagesProvider>,
    );

    await ctxRef.refreshSummary();
    await ctxRef.refreshConversations();
    ctxRef.openConversation("c1");
    await expect(ctxRef.openDirectChat("u-bob")).resolves.toBeNull();
    await ctxRef.markConversationRead("c1");
    await expect(ctxRef.toggleMute("c1", null)).resolves.toBeNull();
    ctxRef.sendTyping("c1", true);
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();

    // Enabled provider unmounted immediately before microtask resolves hits `if (!active) return`
    const view = render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );
    view.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  });

  it("covers dock persistence, sorting, heartbeat, typing pruning, stream events, sound, and actions", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));

    const audioSpy = vi.fn(() => {
      throw new Error("no audio");
    });
    (window as unknown as { AudioContext?: unknown }).AudioContext = audioSpy;

    // Seed invalid JSON in dock localStorage to exercise loadDockState catch
    window.localStorage.setItem("wikihub:chat-dock:u-me", "{broken");

    const c1 = makeConv("c1", {
      last_message_at: null,
      created_at: "2026-12-10T02:00:00Z",
      last_message: makeMsg("m1"),
      unread_count: 1,
    });
    const c2 = makeConv("c2", {
      last_message_at: "2026-12-10T03:00:00Z",
      is_muted: true,
      unread_count: 3,
      last_message: makeMsg("m2", { conversation_id: "c2" }),
    });
    const c3 = makeConv("c3", {
      last_message_at: "2026-12-10T05:00:00Z",
      last_message: makeMsg("m3", { conversation_id: "c3" }),
    });

    let failSummary = false;
    let failList = false;
    let failHeartbeat = false;
    let failMarkRead = false;
    let failGetConv = false;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/messages/summary")) {
        if (failSummary) throw new Error("summary err");
        return jsonRes({ chat_enabled: true, unread_conversations: 4, unread_messages: 9 });
      }
      if (url.includes("/messages/conversations?") || url.endsWith("/messages/conversations")) {
        if (failList) throw new Error("list err");
        return jsonRes([c1, c2]);
      }
      if (url.endsWith("/presence/heartbeat")) {
        if (failHeartbeat) throw new Error("hb err");
        return jsonRes(null, 204);
      }
      if (url.endsWith("/conversations/c3")) {
        if (failGetConv) throw new Error("conv err");
        return jsonRes(c3);
      }
      if (url.endsWith("/conversations/c-bad")) {
        throw new Error("not found");
      }
      if (url.endsWith("/read")) {
        if (failMarkRead) throw new Error("read err");
        return jsonRes(null, 204);
      }
      if (url.endsWith("/mute")) {
        const body = JSON.parse(String(init?.body)) as { muted_until: string | null };
        return jsonRes({ ...c1, is_muted: body.muted_until !== null, muted_until: body.muted_until });
      }
      if (url.endsWith("/typing")) {
        throw new Error("typing err");
      }
      return jsonRes(c3);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId("loaded")).toHaveTextContent("true");
    // c2 is muted so only c1 counts toward unread summary
    expect(screen.getByTestId("unread")).toHaveTextContent("1");
    expect(screen.getByTestId("convs")).toHaveTextContent("c2,c1");

    // Subscribe to events
    const receivedEvents: unknown[] = [];
    const unsubscribe = ctxRef.subscribeEvents((ev) => receivedEvents.push(ev));

    // Sound toggle
    act(() => {
      ctxRef.setSoundEnabled(false);
    });
    expect(screen.getByTestId("sound")).toHaveTextContent("false");
    act(() => {
      ctxRef.setSoundEnabled(true);
    });
    expect(screen.getByTestId("sound")).toHaveTextContent("true");

    // refreshSummary success and error
    await act(async () => {
      await ctxRef.refreshSummary();
    });
    expect(screen.getByTestId("unread")).toHaveTextContent("4");
    failSummary = true;
    await act(async () => {
      await ctxRef.refreshSummary();
    });
    failSummary = false;

    // refreshConversations error
    failList = true;
    await act(async () => {
      await ctxRef.refreshConversations();
    });
    failList = false;

    // Heartbeat interval: visible succeeds, visible + error caught, hidden skipped
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    failHeartbeat = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    const hbCountBeforeHidden = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("heartbeat"),
    ).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    const hbCountAfterHidden = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("heartbeat"),
    ).length;
    expect(hbCountAfterHidden).toBe(hbCountBeforeHidden);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });

    // sendTyping catches rejection
    act(() => {
      ctxRef.sendTyping("c1", true);
    });

    // toggleMute updates existing conversation
    await act(async () => {
      await ctxRef.toggleMute("c1", "2026-12-11T00:00:00Z");
    });
    await act(async () => {
      await ctxRef.toggleMute("c1", null);
    });

    // markConversationRead fallback messageId and error fallback to refreshSummary
    failMarkRead = true;
    await act(async () => {
      await ctxRef.markConversationRead("c1");
    });
    expect(screen.getByTestId("unread")).toHaveTextContent("4");
    failMarkRead = false;

    // openConversation on /messages pushes route; on desktop fetches missing conv
    navMock.pathname = "/messages";
    rerender(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );
    act(() => {
      ctxRef.openConversation("c1");
    });
    expect(navMock.routerPush).toHaveBeenCalledWith("/messages?c=c1");

    navMock.pathname = "/";
    rerender(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );
    act(() => {
      ctxRef.openConversation("c3");
      ctxRef.openConversation("c-bad");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("convs")).toHaveTextContent("c3,c2,c1");

    // Stream events via FakeEventSource
    const es = FakeEventSource.instances[0]!;

    // Presence
    act(() => {
      es.emit("presence", {
        type: "presence",
        user_id: "u-bob",
        is_online: true,
        last_active_at: null,
      });
    });
    expect(screen.getByTestId("bob-online")).toHaveTextContent("true");

    // Typing: self ignored, bob added, bob pruned by timer, then bob cleared via is_typing=false
    act(() => {
      es.emit("typing", {
        type: "typing",
        conversation_id: "c1",
        user_id: "u-me",
        username: "alice",
        full_name: "Alice",
        is_typing: true,
      });
      es.emit("typing", {
        type: "typing",
        conversation_id: "c1",
        user_id: "u-bob",
        username: "bob",
        full_name: "Bob",
        is_typing: true,
      });
    });
    expect(screen.getByTestId("typing")).toHaveTextContent("bob");

    // Advance 6s so typing expiry timer prunes bob
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(screen.getByTestId("typing")).toHaveTextContent("");

    // Typing on -> off explicitly
    act(() => {
      es.emit("typing", {
        type: "typing",
        conversation_id: "c1",
        user_id: "u-bob",
        username: "bob",
        full_name: "Bob",
        is_typing: true,
      });
      es.emit("typing", {
        type: "typing",
        conversation_id: "c1",
        user_id: "u-bob",
        username: "bob",
        full_name: "Bob",
        is_typing: false,
      });
    });
    expect(screen.getByTestId("typing")).toHaveTextContent("");

    // read_receipt
    act(() => {
      es.emit("read_receipt", {
        type: "read_receipt",
        conversation_id: "c1",
        user_id: "u-bob",
        last_read_message_id: "m1",
        last_read_at: "2026-12-10T06:00:00Z",
      });
    });

    // message.new on unknown conversation triggers refreshConversations
    act(() => {
      es.emit("message.new", {
        type: "message.new",
        conversation_id: "c-unknown",
        message: makeMsg("m-u", { conversation_id: "c-unknown" }),
      });
    });

    // message.new while actively viewing in open dock (c3 is open)
    act(() => {
      es.emit("message.new", {
        type: "message.new",
        conversation_id: "c3",
        message: makeMsg("m3b", { conversation_id: "c3" }),
      });
    });

    // message.new while actively viewing in /messages workspace
    navMock.pathname = "/messages";
    rerender(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );
    act(() => {
      ctxRef.setActiveWorkspaceConversationId("c1");
    });
    act(() => {
      es.emit("message.new", {
        type: "message.new",
        conversation_id: "c1",
        message: makeMsg("m1b"),
      });
    });
    navMock.pathname = "/";
    rerender(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );

    // message.new when NOT viewing & unmuted & sound on -> plays sound and auto-opens c1
    act(() => {
      es.emit("message.new", {
        type: "message.new",
        conversation_id: "c1",
        message: makeMsg("m1c"),
      });
    });
    expect(audioSpy).toHaveBeenCalled();
    expect(screen.getByTestId("open")).toHaveTextContent("c1");

    // message.updated and message.deleted
    act(() => {
      es.emit("message.updated", {
        type: "message.updated",
        conversation_id: "c1",
        message: makeMsg("m1c", { body: "Edited!" }),
      });
      es.emit("message.deleted", {
        type: "message.deleted",
        conversation_id: "c1",
        message: makeMsg("m1c", { deleted_at: "2026-12-10T06:01:00Z" }),
      });
      // default case (reaction.updated)
      es.emit("reaction.updated", {
        type: "reaction.updated",
        conversation_id: "c1",
        message_id: "m1c",
        reactions: [],
      });
    });

    // conversation.updated fetch + error + removed
    act(() => {
      es.emit("conversation.updated", {
        type: "conversation.updated",
        conversation_id: "c3",
      });
    });
    failGetConv = true;
    act(() => {
      es.emit("conversation.updated", {
        type: "conversation.updated",
        conversation_id: "c3",
      });
    });
    failGetConv = false;
    act(() => {
      es.emit("conversation.updated", {
        type: "conversation.updated",
        conversation_id: "c3",
        removed: true,
      });
    });
    expect(screen.getByTestId("convs")).not.toContainHTML("c3");

    // BroadcastChannel dock-sync and resync envelopes from another tab
    const peerChannel = new FakeBroadcastChannel("wikihub:messages");
    act(() => {
      peerChannel.postMessage({
        sender: "tab-2",
        envelope: { kind: "dock-sync", openIds: ["c1"], minimizedIds: ["c2"] },
      });
      peerChannel.postMessage({
        sender: "tab-2",
        envelope: { kind: "resync" },
      });
    });
    expect(screen.getByTestId("open")).toHaveTextContent("c1");
    expect(screen.getByTestId("min")).toHaveTextContent("c2");
    expect(receivedEvents).toContainEqual({ type: "resync" });
    unsubscribe();

    // Storage setItem error
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    act(() => {
      ctxRef.closeWindow("c1");
    });
  });

  it("loads valid and malformed dock arrays from localStorage on mount", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes([])));

    window.localStorage.setItem(
      "wikihub:chat-dock:u-me",
      JSON.stringify({ openIds: ["c1", 99], minimizedIds: ["c2", false] }),
    );
    const v1 = render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("open")).toHaveTextContent("c1");
    expect(screen.getByTestId("min")).toHaveTextContent("c2");
    v1.unmount();

    window.localStorage.setItem(
      "wikihub:chat-dock:u-me",
      JSON.stringify({ openIds: "not-array", minimizedIds: 123 }),
    );
    render(
      <MessagesProvider user={ME} initial={DEFAULT_SUMMARY}>
        <Probe />
      </MessagesProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("open")).toHaveTextContent("");
    expect(screen.getByTestId("min")).toHaveTextContent("");
  });
});
