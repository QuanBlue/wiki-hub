# ruff: noqa: F811
"""A question that names a space ("how many servers does dms4 have") is about that space's
pages first, whatever else happens to mention the name."""

from __future__ import annotations

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.attachment_text import AttachmentText
from app.modules.attachments import text as attachment_text
from app.modules.pages.service import PageService
from app.modules.search.query import build_concepts
from app.modules.search.service import SearchService, _names_space, _space_query_tokens
from app.modules.spaces.service import SpaceService
from app.schemas.page import PageCreate
from app.schemas.space import SpaceCreate
from tests.integration.test_attachment_text import FakeStorage, _attach
from tests.integration.test_hybrid_semantic_search import (  # noqa: F401 - fixture
    _user,
    installed,
)

pytestmark = pytest.mark.integration


def test_a_word_names_a_space_by_its_key_or_name() -> None:
    assert _names_space("dms4", "3DMS40", "3.dms.saas")
    assert _names_space("voffice", "3VOF", "3.voffice")
    assert _names_space("devops", "DEVSECOPS", "2.team_devops")
    # Too common, or merely a part of a longer name.
    assert not _names_space("team", "2TEAM", "2.team_frontend")
    assert not _names_space("dms", "3DMS40", "3.dms.saas")
    assert not _names_space("server", "3DSP", "3.dsp")


def test_filler_words_are_not_ideas() -> None:
    words = [c.words for c in build_concepts("Hệ thống dms4 đang có bao nhiêu server")]
    assert ("dang",) not in words and ("dms4",) in words
    # "đăng ký" and "đăng nhập" are still ideas.
    assert ("dang", "ky") in [c.words for c in build_concepts("đăng ký tài khoản")]
    assert ("dang",) in [c.words for c in build_concepts("Đặng Văn Hùng")]


async def test_the_named_space_comes_first(installed: AsyncSession) -> None:
    owner = await _user(installed, "owner")
    spaces = SpaceService(installed)
    named = await spaces.create(SpaceCreate(key="ZIRCON40", name="Zircon ops"), owner)
    other = await spaces.create(SpaceCreate(key="OTHERX", name="Other notes"), owner)
    pages = PageService(installed)
    await pages.create(
        other,
        PageCreate(title="zircon4 notes", content="<p>zircon4 server migration plan</p>"),
        owner,
    )
    await pages.create(
        named,
        PageCreate(title="VM list", content="<p>server app-1, server app-2, server db-1</p>"),
        owner,
    )

    found = (await SearchService(installed).search("zircon4 có bao nhiêu server", owner)).pages

    assert found[0].title == "VM list"
    assert "zircon4 notes" in [page.title for page in found]


def test_compound_codes_do_not_produce_space_tokens() -> None:
    tokens = _space_query_tokens(
        "Phạm vi áp dụng của Quy trình đảm bảo dịch vụ khách hàng QT.VTS.ĐBKD.5."
    )
    assert "vts" not in tokens
    assert "dbkd" not in tokens
    assert "vts" not in _space_query_tokens("check vts-api and app/vts/config")
    assert "vts" in _space_query_tokens("Tài liệu quy trình của VTS.")
    assert "dms4" in _space_query_tokens("Hệ thống dms4?")


async def test_dotted_code_does_not_crowd_out_attached_file_match(
    installed: AsyncSession,
) -> None:
    owner = await _user(installed, "owner")
    spaces = SpaceService(installed)
    vts = await spaces.create(SpaceCreate(key="VTS", name="VTS"), owner)
    devops = await spaces.create(SpaceCreate(key="DEVSECOPS", name="2.team_devops"), owner)
    pages = PageService(installed)

    for idx in range(6):
        await pages.create(
            vts,
            PageCreate(
                title=f"VTS page {idx}",
                content=f"<p>Thông tin dịch vụ nội bộ số {idx}</p>",
            ),
            owner,
        )

    resources = await pages.create(
        devops,
        PageCreate(title="DevSecOps Resources", content="<p>Tài liệu tham khảo</p>"),
        owner,
    )
    storage = FakeStorage()
    payload = (
        "Phạm vi áp dụng của Quy trình đảm bảo dịch vụ khách hàng QT.VTS.ĐBKD.5.2.2: "
        "Quy trình áp dụng cho dịch vụ GPCNTT và các hệ thống từ giai đoạn dùng thử."
    ).encode()
    attachment = await _attach(installed, storage, resources, "cau_hoi_kiem_tra.txt", payload)
    await attachment_text.extract_pending(installed, storage)  # type: ignore[arg-type]
    assert (await installed.get(AttachmentText, attachment.id)) is not None

    query = "Phạm vi áp dụng của Quy trình đảm bảo dịch vụ khách hàng QT.VTS.ĐBKD.5."
    service = SearchService(installed)
    found = (await service.search(query, owner)).pages
    assert found and found[0].title == "DevSecOps Resources"
    assert found[0].file_id == attachment.id

    passages = await service.answer_passages(query, owner)
    assert passages and passages[0].page.title == "DevSecOps Resources"
    assert "GPCNTT" in passages[0].text
    assert any(ref.id == attachment.id for ref in passages[0].files)


async def test_named_space_requires_minimum_coverage(installed: AsyncSession) -> None:
    owner = await _user(installed, "owner")
    spaces = SpaceService(installed)
    vts = await spaces.create(SpaceCreate(key="VTS", name="VTS"), owner)
    pages = PageService(installed)
    noise = await pages.create(
        vts,
        PageCreate(title="Backend", content="<p>Hướng dẫn dịch vụ nội bộ</p>"),
        owner,
    )
    relevant = await pages.create(
        vts,
        PageCreate(
            title="Quy trình đảm bảo",
            content="<p>Phạm vi áp dụng quy trình đảm bảo dịch vụ khách hàng</p>",
        ),
        owner,
    )

    query = "VTS phạm vi áp dụng quy trình đảm bảo dịch vụ khách hàng"
    ids = await SearchService(installed)._named_space_pages(query, build_concepts(query), 10)
    assert relevant.id in ids
    assert noise.id not in ids
