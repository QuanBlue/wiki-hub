"""Log timestamps follow the container's TZ and always carry their offset."""

from __future__ import annotations

import time
from datetime import datetime

import pytest

from app.core.logging import _add_timestamp


@pytest.mark.parametrize(("tz", "offset"), [("Asia/Ho_Chi_Minh", "+07:00"), ("UTC", "+00:00")])
def test_log_timestamp_uses_tz_with_offset(monkeypatch, tz, offset):
    monkeypatch.setenv("TZ", tz)
    time.tzset()
    try:
        event = _add_timestamp(None, "info", {"event": "hello"})
        stamp = datetime.fromisoformat(event["timestamp"])
        assert event["timestamp"].endswith(offset)
        assert abs((datetime.now().astimezone() - stamp).total_seconds()) < 5
    finally:
        monkeypatch.delenv("TZ")
        time.tzset()
