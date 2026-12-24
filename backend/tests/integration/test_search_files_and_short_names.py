"""Search at small sizes and large: a two-letter name, a page with many matching files, a
linked file that says nothing about the question, and a long file without its words."""

from __future__ import annotations

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.attachments import text as attachment_text
from app.modules.search import indexer
from app.modules.search import service as search_service
from app.modules.search.service import SearchService
from app.schemas.page import PageCreate
from tests.integration import test_hybrid_semantic_search as semantic
from tests.integration.test_attachment_text import FakeStorage, _attach
from tests.integration.test_hybrid_semantic_search import _connect, _user, _wiki
from tests.integration.test_search_service_gaps import LONG_FILE, _Neighbor, _page, _related

installed = semantic.installed

pytestmark = pytest.mark.integration


async def test_a_two_letter_name_finds_its_person(installed: AsyncSession) -> None:
    viewer, person, other = [await _user(installed, name) for name in ("viewer", "p", "q")]
    person.full_name, other.full_name = "Vũ An", "Lê Bình"
    await installed.flush()

    users = (await SearchService(installed).search("vu", viewer)).users

    assert person.id in {user.id for user in users}
    assert other.id not in {user.id for user in users}


async def test_a_page_with_many_matching_files_names_only_the_best(
    installed: AsyncSession,
) -> None:
    owner, space, pages = await _wiki(installed)
    page = await pages.create(space, PageCreate(title="Sales", content="<p>Deals</p>"), owner)
    storage = FakeStorage()
    most = search_service._FILES_PER_PAGE
    for n in range(most + 2):
        await _attach(installed, storage, page, f"p{n}.txt", b"The zircon licence costs 4200.")
    await attachment_text.extract_pending(installed, storage)  # type: ignore[arg-type]
    search = SearchService(installed)

    found = await search.search("zircon licence", owner)

    assert [result.title for result in found.pages] == ["Sales"]
    assert len(search.last_page_files[page.id]) == most


async def test_a_linked_file_without_the_words_is_not_quoted(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    page = await pages.create(
        space, PageCreate(title="Sales", content="<p>The zircon licence costs 4200.</p>"), owner
    )
    storage = FakeStorage()
    await _attach(installed, storage, page, "menu.txt", b"Soup and bread on Monday.")
    await attachment_text.extract_pending(installed, storage)  # type: ignore[arg-type]

    (passage,) = await SearchService(installed).answer_passages("zircon licence", owner)

    assert "costs 4200" in passage.text
    assert "Soup" not in passage.text and passage.files == []


async def test_a_long_file_without_the_words_still_gives_its_opening(
    installed: AsyncSession,
) -> None:
    owner, space, pages = await _wiki(installed)
    page = await pages.create(space, PageCreate(title="Sales", content="<p>Deals</p>"), owner)
    storage = FakeStorage()
    attachment = await _attach(installed, storage, page, "prices.txt", LONG_FILE.encode())
    await attachment_text.extract_pending(installed, storage)  # type: ignore[arg-type]

    context = await SearchService(installed).file_context(
        attachment.id, "xylophone", owner, total_chars=4000
    )

    text = context.passages[0].text
    assert "Opening words about prices" in text
    assert "4200" not in text and "..." not in text


async def test_only_the_closest_passages_of_a_long_page_are_read(installed: AsyncSession) -> None:
    owner, space, pages = await _wiki(installed)
    config = await _connect(installed)
    body = "".join(f"<h2>Part {n}</h2><p>{'zircon licence price ' * 60}</p>" for n in range(6))
    page = await pages.create(space, PageCreate(title="Licences", content=body), owner)
    await indexer.index_pending(installed, config)
    search = SearchService(installed)

    everything = await search._best_chunks("zircon licence price", [page.id], config, per_page=20)
    closest = await search._best_chunks("zircon licence price", [page.id], config, per_page=2)

    assert len(everything[page.id]) > 2
    assert closest[page.id] == everything[page.id][:2]


async def test_a_neighbour_is_quoted_by_its_closest_passage(
    installed: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, space, pages = await _wiki(installed)
    config = await _connect(installed)
    for title, body in (
        ("Leave policy", "<p>vacation rules</p>"),
        ("Form", f"<p>{'filler words ' * 200}</p><h2>Rules</h2><p>vacation rules vacation</p>"),
    ):
        await pages.create(space, PageCreate(title=title, content=body), owner)
    await indexer.index_pending(installed, config)
    form = await _page(installed, "Form")
    await installed.refresh(form, ["space"])
    search = SearchService(installed)
    found = [
        passage
        for passage in await search.answer_passages("vacation rules", owner)
        if passage.page.title == "Leave policy"
    ]

    (related,) = await _related(
        installed, owner, search, found, monkeypatch, [_Neighbor(form, 0.9)]
    )

    assert related.page.title == "Form"
    assert "vacation rules" in related.text
