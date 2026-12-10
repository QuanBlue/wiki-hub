"""Unit tests for the messaging Pub/Sub broker (Redis + in-memory fallback)."""

from __future__ import annotations

import asyncio
import json
import uuid
from unittest.mock import Mock

import pytest
from redis.exceptions import RedisError

from app.core.exceptions import RateLimitedError
from app.modules.messages import broker


@pytest.fixture(autouse=True)
def clear_local_subscribers() -> None:
    broker._local_subscribers.clear()
    broker.clear_stream_slots()


@pytest.mark.asyncio
async def test_publish_to_users_empty_is_noop(monkeypatch: pytest.MonkeyPatch) -> None:
    mock_get = Mock()
    monkeypatch.setattr(broker, "get_redis", mock_get)
    await broker.publish_to_users([], "ping", {"ok": True})
    mock_get.assert_not_called()


@pytest.mark.asyncio
async def test_publish_and_subscribe_via_redis(monkeypatch: pytest.MonkeyPatch) -> None:
    uid = uuid.uuid4()
    published: list[tuple[str, str]] = []

    class FakePipe:
        def publish(self, channel: str, data: str) -> None:
            published.append((channel, data))

        async def execute(self) -> list[int]:
            return [1]

    class FakePubSub:
        def __init__(self) -> None:
            self.calls = 0
            self.unsubscribed = False
            self.closed = False

        async def subscribe(self, channel: str) -> None:
            assert channel == broker.user_channel(uid)

        async def get_message(self, *, ignore_subscribe_messages: bool, **_kwargs: object):
            self.calls += 1
            if self.calls == 1:
                return None
            if self.calls == 2:
                return {"type": "message", "data": b'{"type":"hello"}'}
            return {"type": "message", "data": '{"type":"world"}'}

        async def unsubscribe(self, channel: str) -> None:
            self.unsubscribed = True

        async def aclose(self) -> None:
            self.closed = True

    pubsub = FakePubSub()
    fake_redis = Mock()
    fake_redis.pipeline.return_value = FakePipe()
    fake_redis.pubsub.return_value = pubsub
    monkeypatch.setattr(broker, "get_redis", lambda: fake_redis)

    await broker.publish_to_users([uid, uid], "message.new", {"n": 1})
    assert len(published) == 1
    assert json.loads(published[0][1]) == {"type": "message.new", "n": 1}

    sub = broker.subscribe_user(uid)
    first = await anext(sub)
    second = await anext(sub)
    assert first == '{"type":"hello"}'
    assert second == '{"type":"world"}'
    await sub.aclose()
    assert pubsub.unsubscribed is True
    assert pubsub.closed is True


@pytest.mark.asyncio
async def test_subscribe_redis_cleanup_ignores_redis_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    uid = uuid.uuid4()

    class FailingClosePubSub:
        async def subscribe(self, channel: str) -> None:
            return None

        async def get_message(self, **_kwargs):
            return {"type": "message", "data": "frame"}

        async def unsubscribe(self, channel: str) -> None:
            raise RedisError("gone")

        async def aclose(self) -> None:
            raise OSError("gone")

    fake_redis = Mock()
    fake_redis.pubsub.return_value = FailingClosePubSub()
    monkeypatch.setattr(broker, "get_redis", lambda: fake_redis)

    sub = broker.subscribe_user(uid)
    assert await anext(sub) == "frame"
    await sub.aclose()


@pytest.mark.asyncio
async def test_publish_and_subscribe_fallback_on_redis_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    uid = uuid.uuid4()

    class BrokenRedis:
        def pipeline(self):
            raise RedisError("redis down")

        def pubsub(self):
            raise RedisError("redis down")

    monkeypatch.setattr(broker, "get_redis", lambda: BrokenRedis())

    sub = broker.subscribe_user(uid)
    task = asyncio.create_task(anext(sub))
    await asyncio.sleep(0.01)

    # Fill queue beyond capacity (256) to verify oldest drop + no crash.
    for idx in range(258):
        await broker.publish_to_users([uid], "ev", {"i": idx})

    received = await task
    assert json.loads(received)["type"] == "ev"
    await sub.aclose()
    assert str(uid) not in broker._local_subscribers


@pytest.mark.asyncio
async def test_push_local_with_full_queue_handles_empty(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    uid = str(uuid.uuid4())
    fake_queue = Mock()
    fake_queue.full.return_value = True
    fake_queue.get_nowait.side_effect = asyncio.QueueEmpty()
    fake_queue.put_nowait = Mock()
    broker._local_subscribers[uid] = {fake_queue}

    broker._push_local(uid, "frame")
    fake_queue.put_nowait.assert_called_once_with("frame")


def test_stream_slot_cap_and_release() -> None:
    uid = uuid.uuid4()
    for _ in range(broker.MAX_CONCURRENT_STREAMS_PER_USER):
        broker.acquire_stream_slot(uid)

    with pytest.raises(RateLimitedError):
        broker.acquire_stream_slot(uid)

    for _ in range(broker.MAX_CONCURRENT_STREAMS_PER_USER):
        broker.release_stream_slot(uid)
    # Extra release is safe and map entry was removed
    broker.release_stream_slot(uid)
    assert str(uid) not in broker._active_streams

    broker.acquire_stream_slot(uid)
    assert broker._active_streams[str(uid)] == 1
    broker.clear_stream_slots()
    assert broker._active_streams == {}
