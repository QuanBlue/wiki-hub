"""Which reactions count as one emoji, and starting a holiday that is already showing."""

from __future__ import annotations

from datetime import date

import pytest

from app.schemas.message import is_valid_reaction_emoji
from app.schemas.site_settings import SeasonalThemeSettings
from app.services.seasonal_theme import resolve_active_seasonal_theme, start_event_early

ENGLAND = "\U0001f3f4\U000e0067\U000e0062\U000e0065\U000e006e\U000e0067\U000e007f"
ZWJ = "\u200d"


@pytest.mark.parametrize("emoji", [ENGLAND, ZWJ.join("👨👩👧👦"), "👍🏽", "🇻🇳", "#\u20e3"])
def test_one_emoji_is_a_reaction(emoji: str) -> None:
    assert is_valid_reaction_emoji(emoji)


@pytest.mark.parametrize(
    "value",
    [
        "",
        " 👍",
        "👍" * 17,
        "👍 👍",
        "👍\x07👍",
        ZWJ.join("👨" * 6),
        f"👨{ZWJ}",
        "👍🏽🏽",
        "\U0001f3fd",  # a skin tone with nothing to colour
        "\U0001f3fd\U0001f3fd",
        "\U0001f1fb",  # half a flag
        "a",
    ],
)
def test_anything_else_is_not(value: str) -> None:
    assert not is_valid_reaction_emoji(value)


def test_starting_a_holiday_that_is_already_showing_changes_nothing() -> None:
    config = SeasonalThemeSettings()
    christmas_day = date(2026, 12, 25)

    started = start_event_early(config, "christmas", christmas_day)

    assert started.early_starts == {}
    shown = resolve_active_seasonal_theme(started, christmas_day)
    assert (shown.event_id, shown.started_early) == ("christmas", False)
