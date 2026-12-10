"""Per-user real-time event broker over Redis Pub/Sub with in-memory fallback."""

from __future__ import annotations

import asyncio
import contextlib
import json
import uuid
from collections.abc import AsyncGenerator, Iterable
from typing import Any

from redis.exceptions import RedisError

from app.core.exceptions import RateLimitedError
from app.core.logging import get_logger
from app.core.redis import get_redis

logger = get_logger(__name__)

_CHANNEL_PREFIX = "wikihub:messages:user:"
MAX_CONCURRENT_STREAMS_PER_USER = 8
_local_subscribers: dict[str, set[asyncio.Queue[str]]] = {}
_active_streams: dict[str, int] = {}


def acquire_stream_slot(user_id: uuid.UUID) -> None:
    """Reserve a concurrent SSE slot for ``user_id``, capping open connections per user."""
    uid = str(user_id)
    current = _active_streams.get(uid, 0)
    if current >= MAX_CONCURRENT_STREAMS_PER_USER:
        raise RateLimitedError("Too many active messaging streams.")
    _active_streams[uid] = current + 1


def release_stream_slot(user_id: uuid.UUID) -> None:
    """Release a previously reserved SSE slot for ``user_id``."""
    uid = str(user_id)
    current = _active_streams.get(uid, 0)
    if current <= 1:
        _active_streams.pop(uid, None)
    else:
        _active_streams[uid] = current - 1


def clear_stream_slots() -> None:
    """Reset active stream slot counters (primarily for tests)."""
    _active_streams.clear()


def user_channel(user_id: uuid.UUID | str) -> str:
    return f"{_CHANNEL_PREFIX}{user_id}"


def _push_local(uid: str, frame: str) -> None:
    queues = _local_subscribers.get(uid)
    if not queues:
        return
    for queue in list(queues):
        if queue.full():
            with contextlib.suppress(asyncio.QueueEmpty):
                queue.get_nowait()
        queue.put_nowait(frame)


async def publish_to_users(
    user_ids: Iterable[uuid.UUID],
    event_type: str,
    payload: dict[str, Any],
) -> None:
    """Publish a JSON event to every unique recipient's Redis channel (or local queue)."""
    unique_ids = list(dict.fromkeys(str(uid) for uid in user_ids))
    if not unique_ids:
        return

    frame = json.dumps({"type": event_type, **payload}, ensure_ascii=False, default=str)
    try:
        redis = get_redis()
        pipe = redis.pipeline()
        for uid in unique_ids:
            pipe.publish(user_channel(uid), frame)
        await pipe.execute()
        # Deliver to any in-process subscriber that fell back to memory when subscribing.
        for uid in unique_ids:
            _push_local(uid, frame)
    except (RedisError, OSError) as exc:
        logger.debug("messages_broker_redis_fallback", error=str(exc))
        for uid in unique_ids:
            _push_local(uid, frame)


async def subscribe_user(user_id: uuid.UUID) -> AsyncGenerator[str, None]:
    """Yield raw JSON event frames addressed to ``user_id``."""
    uid = str(user_id)
    channel = user_channel(uid)

    try:
        redis = get_redis()
        pubsub = redis.pubsub()
        await pubsub.subscribe(channel)
    except (RedisError, OSError) as exc:
        logger.debug("messages_broker_subscribe_fallback", user_id=uid, error=str(exc))
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=256)
        _local_subscribers.setdefault(uid, set()).add(queue)
        try:
            while True:
                yield await queue.get()
        finally:
            subs = _local_subscribers.get(uid)
            if subs is not None:
                subs.discard(queue)
                if not subs:
                    _local_subscribers.pop(uid, None)
        return

    try:
        while True:
            msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
            if msg and msg.get("type") == "message":
                data = msg["data"]
                if isinstance(data, bytes):
                    data = data.decode("utf-8")
                yield str(data)
            else:
                await asyncio.sleep(0.05)
    finally:
        try:
            await pubsub.unsubscribe(channel)
            await pubsub.aclose()
        except (RedisError, OSError):
            pass
