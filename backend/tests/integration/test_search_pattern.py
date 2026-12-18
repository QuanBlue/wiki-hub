# ruff: noqa: F811
"""Exact and regex search find the text itself - accents, capitals and whole words as asked -
in titles, page text, attached files, spaces and people; never a page someone may not read.
And each member's search history keeps what a search found, for them alone."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, NotFoundError
from app.models.attachment import PageAttachment
from app.models.attachment_text import AttachmentText
from app.models.restriction import PageRestrictionPermission
from app.models.space import SpaceRole
from app.models.user import User
from app.modules.pages.service import PageService
from app.modules.permissions.service import PermissionService
from app.modules.search import history as history_module
from app.modules.search.history import SearchHistoryService
from app.modules.search.pattern import PatternResults, pattern_search
from app.modules.spaces.service import SpaceService
from app.schemas.page import PageCreate
from app.schemas.space import SpaceCreate
from tests.integration.test_hybrid_semantic_search import (  # noqa: F401 - fixture
    _user,
    installed,
)

pytestmark = pytest.mark.integration


async def _wiki(session: AsyncSession) -> tuple[User, object, PageService]:
    owner = await _user(session, "owner")
    key = f"PT{uuid.uuid4().hex[:6].upper()}"
    space = await SpaceService(session).create(SpaceCreate(key=key, name="Pattern space"), owner)
    return owner, space, PageService(session)


async def _page(pages: PageService, space: object, owner: User, title: str, body: str) -> object:
    return await pages.create(space, PageCreate(title=title, content=f"<p>{body}</p>"), owner)  # type: ignore[arg-type]


async def _find(
    session: AsyncSession, user: User, query: str, mode: str = "exact", **options: object
) -> PatternResults:
    return await pattern_search(session, query, user, 20, mode=mode, **options)  # type: ignore[arg-type]


def _titles(results: PatternResults) -> list[str]:
    return [page.title for page in results.pages]


# --------------------------------------------------------------------- exact


async def test_exact_keeps_accents_but_ignores_capitals(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await _page(pages, space, owner, "Accented", "Mở Tài Khoản cho nhân viên mới")
    await _page(pages, space, owner, "Plain", "mo tai khoan cho nhan vien")

    found = await _find(installed, owner, "tài khoản")

    assert _titles(found) == ["Accented"]
    page = found.pages[0]
    assert page.match_count == 1
    start, end = page.snippet_ranges[0]  # type: ignore[index]
    assert page.snippet[start:end] == "Tài Khoản"


async def test_exact_finds_the_phrase_not_the_words(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await _page(pages, space, owner, "Phrase", "restart the backup worker nightly")
    await _page(pages, space, owner, "Words", "the worker runs a backup and a restart")

    assert _titles(await _find(installed, owner, "backup worker")) == ["Phrase"]


async def test_case_sensitive_and_whole_word(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await _page(pages, space, owner, "Upper", "set ERROR level")
    await _page(pages, space, owner, "Lower", "an error happened")
    await _page(pages, space, owner, "Inside", "errors were logged")

    assert set(_titles(await _find(installed, owner, "error"))) == {"Upper", "Lower", "Inside"}
    assert _titles(await _find(installed, owner, "ERROR", case_sensitive=True)) == ["Upper"]
    assert set(_titles(await _find(installed, owner, "error", whole_word=True))) == {
        "Upper",
        "Lower",
    }


async def test_special_characters_are_plain_text_in_exact_mode(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await _page(pages, space, owner, "Config", "use a.b*c (v2) &amp; more")
    await _page(pages, space, owner, "Other", "use aXbbc v2 and more")

    assert _titles(await _find(installed, owner, "a.b*c (v2) & more")) == ["Config"]


async def test_a_title_match_comes_first_then_the_most_matches(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await _page(pages, space, owner, "Once", "zebra")
    await _page(pages, space, owner, "Many", "zebra zebra zebra")
    await _page(pages, space, owner, "Zebra notes", "nothing here")

    found = await _find(installed, owner, "zebra")

    assert _titles(found) == ["Zebra notes", "Many", "Once"]
    assert found.pages[0].title_match and found.pages[0].title_ranges == [(0, 5)]


async def test_markup_is_not_searched(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await pages.create(
        space,  # type: ignore[arg-type]
        PageCreate(title="Styled", content='<p class="highlight">text</p>'),
        owner,
    )

    assert _titles(await _find(installed, owner, "highlight")) == []


# --------------------------------------------------------------------- regex


async def test_regex_finds_codes(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    await _page(pages, space, owner, "Ticket", "see INC-20431 and INC-20432")
    await _page(pages, space, owner, "Prose", "an incident happened")

    found = await _find(installed, owner, r"\bINC-\d{5}\b", mode="regex")

    assert _titles(found) == ["Ticket"]
    page = found.pages[0]
    assert page.match_count == 2
    assert [page.snippet[s:e] for s, e in page.snippet_ranges or []] == ["INC-20431", "INC-20432"]


async def test_an_invalid_regex_is_a_clear_error(installed: AsyncSession) -> None:
    owner, _space, _pages = await _wiki(installed)

    with pytest.raises(BadRequestError) as caught:
        await _find(installed, owner, "(unclosed", mode="regex")

    assert caught.value.code == "invalid_pattern"
    assert "regular expression" in caught.value.message
    # The request's transaction is still usable.
    assert (await _find(installed, owner, "anything", mode="regex")).pages == []


async def test_a_regex_matching_nothing_at_all_is_refused(installed: AsyncSession) -> None:
    owner, _space, _pages = await _wiki(installed)

    with pytest.raises(BadRequestError) as caught:
        await _find(installed, owner, "x*", mode="regex")

    assert caught.value.code == "pattern_matches_empty"


# ------------------------------------------------------- files, spaces, people


async def test_text_in_an_attached_file_is_found(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    page = await _page(pages, space, owner, "Pricing", "see the attachment")
    attachment = PageAttachment(
        id=uuid.uuid4(),
        page_id=page.id,  # type: ignore[attr-defined]
        filename="prices.txt",
        content_type="text/plain",
        object_key=f"pages/{uuid.uuid4().hex}",
        size_bytes=10,
    )
    installed.add(attachment)
    await installed.flush()
    installed.add(
        AttachmentText(
            attachment_id=attachment.id,
            page_id=page.id,  # type: ignore[attr-defined]
            filename="prices.txt",
            signature="s",
            status="ok",
            content="<p>The zircon licence costs 4200 per seat.</p>",
        )
    )
    await installed.flush()

    found = await _find(installed, owner, "zircon licence")

    assert _titles(found) == ["Pricing"]
    assert found.pages[0].file_name == "prices.txt"
    assert "zircon licence" in found.pages[0].snippet


async def test_spaces_and_people_are_matched_too(installed: AsyncSession) -> None:
    owner, _space, _pages = await _wiki(installed)
    member = await _user(installed, "member")
    member.full_name = "Nguyễn Văn Quân"
    await installed.flush()

    found = await _find(installed, owner, "Pattern sp")
    assert [s.name for s in found.spaces] == ["Pattern space"]
    assert found.spaces[0].name_ranges == [(0, 10)]

    people = await _find(installed, owner, "Văn Quân")
    assert [u.full_name for u in people.users] == ["Nguyễn Văn Quân"]
    assert (await _find(installed, owner, "Van Quan")).users == []


async def test_a_page_someone_may_not_read_is_never_listed(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    outsider = await _user(installed, "outsider")
    await SpaceService(installed).set_member(space, owner, outsider.id, SpaceRole.editor)  # type: ignore[arg-type]
    secret = await _page(pages, space, owner, "Board pay", "payroll 987654")
    await _page(pages, space, owner, "Public", "payroll public")
    await PermissionService(installed).set_page_restriction(
        secret,  # type: ignore[arg-type]
        owner.id,
        PageRestrictionPermission.view,
        owner,
        group=False,
        present=True,
    )

    assert set(_titles(await _find(installed, owner, "payroll"))) == {"Board pay", "Public"}
    assert _titles(await _find(installed, outsider, "payroll")) == ["Public"]


async def test_a_space_filter_and_has_more(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    other = await SpaceService(installed).create(
        SpaceCreate(key=f"PO{uuid.uuid4().hex[:6].upper()}", name="Other"), owner
    )
    for n in range(3):
        await _page(pages, space, owner, f"Here {n}", "quokka")
    await _page(pages, other, owner, "There", "quokka")

    found = await pattern_search(
        installed,
        "quokka",
        owner,
        2,
        mode="exact",
        space_key=space.key,  # type: ignore[attr-defined]
    )

    assert len(found.pages) == 2 and found.has_more
    assert all(page.space_key == space.key for page in found.pages)  # type: ignore[attr-defined]
    assert found.spaces == [] and found.users == []


# ------------------------------------------------------------------- history


def _snapshot(page: object, space: object) -> dict[str, object]:
    return {
        "pages": [
            {
                "id": str(page.id),  # type: ignore[attr-defined]
                "title": page.title,  # type: ignore[attr-defined]
                "slug": page.slug,  # type: ignore[attr-defined]
                "space_key": space.key,  # type: ignore[attr-defined]
                "snippet": "...",
            }
        ],
        "spaces": [],
        "users": [],
    }


async def test_the_same_search_is_kept_once_and_moves_to_the_top(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    page = await _page(pages, space, owner, "Kept", "text")
    service = SearchHistoryService(installed)
    common = {"case_sensitive": False, "whole_word": False, "space_key": None, "has_more": False}

    first = await service.record(owner, query="Backup", mode="smart", results={}, **common)  # type: ignore[arg-type]
    await service.record(owner, query="other", mode="exact", results={}, **common)  # type: ignore[arg-type]
    again = await service.record(
        owner,
        query="  backup ",
        mode="smart",
        results=_snapshot(page, space),
        **common,  # type: ignore[arg-type]
    )

    assert again.id == first.id and again.run_count == 2 and again.result_count == 1
    items, total = await service.entries(owner)
    assert total == 2 and items[0].id == first.id
    # An exact search with other options is another search.
    regex = await service.record(owner, query="backup", mode="exact", results={}, **common)  # type: ignore[arg-type]
    assert regex.id != first.id


async def test_only_the_latest_unpinned_searches_are_kept(
    installed: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(history_module, "KEEP", 2)
    owner, _space, _pages = await _wiki(installed)
    service = SearchHistoryService(installed)
    common = {"case_sensitive": False, "whole_word": False, "space_key": None, "has_more": False}

    pinned = await service.record(owner, query="q0", mode="smart", results={}, **common)  # type: ignore[arg-type]
    await service.set_pinned(owner, pinned.id, True)
    for n in range(1, 5):
        await service.record(owner, query=f"q{n}", mode="smart", results={}, **common)  # type: ignore[arg-type]

    items, total = await service.entries(owner)
    assert [item.query for item in items] == ["q0", "q4", "q3"] and total == 3
    assert await service.clear(owner) == 2
    assert [item.query for item in (await service.entries(owner))[0]] == ["q0"]


async def test_a_snapshot_hides_what_can_no_longer_be_opened(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    member = await _user(installed, "member")
    await SpaceService(installed).set_member(space, owner, member.id, SpaceRole.editor)  # type: ignore[arg-type]
    page = await _page(pages, space, owner, "Soon secret", "text")
    service = SearchHistoryService(installed)
    entry = await service.record(
        member,
        query="secret",
        mode="exact",
        case_sensitive=False,
        whole_word=False,
        space_key=None,
        results=_snapshot(page, space),
        has_more=False,
    )

    shown, hidden = await service.visible_results(member, entry)
    assert [p["title"] for p in shown["pages"]] == ["Soon secret"] and hidden == 0

    await PermissionService(installed).set_page_restriction(
        page,  # type: ignore[arg-type]
        owner.id,
        PageRestrictionPermission.view,
        owner,
        group=False,
        present=True,
    )
    shown, hidden = await service.visible_results(member, entry)
    assert shown["pages"] == [] and hidden == 1


async def test_history_is_private(installed: AsyncSession) -> None:
    owner, _space, _pages = await _wiki(installed)
    other = await _user(installed, "other")
    service = SearchHistoryService(installed)
    entry = await service.record(
        owner,
        query="mine",
        mode="smart",
        case_sensitive=False,
        whole_word=False,
        space_key=None,
        results={},
        has_more=False,
    )

    assert (await service.entries(other)) == ([], 0)
    with pytest.raises(NotFoundError):
        await service.get(other, entry.id)
    with pytest.raises(NotFoundError):
        await service.delete(other, entry.id)
