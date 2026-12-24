# ruff: noqa: F811
"""Exact and regex search where it stops short: brackets, slow or failing queries, spaces a
member may not see and long lists - plus the space filter of the smart search and what a
saved search still shows of the spaces it found."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError
from app.models.space import Space, SpaceVisibility
from app.models.user import User
from app.modules.pages.service import PageService
from app.modules.search import history as history_module
from app.modules.search import pattern as pattern_module
from app.modules.search.history import SearchHistoryService
from app.modules.search.pattern import (
    SPACE_LIMIT,
    PatternResults,
    PatternSearch,
    build_pattern,
    pattern_search,
    translate_regex,
)
from app.modules.search.service import SearchService
from app.modules.spaces.service import SpaceService
from app.schemas.page import PageCreate
from app.schemas.space import SpaceCreate
from tests.integration.test_hybrid_semantic_search import (  # noqa: F401 - fixture
    _user,
    installed,
)

pytestmark = pytest.mark.integration


async def _space(
    session: AsyncSession,
    owner: User,
    name: str,
    visibility: SpaceVisibility = SpaceVisibility.open,
) -> Space:
    key = f"PE{uuid.uuid4().hex[:6].upper()}"
    return await SpaceService(session).create(
        SpaceCreate(key=key, name=name, visibility=visibility), owner
    )


async def _page(session: AsyncSession, space: Space, owner: User, title: str, body: str) -> None:
    await PageService(session).create(
        space, PageCreate(title=title, content=f"<p>{body}</p>"), owner
    )


async def _find(session: AsyncSession, user: User, query: str, mode: str) -> PatternResults:
    return await pattern_search(session, query, user, 20, mode=mode)  # type: ignore[arg-type]


# --------------------------------------------------------------- expressions


@pytest.mark.parametrize(
    ("typed", "postgres"),
    [
        (r"\b[abc]\b", r"\y[abc]\y"),
        (r"[^\b]\b", r"[^\b]\y"),
        (r"[]\b]\b", r"[]\b]\y"),
        (r"[[:alpha:]\b]\b", r"[[:alpha:]\b]\y"),
        # Never closed: left as typed, for the database to complain about.
        (r"\b[abc\b", r"\y[abc\b"),
        (r"\b[[:alpha\b", r"\y[[:alpha\b"),
    ],
)
def test_word_boundaries_are_only_translated_outside_brackets(typed: str, postgres: str) -> None:
    assert translate_regex(typed) == postgres


def test_an_exact_search_for_nothing_has_an_empty_expression() -> None:
    assert build_pattern("  ", "exact").regex == ""


async def test_bracket_expressions_find_what_they_say(installed: AsyncSession) -> None:
    owner = await _user(installed, "owner")
    space = await _space(installed, owner, "Codes")
    await _page(installed, space, owner, "Grey", "the code is x7")
    await _page(installed, space, owner, "Digit", "the code is 77")

    found = await _find(installed, owner, r"\b[^0-9 ][0-9]\b", "regex")
    assert [page.title for page in found.pages] == ["Grey"]

    with pytest.raises(BadRequestError) as unclosed:
        await _find(installed, owner, "[[:alpha", "regex")
    assert unclosed.value.code == "invalid_pattern"


async def test_a_match_with_no_width_lists_the_page_without_marking_anything(
    installed: AsyncSession,
) -> None:
    owner = await _user(installed, "owner")
    space = await _space(installed, owner, "Birds")
    await _page(installed, space, owner, "Quokka notes", "a quokka")

    found = await _find(installed, owner, "(?=quokka)", "regex")

    assert [page.title for page in found.pages] == ["Quokka notes"]
    assert not found.pages[0].title_ranges and not found.pages[0].snippet_ranges


async def test_a_blank_search_lists_nothing(installed: AsyncSession) -> None:
    owner = await _user(installed, "owner")
    space = await _space(installed, owner, "Anything")
    await _page(installed, space, owner, "Page", "text")

    found = await _find(installed, owner, "   ", "exact")

    assert (found.pages, found.spaces, found.users, found.has_more) == ([], [], [], False)


# ------------------------------------------------------------- failing queries


async def test_a_search_that_takes_too_long_is_stopped(
    installed: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(pattern_module, "PATTERN_TIMEOUT_MS", 50)
    search = PatternSearch(installed, build_pattern("slow", "exact"))

    async def slow() -> None:
        await installed.execute(text("SELECT pg_sleep(60)"))

    with pytest.raises(BadRequestError) as caught:
        await search.run(slow)

    assert caught.value.code == "pattern_timeout"
    # The transaction still works, and the short timeout did not outlive the search.
    assert await installed.scalar(text("SELECT current_setting('statement_timeout')")) == "0"


async def test_other_database_errors_are_not_blamed_on_the_expression(
    installed: AsyncSession,
) -> None:
    search = PatternSearch(installed, build_pattern("x", "exact"))

    async def broken() -> None:
        await installed.execute(text("SELECT 1 / 0"))

    with pytest.raises(DBAPIError, match="division by zero"):
        await search.run(broken)

    lost = DBAPIError("SELECT 1", {}, ConnectionResetError("connection lost"))

    async def disconnected() -> None:
        raise lost

    with pytest.raises(DBAPIError) as caught:
        await search.run(disconnected)
    assert caught.value is lost


async def test_the_reason_is_shown_without_the_drivers_class_name(installed: AsyncSession) -> None:
    class DriverError(Exception):
        sqlstate = "2201B"

    search = PatternSearch(installed, build_pattern("x", "exact"))

    async def refused() -> None:
        raise DBAPIError(
            "SELECT 1",
            {},
            DriverError("<class 'driver.RegexError'>: brackets [] not balanced\nDETAIL: x"),
        )

    with pytest.raises(BadRequestError) as caught:
        await search.run(refused)
    assert caught.value.message == "Invalid regular expression: brackets [] not balanced"


# --------------------------------------------------------------------- spaces


async def test_a_member_of_no_space_finds_neither_its_pages_nor_its_name(
    installed: AsyncSession,
) -> None:
    owner, outsider = await _user(installed, "owner"), await _user(installed, "outsider")
    space = await _space(installed, owner, "Zircon board", SpaceVisibility.restricted)
    await _page(installed, space, owner, "Zircon plan", "zircon")

    theirs = await _find(installed, outsider, "zircon", "exact")
    assert theirs.pages == [] and theirs.spaces == []
    mine = await _find(installed, owner, "zircon", "exact")
    # The space's own home page carries its name too.
    assert {p.title for p in mine.pages} == {"Zircon plan", "Zircon board"}
    assert [s.name for s in mine.spaces] == ["Zircon board"]


async def test_only_so_many_spaces_are_listed(installed: AsyncSession) -> None:
    owner = await _user(installed, "owner")
    for n in range(SPACE_LIMIT + 1):
        await _space(installed, owner, f"Quartz {n:02}")

    found = await _find(installed, owner, "quartz", "exact")

    assert [s.name for s in found.spaces] == [f"Quartz {n:02}" for n in range(SPACE_LIMIT)]


async def test_a_smart_search_can_be_kept_to_one_space(installed: AsyncSession) -> None:
    owner = await _user(installed, "owner")
    here, there = await _space(installed, owner, "Here"), await _space(installed, owner, "There")
    for n in range(3):
        await _page(installed, here, owner, f"Marmot {n}", "marmot burrow")
    await _page(installed, there, owner, "Marmot elsewhere", "marmot burrow")

    service = SearchService(installed)
    found = await service.search("marmot", owner, 2, space_key=here.key.lower())
    assert len(found.pages) == 2 and found.has_more
    assert {page.space_key for page in found.pages} == {here.key}
    assert found.spaces == [] and found.users == []
    assert "marmot" in found.terms

    everything = await service.search("marmot", owner, 10, space_key=there.key)
    assert [page.title for page in everything.pages] == ["Marmot elsewhere"]
    assert not everything.has_more


# -------------------------------------------------------------------- history


async def test_a_saved_search_only_shows_spaces_that_can_still_be_opened(
    installed: AsyncSession,
) -> None:
    owner, member = await _user(installed, "owner"), await _user(installed, "member")
    shown = await _space(installed, owner, "Shown")
    hidden = await _space(installed, owner, "Hidden", SpaceVisibility.restricted)
    service = SearchHistoryService(installed)
    entry = await service.record(
        member,
        query="space",
        mode="smart",
        case_sensitive=False,
        whole_word=False,
        space_key=None,
        results={
            "pages": [{"id": "not-an-id", "title": "Broken"}],
            "spaces": [
                {"id": str(shown.id), "key": "OLDKEY", "name": "Shown"},
                {"id": str(hidden.id), "key": hidden.key, "name": "Hidden"},
                {"id": str(uuid.uuid4()), "key": "GONE", "name": "Deleted"},
            ],
        },
        has_more=False,
    )

    results, missing = await service.visible_results(member, entry)

    # Linked by the key it has now, not the one it had when it was found.
    assert results["spaces"] == [{"id": str(shown.id), "key": shown.key, "name": "Shown"}]
    assert results["pages"] == []
    assert missing == 3


async def test_unpinning_an_old_search_makes_it_count_against_the_limit(
    installed: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(history_module, "KEEP", 1)
    owner = await _user(installed, "owner")
    service = SearchHistoryService(installed)
    options = {"case_sensitive": False, "whole_word": False, "space_key": None, "has_more": False}
    old = await service.record(owner, query="old", mode="smart", results={}, **options)  # type: ignore[arg-type]
    await service.set_pinned(owner, old.id, True)
    await service.record(owner, query="new", mode="smart", results={}, **options)  # type: ignore[arg-type]
    assert (await service.entries(owner))[1] == 2

    await service.set_pinned(owner, old.id, False)

    items, total = await service.entries(owner)
    assert [item.query for item in items] == ["new"] and total == 1
