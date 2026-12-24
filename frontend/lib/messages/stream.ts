import { apiBaseUrl } from "@/lib/env";
import type { ChatStreamEvent } from "@/types/api";

export type StreamEnvelope =
  | { kind: "event"; event: ChatStreamEvent }
  | { kind: "resync" }
  | { kind: "dock-sync"; openIds: string[]; minimizedIds: string[] };

const CHANNEL_NAME = "wikihub:messages";
const LEADER_KEY = "wikihub:chat-sse-leader";
const LEADER_TTL_MS = 12_000;
const LEADER_RENEW_MS = 4_000;
const BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000];

const EVENT_TYPES: ChatStreamEvent["type"][] = [
  "connected",
  "message.new",
  "message.updated",
  "message.deleted",
  "reaction.updated",
  "pin.updated",
  "typing",
  "read_receipt",
  "conversation.updated",
  "presence",
];

function createTabId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface LeaderRecord {
  id: string;
  expiresAt: number;
}

function readLeader(): LeaderRecord | null {
  try {
    const raw = window.localStorage.getItem(LEADER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LeaderRecord>;
    if (typeof parsed.id === "string" && typeof parsed.expiresAt === "number") {
      return { id: parsed.id, expiresAt: parsed.expiresAt };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeLeader(record: LeaderRecord): void {
  try {
    window.localStorage.setItem(LEADER_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

function clearLeaderIfOwner(tabId: string): void {
  try {
    const current = readLeader();
    if (current?.id === tabId) {
      window.localStorage.removeItem(LEADER_KEY);
    }
  } catch {
    // ignore
  }
}

export interface MessagesStreamClient {
  broadcastDockSync: (openIds: string[], minimizedIds: string[]) => void;
  close: () => void;
}

/**
 * Maintains a single SSE `EventSource` per browser via BroadcastChannel +
 * localStorage leader election, relaying every live event to all open tabs.
 */
export function connectMessagesStream(
  onEnvelope: (envelope: StreamEnvelope) => void,
): MessagesStreamClient {
  if (typeof window === "undefined") {
    return { broadcastDockSync: () => {}, close: () => {} };
  }

  const tabId = createTabId();
  let closed = false;
  let isLeader = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const channel =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(CHANNEL_NAME)
      : null;

  function emitLocal(envelope: StreamEnvelope) {
    if (!closed) onEnvelope(envelope);
  }

  function broadcast(envelope: StreamEnvelope) {
    emitLocal(envelope);
    try {
      channel?.postMessage({ sender: tabId, envelope });
    } catch {
      // ignore closed channel
    }
  }

  function closeSource() {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (source) {
      source.close();
      source = null;
    }
  }

  // Called only on becoming leader and from `reconnectTimer`; `closeSource`
  // clears that timer, so there is never an open source at this point.
  function openSource() {
    if (typeof EventSource === "undefined") return;

    const url = `${apiBaseUrl()}/api/v1/messages/stream`;
    const es = new EventSource(url, { withCredentials: true });
    source = es;

    for (const type of EVENT_TYPES) {
      es.addEventListener(type, (rawEvent) => {
        const messageEvent = rawEvent as MessageEvent<string>;
        if (!messageEvent.data) return;
        try {
          const parsed = JSON.parse(messageEvent.data) as ChatStreamEvent;
          if (parsed.type === "connected") {
            const wasReconnect = attempt > 0;
            attempt = 0;
            broadcast({ kind: "event", event: parsed });
            if (wasReconnect) {
              broadcast({ kind: "resync" });
            }
          } else {
            broadcast({ kind: "event", event: parsed });
          }
        } catch {
          // ignore malformed frame
        }
      });
    }

    es.addEventListener("auth_revoked", () => {
      closed = true;
      isLeader = false;
      closeSource();
      clearLeaderIfOwner(tabId);
    });

    es.onerror = () => {
      if (source !== es) return;
      es.close();
      source = null;
      if (closed || !isLeader) return;
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!;
      attempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        openSource();
      }, delay);
    };
  }

  function tryAcquireLeadership() {
    if (closed) return;
    const now = Date.now();
    const current = readLeader();
    if (!current || current.expiresAt <= now || current.id === tabId) {
      writeLeader({ id: tabId, expiresAt: now + LEADER_TTL_MS });
      const verified = readLeader();
      if (!verified || verified.id === tabId) {
        if (!isLeader) {
          isLeader = true;
          openSource();
        }
        return;
      }
    }
    if (isLeader) {
      isLeader = false;
      closeSource();
    }
  }

  if (channel) {
    channel.onmessage = (event: MessageEvent<{ sender?: string; envelope?: StreamEnvelope }>) => {
      if (closed) return;
      const msg = event.data;
      if (!msg || msg.sender === tabId || !msg.envelope) return;
      emitLocal(msg.envelope);
    };
  }

  tryAcquireLeadership();
  const leaseTimer = window.setInterval(tryAcquireLeadership, LEADER_RENEW_MS);

  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      tryAcquireLeadership();
      emitLocal({ kind: "resync" });
    }
  };
  const onOnline = () => {
    tryAcquireLeadership();
    emitLocal({ kind: "resync" });
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === LEADER_KEY && !event.newValue) {
      tryAcquireLeadership();
    }
  };
  const onBeforeUnload = () => {
    clearLeaderIfOwner(tabId);
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("online", onOnline);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pagehide", onBeforeUnload);

  return {
    broadcastDockSync(openIds: string[], minimizedIds: string[]) {
      try {
        channel?.postMessage({
          sender: tabId,
          envelope: { kind: "dock-sync", openIds, minimizedIds } satisfies StreamEnvelope,
        });
      } catch {
        // ignore
      }
    },
    close() {
      closed = true;
      window.clearInterval(leaseTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", onBeforeUnload);
      closeSource();
      clearLeaderIfOwner(tabId);
      channel?.close();
    },
  };
}
