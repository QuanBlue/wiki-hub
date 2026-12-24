"""Targeted unit tests covering edge branches in pages, export, and document_import."""

from __future__ import annotations

import uuid
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import pytest
from bs4 import BeautifulSoup
from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml.ns import qn
from docx.oxml.parser import OxmlElement
from docx.shared import Pt
from lxml import etree
from playwright.async_api import Error as PlaywrightError

from app.api.v1 import pages as pages_api
from app.core.config import settings
from app.core.exceptions import BadRequestError, ServiceUnavailableError
from app.models.notification import Notification
from app.models.permission import Permission
from app.modules.document_import import docx_formatting, review
from app.modules.pages import export_content, export_docx
from app.modules.pages.export_service import ExportResult, ExportService
from app.modules.pages.service import PageService
from app.schemas.page import (
    PageCustomProperty,
    PageProperties,
    PagePropertiesRead,
    PageUpdate,
)

_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def _w_el(xml_fragment: str) -> etree._Element:
    return etree.fromstring(f'<root xmlns:w="{_W}">{xml_fragment}</root>')[0]


def _write_docx_zip(
    path: Path,
    body_xml: str,
    *,
    styles_xml: str | bytes | None = None,
) -> Path:
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr(
            "word/document.xml",
            f'<?xml version="1.0" encoding="UTF-8"?>'
            f'<w:document xmlns:w="{_W}">{body_xml}</w:document>',
        )
        if styles_xml is not None:
            archive.writestr("word/styles.xml", styles_xml)
    return path


# ---------------------------------------------------------------------------
# 1. app/modules/pages/export_content.py
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_content_child_pages_and_whiteboard_placeholder(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    space_id = uuid.uuid4()
    root_id = uuid.uuid4()
    owner_id = uuid.uuid4()
    owner_user = SimpleNamespace(id=owner_id, full_name="Alice Admin", username="alice")

    child_verified = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space_id,
        parent_id=root_id,
        title="Runbook",
        properties={"status": "verified", "owner_id": str(owner_id)},
        updated_at=datetime(2026, 11, 27, tzinfo=UTC),
    )
    child_bad_owner = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space_id,
        parent_id=root_id,
        title="Draft Notes",
        properties={"status": "draft", "owner_id": "not-a-uuid"},
        updated_at=None,
    )
    child_plain = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space_id,
        parent_id=root_id,
        title="Plain Child",
        properties=None,
        updated_at=None,
    )
    grandchild = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space_id,
        parent_id=child_verified.id,
        title="Sub Checklist",
        properties={"status": "verified"},
        updated_at=datetime(2026, 11, 28, tzinfo=UTC),
    )
    # Duplicate id under grandchild triggers cycle guard (`if node.id in seen: continue`).
    cycle_dup = SimpleNamespace(
        id=child_verified.id,
        space_id=space_id,
        parent_id=grandchild.id,
        title="Cycle Dup",
        properties={},
        updated_at=None,
    )

    child_hidden = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space_id,
        parent_id=root_id,
        title="Secret Plan",
        properties={"status": "verified"},
        updated_at=None,
    )
    all_pages = [
        child_verified,
        child_bad_owner,
        child_plain,
        child_hidden,
        grandchild,
        cycle_dup,
    ]
    root_page = SimpleNamespace(
        id=root_id,
        space_id=space_id,
        content_format="html",
        content=(
            '<div data-type="childPages" data-view-mode="table" data-depth="all"></div>'
            '<div data-type="childPages" data-view-mode="tree" data-depth="all" '
            'data-filter-status="verified"></div>'
            '<div data-type="childPages" data-view-mode="tree" data-depth="direct"></div>'
            '<div data-type="childPages" data-view-mode="table" '
            'data-filter-status="archived"></div>'
            '<div data-type="whiteboard" data-caption="System Map"></div>'
            '<div data-type="whiteboard"></div>'
        ),
    )

    session = AsyncMock()
    session.scalars = AsyncMock(side_effect=[all_pages, [owner_user]])
    storage = AsyncMock()

    monkeypatch.setattr(
        export_content.PermissionService,
        "can_view_page",
        AsyncMock(side_effect=lambda candidate, _viewer: candidate is not child_hidden),
    )
    rendered = await export_content.prepare_export_html(
        root_page, storage=storage, session=session, viewer=owner_user
    )
    # A child page its reader may not open must not show up in their export.
    assert "Secret Plan" not in rendered
    soup = BeautifulSoup(rendered, "html.parser")

    table = soup.find("table")
    assert table is not None
    table_text = table.get_text(" ", strip=True)
    assert "Runbook" in table_text
    assert "Alice Admin" in table_text
    assert "2026-11-27" in table_text
    assert "Draft Notes" in table_text
    assert "Sub Checklist" in table_text

    lists = soup.find_all("ul")
    assert len(lists) == 2
    verified_tree_items = [li.get_text() for li in lists[0].find_all("li")]
    assert verified_tree_items == ["Runbook [Verified]", "— Sub Checklist [Verified]"]
    direct_tree_items = [li.get_text() for li in lists[1].find_all("li")]
    assert "Plain Child" in direct_tree_items

    em_texts = [em.get_text() for em in soup.find_all("em")]
    assert "No child pages." in em_texts
    assert "[Whiteboard: System Map]" in em_texts
    assert "[Whiteboard]" in em_texts


@pytest.mark.asyncio
async def test_export_content_child_pages_without_owners_skips_user_query(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        export_content.PermissionService, "can_view_page", AsyncMock(return_value=True)
    )
    space_id = uuid.uuid4()
    root_id = uuid.uuid4()
    child = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space_id,
        parent_id=root_id,
        title="Only Child",
        properties={},
        updated_at=None,
    )
    root_page = SimpleNamespace(
        id=root_id,
        space_id=space_id,
        content_format="html",
        content='<div data-type="childPages"></div>',
    )
    session = AsyncMock()
    session.scalars = AsyncMock(return_value=[child])

    rendered = await export_content.prepare_export_html(
        root_page, storage=AsyncMock(), session=session, viewer=SimpleNamespace(id=uuid.uuid4())
    )
    assert "Only Child" in rendered
    assert session.scalars.await_count == 1


# ---------------------------------------------------------------------------
# 2. app/modules/pages/export_service.py
# ---------------------------------------------------------------------------


class _FakeSlidesBrowserPage:
    def __init__(self) -> None:
        self.route_handler = None
        self.set_viewport_size = AsyncMock()
        self.set_content = AsyncMock()
        self.emulate_media = AsyncMock()
        self.evaluate = AsyncMock(return_value=None)
        self.pdf = AsyncMock(return_value=b"%PDF-slides")

    async def route(self, _pattern: str, handler) -> None:
        self.route_handler = handler


class _FakeSlidesRenderer:
    def __init__(self, browser_page: _FakeSlidesBrowserPage) -> None:
        self.browser_page = browser_page

    def __call__(self) -> _FakeSlidesRenderer:
        return self

    async def __aenter__(self) -> _FakeSlidesBrowserPage:
        return self.browser_page

    async def __aexit__(self, *exc: object) -> bool:
        return False


@pytest.mark.asyncio
async def test_export_slides_pdf_filters_routes_and_returns_pdf() -> None:
    browser_page = _FakeSlidesBrowserPage()
    service = ExportService(page_renderer=_FakeSlidesRenderer(browser_page))

    result = await service.export_slides_pdf(
        html="<html><body><h1>Slide 1</h1></body></html>",
        title="My Deck",
    )

    assert result == ExportResult(
        content=b"%PDF-slides",
        media_type="application/pdf",
        filename="my-deck-slides.pdf",
    )
    browser_page.set_viewport_size.assert_awaited_once_with({"width": 1920, "height": 1080})
    browser_page.set_content.assert_awaited_once()
    browser_page.emulate_media.assert_awaited_once_with(media="print")
    browser_page.pdf.assert_awaited_once()

    assert browser_page.route_handler is not None
    allowed_route = SimpleNamespace(
        request=SimpleNamespace(url=f"{settings.frontend_internal_url}/_next/font.woff2"),
        continue_=AsyncMock(),
        abort=AsyncMock(),
    )
    await browser_page.route_handler(allowed_route)
    allowed_route.continue_.assert_awaited_once()
    allowed_route.abort.assert_not_awaited()

    blocked_route = SimpleNamespace(
        request=SimpleNamespace(url="https://evil.example/payload.js"),
        continue_=AsyncMock(),
        abort=AsyncMock(),
    )
    await browser_page.route_handler(blocked_route)
    blocked_route.abort.assert_awaited_once()
    blocked_route.continue_.assert_not_awaited()


@pytest.mark.asyncio
async def test_export_slides_pdf_tolerates_font_wait_error_and_maps_render_error() -> None:
    browser_page = _FakeSlidesBrowserPage()
    browser_page.evaluate = AsyncMock(side_effect=PlaywrightError("fonts timed out"))
    service = ExportService(page_renderer=_FakeSlidesRenderer(browser_page))

    result = await service.export_slides_pdf(html="<p>Deck</p>", title="")
    assert result.filename == "presentation-slides.pdf"

    failing_page = _FakeSlidesBrowserPage()
    failing_page.pdf = AsyncMock(side_effect=PlaywrightError("print crashed"))
    failing_service = ExportService(page_renderer=_FakeSlidesRenderer(failing_page))
    with pytest.raises(ServiceUnavailableError, match="Rendering slides to PDF failed"):
        await failing_service.export_slides_pdf(html="<p>Deck</p>", title="Deck")


# ---------------------------------------------------------------------------
# 3. app/modules/pages/export_docx.py
# ---------------------------------------------------------------------------


def test_export_docx_dirty_field_multiline_toc_and_inline_font_size() -> None:
    dirty_char = export_docx._field_char("begin", dirty=True)
    assert dirty_char.get(qn("w:dirty")) == "true"

    doc = Document()
    toc_p = doc.add_paragraph()
    export_docx._insert_toc_field(toc_p, [(1, "Overview"), (2, "Architecture")])
    assert len(toc_p._p.findall(".//" + qn("w:br"))) == 1

    inline_style = doc.styles.add_style("WH Inline s=180", WD_STYLE_TYPE.CHARACTER)
    export_docx._apply_inline_custom_styles(doc)
    assert inline_style.font.size == Pt(18.0)


def test_export_docx_border_parsing_and_table_margin_edge_cases() -> None:
    assert export_docx._resolve_border_color("transparent") is None
    assert export_docx._extract_border_color(None) is None
    assert export_docx._extract_border_color("1px solid #123456") == "123456"
    assert export_docx._extract_border_color("1px solid transparent") is None

    assert export_docx._parse_css_border_spec("   ") is None
    assert export_docx._parse_css_border_spec("solid 0px #000000") == ("nil", "0", "auto")
    assert export_docx._parse_css_border_spec("none 1px #000000") == ("nil", "0", "auto")

    tc = OxmlElement("w:tc")
    export_docx._set_tc_border_specs(tc, {})
    assert tc.find(qn("w:tcBorders")) is None

    tr_pr = OxmlElement("w:trPr")
    export_docx._set_tr_height(tr_pr, 50)
    export_docx._set_tr_height(tr_pr, 60)
    assert len(tr_pr.findall(qn("w:trHeight"))) == 1

    export_docx._set_tc_margins(tc, top=10, bottom=10, left=10, right=10)
    export_docx._set_tc_margins(tc, top=20, bottom=20, left=20, right=20)
    assert len(tc.tcPr.findall(qn("w:tcMar"))) == 1


def test_export_docx_cell_max_image_width_emus_edge_cases() -> None:
    # Inline not inside any table cell
    orphan_p = OxmlElement("w:p")
    orphan_r = OxmlElement("w:r")
    orphan_p.append(orphan_r)
    assert export_docx._cell_max_image_width_emus(SimpleNamespace(_inline=orphan_r)) is None

    # Cell with non-dxa width type
    tc_pct = OxmlElement("w:tc")
    tc_pr_pct = OxmlElement("w:tcPr")
    tc_w_pct = OxmlElement("w:tcW")
    tc_w_pct.set(qn("w:type"), "pct")
    tc_w_pct.set(qn("w:w"), "2500")
    tc_pr_pct.append(tc_w_pct)
    tc_pct.append(tc_pr_pct)
    p_pct = OxmlElement("w:p")
    r_pct = OxmlElement("w:r")
    p_pct.append(r_pct)
    tc_pct.append(p_pct)
    assert export_docx._cell_max_image_width_emus(SimpleNamespace(_inline=r_pct)) is None

    # Cell with dxa type but non-numeric width
    tc_bad = OxmlElement("w:tc")
    tc_pr_bad = OxmlElement("w:tcPr")
    tc_w_bad = OxmlElement("w:tcW")
    tc_w_bad.set(qn("w:type"), "dxa")
    tc_w_bad.set(qn("w:w"), "bad")
    tc_pr_bad.append(tc_w_bad)
    tc_bad.append(tc_pr_bad)
    p_bad = OxmlElement("w:p")
    r_bad = OxmlElement("w:r")
    p_bad.append(r_bad)
    tc_bad.append(p_bad)
    assert export_docx._cell_max_image_width_emus(SimpleNamespace(_inline=r_bad)) is None


# ---------------------------------------------------------------------------
# 4. app/modules/pages/service.py
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_page_service_properties_owner_mentions_and_update() -> None:
    assert PageService._parse_properties({"status": "not-a-valid-status"}) == PagePropertiesRead()

    session = AsyncMock()
    session.add = Mock()
    service = PageService(session)
    service.spaces = Mock()
    service.spaces.permissions = Mock()
    service.spaces.permissions.can_edit_page = AsyncMock(return_value=True)
    service.spaces.permissions.can_view_page = AsyncMock(return_value=True)
    service.spaces.permissions.effective_permissions = AsyncMock(
        return_value={Permission.view, Permission.export}
    )
    service.spaces.permissions.page_view_is_restricted = AsyncMock(return_value=False)
    service.spaces.permissions.nearest_restricting_ancestor = AsyncMock(return_value=None)
    service.drafts = Mock()
    service.drafts.get = AsyncMock(return_value=None)
    service.snapshot_revision = AsyncMock()
    service._notify_watchers = AsyncMock()

    owner_id = uuid.uuid4()
    owner_user = SimpleNamespace(
        id=owner_id,
        username="bob",
        full_name="Bob Builder",
        avatar_url=None,
        is_active=True,
    )
    actor = SimpleNamespace(
        id=uuid.uuid4(),
        username="alice",
        full_name="Alice",
        avatar_url=None,
        is_active=True,
    )
    hidden_user = SimpleNamespace(
        id=uuid.uuid4(),
        username="charlie",
        full_name="Charlie",
        avatar_url=None,
        is_active=True,
    )
    now = datetime.now(UTC)
    space = SimpleNamespace(id=uuid.uuid4(), key="ENG", name="Engineering")
    page = SimpleNamespace(
        id=uuid.uuid4(),
        space_id=space.id,
        parent_id=None,
        title="Design Doc",
        slug="design-doc",
        content=(
            '<p>cc <span data-type="userMention" data-username="alice">@alice</span> '
            '<span data-type="userMention" data-username="bob">@bob</span> '
            '<span data-type="userMention" data-username="charlie">@charlie</span></p>'
        ),
        content_format="html",
        created_at=now,
        updated_at=now,
        created_by_id=actor.id,
        created_by_label=None,
        updated_by_label=None,
        created_by=actor,
        updated_by=actor,
        properties={"status": "verified", "owner_id": str(owner_id)},
    )

    # to_read with owner_map populates props.owner
    read_with_owner = service.to_read(page, owner_map={owner_id: owner_user})
    assert read_with_owner.properties.owner is not None
    assert read_with_owner.properties.owner.username == "bob"

    # to_read_for_user without owner_map looks up owner via session.get
    session.get = AsyncMock(side_effect=[owner_user, space])
    session.scalar = AsyncMock(return_value=None)
    read_user = await service.to_read_for_user(page, actor)
    assert read_user.properties.owner is not None
    assert read_user.properties.owner.id == owner_id

    # _load_owner_map collects owner_id and loads User records
    session.scalars = AsyncMock(return_value=[owner_user])
    owner_map = await service._load_owner_map([page])
    assert owner_map == {owner_id: owner_user}

    # _notify_page_mentions returns early when no newly mentioned users exist
    session.scalars.reset_mock()
    await service._notify_page_mentions(space, page, actor, page.content, "html")
    session.scalars.assert_not_awaited()

    # _notify_page_mentions skips actor, skips users who cannot view, notifies visible recipient
    session.scalars = AsyncMock(return_value=[actor, owner_user, hidden_user])
    service.spaces.permissions.can_view_page = AsyncMock(side_effect=[True, False])
    await service._notify_page_mentions(space, page, actor, "<p>none</p>", "html")
    session.add.assert_called_once()
    added_notification = session.add.call_args.args[0]
    assert isinstance(added_notification, Notification)
    assert added_notification.user_id == owner_user.id
    assert added_notification.kind == "page_mention"

    # update() with properties dumps properties onto page.properties
    service.spaces.permissions.can_view_page = AsyncMock(return_value=True)
    with patch(
        "app.modules.pages.service.PresenceService.broadcast_page_saved",
        new=AsyncMock(),
    ):
        updated = await service.update(
            space,
            page,
            PageUpdate(
                properties=PageProperties(
                    status="in_progress",
                    owner_id=owner_id,
                    custom=[PageCustomProperty(key="Team", value="Core")],
                )
            ),
            actor,
        )
    assert updated.properties["status"] == "in_progress"

    # update_properties() validates owner existence/activity and updates metadata
    session.get = AsyncMock(return_value=None)
    with pytest.raises(BadRequestError, match="Selected owner"):
        await service.update_properties(
            space, page, PageProperties(status="verified", owner_id=uuid.uuid4()), actor
        )

    session.get = AsyncMock(return_value=SimpleNamespace(id=owner_id, is_active=False))
    with pytest.raises(BadRequestError, match="Selected owner"):
        await service.update_properties(
            space, page, PageProperties(status="verified", owner_id=owner_id), actor
        )

    session.get = AsyncMock(return_value=owner_user)
    props_updated = await service.update_properties(
        space, page, PageProperties(status="verified", owner_id=owner_id), actor
    )
    assert props_updated.properties == {"status": "verified", "owner_id": str(owner_id)}
    assert props_updated.updated_by_id == actor.id


# ---------------------------------------------------------------------------
# 5. app/api/v1/pages.py
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_pages_api_slides_pdf_and_update_properties() -> None:
    user = SimpleNamespace(id=uuid.uuid4(), username="alice")
    space = SimpleNamespace(id=uuid.uuid4(), key="ENG")
    page = SimpleNamespace(id=uuid.uuid4(), slug="deck", title="Quarterly Deck")
    read_dto = SimpleNamespace(id=page.id, title=page.title)

    page_service = Mock()
    page_service.get_by_slug = AsyncMock(return_value=page)
    page_service.require_page_view = AsyncMock()
    page_service.update_properties = AsyncMock(return_value=page)
    page_service.to_read_for_user = AsyncMock(return_value=read_dto)

    space_service = Mock()
    space_service.get_by_key = AsyncMock(return_value=space)
    space_service.require_view = AsyncMock()
    space_service.permissions = Mock(require=AsyncMock())

    export_service = Mock()
    export_service.export_slides_pdf = AsyncMock(
        return_value=ExportResult(
            content=b"%PDF-slides",
            media_type="application/pdf",
            filename="quarterly-deck-slides.pdf",
        )
    )

    response = await pages_api.export_slides_pdf(
        "ENG",
        "deck",
        pages_api.SlidePdfExportBody(html="<div>Slide</div>", title=None),
        user,
        page_service,
        space_service,
        export_service,
    )
    assert response.body == b"%PDF-slides"
    assert response.media_type == "application/pdf"
    assert response.headers["Cache-Control"] == "no-store"
    assert 'filename="quarterly-deck-slides.pdf"' in response.headers["Content-Disposition"]
    space_service.permissions.require.assert_awaited_once_with(space, user, Permission.export)
    export_service.export_slides_pdf.assert_awaited_once_with(
        html="<div>Slide</div>", title="Quarterly Deck"
    )

    updated = await pages_api.update_page_properties(
        "ENG",
        "deck",
        PageProperties(status="verified"),
        user,
        page_service,
        space_service,
    )
    assert updated is read_dto
    page_service.update_properties.assert_awaited_once()
    page_service.to_read_for_user.assert_awaited_once_with(page, user)


# ---------------------------------------------------------------------------
# 6. app/modules/document_import/docx_formatting.py
# ---------------------------------------------------------------------------


def test_docx_formatting_malformed_styles_and_style_inheritance(tmp_path: Path) -> None:
    bad_styles_docx = _write_docx_zip(
        tmp_path / "bad_styles.docx",
        "<w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body>",
        styles_xml=b"<broken",
    )
    assert "<p>Hello</p>" in docx_formatting._enrich_docx_table_formatting(
        "<p>Hello</p>", bad_styles_docx
    )

    styles_xml = (
        f'<?xml version="1.0" encoding="UTF-8"?>'
        f'<w:styles xmlns:w="{_W}">'
        '<w:style w:type="table"><w:tblPr/></w:style>'
        '<w:style w:type="table" w:styleId="BaseTbl" w:default="1">'
        '<w:tblPr><w:tblBorders><w:top w:val="single" w:color="112233"/></w:tblBorders></w:tblPr>'
        "</w:style>"
        '<w:style w:type="table" w:styleId="ChildTbl">'
        '<w:basedOn w:val="BaseTbl"/>'
        '<w:tblPr><w:tblBorders><w:bottom w:val="single" w:color="445566"/></w:tblBorders></w:tblPr>'
        "</w:style>"
        '<w:style w:type="table" w:styleId="EmptyBaseTbl"><w:basedOn/></w:style>'
        '<w:style w:type="table" w:styleId="CycA"><w:basedOn w:val="CycB"/></w:style>'
        '<w:style w:type="table" w:styleId="CycB"><w:basedOn w:val="CycA"/></w:style>'
        '<w:style w:type="paragraph"><w:pPr/></w:style>'
        '<w:style w:type="paragraph" w:styleId="BaseP">'
        '<w:pPr><w:jc w:val="center"/></w:pPr>'
        "</w:style>"
        '<w:style w:type="paragraph" w:styleId="ChildP">'
        '<w:basedOn w:val="BaseP"/>'
        "</w:style>"
        '<w:style w:type="paragraph" w:styleId="EmptyBaseP"><w:basedOn/></w:style>'
        '<w:style w:type="paragraph" w:styleId="PCycA"><w:basedOn w:val="PCycB"/></w:style>'
        '<w:style w:type="paragraph" w:styleId="PCycB"><w:basedOn w:val="PCycA"/></w:style>'
        "</w:styles>"
    )
    styles_root = etree.fromstring(styles_xml.encode("utf-8"))

    table_styles, default_tbl = docx_formatting._parse_docx_table_styles(styles_root)
    assert default_tbl == "BaseTbl"
    assert table_styles["ChildTbl"]["top"] == "1px solid #112233"
    assert table_styles["ChildTbl"]["bottom"] == "1px solid #445566"
    assert table_styles["CycA"] == {}

    para_styles = docx_formatting._parse_docx_paragraph_styles(styles_root)
    assert para_styles["ChildP"] == {"jc": "center"}
    assert para_styles["PCycA"] == {}


def test_docx_formatting_borders_and_neighbor_reconciliation(tmp_path: Path) -> None:
    assert docx_formatting._parse_ooxml_border(_w_el('<w:top w:color="auto"/>')) is None
    bad_sz = docx_formatting._parse_ooxml_border(_w_el('<w:top w:val="single" w:sz="bad"/>'))
    assert bad_sz is not None and bad_sz.startswith("1px solid")
    sz_18 = docx_formatting._parse_ooxml_border(
        _w_el('<w:top w:val="single" w:sz="18" w:color="112233"/>')
    )
    assert sz_18 == "3px solid #112233"
    sz_24 = docx_formatting._parse_ooxml_border(
        _w_el('<w:top w:val="single" w:sz="24" w:color="112233"/>')
    )
    assert sz_24 == "4px solid #112233"

    doc_xml = (
        "<w:body><w:tbl>"
        "<w:tblGrid><w:gridCol w:w='1000'/><w:gridCol w:w='1000'/></w:tblGrid>"
        "<w:tr>"
        "<w:tc><w:tcPr><w:tcBorders>"
        "<w:right w:val='nil'/><w:bottom w:val='nil'/>"
        "<w:tl2br w:val='nil'/><w:tr2bl w:val='nil'/>"
        "</w:tcBorders></w:tcPr><w:p><w:r><w:t>00</w:t></w:r></w:p></w:tc>"
        "<w:tc><w:tcPr><w:tcBorders>"
        "<w:left w:val='single' w:color='FF0000'/>"
        "<w:bottom w:val='single' w:color='0000FF'/>"
        "</w:tcBorders></w:tcPr><w:p><w:r><w:t>01</w:t></w:r></w:p></w:tc>"
        "</w:tr>"
        "<w:tr>"
        "<w:tc><w:tcPr><w:tcBorders>"
        "<w:top w:val='single' w:color='00FF00'/>"
        "</w:tcBorders></w:tcPr><w:p><w:r><w:t>10</w:t></w:r></w:p></w:tc>"
        "<w:tc><w:tcPr><w:tcBorders>"
        "<w:top w:val='nil'/>"
        "</w:tcBorders></w:tcPr><w:p><w:r><w:t>11</w:t></w:r></w:p></w:tc>"
        "</w:tr>"
        "</w:tbl></w:body>"
    )
    docx_path = _write_docx_zip(tmp_path / "grid.docx", doc_xml)
    html = (
        "<table><tbody>"
        "<tr><td><p>00</p></td><td><p>01</p></td></tr>"
        "<tr><td><p>10</p></td><td><p>11</p></td></tr>"
        "</tbody></table>"
    )
    enriched = docx_formatting._enrich_docx_table_formatting(html, docx_path)
    soup = BeautifulSoup(enriched, "html.parser")
    cells = soup.find_all("td")
    assert "border-right: 1px solid #ff0000" in cells[0]["style"]
    assert "border-bottom: 1px solid #00ff00" in cells[0]["style"]
    assert "border-top: 1px solid #0000ff" in cells[3]["style"]
    assert "data-diagonal-down" not in cells[0].attrs
    assert "data-diagonal-up" not in cells[0].attrs


def test_docx_formatting_layout_demotion_page_breaks_heights_and_cells(tmp_path: Path) -> None:
    # _demote_layout_header_row without existing <tbody>
    soup = BeautifulSoup("<table><thead><tr><th>Header</th></tr></thead></table>", "html.parser")
    docx_formatting._demote_layout_header_row(soup, soup.table, soup.table.tr)
    assert soup.table.find("thead") is None
    assert soup.table.find("tbody").find("td").get_text() == "Header"

    # _docx_row_starts_with_page_break edge cases
    assert docx_formatting._docx_row_starts_with_page_break(_w_el("<w:tr/>")) is False
    assert docx_formatting._docx_row_starts_with_page_break(_w_el("<w:tr><w:tc/></w:tr>")) is False
    assert (
        docx_formatting._docx_row_starts_with_page_break(
            _w_el("<w:tr><w:tc><w:p><w:pPr><w:pageBreakBefore/></w:pPr></w:p></w:tc></w:tr>")
        )
        is True
    )

    # _split_html_table_at_row out-of-range split_index
    split_soup = BeautifulSoup("<table><tr><td>A</td></tr></table>", "html.parser")
    docx_formatting._split_html_table_at_row(split_soup, split_soup.table, 0)
    assert len(split_soup.find_all("table")) == 1

    # _docx_row_height_px bad and small values
    assert (
        docx_formatting._docx_row_height_px(
            _w_el('<w:tr><w:trPr><w:trHeight w:val="bad"/></w:trPr></w:tr>')
        )
        is None
    )
    assert (
        docx_formatting._docx_row_height_px(
            _w_el('<w:tr><w:trPr><w:trHeight w:val="600"/></w:trPr></w:tr>')
        )
        is None
    )

    # _insert_cover_cell_spacers early return on empty list
    cell_tag = BeautifulSoup("<td>x</td>", "html.parser").td
    docx_formatting._insert_cover_cell_spacers(soup, cell_tag, _w_el("<w:tc/>"), [], [])

    # _enrich_single_docx_table empty HTML table returns None
    empty_html_tbl = BeautifulSoup("<table></table>", "html.parser").table
    assert (
        docx_formatting._enrich_single_docx_table(
            soup, empty_html_tbl, _w_el("<w:tbl><w:tr/></w:tbl>"), {}, None
        )
        is None
    )

    # Bare <td> without <p> gets display font-size from docx paragraph
    bare_td_docx = _write_docx_zip(
        tmp_path / "bare_td.docx",
        "<w:body><w:tbl><w:tblGrid><w:gridCol w:w='1000'/></w:tblGrid><w:tr><w:tc>"
        "<w:p><w:r><w:rPr><w:sz w:val='36'/></w:rPr><w:t>Big</w:t></w:r></w:p>"
        "</w:tc></w:tr></w:tbl></w:body>",
    )
    bare_out = docx_formatting._enrich_docx_table_formatting(
        "<table><tr><td>Big</td></tr></table>", bare_td_docx
    )
    assert "font-size: 24px" in BeautifulSoup(bare_out, "html.parser").td["style"]


def test_docx_formatting_body_matching_cell_style_and_runs() -> None:
    # No <w:body> returns early
    body_soup = BeautifulSoup("<p>Hello</p>", "html.parser")
    docx_formatting._enrich_docx_body_formatting(body_soup, _w_el("<w:document/>"), {})

    # Mixed body: table <p>, <li><p>, empty <p>, unmatched <p>
    mixed_soup = BeautifulSoup(
        "<table><tr><td><p>InTable</p></td></tr></table>"
        "<p></p>"
        "<ul><li><p>List Para</p></li></ul>"
        "<p>Unmatched Block</p>",
        "html.parser",
    )
    doc = _w_el(
        "<w:document><w:body>"
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>List Para</w:t></w:r></w:p>'
        "</w:body></w:document>"
    )
    docx_formatting._enrich_docx_body_formatting(mixed_soup, doc, {})
    assert "text-align: center" in mixed_soup.find("li").find("p")["style"]
    assert mixed_soup.find("table").find("p").get("style") is None

    # _apply_docx_cell_style with apply_borders=True (uniform vs mixed + diagonals)
    uniform_td = BeautifulSoup("<td>A</td>", "html.parser").td
    uniform_props = _w_el(
        "<w:tcPr><w:tcBorders>"
        '<w:top w:val="single" w:color="112233"/>'
        '<w:right w:val="single" w:color="112233"/>'
        '<w:bottom w:val="single" w:color="112233"/>'
        '<w:left w:val="single" w:color="112233"/>'
        "</w:tcBorders></w:tcPr>"
    )
    docx_formatting._apply_docx_cell_style(uniform_td, uniform_props)
    assert "border: 1px solid #112233" in uniform_td["style"]

    mixed_td = BeautifulSoup("<td>B</td>", "html.parser").td
    mixed_props = _w_el(
        "<w:tcPr><w:tcBorders>"
        '<w:top w:val="single" w:color="112233"/>'
        '<w:left w:val="dashed" w:color="445566"/>'
        '<w:tl2br w:val="single" w:color="000000"/>'
        '<w:tr2bl w:val="dotted" w:color="999999"/>'
        "</w:tcBorders></w:tcPr>"
    )
    docx_formatting._apply_docx_cell_style(mixed_td, mixed_props)
    assert "border-top: 1px solid #112233" in mixed_td["style"]
    assert "border-left: 1px dashed #445566" in mixed_td["style"]
    assert mixed_td["data-diagonal-down"] == "1px solid #000000"
    assert mixed_td["data-diagonal-up"] == "1px dotted #999999"

    # _docx_paragraph_font_size bad / small sizes
    assert (
        docx_formatting._docx_paragraph_font_size(
            _w_el('<w:p><w:r><w:rPr><w:sz w:val="bad"/></w:rPr><w:t>x</w:t></w:r></w:p>')
        )
        is None
    )
    assert (
        docx_formatting._docx_paragraph_font_size(
            _w_el('<w:p><w:r><w:rPr><w:sz w:val="24"/></w:rPr><w:t>x</w:t></w:r></w:p>')
        )
        is None
    )

    # _docx_run_has_flag explicit off vs on, and _rebuild_paragraph_from_docx_runs
    assert (
        docx_formatting._docx_run_has_flag(_w_el('<w:r><w:rPr><w:b w:val="0"/></w:rPr></w:r>'), "b")
        is False
    )
    rebuilt_p = BeautifulSoup("<p>old</p>", "html.parser").p
    docx_p = _w_el(
        "<w:p><w:r><w:rPr>"
        '<w:highlight w:val="yellow"/><w:b/><w:i/><w:u/><w:strike/>'
        "</w:rPr><w:t>hi</w:t></w:r></w:p>"
    )
    docx_formatting._rebuild_paragraph_from_docx_runs(rebuilt_p, docx_p)
    span = rebuilt_p.find("span")
    assert span is not None and "background-color: #fef08a" in span["style"]
    assert span.find("strong") and span.find("em") and span.find("u") and span.find("s")

    # _wrap_docx_paragraph_inline_style with font_size and with empty style args
    sized_p = BeautifulSoup("<p>Title</p>", "html.parser").p
    docx_formatting._wrap_docx_paragraph_inline_style(sized_p, font_size="24px")
    assert "font-size: 24px" in sized_p.find("span")["style"]

    noop_p = BeautifulSoup("<p>Unchanged</p>", "html.parser").p
    docx_formatting._wrap_docx_paragraph_inline_style(noop_p)
    assert str(noop_p) == "<p>Unchanged</p>"


# ---------------------------------------------------------------------------
# 7. app/modules/document_import/review.py
# ---------------------------------------------------------------------------


def test_review_markdown_to_editor_html_converts_callouts_and_keeps_plain_quotes() -> None:
    # Leading `<strong>` causes draft_to_html to keep the blockquote so review.py's
    # blockquote->callout pass runs and strips the [!WARNING] marker itself.
    markdown = "> **[!WARNING]** Watch out\n>\n> Second line\n\n> Plain quote"
    rendered = review.markdown_to_editor_html(markdown)
    soup = BeautifulSoup(rendered, "html.parser")

    callout = soup.find("div", attrs={"data-type": "callout"})
    assert callout is not None
    assert callout["data-callout-type"] == "warning"
    assert "callout-warning" in callout["class"]
    assert "Watch out" in callout.get_text()
    assert "Second line" in callout.get_text()

    plain_quotes = soup.find_all("blockquote")
    assert len(plain_quotes) == 1
    assert "Plain quote" in plain_quotes[0].get_text()
