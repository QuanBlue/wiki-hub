"""Edge branches of `document_import.convert` that the main conversion tests
do not reach: malformed DOCX/HTML input, and defensive guards that keep an
optional fidelity pass from turning into a different import failure."""

from __future__ import annotations

import zipfile
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from bs4 import BeautifulSoup, NavigableString
from lxml import etree

from app.modules.document_import import convert, docx_formatting

_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def _xml(fragment: str):
    return etree.fromstring(f'<root xmlns:w="{_W}">{fragment}</root>')[0]


def _enrich(tmp_path: Path, document_xml: str, html: str) -> str:
    source = tmp_path / "styled.docx"
    with zipfile.ZipFile(source, "w") as archive:
        archive.writestr(
            "word/document.xml",
            f'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="{_W}">'
            f"<w:body>{document_xml}</w:body></w:document>",
        )
    return convert._enrich_docx_table_formatting(html, source)


class TestExtractDocumentDispatch:
    async def test_pdf_goes_to_the_pdf_extractor(self, monkeypatch, tmp_path):
        sentinel = object()
        extract_pdf = AsyncMock(return_value=sentinel)
        monkeypatch.setattr(convert, "extract_pdf", extract_pdf)
        source = tmp_path / "a.pdf"

        result = await convert.extract_document(source, filename="a.pdf", workdir=tmp_path)

        assert result is sentinel
        extract_pdf.assert_awaited_once_with(source)


class TestMediaTokens:
    def test_non_tag_nodes_from_the_soup_are_ignored(self, monkeypatch):
        real_find_all = BeautifulSoup.find_all

        def find_all(self, *args, **kwargs):
            return [NavigableString("stray"), *real_find_all(self, *args, **kwargs)]

        monkeypatch.setattr(BeautifulSoup, "find_all", find_all)
        token = convert.new_media_token()
        html = f'<p><img src="{token}"></p>'

        assert 'src="/a.png"' in convert.replace_media_tokens(html, {token: "/a.png"})


class TestDocxTableEdges:
    def test_single_paragraph_cell_carries_alignment_and_color_to_the_cell(self, tmp_path):
        document = (
            "<w:tbl><w:tblGrid><w:gridCol w:w='100'/></w:tblGrid><w:tr><w:tc>"
            "<w:p><w:pPr><w:jc w:val='right'/></w:pPr>"
            "<w:r><w:rPr><w:color w:val='FF0000'/></w:rPr><w:t>x</w:t></w:r></w:p>"
            "</w:tc></w:tr></w:tbl>"
        )

        result = _enrich(tmp_path, document, "<table><tr><td><p>x</p></td></tr></table>")

        cell = BeautifulSoup(result, "html.parser").td
        assert "text-align: right" in cell["style"]
        assert "color: #ff0000" in cell["style"]

    def test_non_numeric_grid_values_fall_back_to_safe_defaults(self):
        table = _xml(
            "<w:tbl><w:tblGrid><w:gridCol w:w='wide'/><w:gridCol w:w='40'/></w:tblGrid></w:tbl>"
        )
        assert convert._docx_table_column_widths(table) == [0, 40]

        cell = _xml("<w:tc><w:tcPr><w:gridSpan w:val='many'/></w:tcPr></w:tc>")
        assert convert._docx_cell_grid_span(cell) == 1

    def test_paragraph_color_needs_exactly_one_hex_color(self):
        mixed = _xml(
            "<w:p><w:r><w:rPr><w:color w:val='FF0000'/></w:rPr></w:r>"
            "<w:r><w:rPr><w:color w:val='00FF00'/></w:rPr></w:r></w:p>"
        )
        assert convert._docx_paragraph_color(mixed) is None

    def test_run_font_without_a_latin_face_is_unknown(self):
        run = _xml("<w:r><w:rPr><w:rFonts w:eastAsia='MS Mincho'/></w:rPr></w:r>")
        assert convert._docx_run_font(run) is None

    def test_rebuilding_a_paragraph_skips_runs_with_no_text(self):
        html_paragraph = BeautifulSoup("<p>old</p>", "html.parser").p
        docx_paragraph = _xml(
            "<w:p><w:r><w:rPr><w:b/></w:rPr></w:r><w:r><w:t>kept</w:t></w:r></w:p>"
        )

        convert._rebuild_paragraph_from_docx_runs(html_paragraph, docx_paragraph)

        assert [span.get_text() for span in html_paragraph.find_all("span")] == ["kept"]

    def test_an_empty_paragraph_is_not_wrapped_in_a_color_span(self):
        paragraph = BeautifulSoup("<p></p>", "html.parser").p
        convert._wrap_docx_paragraph_color(paragraph, "#ff0000")
        assert str(paragraph) == "<p></p>"


class TestMsoLists:
    def test_paragraph_without_a_marker_yields_an_empty_marker(self):
        paragraph = BeautifulSoup("<p>plain</p>", "html.parser").p
        assert convert._extract_mso_list_marker(paragraph) == ""

    def test_the_emptied_wrapper_around_a_marker_is_removed_too(self):
        paragraph = BeautifulSoup(
            '<p><span class="wrap"><span style="mso-list:Ignore">1.</span></span>item</p>',
            "html.parser",
        ).p

        assert convert._extract_mso_list_marker(paragraph) == "1."
        assert paragraph.find("span") is None
        assert paragraph.get_text() == "item"

    def test_consecutive_list_paragraphs_become_one_nested_list(self):
        soup = BeautifulSoup(
            '<p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">•</span>a</p>\n'
            '<p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.</span>b</p>',
            "html.parser",
        )

        convert._reconstruct_mso_lists(soup)

        # Same level, different list kind: the first list closes and a second
        # one opens beside it instead of nesting the ordered list inside.
        assert [tag.name for tag in soup.find_all(["ul", "ol"])] == ["ul", "ol"]

    def test_html_source_preparation_falls_back_to_the_original_when_unreadable(self, tmp_path):
        missing = tmp_path / "missing.html"
        assert convert._prepare_html_source_for_pandoc(missing, tmp_path) == missing

    def test_table_style_preservation_tolerates_an_unreadable_source(self, tmp_path):
        assert (
            convert._preserve_html_table_formatting(tmp_path / "missing.html", "<p>kept</p>")
            == "<p>kept</p>"
        )


class TestExtractDocumentPandocPath:
    async def test_other_formats_go_to_pandoc(self, monkeypatch, tmp_path):
        sentinel = object()
        extract = AsyncMock(return_value=sentinel)
        monkeypatch.setattr(convert, "extract_with_pandoc", extract)
        source = tmp_path / "a.docx"

        result = await convert.extract_document(source, filename="a.docx", workdir=tmp_path)

        assert result is sentinel
        extract.assert_awaited_once_with(source, doc_format="docx", workdir=tmp_path)


class TestHtmlTableGrid:
    def _tables(self, source: str, target: str):
        return (
            BeautifulSoup(source, "html.parser").table,
            BeautifulSoup(target, "html.parser").table,
        )

    def test_single_column_tables_are_left_alone(self):
        source, target = self._tables(
            "<table><tr><td colspan='4'>a</td></tr></table>",
            "<table><tr><td colspan='4'>a</td></tr></table>",
        )
        convert._repair_html_table_grid(source, target)
        assert target.td["colspan"] == "4"

    def test_an_oversized_span_is_trimmed_to_the_widest_real_row(self):
        source, target = self._tables(
            "<table><tr><td colspan='3'>h</td></tr><tr><td>a</td><td>b</td></tr></table>",
            "<table><tr><td colspan='3'>h</td></tr><tr><td>x</td><td colspan='3'>y</td></tr>"
            "<tr><td>p</td><td>q</td><td>overflow</td></tr></table>",
        )

        convert._repair_html_table_grid(source, target)

        rows = target.find_all("tr")
        assert rows[0].td["colspan"] == "2"
        # A span squeezed down to one column loses the attribute entirely.
        assert "colspan" not in rows[1].find_all("td")[1].attrs
        # A cell beyond the canonical width is dropped.
        assert [cell.get_text() for cell in rows[2].find_all("td")] == ["p", "q"]

    def test_a_non_numeric_span_counts_as_one(self):
        cell = BeautifulSoup("<td colspan='wide'>x</td>", "html.parser").td
        assert convert._table_cell_span(cell, "colspan") == 1


class TestSafeHtmlStyles:
    def test_unusable_rules_are_skipped_and_inline_styles_win(self):
        soup = BeautifulSoup(
            "<style>"
            "@import url('https://example.com/x.css');"
            "@font-face { font-family: Custom }"
            "p:nope( { color: blue }"
            "div, { color: green }"
            "span { position: fixed }"
            "p { color: red }"
            "</style>"
            '<p style="font-weight: bold">text</p>',
            "html.parser",
        )

        convert._apply_safe_html_styles(soup)

        style = soup.p["style"]
        assert "color: red" in style
        assert "font-weight: bold" in style

    def test_text_marks_are_added_once_and_only_when_missing(self):
        cell = BeautifulSoup(
            "<td style='font-style: italic; text-decoration: underline'>x</td>", "html.parser"
        ).td
        convert._apply_html_text_marks(cell)
        assert cell.find("em") is not None and cell.find("u") is not None

        bold = BeautifulSoup(
            "<td style='font-weight: bold'><strong>x</strong></td>", "html.parser"
        ).td
        convert._apply_html_text_marks(bold)
        assert len(bold.find_all("strong")) == 1


class TestPandocMedia:
    def test_blank_and_data_sources_are_dropped_and_reported(self, tmp_path):
        document = convert._collect_pandoc_media(
            '<p><img src="  "><img src="data:image/png;base64,AAAA"><img src="https://x/y.png"></p>',
            workdir=tmp_path,
            doc_format="html",
        )

        assert "not uploaded" in document.warnings[0]
        assert document.media == []
        assert document.html.count("<img") == 1  # the remote one is kept, never fetched

    def test_non_tag_nodes_are_ignored(self, monkeypatch, tmp_path):
        real_find_all = BeautifulSoup.find_all
        monkeypatch.setattr(
            BeautifulSoup,
            "find_all",
            lambda self, *a, **k: [NavigableString("stray"), *real_find_all(self, *a, **k)],
        )
        document = convert._collect_pandoc_media("<p>text</p>", workdir=tmp_path, doc_format="docx")
        assert document.media == []

    def test_a_path_the_filesystem_rejects_is_not_a_media_file(self, tmp_path):
        assert (
            convert._resolve_media_path("a%00b", workdir=tmp_path, media_root=tmp_path / "media")
            is None
        )

    def test_a_symlink_is_rejected_before_resolve_follows_it(self, tmp_path, monkeypatch):
        # resolve() would launder the link into a path under the media root,
        # so the containment check must not be the first line of defence.
        media_root = tmp_path / "media"
        media_root.mkdir()
        outside = tmp_path / "outside.png"
        outside.write_bytes(b"\x89PNG" + b"y" * 600)

        candidate = media_root / "link.png"
        created: dict[str, object] = {}

        class SymlinkPath(type(candidate)):
            """A concrete path that claims to be a symlink, whatever the OS."""

            def is_symlink(self):
                return created.get(str(self), False)

        monkeypatch.setattr(convert.Path, "is_symlink", lambda self: str(self) == str(candidate))

        assert (
            convert._resolve_media_path("media/link.png", workdir=tmp_path, media_root=media_root)
            is None
        )

    def test_an_unresolvable_path_is_not_a_media_file(self, tmp_path, monkeypatch):
        media_root = tmp_path / "media"
        media_root.mkdir()

        def explode(self):
            raise OSError("path too long for this filesystem")

        monkeypatch.setattr(convert.Path, "resolve", explode)

        assert (
            convert._resolve_media_path("media/x.png", workdir=tmp_path, media_root=media_root)
            is None
        )

    def test_unknown_image_extensions_are_generic_binary(self):
        assert convert._guess_image_type("scan.unknownext") == "application/octet-stream"
        assert convert._guess_image_type("scan.png") == "image/png"

_LINE = 'w:val="single" w:sz="4"'


class TestDocxTableShapes:
    def test_a_cell_beside_disagreeing_neighbours_keeps_its_own_missing_border(self, tmp_path):
        """One neighbour's line can stand in for a missing one; two different
        lines on the same edge cannot both."""

        def cell(text: str, borders: str, extra: str = "") -> str:
            return (
                f"<w:tc><w:tcPr>{extra}<w:tcBorders>{borders}</w:tcBorders></w:tcPr>"
                f"<w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:tc>"
            )

        document = (
            "<w:tbl><w:tr>"
            + cell("A", f'<w:right {_LINE} w:color="AA0000"/>')
            + cell("B", '<w:left w:val="nil"/>', '<w:vMerge w:val="restart"/>')
            + "</w:tr><w:tr>"
            + cell("C", f'<w:right {_LINE} w:color="00AA00"/><w:bottom {_LINE} w:color="0000AA"/>')
            + cell("", f'<w:bottom {_LINE} w:color="AA00AA"/>', "<w:vMerge/>")
            + "</w:tr><w:tr>"
            + cell("D", '<w:top w:val="nil"/><w:bottom w:val="nil"/>', '<w:gridSpan w:val="2"/>')
            + "</w:tr><w:tr>"
            + cell("E", f'<w:top {_LINE} w:color="111111"/>')
            + cell("F", f'<w:top {_LINE} w:color="222222"/>')
            + "</w:tr></w:tbl>"
        )
        html = (
            '<table><tr><td>A</td><td rowspan="2">B</td></tr><tr><td>C</td></tr>'
            '<tr><td colspan="2">D</td></tr><tr><td>E</td><td>F</td></tr></table>'
        )

        soup = BeautifulSoup(_enrich(tmp_path, document, html), "html.parser")
        styles = {td.get_text(): td["style"] for td in soup.find_all("td")}

        assert "border-left: 0px solid transparent" in styles["B"]
        assert "border-bottom: 1px solid #aa00aa" in styles["B"]
        assert "border: 0px solid transparent" in styles["D"]
        # No column widths in the source: none are made up.
        assert "width" not in styles["A"] and "style" not in soup.table.attrs

    def test_a_merge_that_continues_nothing_is_dropped_like_pandoc_drops_it(self, tmp_path):
        document = (
            "<w:tbl><w:tr><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>"
            '<w:tc><w:tcPr><w:shd w:fill="DEEAF6"/></w:tcPr><w:p><w:r><w:t>x</w:t></w:r></w:p>'
            "</w:tc></w:tr></w:tbl>"
        )
        result = _enrich(tmp_path, document, "<table><tr><td>x</td></tr></table>")
        assert "background-color: #deeaf6" in BeautifulSoup(result, "html.parser").td["style"]

    def test_a_row_marked_as_a_header_stays_one_even_without_borders(self, tmp_path):
        document = (
            "<w:tbl><w:tr><w:trPr><w:tblHeader/></w:trPr>"
            "<w:tc><w:p><w:r><w:t>Name</w:t></w:r></w:p></w:tc></w:tr></w:tbl>"
        )
        html = "<table><thead><tr><th>Name</th></tr></thead></table>"
        soup = BeautifulSoup(_enrich(tmp_path, document, html), "html.parser")
        assert soup.thead.th.get_text() == "Name"

    def test_a_cell_of_several_paragraphs_aligns_each_one_not_the_cell(self, tmp_path):
        document = (
            "<w:tbl><w:tr><w:tc>"
            '<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t>one</w:t></w:r></w:p>'
            "<w:p><w:r><w:t>two</w:t></w:r></w:p>"
            "</w:tc></w:tr></w:tbl>"
        )
        html = "<table><tr><td><p>one</p><p>two</p></td></tr></table>"
        soup = BeautifulSoup(_enrich(tmp_path, document, html), "html.parser")
        one, two = soup.find_all("p")
        assert "text-align: right" in one["style"]
        assert "text-align" not in soup.td["style"] and "style" not in two.attrs

    def test_a_page_break_is_found_among_other_line_breaks(self):
        row = _xml(
            '<w:tr><w:tc><w:p><w:r><w:br/></w:r><w:r><w:br w:type="page"/></w:r></w:p></w:tc></w:tr>'
        )
        assert docx_formatting._docx_row_starts_with_page_break(row) is True

    @pytest.mark.parametrize(
        ("second_row", "expected"),
        [
            ("<tr></tr>", "<tr></tr>"),
            ("<tr><td>No.</td></tr>", "<tr><td>No.</td></tr>"),
            ("<tr><td>No.<br/>1</td></tr>", "<tr><td>No.<br/>1</td></tr>"),
            ("<tr><td> <br/>No.</td></tr>", "<tr><td> No.</td></tr>"),
        ],
    )
    def test_splitting_a_table_removes_only_the_page_breaks_own_line(self, second_row, expected):
        soup = BeautifulSoup(
            f'<table><tr><td colspan="2">a</td><td>b</td></tr>{second_row}</table>', "html.parser"
        )
        docx_formatting._split_html_table_at_row(soup, soup.table, 1)
        # A cover row with several cells keeps its spans.
        assert str(soup) == (
            '<table><tr><td colspan="2">a</td><td>b</td></tr></table>'
            f"<table><tbody>{expected}</tbody></table>"
        )

    def test_only_a_real_gap_between_cover_lines_becomes_a_spacer(self):
        text = "<w:p><w:r><w:t>{}</w:t></w:r></w:p>"
        # A paragraph holding only a link has no run of its own; it is not a blank line.
        link = "<w:p><w:hyperlink><w:r><w:t>link</w:t></w:r></w:hyperlink></w:p>"
        cell = _xml(
            "<w:tc>" + text.format("a") + "<w:p/>" + link + text.format("b")
            + "<w:p/><w:p/>" + text.format("c") + "</w:tc>"
        )
        paragraphs = [p for p in cell if p.find(f"{{{_W}}}r") is not None]
        soup = BeautifulSoup("<td><p>a</p><p>b</p><p>c</p></td>", "html.parser")

        docx_formatting._insert_cover_cell_spacers(
            soup, soup.td, cell, soup.find_all("p"), paragraphs
        )

        assert str(soup) == "<td><p>a</p><p>b</p><p><br/></p><p>c</p></td>"

    def test_a_cell_style_without_borders_draws_none(self):
        cell = BeautifulSoup("<td>x</td>", "html.parser").td
        docx_formatting._apply_docx_cell_style(
            cell, _xml('<w:tcPr><w:vAlign w:val="center"/></w:tcPr>')
        )
        assert cell["style"].rstrip(";") == "vertical-align: middle"


class TestDocxParagraphStyles:
    def test_an_alignment_the_editor_has_no_word_for_is_left_out(self):
        styles = _xml(
            "<w:styles>"
            '<w:style w:type="paragraph" w:styleId="Spread">'
            '<w:pPr><w:jc w:val="distribute"/></w:pPr></w:style>'
            '<w:style w:type="paragraph" w:styleId="Middle">'
            '<w:pPr><w:jc w:val="center"/></w:pPr></w:style></w:styles>'
        )
        parsed = docx_formatting._parse_docx_paragraph_styles(styles)
        assert parsed == {"Spread": {}, "Middle": {"jc": "center"}}

        def aligned(style: str) -> str | None:
            paragraph = _xml(f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr></w:p>')
            return docx_formatting._docx_paragraph_alignment(paragraph, parsed)

        assert aligned("Middle") == "center"
        assert aligned("Deleted style") is None

    def test_a_zero_font_size_is_not_a_size(self):
        paragraph = _xml(
            '<w:p><w:r><w:rPr><w:sz w:val="0"/></w:rPr><w:t>a</w:t></w:r>'
            '<w:r><w:rPr><w:sz w:val="36"/></w:rPr><w:t>b</w:t></w:r></w:p>'
        )
        assert docx_formatting._docx_paragraph_font_size(paragraph) == "24px"

    def test_body_formatting_finds_its_paragraph_past_blank_and_missing_ones(self, tmp_path):
        document = (
            "<w:p/><w:p><w:r><w:t>Dropped by Pandoc</w:t></w:r></w:p>"
            '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Title</w:t></w:r></w:p>'
        )
        result = _enrich(tmp_path, document, "<p>Title</p>")
        assert "text-align: center" in BeautifulSoup(result, "html.parser").p["style"]


def test_a_later_but_weaker_css_rule_does_not_win():
    soup = BeautifulSoup(
        '<style>#lead { color: red } p { color: blue }</style><p id="lead">a</p><p>b</p>',
        "html.parser",
    )
    convert._apply_safe_html_styles(soup)
    assert ["red" in p["style"] for p in soup.find_all("p")] == [True, False]
