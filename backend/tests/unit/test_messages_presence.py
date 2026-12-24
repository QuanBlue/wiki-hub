"""Unit tests for messaging global online/last-seen presence."""

from __future__ import annotations

import time
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, Mock

import pytest
from redis.exceptions import RedisError

from app.modules.messages import presence


@pytest.fixture(autouse=True)
def clear_memory_presence() -> None:
    presence._memory_online.clear()
    presence._memory_last_seen.clear()


@pytest.mark.asyncio
async def test_presence_redis_lifecycle(monkeypatch: pytest.MonkeyPatch) -> None:
    uid = uuid.uuid4()
    counts: dict[str, int] = {}
    strings: dict[str, str] = {}

    class FakeRedis:
        async def incr(self, key: str) -> int:
            counts[key] = counts.get(key, 0) + 1
            return counts[key]

        async def decr(self, key: str) -> int:
            counts[key] = counts.get(key, 0) - 1
            return counts[key]

        async def expire(self, key: str, _ttl: int) -> bool:
            return key in counts or key in strings

        async def set(self, key: str, value: str, ex: int | None = None) -> None:
            strings[key] = value

        async def get(self, key: str) -> str | None:
            return str(counts[key]) if key in counts else strings.get(key)

        async def delete(self, key: str) -> None:
            counts.pop(key, None)
            strings.pop(key, None)

        async def mget(self, keys: list[str]) -> list[str | None]:
            return [await self.get(k) for k in keys]

    fake = FakeRedis()
    monkeypatch.setattr(presence, "get_redis", lambda: fake)

    assert await presence.mark_online(uid) is True
    assert await presence.mark_online(uid) is False
    await presence.refresh_online(uid)
    assert await presence.mark_offline(uid) is False
    assert await presence.mark_offline(uid) is True
    # Offline again when already absent returns False
    assert await presence.mark_offline(uid) is False

    # Refresh when key expired recreates it
    online_key = presence._ONLINE_KEY.format(user_id=uid)
    counts.pop(online_key, None)
    await presence.refresh_online(uid)
    assert strings[online_key] == "1"


@pytest.mark.asyncio
async def test_presence_memory_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    uid = uuid.uuid4()
    uid2 = uuid.uuid4()

    def broken():
        raise RedisError("down")

    monkeypatch.setattr(presence, "get_redis", broken)

    # Empty resolve_presence returns {}
    session = Mock()
    assert await presence.resolve_presence(session, []) == {}

    assert await presence.mark_online(uid) is True
    assert await presence.mark_online(uid) is False
    await presence.refresh_online(uid)
    assert await presence.mark_offline(uid) is False
    assert await presence.mark_offline(uid) is True
    assert await presence.mark_offline(uid) is False

    # Expired in-memory counter resets to 1 on mark_online
    presence._memory_online[str(uid2)] = (3, time.time() - 1000)
    assert await presence.mark_online(uid2) is True

    session_res = Mock()
    session_res.all.return_value = [(uid, datetime.now(UTC) - timedelta(minutes=2))]
    session.execute = AsyncMock(return_value=session_res)
    resolved = await presence.resolve_presence(session, [uid, uid2])
    assert resolved[uid][0] is True  # within 5-minute session window
    assert resolved[uid2][0] is True  # live memory online


@pytest.mark.asyncio
async def test_resolve_presence_handles_non_numeric_and_bad_timestamp(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    uid = uuid.uuid4()
    fake = Mock()
    fake.mget = AsyncMock(side_effect=[["yes"], ["not-an-iso-timestamp"]])
    monkeypatch.setattr(presence, "get_redis", lambda: fake)

    naive_dt = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=10)
    session_res = Mock()
    session_res.all.return_value = [(uid, naive_dt)]
    session = Mock()
    session.execute = AsyncMock(return_value=session_res)

    resolved = await presence.resolve_presence(session, [uid])
    # "yes" treats live_online as True; naive session timestamp normalized to UTC
    assert resolved[uid][0] is True
    assert resolved[uid][1] is not None
    assert resolved[uid][1].tzinfo == UTC


@pytest.mark.asyncio
async def test_without_redis_someone_never_seen_is_offline_with_no_last_seen(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(presence, "get_redis", Mock(side_effect=RedisError("down")))
    session = Mock(execute=AsyncMock(return_value=Mock(all=Mock(return_value=[]))))
    stranger = uuid.uuid4()

    assert await presence.resolve_presence(session, [stranger]) == {stranger: (False, None)}
