"""Unit tests for CollabHub rooms, seeder election, Yjs sync, and Redis relay."""

from __future__ import annotations

import asyncio
import base64
import json
import uuid
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pycrdt
import pytest

from app.core.exceptions import RateLimitedError
from app.modules.collab.protocol import (
    MSG_AWARENESS,
    MSG_CONTROL,
    MSG_SYNC,
    decode_control_payload,
    decode_frame,
    decode_sync_payload,
    decode_varbytes,
    encode_awareness_message,
    encode_control,
    encode_sync_step1,
    encode_sync_step2,
    encode_sync_update,
    encode_varbytes,
    encode_varuint,
    parse_awareness_client_clocks,
)
from app.modules.collab.room import (
    MAX_COLLAB_CONNECTIONS_PER_USER,
    MAX_COLLAB_FRAME_BYTES,
    MAX_COLLAB_USERS_PER_PAGE,
    CollabConnection,
    CollabHub,
    collab_channel,
)


def _make_conn(user_id: uuid.UUID | None = None, name: str = "Alice"):
    sent: list[bytes] = []
    closed: list[tuple[int, str]] = []

    async def send_bytes(data: bytes) -> None:
        sent.append(data)

    async def close(code: int, reason: str) -> None:
        closed.append((code, reason))

    conn = CollabConnection(
        conn_id=uuid.uuid4().hex,
        user_id=user_id or uuid.uuid4(),
        username=name.lower(),
        full_name=name,
        avatar_url=None,
        send_bytes=send_bytes,
        close=close,
    )
    return conn, sent, closed


def _parse_sent(frames: list[bytes]) -> list[tuple[int, object]]:
    out: list[tuple[int, object]] = []
    for raw in frames:
        msg_type, body = decode_frame(raw)
        if msg_type == MSG_CONTROL:
            out.append((msg_type, decode_control_payload(body)))
        elif msg_type == MSG_SYNC:
            out.append((msg_type, decode_sync_payload(body)))
        else:
            payload, _ = decode_varbytes(body)
            out.append((msg_type, payload))
    return out


def test_slot_caps_and_channel_name() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    user_id = uuid.uuid4()
    assert collab_channel(page_id).endswith(str(page_id))

    for _ in range(MAX_COLLAB_CONNECTIONS_PER_USER):
        hub.acquire_slot(user_id, page_id)
    with pytest.raises(RateLimitedError, match="Too many active"):
        hub.acquire_slot(user_id, page_id)
    for _ in range(MAX_COLLAB_CONNECTIONS_PER_USER):
        hub.release_slot(user_id, page_id)

    other_users = [uuid.uuid4() for _ in range(MAX_COLLAB_USERS_PER_PAGE)]
    for uid in other_users:
        hub.acquire_slot(uid, page_id)
    with pytest.raises(RateLimitedError, match="active collaborators limit"):
        hub.acquire_slot(uuid.uuid4(), page_id)
    for uid in other_users:
        hub.release_slot(uid, page_id)
    hub.clear()


@pytest.mark.asyncio
async def test_join_seed_sync_and_seeder_failover() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    now = datetime.now(UTC)

    with (
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch.object(hub, "_persist_room_state", AsyncMock()) as mock_persist,
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
    ):
        room = hub.get_room(page_id)
        conn1, sent1, _ = _make_conn(name="Alice")
        conn2, sent2, _ = _make_conn(name="Bob")

        await hub.join(
            room,
            conn1,
            initial_title="Doc Title",
            initial_content="<p>Hello</p>",
            content_format="html",
            page_updated_at=now,
        )
        parsed1 = _parse_sent(sent1)
        assert parsed1[0][1]["type"] == "meta"
        assert parsed1[0][1]["needs_seed"] is True
        assert parsed1[2][1]["type"] == "seed_request"

        # Second client joins before seeder completes -> must NOT get seed_request
        await hub.join(
            room,
            conn2,
            initial_title="Doc Title",
            initial_content="<p>Hello</p>",
            content_format="html",
            page_updated_at=now,
        )
        parsed2 = _parse_sent(sent2)
        assert all(
            not (t == MSG_CONTROL and isinstance(v, dict) and v.get("type") == "seed_request")
            for t, v in parsed2
        )

        # Seeder disconnects before completing -> failover hands seed_request to Bob
        sent2.clear()
        await hub.leave(room, conn1)
        parsed2_after = _parse_sent(sent2)
        assert any(
            t == MSG_CONTROL and isinstance(v, dict) and v.get("type") == "seed_request"
            for t, v in parsed2_after
        )

        # Bob sends initial seed update + seed_complete
        seed_doc = pycrdt.Doc()
        seed_doc["title"] = pycrdt.Text("Doc Title")
        await hub.handle_frame(room, conn2, encode_sync_update(seed_doc.get_update()))
        await hub.handle_frame(room, conn2, encode_control({"type": "seed_complete"}))
        assert room.seeded is True
        assert room.has_unpublished_changes is False
        assert mock_persist.await_count == 1

        # Empty update does not dirty; real update marks has_unpublished_changes & contributor
        await hub.handle_frame(room, conn2, encode_sync_step2(b"\x00\x00"))
        assert room.has_unpublished_changes is False

        sv = room.doc.get_state()
        seed_doc["title"].insert(len("Doc Title"), "!")
        delta = seed_doc.get_update(sv)
        await hub.handle_frame(room, conn2, encode_sync_update(delta))
        assert room.has_unpublished_changes is True
        assert str(conn2.user_id) in room.contributor_ids
        assert hub.active_editors_count(page_id) == 1
        assert str(conn2.user_id) in hub.active_contributors(page_id)

        # Sync step 1 reply
        sent2.clear()
        await hub.handle_frame(room, conn2, encode_sync_step1(b"\x00"))
        assert _parse_sent(sent2)[0][0] == MSG_SYNC

        # Awareness tracking & cleanup on leave
        conn3, sent3, _ = _make_conn(name="Carol")
        aw = (
            encode_varuint(1)
            + encode_varuint(101)
            + encode_varuint(1)
            + encode_varbytes(b'{"user":{"name":"Bob"}}')
        )
        await hub.handle_frame(room, conn2, encode_awareness_message(aw))
        await hub.join(
            room,
            conn3,
            initial_title="Doc Title",
            initial_content="<p>Hello</p>",
            content_format="html",
            page_updated_at=now,
        )
        assert any(t == MSG_AWARENESS for t, _ in _parse_sent(sent3))

        sent3.clear()
        await hub.leave(room, conn2)
        aw_removals = [v for t, v in _parse_sent(sent3) if t == MSG_AWARENESS]
        assert aw_removals
        assert parse_awareness_client_clocks(aw_removals[0]) == {101: 2}

        await hub.leave(room, conn3)
        assert page_id not in hub.rooms
        await hub.shutdown()


@pytest.mark.asyncio
async def test_frame_validation_and_redis_relay() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    room = hub.get_room(page_id)
    conn, sent, closed = _make_conn(name="Alice")

    with (
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
    ):
        await hub.join(
            room,
            conn,
            initial_title="T",
            initial_content="",
            content_format="html",
            page_updated_at=datetime.now(UTC),
        )
        room.seeded = True
        room.seeder_conn_id = None

        with pytest.raises(ValueError, match="exceeds maximum"):
            await hub.handle_frame(room, conn, b"x" * (MAX_COLLAB_FRAME_BYTES + 1))

        with pytest.raises(ValueError, match="Unsupported sync type"):
            await hub.handle_frame(
                room, conn, encode_varuint(MSG_SYNC) + encode_varuint(9) + encode_varbytes(b"a")
            )

        with pytest.raises(ValueError, match="Unsupported frame type"):
            await hub.handle_frame(room, conn, encode_varuint(77) + b"abc")

        # Self-instance Redis envelope is ignored
        sent.clear()
        await hub._handle_redis_envelope(
            room, {"instance_id": hub.instance_id, "kind": "reset"}
        )
        assert sent == []

        # Remote sync_update, seeded, awareness, published, reset, revoked
        room.doc["title"] = pycrdt.Text()
        remote_doc = pycrdt.Doc()
        remote_doc["title"] = pycrdt.Text("Remote")
        update_b64 = base64.b64encode(remote_doc.get_update()).decode()
        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "sync_update",
                "payload_b64": update_b64,
                "meta": {"user_id": "u-remote"},
            },
        )
        assert str(room.doc["title"]) == "Remote"
        assert "u-remote" in room.contributor_ids

        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "awareness",
                "payload_b64": base64.b64encode(b"\x01\x01\x01\x02{}").decode(),
            },
        )
        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "published",
                "meta": {
                    "actor_name": "Remote",
                    "version": 2,
                    "updated_at": datetime.now(UTC).isoformat(),
                    "title": "Remote",
                },
            },
        )
        assert room.has_unpublished_changes is False

        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "seeded",
                "payload_b64": update_b64,
            },
        )
        assert room.seeded is True

        # Local discard from a participant broadcasts peer_discarded to others (not self)
        peer_conn, peer_sent, _ = _make_conn(name="Peer")
        room.connections[peer_conn.conn_id] = peer_conn
        sent.clear()
        await hub.handle_frame(room, conn, encode_control({"type": "local_discard"}))
        assert sent == []
        assert (
            MSG_CONTROL,
            {
                "type": "peer_discarded",
                "actor_id": str(conn.user_id),
                "actor_name": "Alice",
            },
        ) in _parse_sent(peer_sent)
        room.connections.pop(peer_conn.conn_id, None)

        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "peer_discarded",
                "meta": {"actor_id": "u-remote", "actor_name": "Remote"},
            },
        )
        assert (
            MSG_CONTROL,
            {
                "type": "peer_discarded",
                "actor_id": "u-remote",
                "actor_name": "Remote",
            },
        ) in _parse_sent(sent)

        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "reset",
                "meta": {"reason": "discarded", "actor_name": "Remote"},
            },
        )
        assert room.seeded is False

        await hub._handle_redis_envelope(
            room,
            {
                "instance_id": "other-worker",
                "kind": "revoked",
                "meta": {"user_id": str(conn.user_id), "reason": "collab_disabled", "code": 4409},
            },
        )
        assert closed == [(4409, "collab_disabled")]

        # Also cover hub.revoke_all_rooms, publish_room_published, reset_room, and Redis listener
        fake_pubsub = MagicMock()
        fake_pubsub.subscribe = AsyncMock()
        fake_pubsub.unsubscribe = AsyncMock()
        fake_pubsub.aclose = AsyncMock()
        envelope_bytes = json.dumps(
            {
                "instance_id": "worker-2",
                "kind": "awareness",
                "payload_b64": base64.b64encode(b"\x01\x02\x01\x02{}").decode(),
            }
        ).encode()
        fake_pubsub.get_message = AsyncMock(
            side_effect=[{"type": "message", "data": envelope_bytes}, asyncio.CancelledError()]
        )
        fake_redis = MagicMock()
        fake_redis.publish = AsyncMock()
        fake_redis.pubsub = MagicMock(return_value=fake_pubsub)
        with patch("app.modules.collab.room.get_redis", return_value=fake_redis):
            room.pubsub_task = None
            hub._ensure_pubsub_listener(room)
            await asyncio.sleep(0.05)
            await hub.publish_room_published(
                page_id,
                actor_id=conn.user_id,
                actor_name="Alice",
                version=3,
                updated_at=datetime.now(UTC),
                title="T",
                session=MagicMock(scalar=AsyncMock(return_value=None)),
            )
            sent.clear()
            await hub.reset_room(
                page_id,
                reason="discarded",
                actor_id="u-alice",
                actor_name="Alice",
                session=MagicMock(execute=AsyncMock()),
            )
            assert (
                MSG_CONTROL,
                {
                    "type": "reset",
                    "reason": "discarded",
                    "actor_id": "u-alice",
                    "actor_name": "Alice",
                },
            ) in _parse_sent(sent)
            await hub.revoke_all_rooms()
            assert fake_redis.publish.await_count >= 3
        hub.clear()


@pytest.mark.asyncio
async def test_ensure_loaded_stale_and_persisted_and_debounced_save() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    t1 = datetime(2026, 1, 1, tzinfo=UTC)
    t2 = datetime(2026, 1, 2, tzinfo=UTC)
    doc = pycrdt.Doc()
    doc["title"] = pycrdt.Text("Saved Title")

    # 1. Seeded & matching base_updated_at -> loads state
    row_ok = MagicMock(
        seeded=True,
        has_unpublished_changes=False,
        base_updated_at=t1,
        yjs_state=doc.get_update(),
        contributor_ids=["u1"],
        last_editor_id=None,
        updated_at=t1,
    )
    room_ok = hub.get_room(page_id)
    await hub.ensure_loaded(
        room_ok, page_updated_at=t1, session=MagicMock(scalar=AsyncMock(return_value=row_ok))
    )
    room_ok.doc["title"] = room_ok.doc.get("title", type=pycrdt.Text)
    assert room_ok.seeded is True
    assert str(room_ok.doc["title"]) == "Saved Title"

    # Calling ensure_loaded again hits early return
    await hub.ensure_loaded(room_ok, page_updated_at=t1)

    # 2. Stale clean row (base_updated_at != page_updated_at and no unpublished changes) -> resets
    room_stale = hub.get_room(uuid.uuid4())
    row_stale = MagicMock(
        seeded=True,
        has_unpublished_changes=False,
        base_updated_at=t1,
        yjs_state=doc.get_update(),
        contributor_ids=[],
        last_editor_id=None,
        updated_at=t1,
    )
    await hub.ensure_loaded(
        room_stale, page_updated_at=t2, session=MagicMock(scalar=AsyncMock(return_value=row_stale))
    )
    assert room_stale.seeded is False

    # 3. _persist_room_state + _schedule_persist + shutdown flush
    fake_db = MagicMock(execute=AsyncMock(), commit=AsyncMock())

    class _Ctx:
        async def __aenter__(self):
            return fake_db

        async def __aexit__(self, *_a):
            return False

    with patch("app.modules.collab.room.get_session_factory", return_value=lambda: _Ctx()):
        room_ok.base_updated_at = t1
        room_ok.persist_dirty = True
        with patch("app.modules.collab.room.PERSIST_DEBOUNCE_SECONDS", 0.01):
            hub._schedule_persist(room_ok)
            await asyncio.sleep(0.05)
        assert fake_db.commit.await_count >= 1

        # Also test shutdown flush when persist_dirty is still True
        room_ok.persist_dirty = True
        await hub.shutdown()
        assert fake_db.commit.await_count >= 2


@pytest.mark.asyncio
async def test_room_edge_branches_for_full_coverage() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    t1 = datetime(2026, 1, 1, tzinfo=UTC)
    fake_db = MagicMock(
        scalar=AsyncMock(return_value=None),
        execute=AsyncMock(),
        flush=AsyncMock(),
        commit=AsyncMock(),
    )

    class _Ctx:
        async def __aenter__(self):
            return fake_db

        async def __aexit__(self, *_a):
            return False

    with patch("app.modules.collab.room.get_session_factory", return_value=lambda: _Ctx()):
        room = hub.get_room(page_id)
        # 1. _load_state_row without explicit session
        assert await hub._load_state_row(page_id) is None

        # 2. _persist_room_state early return when base_updated_at is None
        room.base_updated_at = None
        await hub._persist_room_state(room)

        # 3. _persist_room_state with explicit session
        room.base_updated_at = t1
        room.seeded = True
        await hub._persist_room_state(room, session=fake_db)
        fake_db.flush.assert_awaited()

        # 4. _schedule_persist when persist_task is already running + error suppression
        pending_task = asyncio.create_task(asyncio.sleep(10))
        room.persist_task = pending_task
        hub._schedule_persist(room)
        assert room.persist_task is pending_task
        pending_task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await pending_task

        room.persist_task = None
        with (
            patch("app.modules.collab.room.PERSIST_DEBOUNCE_SECONDS", 0.01),
            patch.object(hub, "_persist_room_state", side_effect=RuntimeError("db boom")),
        ):
            hub._schedule_persist(room)
            await asyncio.sleep(0.05)

        # 5. clear() cancels active persist_task and pubsub_task
        room.persist_task = asyncio.create_task(asyncio.sleep(10))
        room.pubsub_task = asyncio.create_task(asyncio.sleep(10))
        hub.clear()
        await asyncio.sleep(0)

        # 6. _send_safe catches send_bytes error; leave() cancels pubsub_task & handles broken conn
        room2 = hub.get_room(page_id)
        room2.loaded = True
        room2.seeded = True
        room2.base_updated_at = t1
        room2.persist_dirty = True
        room2.pubsub_task = asyncio.create_task(asyncio.sleep(10))

        async def _broken_send(_data: bytes) -> None:
            raise RuntimeError("socket gone")

        broken_conn = CollabConnection(
            conn_id="c-broken",
            user_id=uuid.uuid4(),
            username="broken",
            full_name="Broken",
            avatar_url=None,
            send_bytes=_broken_send,
            close=AsyncMock(),
        )
        await hub._send_safe(broken_conn, b"hello")
        room2.connections[broken_conn.conn_id] = broken_conn
        await hub.leave(room2, broken_conn)
        await asyncio.sleep(0)

        # 7. publish_room_published with active seeded room (cancels persist_task) AND with no room (DB row)
        room3 = hub.get_room(page_id)
        room3.seeded = True
        room3.base_updated_at = t1
        room3.persist_task = asyncio.create_task(asyncio.sleep(10))
        with patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")):
            await hub.publish_room_published(
                page_id,
                actor_id=uuid.uuid4(),
                actor_name="Ann",
                version=4,
                updated_at=t1,
                title="Updated",
                session=fake_db,
            )
            # _revoke_local_connections with empty targets returns cleanly
            await hub._revoke_local_connections(room3, user_id=None, reason="x", code=4403)
            # reset_room with persist_task and no explicit session
            room3.persist_task = asyncio.create_task(asyncio.sleep(10))
            await hub.reset_room(page_id, reason="discarded", session=None)

            # publish_room_published when room is NOT in hub.rooms but DB row exists
            hub.clear()
            db_row = MagicMock(
                has_unpublished_changes=True,
                contributor_ids=["u1"],
                base_updated_at=t1,
                last_editor_id=None,
            )
            row_session = MagicMock(scalar=AsyncMock(return_value=db_row))
            await hub.publish_room_published(
                page_id,
                actor_id=uuid.uuid4(),
                actor_name="Bob",
                version=5,
                updated_at=t1,
                title="Saved",
                session=row_session,
            )
            assert db_row.has_unpublished_changes is False
            assert db_row.contributor_ids == []
        hub.clear()


@pytest.mark.asyncio
async def test_ensure_loaded_recovers_empty_corrupt_seed_and_broadcasts_seed_snapshot() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    t1 = datetime.now(UTC)

    # Simulate a legacy row seeded with title-only Yjs state while the page has body content
    corrupt_doc = pycrdt.Doc()
    corrupt_doc["title"] = pycrdt.Text("SSH Dev Info")
    corrupt_row = MagicMock(
        seeded=True,
        has_unpublished_changes=False,
        base_updated_at=t1,
        yjs_state=corrupt_doc.get_update(),
        contributor_ids=[],
        last_editor_id=None,
        updated_at=t1,
    )

    room = hub.get_room(page_id)
    conn1, sent1, _ = _make_conn(name="Alice")
    conn2, sent2, _ = _make_conn(name="Bob")

    with (
        patch.object(hub, "_load_state_row", AsyncMock(return_value=corrupt_row)),
        patch.object(hub, "_persist_room_state", AsyncMock()),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
    ):
        await hub.join(
            room,
            conn1,
            initial_title="SSH Dev Info",
            initial_content="<p>Server list</p>",
            content_format="html",
            page_updated_at=t1,
        )
        assert room.seeded is False
        parsed1 = _parse_sent(sent1)
        assert parsed1[0][1]["needs_seed"] is True
        assert any(
            t == MSG_CONTROL and isinstance(v, dict) and v.get("type") == "seed_request"
            for t, v in parsed1
        )

        # Peer joins while Alice is seeding, then Alice finishes seeding with XmlFragment body
        await hub.join(
            room,
            conn2,
            initial_title="SSH Dev Info",
            initial_content="<p>Server list</p>",
            content_format="html",
            page_updated_at=t1,
        )
        sent2.clear()

        valid_doc = pycrdt.Doc()
        valid_doc["title"] = pycrdt.Text("SSH Dev Info")
        frag = valid_doc.get("prosemirror", type=pycrdt.XmlFragment)
        para = pycrdt.XmlElement("paragraph")
        frag.children.append(para)
        para.children.append(pycrdt.XmlText("Server list"))

        await hub.handle_frame(room, conn1, encode_sync_update(valid_doc.get_update()))
        await hub.handle_frame(room, conn1, encode_control({"type": "seed_complete"}))

        parsed2_after = _parse_sent(sent2)
        sync_frames = [v for t, v in parsed2_after if t == MSG_SYNC]
        ctrl_frames = [v for t, v in parsed2_after if t == MSG_CONTROL]
        assert len(sync_frames) >= 1
        assert any(isinstance(c, dict) and c.get("type") == "seeded" for c in ctrl_frames)

    hub.clear()


@pytest.mark.asyncio
async def test_ensure_loaded_recovers_empty_paragraph_even_when_marked_dirty() -> None:
    from app.modules.collab.room import _doc_has_prosemirror_content, _xml_node_has_content

    assert _xml_node_has_content("plain-non-yjs") is False

    empty_para_doc = pycrdt.Doc()
    empty_para_doc["title"] = pycrdt.Text("SSH Dev")
    empty_frag = empty_para_doc.get("prosemirror", type=pycrdt.XmlFragment)
    empty_para = pycrdt.XmlElement("paragraph")
    empty_frag.children.append(empty_para)
    empty_para.children.append(pycrdt.XmlText("   "))
    assert _doc_has_prosemirror_content(empty_para_doc) is False

    table_doc = pycrdt.Doc()
    table_frag = table_doc.get("prosemirror", type=pycrdt.XmlFragment)
    table_frag.children.append(pycrdt.XmlElement("table"))
    assert _doc_has_prosemirror_content(table_doc) is True

    hub = CollabHub()
    page_id = uuid.uuid4()
    t1 = datetime.now(UTC)
    dirty_empty_row = MagicMock(
        seeded=True,
        has_unpublished_changes=True,
        base_updated_at=t1,
        yjs_state=empty_para_doc.get_update(),
        contributor_ids=["u1"],
        last_editor_id=None,
        updated_at=t1,
    )
    room = hub.get_room(page_id)
    await hub.ensure_loaded(
        room,
        page_updated_at=t1,
        has_initial_content=True,
        session=MagicMock(scalar=AsyncMock(return_value=dirty_empty_row)),
    )
    assert room.seeded is False
    assert room.has_unpublished_changes is False
    hub.clear()

def _doc_update(text: str) -> bytes:
    doc = pycrdt.Doc()
    doc["title"] = pycrdt.Text(text)
    return doc.get_update()


def _title(room) -> str:
    return str(room.doc.get("title", type=pycrdt.Text))


def _controls(frames: list[bytes]) -> list[object]:
    return [value for kind, value in _parse_sent(frames) if kind == MSG_CONTROL]


def _remote(kind: str, *, payload: bytes | None = None, meta: dict | None = None) -> dict:
    envelope: dict = {"instance_id": "other-worker", "kind": kind, "meta": meta or {}}
    if payload is not None:
        envelope["payload_b64"] = base64.b64encode(payload).decode()
    return envelope


async def test_everyone_on_a_page_shares_one_room_and_an_empty_saved_draft_loads() -> None:
    hub = CollabHub()
    room = hub.get_room(uuid.uuid4())
    assert hub.get_room(room.page_id) is room

    t1 = datetime(2026, 1, 1, tzinfo=UTC)
    row = MagicMock(
        seeded=True,
        has_unpublished_changes=True,
        base_updated_at=t1,
        yjs_state=b"",
        contributor_ids=["u1"],
        last_editor_id=None,
        updated_at=t1,
    )
    await hub.ensure_loaded(
        room, page_updated_at=t1, session=MagicMock(scalar=AsyncMock(return_value=row))
    )

    assert room.seeded is True and room.has_unpublished_changes is True
    assert room.contributor_ids == {"u1"}
    assert _title(room) == ""


async def test_a_draft_saved_by_someone_else_in_the_meantime_is_not_saved_again() -> None:
    hub = CollabHub()
    room = hub.get_room(uuid.uuid4())
    room.seeded = True
    with (
        patch("app.modules.collab.room.PERSIST_DEBOUNCE_SECONDS", 0),
        patch.object(hub, "_persist_room_state", AsyncMock()) as persist,
    ):
        hub._schedule_persist(room)
        room.persist_dirty = False  # a publish wrote it during the wait
        await room.persist_task
        persist.assert_not_awaited()

        # The last editor leaving is due to save too, and checks again once it holds the lock.
        conn, _sent, _closed = _make_conn()
        conn.awareness_clocks = {7: 1}
        room.connections[conn.conn_id] = conn
        room.persist_dirty = True

        async def saved_meanwhile(*_args, **_kwargs) -> None:
            room.persist_dirty = False

        with patch.object(hub, "_publish_redis", saved_meanwhile):
            await hub.leave(room, conn)
        persist.assert_not_awaited()
    assert room.page_id not in hub.rooms


async def test_the_redis_listener_waits_through_silence_and_stops_with_the_last_editor() -> None:
    hub = CollabHub()
    room = hub.get_room(uuid.uuid4())
    conn, sent, _closed = _make_conn()
    room.connections[conn.conn_id] = conn
    meta = {"actor_id": "u2", "actor_name": "Bob"}
    messages = [None, {"type": "message", "data": json.dumps(_remote("peer_discarded", meta=meta))}]

    async def get_message(**_kwargs):
        message = messages.pop(0)
        if not messages:
            room.connections.clear()
        return message

    handled: list[dict] = []

    async def handle(_room, envelope) -> None:
        handled.append(envelope)

    pubsub = MagicMock(
        subscribe=AsyncMock(), unsubscribe=AsyncMock(), aclose=AsyncMock(), get_message=get_message
    )
    redis = MagicMock(pubsub=MagicMock(return_value=pubsub))
    with (
        patch("app.modules.collab.room.get_redis", return_value=redis),
        patch.object(hub, "_handle_redis_envelope", handle),
    ):
        hub._ensure_pubsub_listener(room)
        await asyncio.wait_for(room.pubsub_task, 10)

    assert [envelope["meta"] for envelope in handled] == [meta]
    pubsub.unsubscribe.assert_awaited_once_with(collab_channel(room.page_id))
    pubsub.aclose.assert_awaited_once()


async def test_envelopes_from_other_workers_apply_only_what_they_carry() -> None:
    hub = CollabHub()
    room = hub.get_room(uuid.uuid4())
    conn, sent, _closed = _make_conn()
    room.connections[conn.conn_id] = conn
    t1 = datetime(2026, 1, 1, tzinfo=UTC)
    room.base_updated_at = t1

    # The first text of a page being set up elsewhere is not an unpublished change.
    await hub._handle_redis_envelope(
        room, _remote("sync_update", payload=_doc_update("Seed"), meta={"user_id": "u2"})
    )
    assert _title(room) == "Seed"
    assert room.has_unpublished_changes is False and room.contributor_ids == set()

    sent.clear()
    await hub._handle_redis_envelope(room, _remote("seeded"))
    assert room.seeded is True
    assert _parse_sent(sent) == [(MSG_CONTROL, {"type": "seeded"})]

    # An edit nobody is named for still counts as one.
    await hub._handle_redis_envelope(room, _remote("sync_update", payload=_doc_update("More")))
    assert room.has_unpublished_changes is True and room.contributor_ids == set()

    await hub._handle_redis_envelope(room, _remote("published", meta={"version": 2}))
    assert room.has_unpublished_changes is False
    assert room.base_updated_at == t1

    # A newer worker may send a kind this one does not know.
    sent.clear()
    await hub._handle_redis_envelope(room, _remote("from-the-future", payload=b"x"))
    assert sent == []


async def test_only_the_seeder_can_finish_seeding_and_unknown_controls_are_ignored() -> None:
    hub = CollabHub()
    room = hub.get_room(uuid.uuid4())
    seeder, _s, _c = _make_conn(name="Alice")
    other, other_sent, _c2 = _make_conn(name="Bob")
    room.connections = {seeder.conn_id: seeder, other.conn_id: other}
    room.seeder_conn_id = seeder.conn_id

    with (
        patch.object(hub, "_persist_room_state", AsyncMock()) as persist,
        patch.object(hub, "_publish_redis", AsyncMock()) as publish,
    ):
        await hub.handle_frame(room, other, encode_control({"type": "seed_complete"}))
        await hub.handle_frame(room, seeder, encode_control({"type": "wave"}))

    assert room.seeded is False and room.seeder_conn_id == seeder.conn_id
    assert _controls(other_sent) == []
    persist.assert_not_awaited()
    publish.assert_not_awaited()


async def test_publishing_a_page_nobody_edits_together_only_tells_other_workers() -> None:
    hub = CollabHub()
    page_id = uuid.uuid4()
    no_draft = MagicMock(scalar=AsyncMock(return_value=None))
    with patch.object(hub, "_publish_redis", AsyncMock()) as publish:
        for session in (None, no_draft):
            await hub.publish_room_published(
                page_id,
                actor_id=uuid.uuid4(),
                actor_name="Ann",
                version=2,
                updated_at=datetime(2026, 1, 1, tzinfo=UTC),
                title="T",
                session=session,
            )

    assert [(entry.args[1], entry.kwargs["meta"]["version"]) for entry in publish.await_args_list] == [
        ("published", 2),
        ("published", 2),
    ]
    no_draft.add.assert_not_called()
    assert hub.rooms == {}
