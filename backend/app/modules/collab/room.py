"""In-process Yjs collaboration rooms, slot caps, DB snapshots, and Redis relay."""

from __future__ import annotations

import asyncio
import base64
import contextlib
import json
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import pycrdt
from redis.exceptions import RedisError
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import RateLimitedError
from app.core.logging import get_logger
from app.core.redis import get_redis
from app.db.session import get_session_factory
from app.models.collab import PageCollabState
from app.modules.collab.protocol import (
    MSG_AWARENESS,
    MSG_CONTROL,
    MSG_SYNC,
    SYNC_STEP_1,
    SYNC_STEP_2,
    SYNC_UPDATE,
    build_awareness_remove_update,
    decode_control_payload,
    decode_frame,
    decode_sync_payload,
    decode_varbytes,
    encode_awareness_message,
    encode_control,
    encode_sync_step1,
    encode_sync_step2,
    encode_sync_update,
    parse_awareness_client_clocks,
)

logger = get_logger(__name__)

MAX_COLLAB_CONNECTIONS_PER_USER = 8
MAX_COLLAB_USERS_PER_PAGE = 30
MAX_COLLAB_FRAME_BYTES = 2 * 1024 * 1024
PERSIST_DEBOUNCE_SECONDS = 2.0
_CHANNEL_PREFIX = "wikihub:collab:page:"


def collab_channel(page_id: uuid.UUID) -> str:
    return f"{_CHANNEL_PREFIX}{page_id}"


def _xml_node_has_content(node: Any) -> bool:
    if isinstance(node, pycrdt.XmlText):
        return bool(str(node).strip())
    if isinstance(node, pycrdt.XmlElement):
        if node.tag != "paragraph":
            return True
        return any(_xml_node_has_content(child) for child in node.children)
    return False


def _doc_has_prosemirror_content(doc: pycrdt.Doc) -> bool:
    fragment = doc.get("prosemirror", type=pycrdt.XmlFragment)
    return any(_xml_node_has_content(child) for child in fragment.children)


@dataclass
class CollabConnection:
    conn_id: str
    user_id: uuid.UUID
    username: str
    full_name: str
    avatar_url: str | None
    send_bytes: Callable[[bytes], Awaitable[None]]
    close: Callable[[int, str], Awaitable[None]]
    awareness_clocks: dict[int, int] = field(default_factory=dict)
    last_awareness_payload: bytes | None = None


@dataclass
class CollabRoom:
    page_id: uuid.UUID
    doc: pycrdt.Doc = field(default_factory=pycrdt.Doc)
    loaded: bool = False
    seeded: bool = False
    has_unpublished_changes: bool = False
    base_updated_at: datetime | None = None
    contributor_ids: set[str] = field(default_factory=set)
    last_editor_id: uuid.UUID | None = None
    updated_at: datetime | None = None
    seeder_conn_id: str | None = None
    seed_metadata: dict[str, str] | None = None
    connections: dict[str, CollabConnection] = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    persist_task: asyncio.Task[None] | None = None
    pubsub_task: asyncio.Task[None] | None = None
    persist_dirty: bool = False

    def editors_count(self) -> int:
        return len({c.user_id for c in self.connections.values()})


class CollabHub:
    """Manages active Yjs rooms across pages with Redis Pub/Sub cross-worker sync."""

    def __init__(self) -> None:
        self.instance_id: str = uuid.uuid4().hex
        self.rooms: dict[uuid.UUID, CollabRoom] = {}
        self._user_slots: dict[str, int] = {}
        self._page_slots: dict[str, int] = {}

    def acquire_slot(self, user_id: uuid.UUID, page_id: uuid.UUID) -> None:
        uid = str(user_id)
        pid = str(page_id)
        user_count = self._user_slots.get(uid, 0)
        if user_count >= MAX_COLLAB_CONNECTIONS_PER_USER:
            raise RateLimitedError("Too many active collaborative editing sessions.")
        page_count = self._page_slots.get(pid, 0)
        if page_count >= MAX_COLLAB_USERS_PER_PAGE:
            raise RateLimitedError("This page has reached the active collaborators limit.")
        self._user_slots[uid] = user_count + 1
        self._page_slots[pid] = page_count + 1

    def release_slot(self, user_id: uuid.UUID, page_id: uuid.UUID) -> None:
        uid = str(user_id)
        pid = str(page_id)
        u_cur = self._user_slots.get(uid, 0)
        if u_cur <= 1:
            self._user_slots.pop(uid, None)
        else:
            self._user_slots[uid] = u_cur - 1
        p_cur = self._page_slots.get(pid, 0)
        if p_cur <= 1:
            self._page_slots.pop(pid, None)
        else:
            self._page_slots[pid] = p_cur - 1

    def clear(self) -> None:
        """Reset all in-memory state (used on shutdown and in tests)."""
        for room in list(self.rooms.values()):
            if room.persist_task and not room.persist_task.done():
                room.persist_task.cancel()
            if room.pubsub_task and not room.pubsub_task.done():
                room.pubsub_task.cancel()
        self.rooms.clear()
        self._user_slots.clear()
        self._page_slots.clear()

    async def shutdown(self) -> None:
        for room in list(self.rooms.values()):
            if room.persist_dirty and room.seeded:
                with contextlib.suppress(Exception):
                    await self._persist_room_state(room)
        self.clear()

    def get_room(self, page_id: uuid.UUID) -> CollabRoom:
        room = self.rooms.get(page_id)
        if room is None:
            room = CollabRoom(page_id=page_id)
            self.rooms[page_id] = room
        return room

    def active_editors_count(self, page_id: uuid.UUID) -> int:
        room = self.rooms.get(page_id)
        return room.editors_count() if room else 0

    def active_contributors(self, page_id: uuid.UUID) -> set[str]:
        room = self.rooms.get(page_id)
        return set(room.contributor_ids) if room else set()

    async def ensure_loaded(
        self,
        room: CollabRoom,
        *,
        page_updated_at: datetime,
        has_initial_content: bool = False,
        session: AsyncSession | None = None,
    ) -> None:
        async with room.lock:
            if room.loaded:
                return
            row = await self._load_state_row(room.page_id, session=session)
            if row is not None and row.seeded:
                stale_clean = (
                    not row.has_unpublished_changes
                    and row.base_updated_at != page_updated_at
                )
                if not stale_clean:
                    candidate_doc = pycrdt.Doc()
                    if row.yjs_state:
                        candidate_doc.apply_update(row.yjs_state)
                    empty_corrupt_seed = (
                        has_initial_content
                        and not _doc_has_prosemirror_content(candidate_doc)
                    )
                    if not empty_corrupt_seed:
                        room.doc = candidate_doc
                        room.seeded = True
                        room.has_unpublished_changes = row.has_unpublished_changes
                        room.base_updated_at = row.base_updated_at
                        room.contributor_ids = set(row.contributor_ids or [])
                        room.last_editor_id = row.last_editor_id
                        room.updated_at = row.updated_at
                        room.loaded = True
                        return
            room.doc = pycrdt.Doc()
            room.seeded = False
            room.has_unpublished_changes = False
            room.base_updated_at = page_updated_at
            room.contributor_ids = set()
            room.last_editor_id = None
            room.updated_at = None
            room.loaded = True

    async def _load_state_row(
        self, page_id: uuid.UUID, *, session: AsyncSession | None = None
    ) -> PageCollabState | None:
        if session is not None:
            return await session.scalar(
                select(PageCollabState).where(PageCollabState.page_id == page_id)
            )
        async with get_session_factory()() as db:
            return await db.scalar(
                select(PageCollabState).where(PageCollabState.page_id == page_id)
            )

    async def _persist_room_state(
        self, room: CollabRoom, *, session: AsyncSession | None = None
    ) -> None:
        if room.base_updated_at is None:
            return
        yjs_bytes = room.doc.get_update()
        contributors = sorted(room.contributor_ids)
        now = datetime.now(UTC)
        stmt = pg_insert(PageCollabState).values(
            page_id=room.page_id,
            yjs_state=yjs_bytes,
            seeded=room.seeded,
            has_unpublished_changes=room.has_unpublished_changes,
            base_updated_at=room.base_updated_at,
            contributor_ids=contributors,
            last_editor_id=room.last_editor_id,
            updated_at=now,
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=[PageCollabState.page_id],
            set_={
                "yjs_state": yjs_bytes,
                "seeded": room.seeded,
                "has_unpublished_changes": room.has_unpublished_changes,
                "base_updated_at": room.base_updated_at,
                "contributor_ids": contributors,
                "last_editor_id": room.last_editor_id,
                "updated_at": now,
            },
        )
        if session is not None:
            await session.execute(stmt)
            await session.flush()
        else:
            async with get_session_factory()() as db:
                await db.execute(stmt)
                await db.commit()
        room.persist_dirty = False
        room.updated_at = now

    def _schedule_persist(self, room: CollabRoom) -> None:
        room.persist_dirty = True
        if room.persist_task and not room.persist_task.done():
            return

        async def _debounced() -> None:
            try:
                await asyncio.sleep(PERSIST_DEBOUNCE_SECONDS)
                async with room.lock:
                    if room.persist_dirty and room.seeded:
                        await self._persist_room_state(room)
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001 - background persist must not crash loop
                logger.warning("collab_persist_failed", page_id=str(room.page_id), error=str(exc))

        room.persist_task = asyncio.create_task(_debounced())

    async def _send_safe(self, conn: CollabConnection, frame: bytes) -> None:
        try:
            await conn.send_bytes(frame)
        except Exception as exc:  # noqa: BLE001 - disconnected socket during broadcast
            logger.debug("collab_send_failed", conn_id=conn.conn_id, error=str(exc))

    async def _broadcast_local(
        self, room: CollabRoom, frame: bytes, *, exclude_conn_id: str | None = None
    ) -> None:
        targets = [
            conn
            for cid, conn in list(room.connections.items())
            if cid != exclude_conn_id
        ]
        if targets:
            await asyncio.gather(*(self._send_safe(conn, frame) for conn in targets))

    async def _publish_redis(
        self,
        page_id: uuid.UUID,
        kind: str,
        *,
        payload: bytes | None = None,
        meta: dict[str, Any] | None = None,
        origin_conn_id: str | None = None,
    ) -> None:
        envelope: dict[str, Any] = {
            "instance_id": self.instance_id,
            "origin_conn_id": origin_conn_id,
            "kind": kind,
        }
        if payload is not None:
            envelope["payload_b64"] = base64.b64encode(payload).decode("ascii")
        if meta is not None:
            envelope["meta"] = meta
        try:
            redis = get_redis()
            await redis.publish(collab_channel(page_id), json.dumps(envelope, ensure_ascii=False))
        except (RedisError, OSError) as exc:
            logger.debug("collab_redis_publish_fallback", page_id=str(page_id), error=str(exc))

    def _ensure_pubsub_listener(self, room: CollabRoom) -> None:
        if room.pubsub_task and not room.pubsub_task.done():
            return

        async def _listen() -> None:
            pubsub = None
            try:
                redis = get_redis()
                pubsub = redis.pubsub()
                await pubsub.subscribe(collab_channel(room.page_id))
                while room.connections:
                    msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                    if msg and msg.get("type") == "message":
                        raw = msg["data"]
                        if isinstance(raw, bytes):
                            raw = raw.decode("utf-8")
                        await self._handle_redis_envelope(room, json.loads(raw))
                    await asyncio.sleep(0.02)
            except asyncio.CancelledError:
                raise
            except (RedisError, OSError) as exc:
                logger.debug(
                    "collab_redis_subscribe_fallback",
                    page_id=str(room.page_id),
                    error=str(exc),
                )
            finally:
                if pubsub is not None:
                    with contextlib.suppress(Exception):
                        await pubsub.unsubscribe(collab_channel(room.page_id))
                        await pubsub.aclose()

        room.pubsub_task = asyncio.create_task(_listen())

    async def _handle_redis_envelope(self, room: CollabRoom, envelope: dict[str, Any]) -> None:
        if envelope.get("instance_id") == self.instance_id:
            return
        kind = envelope.get("kind")
        payload_b64 = envelope.get("payload_b64")
        payload = base64.b64decode(payload_b64) if isinstance(payload_b64, str) else b""
        raw_meta = envelope.get("meta")
        meta: dict[str, Any] = raw_meta if isinstance(raw_meta, dict) else {}

        if kind == "sync_update" and payload:
            async with room.lock:
                room.doc.apply_update(payload)
                if room.seeded:
                    room.has_unpublished_changes = True
                    editor_id = meta.get("user_id")
                    if isinstance(editor_id, str) and editor_id:
                        room.contributor_ids.add(editor_id)
            await self._broadcast_local(room, encode_sync_update(payload))
        elif kind == "seeded":
            async with room.lock:
                if payload:
                    room.doc.apply_update(payload)
                room.seeded = True
                room.seeder_conn_id = None
            if payload:
                await self._broadcast_local(room, encode_sync_update(payload))
            await self._broadcast_local(room, encode_control({"type": "seeded"}))
        elif kind == "awareness" and payload:
            await self._broadcast_local(room, encode_awareness_message(payload))
        elif kind == "published":
            async with room.lock:
                room.has_unpublished_changes = False
                room.contributor_ids.clear()
                updated_iso = meta.get("updated_at")
                if isinstance(updated_iso, str):
                    room.base_updated_at = datetime.fromisoformat(updated_iso)
            await self._broadcast_local(room, encode_control({"type": "published", **meta}))
        elif kind == "peer_discarded":
            await self._broadcast_local(room, encode_control({"type": "peer_discarded", **meta}))
        elif kind == "reset":
            async with room.lock:
                room.doc = pycrdt.Doc()
                room.seeded = False
                room.has_unpublished_changes = False
                room.contributor_ids.clear()
                room.last_editor_id = None
                room.seeder_conn_id = None
            await self._broadcast_local(room, encode_control({"type": "reset", **meta}))
        elif kind == "revoked":
            target_user_id = meta.get("user_id")
            reason = str(meta.get("reason") or "permission_revoked")
            code = int(meta.get("code") or 4403)
            await self._revoke_local_connections(
                room, user_id=target_user_id, reason=reason, code=code
            )

    async def join(
        self,
        room: CollabRoom,
        conn: CollabConnection,
        *,
        initial_title: str,
        initial_content: str,
        content_format: str,
        page_updated_at: datetime,
    ) -> None:
        await self.ensure_loaded(
            room,
            page_updated_at=page_updated_at,
            has_initial_content=bool(initial_content and initial_content.strip()),
        )

        should_request_seed = False
        cached_awareness: list[bytes] = []
        async with room.lock:
            room.connections[conn.conn_id] = conn
            room.seed_metadata = {
                "initial_title": initial_title,
                "initial_content": initial_content,
                "content_format": content_format,
            }
            if not room.seeded and room.seeder_conn_id is None:
                room.seeder_conn_id = conn.conn_id
                should_request_seed = True
            needs_seed = not room.seeded
            editors_count = room.editors_count()
            sv = room.doc.get_state()
            cached_awareness = [
                other.last_awareness_payload
                for cid, other in room.connections.items()
                if cid != conn.conn_id and other.last_awareness_payload is not None
            ]
            meta_frame = encode_control(
                {
                    "type": "meta",
                    "needs_seed": needs_seed,
                    "has_unpublished_changes": room.has_unpublished_changes,
                    "base_updated_at": (
                        room.base_updated_at.isoformat() if room.base_updated_at else None
                    ),
                    "page_updated_at": page_updated_at.isoformat(),
                    "editors_count": editors_count,
                }
            )

        self._ensure_pubsub_listener(room)
        await self._send_safe(conn, meta_frame)
        await self._send_safe(conn, encode_sync_step1(sv))
        for aw_payload in cached_awareness:
            await self._send_safe(conn, encode_awareness_message(aw_payload))
        if should_request_seed:
            await self._send_safe(
                conn,
                encode_control(
                    {
                        "type": "seed_request",
                        "initial_title": initial_title,
                        "initial_content": initial_content,
                        "content_format": content_format,
                    }
                ),
            )
        await self._broadcast_local(
            room,
            encode_control({"type": "editors_count", "editors_count": editors_count}),
            exclude_conn_id=conn.conn_id,
        )

    async def handle_frame(self, room: CollabRoom, conn: CollabConnection, raw: bytes) -> None:
        if len(raw) > MAX_COLLAB_FRAME_BYTES:
            raise ValueError("Collaborative message exceeds maximum frame size.")
        msg_type, body = decode_frame(raw)

        if msg_type == MSG_SYNC:
            sync_type, payload = decode_sync_payload(body)
            if sync_type == SYNC_STEP_1:
                async with room.lock:
                    reply = encode_sync_step2(room.doc.get_update(payload))
                await self._send_safe(conn, reply)
                return

            if sync_type in (SYNC_STEP_2, SYNC_UPDATE):
                if len(payload) <= 2:
                    return
                async with room.lock:
                    is_seed_stream = not room.seeded and room.seeder_conn_id == conn.conn_id
                    before = (
                        room.doc.get_update()
                        if (not is_seed_stream and not room.has_unpublished_changes)
                        else None
                    )
                    room.doc.apply_update(payload)
                    changed = before is None or room.doc.get_update() != before
                    if not is_seed_stream and changed:
                        room.has_unpublished_changes = True
                        room.contributor_ids.add(str(conn.user_id))
                        room.last_editor_id = conn.user_id
                        room.updated_at = datetime.now(UTC)
                        self._schedule_persist(room)
                await self._broadcast_local(
                    room, encode_sync_update(payload), exclude_conn_id=conn.conn_id
                )
                await self._publish_redis(
                    room.page_id,
                    "sync_update",
                    payload=payload,
                    meta={"user_id": str(conn.user_id)} if not is_seed_stream else {},
                    origin_conn_id=conn.conn_id,
                )
                return
            raise ValueError(f"Unsupported sync type: {sync_type}")

        if msg_type == MSG_AWARENESS:
            payload, _ = decode_varbytes(body, 0)
            clocks = parse_awareness_client_clocks(payload)
            conn.awareness_clocks.update(clocks)
            conn.last_awareness_payload = payload
            await self._broadcast_local(
                room, encode_awareness_message(payload), exclude_conn_id=conn.conn_id
            )
            await self._publish_redis(
                room.page_id,
                "awareness",
                payload=payload,
                origin_conn_id=conn.conn_id,
            )
            return

        if msg_type == MSG_CONTROL:
            ctrl = decode_control_payload(body)
            ctrl_type = ctrl.get("type")
            if ctrl_type == "seed_complete":
                snapshot = b""
                async with room.lock:
                    if room.seeder_conn_id == conn.conn_id:
                        room.seeded = True
                        room.seeder_conn_id = None
                        room.has_unpublished_changes = False
                        room.contributor_ids.clear()
                        room.updated_at = datetime.now(UTC)
                        await self._persist_room_state(room)
                        snapshot = room.doc.get_update()
                if snapshot:
                    await self._broadcast_local(
                        room,
                        encode_sync_update(snapshot),
                        exclude_conn_id=conn.conn_id,
                    )
                    await self._broadcast_local(
                        room,
                        encode_control({"type": "seeded"}),
                        exclude_conn_id=conn.conn_id,
                    )
                    await self._publish_redis(room.page_id, "seeded", payload=snapshot)
            elif ctrl_type == "local_discard":
                meta = {
                    "actor_id": str(conn.user_id),
                    "actor_name": conn.full_name or conn.username,
                }
                await self._broadcast_local(
                    room,
                    encode_control({"type": "peer_discarded", **meta}),
                    exclude_conn_id=conn.conn_id,
                )
                await self._publish_redis(
                    room.page_id,
                    "peer_discarded",
                    meta=meta,
                    origin_conn_id=conn.conn_id,
                )
            return

        raise ValueError(f"Unsupported frame type: {msg_type}")

    async def leave(self, room: CollabRoom, conn: CollabConnection) -> None:
        removal_payload = b""
        next_seeder: CollabConnection | None = None
        seed_metadata: dict[str, str] | None = None
        editors_count = 0
        should_flush = False

        async with room.lock:
            room.connections.pop(conn.conn_id, None)
            if conn.awareness_clocks:
                removal_payload = build_awareness_remove_update(conn.awareness_clocks)
            if room.seeder_conn_id == conn.conn_id and not room.seeded:
                room.seeder_conn_id = None
                room.doc = pycrdt.Doc()
                if room.connections and room.seed_metadata is not None:
                    next_seeder = next(iter(room.connections.values()))
                    room.seeder_conn_id = next_seeder.conn_id
                    seed_metadata = dict(room.seed_metadata)
            editors_count = room.editors_count()
            if not room.connections:
                if room.persist_task and not room.persist_task.done():
                    room.persist_task.cancel()
                    room.persist_task = None
                should_flush = room.persist_dirty and room.seeded
                if room.pubsub_task and not room.pubsub_task.done():
                    room.pubsub_task.cancel()
                    room.pubsub_task = None

        if removal_payload:
            await self._broadcast_local(room, encode_awareness_message(removal_payload))
            await self._publish_redis(room.page_id, "awareness", payload=removal_payload)

        if next_seeder is not None and seed_metadata is not None:
            await self._send_safe(
                next_seeder,
                encode_control({"type": "seed_request", **seed_metadata}),
            )

        if room.connections:
            await self._broadcast_local(
                room,
                encode_control({"type": "editors_count", "editors_count": editors_count}),
            )
        elif should_flush:
            async with room.lock:
                if room.persist_dirty and room.seeded:
                    with contextlib.suppress(Exception):
                        await self._persist_room_state(room)

        if not room.connections:
            self.rooms.pop(room.page_id, None)

    async def publish_room_published(
        self,
        page_id: uuid.UUID,
        *,
        actor_id: uuid.UUID,
        actor_name: str,
        version: int,
        updated_at: datetime,
        title: str,
        session: AsyncSession | None = None,
    ) -> None:
        room = self.rooms.get(page_id)
        if room is not None:
            async with room.lock:
                if room.persist_task and not room.persist_task.done():
                    room.persist_task.cancel()
                    room.persist_task = None
                room.has_unpublished_changes = False
                room.contributor_ids.clear()
                room.base_updated_at = updated_at
                room.updated_at = updated_at
                room.last_editor_id = actor_id
                if room.seeded:
                    await self._persist_room_state(room, session=session)
        else:
            db = session
            if db is not None:
                row = await db.scalar(
                    select(PageCollabState).where(PageCollabState.page_id == page_id)
                )
                if row is not None:
                    row.has_unpublished_changes = False
                    row.contributor_ids = []
                    row.base_updated_at = updated_at
                    row.last_editor_id = actor_id

        meta = {
            "actor_id": str(actor_id),
            "actor_name": actor_name,
            "version": version,
            "updated_at": updated_at.isoformat(),
            "title": title,
        }
        if room is not None and room.connections:
            await self._broadcast_local(room, encode_control({"type": "published", **meta}))
        await self._publish_redis(page_id, "published", meta=meta)

    async def reset_room(
        self,
        page_id: uuid.UUID,
        *,
        reason: str,
        actor_id: uuid.UUID | None = None,
        actor_name: str | None = None,
        session: AsyncSession | None = None,
    ) -> int:
        notified = 0
        room = self.rooms.get(page_id)
        if room is not None:
            async with room.lock:
                if room.persist_task and not room.persist_task.done():
                    room.persist_task.cancel()
                    room.persist_task = None
                room.doc = pycrdt.Doc()
                room.seeded = False
                room.has_unpublished_changes = False
                room.contributor_ids.clear()
                room.last_editor_id = None
                room.seeder_conn_id = None
                room.persist_dirty = False
                notified = len(room.connections)

        if session is not None:
            await session.execute(
                delete(PageCollabState).where(PageCollabState.page_id == page_id)
            )
        else:
            async with get_session_factory()() as db:
                await db.execute(
                    delete(PageCollabState).where(PageCollabState.page_id == page_id)
                )
                await db.commit()

        meta = {
            "reason": reason,
            "actor_id": str(actor_id) if actor_id else None,
            "actor_name": actor_name,
        }
        if room is not None and room.connections:
            await self._broadcast_local(room, encode_control({"type": "reset", **meta}))
        await self._publish_redis(page_id, "reset", meta=meta)
        return notified

    async def _revoke_local_connections(
        self,
        room: CollabRoom,
        *,
        user_id: str | None,
        reason: str,
        code: int,
    ) -> None:
        targets = [
            conn
            for conn in list(room.connections.values())
            if user_id is None or str(conn.user_id) == user_id
        ]
        if not targets:
            return
        frame = encode_control({"type": "revoked", "reason": reason})
        for conn in targets:
            await self._send_safe(conn, frame)
            with contextlib.suppress(Exception):
                await conn.close(code, reason)

    async def revoke_all_rooms(self, reason: str = "collab_disabled", code: int = 4409) -> None:
        for page_id, room in list(self.rooms.items()):
            await self._revoke_local_connections(room, user_id=None, reason=reason, code=code)
            await self._publish_redis(
                page_id, "revoked", meta={"user_id": None, "reason": reason, "code": code}
            )


collab_hub = CollabHub()
