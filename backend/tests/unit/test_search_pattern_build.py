"""How exact and regex queries become PostgreSQL expressions (no database needed)."""

from __future__ import annotations

import pytest

from app.core.exceptions import BadRequestError
from app.modules.search.pattern import (
    MAX_PATTERN_LENGTH,
    build_pattern,
    translate_regex,
    utf16_ranges,
)


def test_exact_escapes_every_special_character() -> None:
    pattern = build_pattern("a.b*c (d) [e] {f} ^g$ h|i ?+ \\", "exact")
    assert pattern.regex == (
        "a\\.b\\*c\\s+\\(d\\)\\s+\\[e\\]\\s+\\{f\\}\\s+\\^g\\$\\s+h\\|i\\s+\\?\\+\\s+\\\\"
    )


def test_exact_keeps_accents_and_reads_spaces_as_any_white_space() -> None:
    assert build_pattern("  Tài   khoản ", "exact").regex == "Tài\\s+khoản"


def test_capitals_are_ignored_unless_asked() -> None:
    assert build_pattern("x", "exact").flags == "i"
    assert build_pattern("x", "exact", case_sensitive=True).flags == "c"
    assert build_pattern("x", "regex", case_sensitive=True).flags == "c"


def test_whole_word_wraps_in_word_guards() -> None:
    assert build_pattern("C++", "exact", whole_word=True).regex == (
        "(?<![[:alnum:]_])(?:C\\+\\+)(?![[:alnum:]_])"
    )


def test_whole_word_keeps_embedded_options_first() -> None:
    assert build_pattern("(?i)err", "regex", whole_word=True).regex == (
        "(?i)(?<![[:alnum:]_])(?:err)(?![[:alnum:]_])"
    )


@pytest.mark.parametrize(
    ("typed", "expected"),
    [
        ("\\bword\\b", "\\yword\\y"),
        ("\\Bin\\B", "\\Yin\\Y"),
        ("[\\b]x", "[\\b]x"),
        ("[[:alpha:]]\\b", "[[:alpha:]]\\y"),
        ("[]\\b]\\b", "[]\\b]\\y"),
        ("\\\\b", "\\\\b"),
        ("\\d{3}-\\d{4}", "\\d{3}-\\d{4}"),
    ],
)
def test_word_boundaries_are_spelt_for_postgresql(typed: str, expected: str) -> None:
    assert translate_regex(typed) == expected


def test_smart_has_no_pattern() -> None:
    with pytest.raises(ValueError):
        build_pattern("x", "smart")


def test_a_very_long_query_is_refused() -> None:
    with pytest.raises(BadRequestError) as caught:
        build_pattern("a" * (MAX_PATTERN_LENGTH + 1), "regex")
    assert caught.value.code == "pattern_too_long"


def test_ranges_are_counted_the_way_a_browser_counts() -> None:
    # "😀" is one code point but two UTF-16 units.
    assert utf16_ranges("😀 ab", [(2, 4)]) == [(3, 5)]
    assert utf16_ranges("tài ab", [(4, 6)]) == [(4, 6)]
