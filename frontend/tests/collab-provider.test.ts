import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { api } from "@/lib/api-client";
import { discardCollabDraft, getCollabStatus } from "@/lib/collab/api";
import {
  COLLAB_COLOR_SLOTS,
  collabBgToken,
  collabColorToken,
  collabSlotForUser,
  resolveCollabCaretColor,
} from "@/lib/collab/colors";
import {
  COLLAB_MSG_AWARENESS,
  COLLAB_MSG_CONTROL,
  COLLAB_MSG_SYNC,
  WikiHubCollabProvider,
  buildCollabWsUrl,
} from "@/lib/collab/provider";
import { applyTitleToYText } from "@/lib/collab/title-sync";

vi.mock("@/lib/api-client", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("@/lib/env", () => ({
  apiBaseUrl: vi.fn(() => ""),
}));

import { apiBaseUrl } from "@/lib/env";

class MockWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: MockWebSocket[] = [];

  readonly url: string;
  binaryType = "blob";
  readyState = MockWebSocket.CONNECTING;
  sent: Uint8Array[] = [];
  closedWith: Array<{ code?: number; reason?: string }> = [];
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(data: Uint8Array) {
    this.sent.push(data);
  }

  close(code?: number, reason?: string) {
    this.closedWith.push({ code, reason });
    this.readyState = MockWebSocket.CLOSED;
  }

  triggerOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.(new Event("open"));
  }

  triggerMessage(data: ArrayBuffer | Blob | string) {
    this.onmessage?.({ data } as MessageEvent);
  }

  triggerClose(code: number, reason = "") {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code, reason } as CloseEvent);
  }
}

describe("lib/collab utilities", () => {
  it("maps user IDs to color slots and resolves CSS custom properties", () => {
    const slot = collabSlotForUser("user-123");
    expect(slot).toBeGreaterThanOrEqual(1);
    expect(slot).toBeLessThanOrEqual(COLLAB_COLOR_SLOTS);
    expect(collabSlotForUser("user-123")).toBe(slot);
    expect(collabSlotForUser("")).toBeGreaterThanOrEqual(1);
    expect(collabColorToken(3)).toBe("var(--wh-collab-3)");
    expect(collabBgToken(3)).toBe("var(--wh-collab-3-bg)");

    document.documentElement.style.setProperty("--wh-collab-2", "#12abef");
    expect(resolveCollabCaretColor(2)).toBe("#12abef");

    document.documentElement.style.setProperty("--wh-collab-4", "rgb(1, 2, 3)");
    expect(resolveCollabCaretColor(4)).toBe("var(--wh-collab-4)");
    document.documentElement.style.removeProperty("--wh-collab-2");
    document.documentElement.style.removeProperty("--wh-collab-4");

    vi.stubGlobal("window", undefined);
    expect(resolveCollabCaretColor(1)).toBe("var(--wh-collab-1)");
    vi.unstubAllGlobals();
  });

  it("applies minimal title diffs to attached and detached Y.Text", () => {
    const doc = new Y.Doc();
    const yText = doc.getText("title");
    yText.insert(0, "Hello World");

    applyTitleToYText(yText, "Hello World", "local");
    expect(yText.toString()).toBe("Hello World");

    applyTitleToYText(yText, "Hello Brave World", "local");
    expect(yText.toString()).toBe("Hello Brave World");

    applyTitleToYText(yText, "Brave", "local");
    expect(yText.toString()).toBe("Brave");

    const standalone = new Y.Text();
    const insertSpy = vi.spyOn(standalone, "insert");
    applyTitleToYText(standalone, "axc", "local");
    expect(insertSpy).toHaveBeenCalledWith(0, "axc");
  });

  it("calls collab REST endpoints via api client", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ enabled: true });
    vi.mocked(api.post).mockResolvedValueOnce({ reset: true, active_editors_notified: 2 });

    await expect(getCollabStatus("ENG/OPS", "run book")).resolves.toEqual({ enabled: true });
    expect(api.get).toHaveBeenCalledWith(
      "/api/v1/spaces/ENG%2FOPS/pages/run%20book/collab/status",
    );

    await expect(discardCollabDraft("ENG", "home")).resolves.toEqual({
      reset: true,
      active_editors_notified: 2,
    });
    expect(api.post).toHaveBeenCalledWith("/api/v1/spaces/ENG/pages/home/collab/discard");
  });

  it("builds WS URLs from apiBaseUrl or window.location.origin", () => {
    vi.mocked(apiBaseUrl).mockReturnValueOnce("https://wiki.internal:8443");
    expect(buildCollabWsUrl("ENG", "home page")).toBe(
      "wss://wiki.internal:8443/api/v1/spaces/ENG/pages/home%20page/collab/ws",
    );

    vi.mocked(apiBaseUrl).mockReturnValueOnce("");
    expect(buildCollabWsUrl("ENG", "home")).toContain("/api/v1/spaces/ENG/pages/home/collab/ws");

    vi.mocked(apiBaseUrl).mockReturnValueOnce("");
    vi.stubGlobal("window", undefined);
    expect(buildCollabWsUrl("ENG", "home")).toBe(
      "ws://localhost:8000/api/v1/spaces/ENG/pages/home/collab/ws",
    );
    vi.unstubAllGlobals();
  });
});

describe("WikiHubCollabProvider", () => {
  const originalWs = globalThis.WebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    MockWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockWebSocket as unknown as typeof WebSocket);
    vi.mocked(apiBaseUrl).mockReturnValue("http://api.test:8000");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.stubGlobal("WebSocket", originalWs);
  });

  function encodeFrame(msgType: number, writeBody: (enc: encoding.Encoder) => void): ArrayBuffer {
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, msgType);
    writeBody(enc);
    return encoding.toUint8Array(enc).slice().buffer;
  }

  it("handles Yjs sync, awareness, seed lifecycle, published/reset controls, and cleanup", async () => {
    const doc = new Y.Doc();
    const statuses: string[] = [];
    const metaEvents: unknown[] = [];
    const seedRequests: unknown[] = [];
    const publishedEvents: unknown[] = [];
    const resetEvents: unknown[] = [];
    const peerDiscardedEvents: unknown[] = [];
    const unpublishedFlags: boolean[] = [];
    const editorCounts: number[] = [];
    const seededCb = vi.fn();

    const provider = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc,
      user: {
        id: "u-1",
        username: "alice",
        name: "Alice",
        slot: 1,
        color: "#2563eb",
      },
      onStatusChange: (s) => statuses.push(s),
      onMeta: (m) => metaEvents.push(m),
      onSeedRequest: (s) => seedRequests.push(s),
      onSeeded: seededCb,
      onEditorsCountChange: (c) => editorCounts.push(c),
      onPublished: (e) => publishedEvents.push(e),
      onReset: (e) => resetEvents.push(e),
      onPeerDiscarded: (e) => peerDiscardedEvents.push(e),
      onUnpublishedChange: (v) => unpublishedFlags.push(v),
    });

    const ws = MockWebSocket.instances[0]!;
    expect(ws.url).toBe("ws://api.test:8000/api/v1/spaces/ENG/pages/doc/collab/ws");

    // Local changes before open do not throw (ws not open)
    doc.getText("title").insert(0, "Draft Title");

    ws.triggerOpen();
    expect(ws.sent.length).toBeGreaterThanOrEqual(2);

    // 1. Meta needing seed + seed_request + notifySeedComplete
    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(
          enc,
          JSON.stringify({
            type: "meta",
            needs_seed: true,
            has_unpublished_changes: false,
            editors_count: 1,
          }),
        );
      }),
    );
    expect(metaEvents).toHaveLength(1);
    expect(editorCounts).toContain(1);

    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(
          enc,
          JSON.stringify({
            type: "seed_request",
            initial_title: "Seeded",
            initial_content: "<p>Body</p>",
            content_format: "html",
          }),
        );
      }),
    );
    expect(seedRequests).toHaveLength(1);
    expect(statuses).toContain("synced");

    provider.notifySeedComplete();

    // 2. Meta not needing seed + seeded + Blob awareness + Sync messages
    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(
          enc,
          JSON.stringify({ type: "meta", needs_seed: false, has_unpublished_changes: false }),
        );
      }),
    );
    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(enc, JSON.stringify({ type: "seeded" }));
      }),
    );
    expect(seededCb).toHaveBeenCalledTimes(1);

    // Incoming SYNC_STEP_1 from server triggers reply
    const remoteDoc = new Y.Doc();
    remoteDoc.getText("title").insert(0, "Remote Title");
    const sentBeforeSync1 = ws.sent.length;
    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_SYNC, (enc) => {
        syncProtocol.writeSyncStep1(enc, remoteDoc);
      }),
    );
    expect(ws.sent.length).toBeGreaterThan(sentBeforeSync1);

    // Incoming SYNC_STEP_2 marks synced
    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_SYNC, (enc) => {
        syncProtocol.writeSyncStep2(enc, remoteDoc, Y.encodeStateVector(doc));
      }),
    );
    expect(doc.getText("title").toString()).toContain("Remote");

    // Incoming SYNC_UPDATE sets hasUnpublishedChanges
    const prevSv = Y.encodeStateVector(remoteDoc);
    remoteDoc.getText("title").insert(0, "Updated ");
    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_SYNC, (enc) => {
        syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(remoteDoc, prevSv));
      }),
    );
    expect(provider.hasUnpublishedChanges).toBe(true);

    // Incoming Blob awareness update
    const remoteAw = new awarenessProtocol.Awareness(remoteDoc);
    remoteAw.setLocalStateField("user", { name: "Bob", color: "#16a34a" });
    const awBytes = awarenessProtocol.encodeAwarenessUpdate(remoteAw, [remoteDoc.clientID]);
    const awBuf = encodeFrame(COLLAB_MSG_AWARENESS, (enc) => {
      encoding.writeVarUint8Array(enc, awBytes);
    });
    ws.triggerMessage(new Blob([awBuf]));
    await Promise.resolve();
    await Promise.resolve();
    await vi.waitFor(() => {
      expect(provider.awareness.getStates().has(remoteDoc.clientID)).toBe(true);
    });
    remoteAw.destroy();

    // Local awareness change, remote awareness isolation, timeout suppression & visibility wake-up
    const sentBeforeLocal = ws.sent.length;
    provider.awareness.setLocalStateField("cursor", { anchor: 1 });
    expect(ws.sent.length).toBeGreaterThan(sentBeforeLocal);
    provider.awareness.setLocalStateField("cursor", { anchor: 1 });

    // Local timeout eviction of a peer must NOT broadcast null awareness over WS
    const sentBeforeTimeout = ws.sent.length;
    awarenessProtocol.removeAwarenessStates(provider.awareness, [remoteDoc.clientID], "timeout");
    expect(ws.sent.length).toBe(sentBeforeTimeout);

    // Tab returning to visible renews local awareness clock over open WS
    const sentBeforeVisible = ws.sent.length;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(ws.sent.length).toBeGreaterThan(sentBeforeVisible);

    // Local doc update when connected sets unpublished flag
    provider.hasUnpublishedChanges = false;
    doc.getText("title").insert(0, "LocalEdit ");
    expect(provider.hasUnpublishedChanges).toBe(true);

    // editors_count, published, reset, peer_discarded, notifyLocalEditsDiscarded control events
    const sentBeforeLocalDiscard = ws.sent.length;
    provider.notifyLocalEditsDiscarded();
    expect(ws.sent.length).toBe(sentBeforeLocalDiscard + 1);

    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(
          enc,
          JSON.stringify({
            type: "peer_discarded",
            actor_id: "u-bob",
            actor_name: "Bob",
          }),
        );
      }),
    );
    expect(peerDiscardedEvents).toEqual([
      { type: "peer_discarded", actor_id: "u-bob", actor_name: "Bob" },
    ]);

    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(enc, JSON.stringify({ type: "editors_count", editors_count: 3 }));
      }),
    );
    expect(provider.editorsCount).toBe(3);

    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(
          enc,
          JSON.stringify({ type: "published", actor_name: "Bob", version: 5 }),
        );
      }),
    );
    expect(provider.hasUnpublishedChanges).toBe(false);
    expect(publishedEvents).toHaveLength(1);

    ws.triggerMessage(
      encodeFrame(COLLAB_MSG_CONTROL, (enc) => {
        encoding.writeVarString(
          enc,
          JSON.stringify({ type: "reset", reason: "discarded", actor_name: "Bob" }),
        );
      }),
    );
    expect(resetEvents).toHaveLength(1);

    // Destroy while open sends awareness removal and closes cleanly
    provider.destroy();
    expect(ws.closedWith[0]).toEqual({ code: 1000, reason: "client_leave" });
    expect(statuses[statuses.length - 1]).toBe("disconnected");

    // Idempotent destroy & late close after destroy
    provider.destroy();
    ws.triggerClose(1000);
  });

  it("reconnects with backoff on transient drop and stops on revocation control or close code", () => {
    const doc = new Y.Doc();
    const revokedReasons: string[] = [];
    const statuses: string[] = [];

    const provider = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc,
      user: { id: "u-1", username: "alice", name: "Alice", slot: 1, color: "#2563eb" },
      onStatusChange: (s) => statuses.push(s),
      onRevoked: (r) => revokedReasons.push(r),
    });

    const ws1 = MockWebSocket.instances[0]!;
    ws1.triggerClose(1006);
    expect(statuses).toContain("reconnecting");

    // Trigger reconnect timer and cover clearing pending timer in connect()
    vi.advanceTimersByTime(500);
    expect(MockWebSocket.instances).toHaveLength(2);

    // Start another reconnect timer then call connect() explicitly before it fires
    const ws2 = MockWebSocket.instances[1]!;
    ws2.triggerClose(1006);
    provider.connect();
    expect(MockWebSocket.instances).toHaveLength(3);

    // Revoked via control frame
    const ws3 = MockWebSocket.instances[2]!;
    ws3.triggerOpen();
    ws3.triggerMessage(
      (() => {
        const enc = encoding.createEncoder();
        encoding.writeVarUint(enc, COLLAB_MSG_CONTROL);
        encoding.writeVarString(enc, JSON.stringify({ type: "revoked" }));
        return encoding.toUint8Array(enc).slice().buffer;
      })(),
    );
    expect(revokedReasons).toEqual(["permission_revoked"]);

    // Subsequent close after revoked does not re-trigger onRevoked or reconnect
    ws3.triggerClose(4401, "session_expired");
    expect(revokedReasons).toEqual(["permission_revoked"]);
    provider.connect();
    expect(MockWebSocket.instances).toHaveLength(3);
    provider.destroy();

    // Fresh provider closed with terminal code 4403 before control frame
    const provider2 = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc: new Y.Doc(),
      user: { id: "u-2", username: "bob", name: "Bob", slot: 2, color: "#16a34a" },
      onRevoked: (r) => revokedReasons.push(r),
    });
    const ws4 = MockWebSocket.instances[3]!;
    ws4.triggerClose(4403, "");
    expect(revokedReasons).toEqual(["permission_revoked", "permission_revoked"]);
    // Still CONNECTING/CLOSING socket close path during destroy with reconnect timer
    provider2.destroy();

    const provider3 = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc: new Y.Doc(),
      user: { id: "u-3", username: "carol", name: "Carol", slot: 3, color: "#9333ea" },
    });
    const ws5 = MockWebSocket.instances[4]!;
    ws5.triggerClose(1006);
    provider3.destroy();

    const provider4 = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc: new Y.Doc(),
      user: { id: "u-4", username: "dan", name: "Dan", slot: 4, color: "#ea580c" },
    });
    const ws6 = MockWebSocket.instances[5]!;
    expect(ws6.readyState).toBe(MockWebSocket.CONNECTING);
    provider4.destroy();
    expect(ws6.closedWith).toEqual([{ code: undefined, reason: undefined }]);
  });

  it("shares only this editor's own cursor, not another's", () => {
    const provider = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc: new Y.Doc(),
      user: { id: "u-1", username: "alice", name: "Alice", slot: 1, color: "#2563eb" },
    });
    const ws = MockWebSocket.instances[0]!;
    ws.triggerOpen();
    const sent = ws.sent.length;

    const other = new awarenessProtocol.Awareness(new Y.Doc());
    other.setLocalStateField("user", { name: "Bob" });
    awarenessProtocol.applyAwarenessUpdate(
      provider.awareness,
      awarenessProtocol.encodeAwarenessUpdate(other, [other.clientID]),
      "elsewhere",
    );
    expect(provider.awareness.getStates().has(other.clientID)).toBe(true);
    expect(ws.sent).toHaveLength(sent);

    provider.awareness.setLocalStateField("cursor", 3);
    expect(ws.sent).toHaveLength(sent + 1);
    other.destroy();
    provider.destroy();
  });

  it("says it is reconnecting, not connecting, once it has been in step", () => {
    const statuses: string[] = [];
    const counts: number[] = [];
    const provider = new WikiHubCollabProvider({
      spaceKey: "ENG",
      pageSlug: "doc",
      doc: new Y.Doc(),
      user: { id: "u-1", username: "alice", name: "Alice", slot: 1, color: "#2563eb" },
      onStatusChange: (status) => statuses.push(status),
      onEditorsCountChange: (count) => counts.push(count),
    });
    const ws = MockWebSocket.instances[0]!;
    ws.triggerOpen();
    const control = (payload: object) =>
      ws.triggerMessage(
        encodeFrame(COLLAB_MSG_CONTROL, (enc) =>
          encoding.writeVarString(enc, JSON.stringify(payload)),
        ),
      );
    control({ type: "meta", needs_seed: false, editors_count: 2 });
    // A count the server left out means this editor alone.
    control({ type: "editors_count" });
    expect(counts).toEqual([2, 1]);

    provider.connect();
    expect(MockWebSocket.instances).toHaveLength(2);
    expect(statuses).toEqual(["synced", "reconnecting"]);
    provider.destroy();
  });
});
