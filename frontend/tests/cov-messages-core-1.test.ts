import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addGroupMembers,
  createGroupConversation,
  editMessage,
  fetchChatSummary,
  getConversation,
  listConversationLinks,
  listConversationMedia,
  listConversations,
  listMessages,
  markConversationRead,
  muteConversation,
  openOrCreateDirect,
  removeOrLeaveGroupMember,
  renameGroup,
  searchChatUsers,
  searchMessages,
  sendMessage,
  sendPresenceHeartbeat,
  sendTyping,
  toggleReaction,
  unsendMessage,
  uploadGroupAvatar,
} from "@/lib/messages/api";
import {
  QUICK_EDIT_WINDOW_MS,
  findRecentEditableMessage,
  formatConversationPreview,
  formatPresenceLabel,
} from "@/lib/messages/format";
import { DEFAULT_CHAT_SUMMARY, getChatSummary } from "@/lib/messages/server";
import {
  getChatSoundEnabled,
  playMessageSound,
  setChatSoundEnabled,
} from "@/lib/messages/sound";
import {
  connectMessagesStream,
  type StreamEnvelope,
} from "@/lib/messages/stream";
import type { ChatConversation, ChatMessage, ChatUser } from "@/types/api";

const cookieGetMock = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: cookieGetMock,
  }),
}));

function jsonRes(data: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: status === 204 ? undefined : { "content-type": "application/json" },
  });
}

function makeUser(overrides: Partial<ChatUser> = {}): ChatUser {
  return {
    id: "u1",
    username: "alice",
    full_name: "Alice Nguyen",
    avatar_url: null,
    is_online: false,
    last_active_at: null,
    ...overrides,
  };
}

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "m1",
    conversation_id: "c1",
    sender_id: "u2",
    sender: makeUser({ id: "u2", username: "bob", full_name: "Bob Tran" }),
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
    created_at: "2026-12-10T04:00:00Z",
    ...overrides,
  };
}

function makeConv(overrides: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id: "c1",
    kind: "direct",
    title: null,
    avatar_url: null,
    avatar_updated_at: null,
    participants: [],
    last_message: null,
    last_message_at: null,
    unread_count: 0,
    muted_until: null,
    is_muted: false,
    created_at: "2026-12-10T04:00:00Z",
    ...overrides,
  };
}

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  url: string;
  withCredentials?: boolean;
  listeners = new Map<string, Set<(ev: MessageEvent<string>) => void>>();
  onerror: ((ev: Event) => void) | null = null;
  closed = false;
  onCloseHook?: () => void;

  constructor(url: string, init?: EventSourceInit) {
    this.url = url;
    this.withCredentials = init?.withCredentials;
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

  emit(type: string, data: string) {
    const ev = { data } as MessageEvent<string>;
    for (const cb of this.listeners.get(type) ?? []) {
      cb(ev);
    }
  }

  close() {
    this.closed = true;
    this.onCloseHook?.();
  }
}

class FakeBroadcastChannel {
  static channels: FakeBroadcastChannel[] = [];
  name: string;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  closed = false;
  throwOnPost = false;

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.channels.push(this);
  }

  postMessage(data: unknown) {
    if (this.throwOnPost) throw new Error("closed");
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

describe("lib/messages/api.ts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("issues all messaging REST requests with expected URLs, queries, bodies, and FormData", async () => {
    const calls: Array<{ url: string; method: string; body: BodyInit | null | undefined }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: init?.body,
      });
      if (
        String(input).includes("/read") ||
        String(input).includes("/typing") ||
        String(input).includes("/heartbeat") ||
        init?.method === "DELETE"
      ) {
        if (String(input).includes("/messages/messages/")) {
          return jsonRes(makeMessage({ id: "m-del" }), 200);
        }
        return jsonRes(null, 204);
      }
      return jsonRes({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchChatSummary();
    await searchChatUsers();
    await searchChatUsers("bob", 10);
    await listConversations();
    await listConversations({ q: "eng", filter: "groups", limit: 25, offset: 5 });
    await getConversation("c/1");
    await openOrCreateDirect("u-2");
    await createGroupConversation("Team", ["u-2", "u-3"]);
    await renameGroup("c/1", "New Team");

    const avatarFile = new File(["img"], "avatar.png", { type: "image/png" });
    await uploadGroupAvatar("c/1", avatarFile);
    await addGroupMembers("c/1", ["u-4"]);
    await removeOrLeaveGroupMember("c/1", "u/4");
    await muteConversation("c/1", "2026-12-11T00:00:00Z");
    await listMessages("c/1");
    await listMessages("c/1", { before: "m1", after: "m2", around: "m3", limit: 30 });

    // sendMessage JSON path (default & explicit)
    await sendMessage("c/1", {});
    await sendMessage("c/1", { body: "Hi", replyToId: "m0", sharedPageId: "p1" });

    // sendMessage FormData path (with all fields and without optional fields)
    const f1 = new File(["a"], "a.txt", { type: "text/plain" });
    const f2 = new File(["b"], "b.png", { type: "image/png" });
    await sendMessage("c/1", {
      body: "Files",
      replyToId: "m0",
      sharedPageId: "p1",
      files: [f1, f2],
    });
    await sendMessage("c/1", { files: [f1] });

    await editMessage("m/1", "Edited");
    await unsendMessage("m/1");
    await toggleReaction("m/1", "👍");
    await markConversationRead("c/1");
    await markConversationRead("c/1", "m1");
    await sendTyping("c/1", true);
    await listConversationMedia("c/1", "images");
    await listConversationMedia("c/1", "files", 12, 4);
    await listConversationLinks("c/1");
    await listConversationLinks("c/1", 10, 2);
    await searchMessages("hello");
    await searchMessages("hello", "c/1", 15);
    await sendPresenceHeartbeat();
    await sendPresenceHeartbeat(false);

    expect(calls[0]?.url).toMatch(/\/api\/v1\/messages\/summary$/);
    expect(calls[2]?.url).toMatch(/\/api\/v1\/messages\/users\?q=bob&limit=10$/);
    expect(calls[4]?.url).toMatch(/filter=groups/);
    expect(calls[5]?.url).toMatch(/\/conversations\/c%2F1$/);

    const avatarCall = calls.find((c) => c.url.endsWith("/avatar"));
    expect(avatarCall?.body).toBeInstanceOf(FormData);
    expect((avatarCall?.body as FormData).get("file")).toBe(avatarFile);

    const formCalls = calls.filter(
      (c) => c.url.endsWith("/messages") && c.body instanceof FormData,
    );
    expect(formCalls).toHaveLength(2);
    expect((formCalls[0]!.body as FormData).get("body")).toBe("Files");
    expect((formCalls[0]!.body as FormData).get("reply_to_id")).toBe("m0");
    expect((formCalls[0]!.body as FormData).get("shared_page_id")).toBe("p1");
    expect((formCalls[0]!.body as FormData).getAll("files")).toHaveLength(2);
    expect((formCalls[1]!.body as FormData).get("body")).toBeNull();
    expect((formCalls[1]!.body as FormData).get("reply_to_id")).toBeNull();
    expect((formCalls[1]!.body as FormData).get("shared_page_id")).toBeNull();
  });
});

describe("lib/messages/format.ts", () => {
  const t = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}:${JSON.stringify(vars)}` : key;

  it("formats presence labels for null, online, offline, and last active", () => {
    expect(formatPresenceLabel(null, "en", t)).toBe("");
    expect(formatPresenceLabel(undefined, "en", t)).toBe("");
    expect(formatPresenceLabel(makeUser({ is_online: true }), "en", t)).toBe(
      "messages.activeNow",
    );
    expect(
      formatPresenceLabel(makeUser({ is_online: false, last_active_at: null }), "en", t),
    ).toBe("messages.offline");
    expect(
      formatPresenceLabel(
        makeUser({
          is_online: false,
          last_active_at: new Date(Date.now() - 60_000).toISOString(),
        }),
        "en",
        t,
      ),
    ).toContain("messages.activeRelative");
  });

  it("formats conversation previews across system, deleted, attachments, shared page, self, group, and direct", () => {
    expect(formatConversationPreview(makeConv({ last_message: null }), "u1", t)).toBe(
      "messages.noMessagesYet",
    );

    expect(
      formatConversationPreview(
        makeConv({
          last_message: makeMessage({
            kind: "system",
            system_event: { action: "member_left", actor_name: "Bob" },
          }),
        }),
        "u1",
        t,
      ),
    ).toContain("messages.sysMemberLeft");

    expect(
      formatConversationPreview(
        makeConv({
          last_message: makeMessage({ kind: "system", system_event: null }),
        }),
        "u1",
        t,
      ),
    ).toBe("messages.noMessagesYet");

    expect(
      formatConversationPreview(
        makeConv({
          last_message: makeMessage({ deleted_at: "2026-12-10T04:10:00Z" }),
        }),
        "u1",
        t,
      ),
    ).toBe("messages.unsentLabel");

    const imgAtt = {
      id: "a1",
      message_id: "m1",
      filename: "pic.png",
      content_type: "image/png",
      size_bytes: 100,
      is_image: true,
      content_url: "/a1",
      created_at: "2026-12-10T04:00:00Z",
    };
    const fileAtt = { ...imgAtt, id: "a2", filename: "doc.pdf", is_image: false };

    expect(
      formatConversationPreview(
        makeConv({
          last_message: makeMessage({ body: "   ", attachments: [imgAtt], sender_id: "u1" }),
        }),
        "u1",
        t,
      ),
    ).toContain("messages.youPrefix: messages.sentImagesPreview");

    expect(
      formatConversationPreview(
        makeConv({
          last_message: makeMessage({ body: "", attachments: [imgAtt, fileAtt], sender_id: "u2" }),
        }),
        "u1",
        t,
      ),
    ).toContain("messages.sentFilesPreview");

    expect(
      formatConversationPreview(
        makeConv({
          last_message: makeMessage({
            body: "",
            shared_page: {
              id: "p1",
              accessible: true,
              title: "Doc",
              slug: "doc",
              space_key: "ENG",
              space_name: "Eng",
              excerpt: null,
            },
          }),
        }),
        "u1",
        t,
      ),
    ).toBe("messages.sharedPagePreview");

    expect(
      formatConversationPreview(
        makeConv({
          kind: "group",
          last_message: makeMessage({
            body: "Morning!",
            sender: makeUser({ id: "u2", username: "bob", full_name: "Bob Tran" }),
          }),
        }),
        "u1",
        t,
      ),
    ).toBe("Bob: Morning!");

    expect(
      formatConversationPreview(
        makeConv({
          kind: "group",
          last_message: makeMessage({
            body: "Hi",
            sender: makeUser({ id: "u2", username: "bob", full_name: "   " }),
          }),
        }),
        "u1",
        t,
      ),
    ).toBe("bob: Hi");

    const splitSpy = vi
      .spyOn(String.prototype, "split")
      .mockReturnValueOnce([]);
    try {
      expect(
        formatConversationPreview(
          makeConv({
            kind: "group",
            last_message: makeMessage({
              body: "Fallback",
              sender: makeUser({ id: "u2", username: "bob", full_name: "Bob" }),
            }),
          }),
          "u1",
          t,
        ),
      ).toBe("bob: Fallback");
    } finally {
      splitSpy.mockRestore();
    }
  });

  it("finds the most recent editable own text message within the 5-minute window", () => {
    const nowMs = new Date("2026-12-12T10:10:00Z").getTime();
    const within = new Date(nowMs - QUICK_EDIT_WINDOW_MS).toISOString();
    const expired = new Date(nowMs - QUICK_EDIT_WINDOW_MS - 1).toISOString();

    expect(findRecentEditableMessage([], null, nowMs)).toBeNull();
    expect(findRecentEditableMessage([], "u1", nowMs)).toBeNull();

    const target = makeMessage({
      id: "m-own-ok",
      sender_id: "u1",
      body: "First draft",
      created_at: within,
    });
    const skipped = [
      target,
      makeMessage({
        id: "m-blank-img",
        sender_id: "u1",
        body: "   ",
        created_at: new Date(nowMs - 5_000).toISOString(),
      }),
      makeMessage({
        id: "m-poll",
        sender_id: "u1",
        body: "Vote",
        poll: {
          id: "poll-1",
          question: "Q",
          allow_multiple: false,
          allow_add_options: false,
          is_closed: false,
          closed_at: null,
          total_votes: 0,
          total_voters: 0,
          options: [],
        },
        created_at: new Date(nowMs - 4_000).toISOString(),
      }),
      makeMessage({
        id: "m-del",
        sender_id: "u1",
        body: "Removed",
        deleted_at: within,
        created_at: new Date(nowMs - 3_000).toISOString(),
      }),
      makeMessage({
        id: "m-sys",
        sender_id: "u1",
        kind: "system",
        body: "sys",
        created_at: new Date(nowMs - 2_000).toISOString(),
      }),
      makeMessage({
        id: "m-other",
        sender_id: "u2",
        body: "Other user",
        created_at: new Date(nowMs - 1_000).toISOString(),
      }),
    ];
    expect(findRecentEditableMessage(skipped, "u1", nowMs)?.id).toBe("m-own-ok");

    expect(
      findRecentEditableMessage(
        [
          makeMessage({
            id: "m-old",
            sender_id: "u1",
            body: "Too old",
            created_at: expired,
          }),
        ],
        "u1",
        nowMs,
      ),
    ).toBeNull();

    expect(
      findRecentEditableMessage(
        [
          makeMessage({
            id: "m-bad-date",
            sender_id: "u1",
            body: "Bad date",
            created_at: "not-a-date",
          }),
        ],
        "u1",
        nowMs,
      ),
    ).toBeNull();
  });
});

describe("lib/messages/server.ts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns summary from serverGet and falls back to DEFAULT_CHAT_SUMMARY on error", async () => {
    cookieGetMock.mockReturnValue({ value: "tok-123" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonRes({
          chat_enabled: true,
          unread_conversations: 3,
          unread_messages: 7,
        }),
      ),
    );
    await expect(getChatSummary()).resolves.toEqual({
      chat_enabled: true,
      unread_conversations: 3,
      unread_messages: 7,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("backend down");
      }),
    );
    await expect(getChatSummary()).resolves.toEqual(DEFAULT_CHAT_SUMMARY);
  });
});

describe("lib/messages/sound.ts", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("handles SSR window undefined safely", () => {
    vi.stubGlobal("window", undefined);
    try {
      expect(getChatSoundEnabled()).toBe(true);
      expect(() => setChatSoundEnabled(false)).not.toThrow();
      expect(() => playMessageSound()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads and persists sound preference including storage errors", () => {
    expect(getChatSoundEnabled()).toBe(true);
    setChatSoundEnabled(false);
    expect(getChatSoundEnabled()).toBe(false);
    setChatSoundEnabled(true);
    expect(getChatSoundEnabled()).toBe(true);

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(getChatSoundEnabled()).toBe(true);
    expect(() => setChatSoundEnabled(false)).not.toThrow();
  });

  it("plays Web Audio chime with debounce, webkitAudioContext fallback, missing ctx, and error handling", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(10_000));

    // Missing AudioContext & webkitAudioContext
    vi.stubGlobal("AudioContext", undefined);
    delete (window as unknown as { AudioContext?: unknown }).AudioContext;
    delete (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext;
    playMessageSound();

    // Throwing AudioContext
    const throwingCtx = vi.fn(() => {
      throw new Error("blocked");
    });
    (window as unknown as { AudioContext?: unknown }).AudioContext = throwingCtx;
    playMessageSound();
    expect(throwingCtx).toHaveBeenCalledTimes(1);

    // Debounced immediately after (within 1500ms)
    playMessageSound();
    expect(throwingCtx).toHaveBeenCalledTimes(1);

    // Advance past debounce and use webkitAudioContext fallback
    vi.advanceTimersByTime(1600);
    delete (window as unknown as { AudioContext?: unknown }).AudioContext;

    const closeMock = vi.fn().mockRejectedValue(new Error("close failed"));
    const oscStart = vi.fn();
    const oscStop = vi.fn();
    const oscConnect = vi.fn();
    const gainConnect = vi.fn();
    const createOscillator = vi.fn(() => ({
      type: "sine",
      frequency: { setValueAtTime: vi.fn() },
      connect: oscConnect,
      start: oscStart,
      stop: oscStop,
    }));
    const createGain = vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: gainConnect,
    }));
    const webkitCtx = vi.fn(() => ({
      currentTime: 0,
      destination: {},
      createOscillator,
      createGain,
      close: closeMock,
    }));
    (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext = webkitCtx;

    playMessageSound();
    expect(webkitCtx).toHaveBeenCalledTimes(1);
    expect(createOscillator).toHaveBeenCalledTimes(2);
    expect(oscStart).toHaveBeenCalledTimes(2);
    expect(oscStop).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(350);
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});

describe("lib/messages/stream.ts", () => {
  beforeEach(() => {
    window.localStorage.clear();
    FakeEventSource.instances = [];
    FakeBroadcastChannel.channels = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns no-op client during SSR when window is undefined", () => {
    vi.stubGlobal("window", undefined);
    try {
      const client = connectMessagesStream(vi.fn());
      expect(() => client.broadcastDockSync(["c1"], [])).not.toThrow();
      expect(() => client.close()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("handles EventSource events, reconnect backoff + resync, BroadcastChannel relay, and DOM triggers", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);

    const received1: StreamEnvelope[] = [];
    const received2: StreamEnvelope[] = [];
    const client1 = connectMessagesStream((env) => received1.push(env));
    const client2 = connectMessagesStream((env) => received2.push(env));

    // Tab 1 won leadership and opened EventSource; Tab 2 did not.
    expect(FakeEventSource.instances).toHaveLength(1);
    const es1 = FakeEventSource.instances[0]!;

    // Empty data and malformed JSON are ignored.
    es1.emit("message.new", "");
    es1.emit("message.new", "{bad-json");

    // Initial connected event (attempt === 0 -> no resync)
    es1.emit("connected", JSON.stringify({ type: "connected" }));
    expect(received1).toEqual([{ kind: "event", event: { type: "connected" } }]);
    expect(received2).toEqual([{ kind: "event", event: { type: "connected" } }]);

    // Normal event relayed to both tabs
    es1.emit(
      "message.new",
      JSON.stringify({
        type: "message.new",
        conversation_id: "c1",
        message: makeMessage(),
      }),
    );
    expect(received1).toHaveLength(2);
    expect(received2).toHaveLength(2);

    // Dock sync broadcasts from tab1 to tab2
    client1.broadcastDockSync(["c1"], ["c2"]);
    expect(received2.at(-1)).toEqual({
      kind: "dock-sync",
      openIds: ["c1"],
      minimizedIds: ["c2"],
    });

    // Ignored BroadcastChannel frames (empty / same sender)
    FakeBroadcastChannel.channels[1]?.onmessage?.({ data: null } as MessageEvent);
    FakeBroadcastChannel.channels[1]?.onmessage?.({
      data: { sender: "other", envelope: null },
    } as MessageEvent);

    // Simulate SSE error -> closes es1, schedules reconnect after 1000ms
    const prevEs1 = es1;
    es1.onerror?.(new Event("error"));
    expect(prevEs1.closed).toBe(true);
    // Calling onerror again on stale ES is ignored
    prevEs1.onerror?.(new Event("error"));

    vi.advanceTimersByTime(1000);
    expect(FakeEventSource.instances).toHaveLength(2);
    const es2 = FakeEventSource.instances[1]!;

    // Connected after reconnect (attempt > 0 -> emits resync!)
    es2.emit("connected", JSON.stringify({ type: "connected" }));
    expect(received1.some((e) => e.kind === "resync")).toBe(true);

    // Visibility hidden does nothing, visible emits resync
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    const resyncBefore = received1.filter((e) => e.kind === "resync").length;

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
    expect(received1.filter((e) => e.kind === "resync").length).toBe(
      resyncBefore + 2,
    );

    // Storage event with other key ignored; leader key cleared triggers acquire
    window.dispatchEvent(
      new StorageEvent("storage", { key: "other", newValue: null }),
    );
    window.dispatchEvent(
      new StorageEvent("storage", { key: "wikihub:chat-sse-leader", newValue: null }),
    );

    // Steal leadership in localStorage -> client1 loses leadership on renewal and closes ES
    window.localStorage.setItem(
      "wikihub:chat-sse-leader",
      JSON.stringify({ id: "foreign-tab", expiresAt: Date.now() + 60_000 }),
    );
    vi.advanceTimersByTime(4000);
    expect(es2.closed).toBe(true);

    // If leader key has invalid JSON or bad shape, client can re-acquire when lease runs
    window.localStorage.setItem("wikihub:chat-sse-leader", "{invalid");
    vi.advanceTimersByTime(4000);
    expect(FakeEventSource.instances).toHaveLength(3);
    const es3 = FakeEventSource.instances[2]!;

    // Schedule a pending reconnect timer and ensure close() clears reconnectTimer
    es3.onerror?.(new Event("error"));
    // pagehide clears leader if owner
    window.dispatchEvent(new Event("pagehide"));
    client1.close();
    // Late channel message after close is ignored
    FakeBroadcastChannel.channels[0]?.onmessage?.({
      data: { sender: "other", envelope: { kind: "resync" } },
    } as MessageEvent);
    client2.close();
  });

  it("handles missing crypto.randomUUID, missing BroadcastChannel, missing EventSource, storage failures, and close-during-onerror", () => {
    vi.useFakeTimers();
    vi.stubGlobal("crypto", {});
    vi.stubGlobal("BroadcastChannel", undefined);
    vi.stubGlobal("EventSource", undefined);

    const warnSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("read err");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("write err");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("remove err");
    });

    const clientNoEs = connectMessagesStream(vi.fn());
    expect(FakeEventSource.instances).toHaveLength(0);
    clientNoEs.close();

    warnSpy.mockRestore();
    vi.restoreAllMocks();
    window.localStorage.clear();

    // Non-matching leader JSON shape in localStorage
    window.localStorage.setItem(
      "wikihub:chat-sse-leader",
      JSON.stringify({ id: 123, expiresAt: "bad" }),
    );

    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);

    const client = connectMessagesStream(vi.fn());
    const es = FakeEventSource.instances[0]!;
    // Force client.close() inside es.close() to hit `if (closed || !isLeader) return;` in onerror
    es.onCloseHook = () => {
      es.onCloseHook = undefined;
      client.close();
    };
    es.onerror?.(new Event("error"));

    // removeItem throwing when clearing owned leader hits catch in clearLeaderIfOwner
    window.localStorage.clear();
    const clientRemoveErr = connectMessagesStream(vi.fn());
    vi.spyOn(Storage.prototype, "removeItem").mockImplementationOnce(() => {
      throw new Error("remove denied");
    });
    clientRemoveErr.close();

    // BroadcastChannel postMessage throwing on broadcast and broadcastDockSync
    const clientThrow = connectMessagesStream(vi.fn());
    for (const ch of FakeBroadcastChannel.channels) {
      ch.throwOnPost = true;
    }
    const esThrow = FakeEventSource.instances.at(-1)!;
    esThrow.emit("connected", JSON.stringify({ type: "connected" }));
    clientThrow.broadcastDockSync(["c1"], []);
    clientThrow.close();
  });

  it("closes stream cleanly without reconnect when receiving auth_revoked event", () => {
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);

    const onEnvelope = vi.fn();
    connectMessagesStream(onEnvelope);
    const es = FakeEventSource.instances.at(-1)!;
    expect(es.closed).toBe(false);

    es.emit("auth_revoked", JSON.stringify({ type: "auth_revoked" }));
    expect(es.closed).toBe(true);

    // Even if timers advance or leader storage clears, stream stays permanently closed
    vi.advanceTimersByTime(60_000);
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(window.localStorage.getItem("wikihub:chat-sse-leader")).toBeNull();
  });
});
