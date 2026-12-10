"""Global user online/last-seen presence for messaging."""

from __future__ import annotations

import contextlib
import time
import uuid
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta

from redis.exceptions import RedisError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.core.redis import get_redis
from app.models.user_session import UserSession

logger = get_logger(__name__)

_ONLINE_KEY = "wikihub:chat:online:{user_id}"
_LAST_SEEN_KEY = "wikihub:chat:last_seen:{user_id}"
_ONLINE_TTL_SECONDS = 65
_LAST_SEEN_TTL_SECONDS = 7 * 24 * 3600
_SESSION_ONLINE_WINDOW = timedelta(minutes=5)

# In-memory fallback stores keyed by str(user_id)
_memory_online: dict[str, tuple[int, float]] = {}
_memory_last_seen: dict[str, datetime] = {}


async def mark_online(user_id: uuid.UUID) -> bool:
    """Increment active stream count and mark ``user_id`` online.

    Returns ``True`` when the user transitions from offline to online.
    """
    uid = str(user_id)
    now = time.time()
    try:
        redis = get_redis()
        key = _ONLINE_KEY.format(user_id=uid)
        count = int(await redis.incr(key))
        await redis.expire(key, _ONLINE_TTL_SECONDS)
        await redis.set(
            _LAST_SEEN_KEY.format(user_id=uid),
            datetime.now(UTC).isoformat(),
            ex=_LAST_SEEN_TTL_SECONDS,
        )
        return count == 1
    except (RedisError, OSError) as exc:
        logger.debug("chat_presence_mark_online_fallback", user_id=uid, error=str(exc))
        prev_count, prev_ts = _memory_online.get(uid, (0, 0.0))
        if now - prev_ts > _ONLINE_TTL_SECONDS:
            prev_count = 0
        new_count = prev_count + 1
        _memory_online[uid] = (new_count, now)
        _memory_last_seen[uid] = datetime.now(UTC)
        return new_count == 1


async def refresh_online(user_id: uuid.UUID) -> None:
    """Keep the online presence TTL fresh during an open SSE connection or heartbeat."""
    uid = str(user_id)
    now_dt = datetime.now(UTC)
    try:
        redis = get_redis()
        key = _ONLINE_KEY.format(user_id=uid)
        if not await redis.expire(key, _ONLINE_TTL_SECONDS):
            await redis.set(key, "1", ex=_ONLINE_TTL_SECONDS)
        await redis.set(
            _LAST_SEEN_KEY.format(user_id=uid),
            now_dt.isoformat(),
            ex=_LAST_SEEN_TTL_SECONDS,
        )
    except (RedisError, OSError) as exc:
        logger.debug("chat_presence_refresh_fallback", user_id=uid, error=str(exc))
        prev_count, _ = _memory_online.get(uid, (0, 0.0))
        _memory_online[uid] = (max(1, prev_count), time.time())
        _memory_last_seen[uid] = now_dt


async def mark_offline(user_id: uuid.UUID) -> bool:
    """Decrement active stream count; returns ``True`` when no stream remains open."""
    uid = str(user_id)
    now_dt = datetime.now(UTC)
    try:
        redis = get_redis()
        key = _ONLINE_KEY.format(user_id=uid)
        await redis.set(
            _LAST_SEEN_KEY.format(user_id=uid),
            now_dt.isoformat(),
            ex=_LAST_SEEN_TTL_SECONDS,
        )
        raw = await redis.get(key)
        if raw is None:
            return False
        remaining = int(await redis.decr(key))
        if remaining <= 0:
            await redis.delete(key)
            return True
        return False
    except (RedisError, OSError) as exc:
        logger.debug("chat_presence_mark_offline_fallback", user_id=uid, error=str(exc))
        _memory_last_seen[uid] = now_dt
        prev_count, prev_ts = _memory_online.get(uid, (0, 0.0))
        if time.time() - prev_ts > _ONLINE_TTL_SECONDS or prev_count <= 0:
            _memory_online.pop(uid, None)
            return False
        remaining = prev_count - 1
        if remaining <= 0:
            _memory_online.pop(uid, None)
            return True
        _memory_online[uid] = (remaining, prev_ts)
        return False


async def resolve_presence(
    session: AsyncSession,
    user_ids: Iterable[uuid.UUID],
) -> dict[uuid.UUID, tuple[bool, datetime | None]]:
    """Return ``{user_id: (is_online, last_active_at)}`` combining live cache + sessions."""
    ids = list(dict.fromkeys(user_ids))
    if not ids:
        return {}

    live_online: dict[uuid.UUID, bool] = dict.fromkeys(ids, False)
    cached_last_seen: dict[uuid.UUID, datetime] = {}

    str_ids = [str(uid) for uid in ids]
    try:
        redis = get_redis()
        online_vals = await redis.mget([_ONLINE_KEY.format(user_id=s) for s in str_ids])
        seen_vals = await redis.mget([_LAST_SEEN_KEY.format(user_id=s) for s in str_ids])
        for uid, on_val, seen_val in zip(ids, online_vals, seen_vals, strict=True):
            if on_val is not None:
                try:
                    live_online[uid] = int(on_val) > 0
                except ValueError:
                    live_online[uid] = True
            if seen_val:
                with contextlib.suppress(ValueError):
                    cached_last_seen[uid] = datetime.fromisoformat(seen_val)
    except (RedisError, OSError) as exc:
        logger.debug("chat_presence_resolve_fallback", error=str(exc))
        now = time.time()
        for uid, s in zip(ids, str_ids, strict=True):
            entry = _memory_online.get(s)
            if entry and entry[0] > 0 and now - entry[1] <= _ONLINE_TTL_SECONDS:
                live_online[uid] = True
            if s in _memory_last_seen:
                cached_last_seen[uid] = _memory_last_seen[s]

    now_dt = datetime.now(UTC)
    session_rows = (
        await session.execute(
            select(UserSession.user_id, func.max(UserSession.last_seen_at))
            .where(
                UserSession.user_id.in_(ids),
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > now_dt,
                UserSession.impersonator_id.is_(None),
            )
            .group_by(UserSession.user_id)
        )
    ).all()
    session_last_seen = {uid: ts for uid, ts in session_rows if ts is not None}

    cutoff = now_dt - _SESSION_ONLINE_WINDOW
    result: dict[uuid.UUID, tuple[bool, datetime | None]] = {}
    for uid in ids:
        candidates = [
            ts for ts in (cached_last_seen.get(uid), session_last_seen.get(uid)) if ts is not None
        ]
        normalized = [
            ts.replace(tzinfo=UTC) if ts.tzinfo is None else ts.astimezone(UTC) for ts in candidates
        ]
        latest_seen = max(normalized) if normalized else None
        is_online = live_online[uid] or (latest_seen is not None and latest_seen >= cutoff)
        result[uid] = (is_online, latest_seen)

    return result
