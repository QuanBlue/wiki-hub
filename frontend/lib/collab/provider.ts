import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import type * as Y from "yjs";
import { apiBaseUrl } from "@/lib/env";
import type {
  CollabConnectionStatus,
  CollabPeerDiscardedEvent,
  CollabPublishedEvent,
  CollabResetEvent,
  CollabRevokedReason,
} from "@/types/api";

export const COLLAB_MSG_SYNC = 0;
export const COLLAB_MSG_AWARENESS = 1;
export const COLLAB_MSG_CONTROL = 100;

const TERMINAL_CLOSE_CODES = new Map<number, CollabRevokedReason>([
  [4401, "session_expired"],
  [4403, "permission_revoked"],
  [4409, "collab_disabled"],
]);

const RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000, 10000];

export interface CollabSeedRequest {
  initial_title: string;
  initial_content: string;
  content_format: "html" | "markdown";
}

export interface CollabMetaPayload {
  needs_seed: boolean;
  has_unpublished_changes: boolean;
  base_updated_at: string | null;
  page_updated_at: string;
  editors_count: number;
}

export interface CollabAwarenessUser {
  id: string;
  username: string;
  name: string;
  slot: number;
  color: string;
  avatarUrl?: string | null;
}

export interface WikiHubCollabProviderOptions {
  spaceKey: string;
  pageSlug: string;
  doc: Y.Doc;
  user: CollabAwarenessUser;
  onStatusChange?: (status: CollabConnectionStatus) => void;
  onMeta?: (meta: CollabMetaPayload) => void;
  onSeedRequest?: (seed: CollabSeedRequest) => void;
  onSeeded?: () => void;
  onEditorsCountChange?: (count: number) => void;
  onPublished?: (event: CollabPublishedEvent) => void;
  onReset?: (event: CollabResetEvent) => void;
  onPeerDiscarded?: (event: CollabPeerDiscardedEvent) => void;
  onRevoked?: (reason: CollabRevokedReason) => void;
  onUnpublishedChange?: (hasUnpublished: boolean) => void;
}

export function buildCollabWsUrl(spaceKey: string, pageSlug: string): string {
  const base =
    apiBaseUrl() ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:8000");
  const wsProtocol = base.startsWith("https") ? "wss:" : "ws:";
  const host = base.replace(/^https?:\/\//, "");
  return `${wsProtocol}//${host}/api/v1/spaces/${encodeURIComponent(spaceKey)}/pages/${encodeURIComponent(pageSlug)}/collab/ws`;
}

export class WikiHubCollabProvider {
  public readonly doc: Y.Doc;
  public readonly awareness: awarenessProtocol.Awareness;
  public status: CollabConnectionStatus = "connecting";
  public editorsCount = 1;
  public hasUnpublishedChanges = false;

  private readonly options: WikiHubCollabProviderOptions;
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private destroyed = false;
  private revoked = false;
  private syncedOnce = false;
  private isSeeding = false;

  constructor(options: WikiHubCollabProviderOptions) {
    this.options = options;
    this.doc = options.doc;
    this.awareness = new awarenessProtocol.Awareness(options.doc);
    this.awareness.setLocalStateField("user", options.user);

    this.doc.on("update", this.handleDocUpdate);
    this.awareness.on("update", this.handleAwarenessUpdate);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
    this.connect();
  }

  private setStatus(next: CollabConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.options.onStatusChange?.(next);
  }

  private sendRaw(bytes: Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(bytes);
    }
  }

  private sendControl(payload: Record<string, unknown>): void {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, COLLAB_MSG_CONTROL);
    encoding.writeVarString(encoder, JSON.stringify(payload));
    this.sendRaw(encoding.toUint8Array(encoder));
  }

  public notifySeedComplete(): void {
    this.isSeeding = false;
    this.sendControl({ type: "seed_complete" });
  }

  public notifyLocalEditsDiscarded(): void {
    this.sendControl({ type: "local_discard" });
  }

  private handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === this) return;
    if (!this.isSeeding && update.length > 2 && !this.hasUnpublishedChanges) {
      this.hasUnpublishedChanges = true;
      this.options.onUnpublishedChange?.(true);
    }
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, COLLAB_MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    this.sendRaw(encoding.toUint8Array(encoder));
  };

  private handleAwarenessUpdate = (
    {
      added,
      updated,
      removed,
    }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this || origin === "timeout") return;
    // Broadcast only this client's awareness state so local timeout evictions or
    // echoed remote updates never overwrite our server-cached awareness payload.
    const localChanged = added
      .concat(updated)
      .concat(removed)
      .filter((id) => id === this.doc.clientID);
    if (localChanged.length === 0) return;
    const payload = awarenessProtocol.encodeAwarenessUpdate(
      this.awareness,
      localChanged,
    );
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, COLLAB_MSG_AWARENESS);
    encoding.writeVarUint8Array(encoder, payload);
    this.sendRaw(encoding.toUint8Array(encoder));
  };

  private handleVisibilityChange = (): void => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      this.ws &&
      this.ws.readyState === WebSocket.OPEN
    ) {
      const local = this.awareness.getLocalState();
      if (local !== null) {
        this.awareness.setLocalState(local);
      }
    }
  };

  public connect(): void {
    if (this.destroyed || this.revoked) return;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.setStatus(this.syncedOnce ? "reconnecting" : "connecting");
    const url = buildCollabWsUrl(this.options.spaceKey, this.options.pageSlug);
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    this.ws = socket;

    socket.onopen = () => {
      if (this.destroyed || this.ws !== socket) return;
      this.reconnectAttempt = 0;

      const syncEnc = encoding.createEncoder();
      encoding.writeVarUint(syncEnc, COLLAB_MSG_SYNC);
      syncProtocol.writeSyncStep1(syncEnc, this.doc);
      this.sendRaw(encoding.toUint8Array(syncEnc));

      const awPayload = awarenessProtocol.encodeAwarenessUpdate(
        this.awareness,
        [this.doc.clientID],
      );
      const awEnc = encoding.createEncoder();
      encoding.writeVarUint(awEnc, COLLAB_MSG_AWARENESS);
      encoding.writeVarUint8Array(awEnc, awPayload);
      this.sendRaw(encoding.toUint8Array(awEnc));
    };

    socket.onmessage = (event: MessageEvent) => {
      if (this.destroyed || this.ws !== socket) return;
      if (event.data instanceof ArrayBuffer) {
        this.handleBinaryMessage(new Uint8Array(event.data));
      } else if (event.data instanceof Blob) {
        void event.data.arrayBuffer().then((buf) => {
          if (!this.destroyed && this.ws === socket) {
            this.handleBinaryMessage(new Uint8Array(buf));
          }
        });
      }
    };

    socket.onclose = (event: CloseEvent) => {
      if (this.ws === socket) {
        this.ws = null;
      }
      if (this.destroyed) {
        this.setStatus("disconnected");
        return;
      }
      const terminalReason = TERMINAL_CLOSE_CODES.get(event.code);
      if (this.revoked || terminalReason !== undefined) {
        if (!this.revoked) {
          this.revoked = true;
          this.setStatus("revoked");
          this.options.onRevoked?.(
            (event.reason as CollabRevokedReason) || terminalReason!,
          );
        }
        return;
      }
      this.setStatus("reconnecting");
      const delay =
        RECONNECT_DELAYS_MS[
          Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)
        ];
      this.reconnectAttempt += 1;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, delay);
    };
  }

  private handleBinaryMessage(bytes: Uint8Array): void {
    const decoder = decoding.createDecoder(bytes);
    const msgType = decoding.readVarUint(decoder);

    if (msgType === COLLAB_MSG_SYNC) {
      const reply = encoding.createEncoder();
      encoding.writeVarUint(reply, COLLAB_MSG_SYNC);
      const syncType = syncProtocol.readSyncMessage(
        decoder,
        reply,
        this.doc,
        this,
      );
      if (syncType === syncProtocol.messageYjsSyncStep2) {
        this.syncedOnce = true;
        this.setStatus("synced");
      } else if (
        syncType === syncProtocol.messageYjsUpdate &&
        this.syncedOnce &&
        !this.hasUnpublishedChanges
      ) {
        this.hasUnpublishedChanges = true;
        this.options.onUnpublishedChange?.(true);
      }
      if (encoding.length(reply) > 1) {
        this.sendRaw(encoding.toUint8Array(reply));
      }
      return;
    }

    if (msgType === COLLAB_MSG_AWARENESS) {
      const payload = decoding.readVarUint8Array(decoder);
      awarenessProtocol.applyAwarenessUpdate(this.awareness, payload, this);
      return;
    }

    if (msgType === COLLAB_MSG_CONTROL) {
      const rawJson = decoding.readVarString(decoder);
      const msg = JSON.parse(rawJson) as Record<string, unknown>;
      this.handleControlMessage(msg);
    }
  }

  private handleControlMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === "meta") {
      this.hasUnpublishedChanges = Boolean(msg.has_unpublished_changes);
      this.editorsCount = Number(msg.editors_count ?? 1);
      if (!msg.needs_seed) {
        this.syncedOnce = true;
        this.setStatus("synced");
      }
      this.options.onMeta?.(msg as unknown as CollabMetaPayload);
      this.options.onUnpublishedChange?.(this.hasUnpublishedChanges);
      this.options.onEditorsCountChange?.(this.editorsCount);
      return;
    }
    if (type === "seed_request") {
      this.isSeeding = true;
      this.syncedOnce = true;
      this.setStatus("synced");
      this.options.onSeedRequest?.(msg as unknown as CollabSeedRequest);
      return;
    }
    if (type === "seeded") {
      this.isSeeding = false;
      this.syncedOnce = true;
      this.setStatus("synced");
      this.options.onSeeded?.();
      return;
    }
    if (type === "editors_count") {
      this.editorsCount = Number(msg.editors_count ?? 1);
      this.options.onEditorsCountChange?.(this.editorsCount);
      return;
    }
    if (type === "published") {
      this.hasUnpublishedChanges = false;
      this.options.onUnpublishedChange?.(false);
      this.options.onPublished?.(msg as unknown as CollabPublishedEvent);
      return;
    }
    if (type === "reset") {
      this.isSeeding = false;
      this.hasUnpublishedChanges = false;
      this.options.onUnpublishedChange?.(false);
      this.options.onReset?.(msg as unknown as CollabResetEvent);
      return;
    }
    if (type === "peer_discarded") {
      this.options.onPeerDiscarded?.(msg as unknown as CollabPeerDiscardedEvent);
      return;
    }
    if (type === "revoked") {
      this.revoked = true;
      this.setStatus("revoked");
      this.options.onRevoked?.(
        String(msg.reason || "permission_revoked") as CollabRevokedReason,
      );
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.doc.off("update", this.handleDocUpdate);
    this.awareness.off("update", this.handleAwarenessUpdate);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      awarenessProtocol.removeAwarenessStates(
        this.awareness,
        [this.doc.clientID],
        "destroy",
      );
      this.ws.close(1000, "client_leave");
    } else if (this.ws) {
      this.ws.close();
    }
    this.ws = null;
    this.awareness.destroy();
    this.setStatus("disconnected");
  }
}
