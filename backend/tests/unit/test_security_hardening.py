"""Hardening that needs no database: ffmpeg inputs, diff cost, CSV cells, 2FA reuse."""

from __future__ import annotations

import random
import shutil
import subprocess
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.core import rate_limit
from app.modules.attachments.media_tracks import SAFE_INPUT_ARGS
from app.modules.audit.service import _csv_safe
from app.modules.pages.service import PageService


@pytest.mark.skipif(shutil.which("ffprobe") is None, reason="ffmpeg is not installed")
def test_ffprobe_does_not_follow_a_playlist_posing_as_a_video(tmp_path) -> None:
    ffmpeg = shutil.which("ffmpeg")
    assert ffmpeg is not None
    real = tmp_path / "real.mp4"
    subprocess.run(
        [ffmpeg, "-v", "error", "-f", "lavfi", "-i", "testsrc=d=1:s=64x64", str(real)], check=True
    )
    fake = tmp_path / "fake.mp4"
    fake.write_text(
        "#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nhttp://127.0.0.1:9/internal.ts\n"
        "#EXT-X-ENDLIST\n"
    )

    def probe(path) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["ffprobe", "-v", "error", *SAFE_INPUT_ARGS, "-show_streams", "-i", str(path)],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )

    assert "codec_type=video" in probe(real).stdout
    refused = probe(fake)
    assert refused.returncode != 0
    assert "127.0.0.1" not in refused.stderr  # never even tried to connect


async def test_comparing_two_huge_versions_stays_quick() -> None:
    rng = random.Random(1)
    alphabet = [chr(0x4E00 + i) for i in range(250)]

    def noise(size: int) -> str:
        return "".join(rng.choices(alphabet, k=size))

    contents = [
        "".join(f"<p>{noise(200_000)}</p>" for _ in range(2)),
        "".join(f"<p>{noise(200_000)}</p>" for _ in range(2)),
    ]
    revisions = [
        SimpleNamespace(version=2, title="T", content=contents[1], content_format="html"),
        SimpleNamespace(version=1, title="T", content=contents[0], content_format="html"),
    ]
    service = PageService(Mock())
    service.list_revisions = AsyncMock(return_value=revisions)

    started = time.perf_counter()
    result = await service.calculate_diff(Mock())
    assert time.perf_counter() - started < 5
    assert result.added_count == 2 and result.deleted_count == 2


@pytest.mark.parametrize("cell", ['=HYPERLINK("https://evil","x")', "+1", "-1", "@x", "\tx"])
def test_a_label_is_never_a_formula_in_the_audit_export(cell: str) -> None:
    assert _csv_safe(cell) == f"'{cell}"
    assert _csv_safe("Engineering") == "Engineering"


async def test_a_one_time_value_is_claimed_once(monkeypatch: pytest.MonkeyPatch) -> None:
    redis = Mock(set=AsyncMock(side_effect=[True, None, OSError("down")]))
    monkeypatch.setattr(rate_limit, "get_redis", lambda: redis)
    assert await rate_limit.claim_once("k", 180) is True
    assert await rate_limit.claim_once("k", 180) is False
    assert await rate_limit.claim_once("k", 180) is True  # fails open, like the limits
