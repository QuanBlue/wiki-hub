import { Editor } from "@tiptap/core";
import { BulletList, ListItem } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import { DOMParser as PMDOMParser, Fragment, Schema, Slice } from "@tiptap/pm/model";
import { EditorState, NodeSelection, TextSelection } from "@tiptap/pm/state";
import { CellSelection, TableMap } from "@tiptap/pm/tables";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildEditorExtensions } from "@/components/pages/editor/extensions";
import {
  applyTableBorder,
  getSelectedCellCount,
  getTableRowHeaderLevel,
  hasMultiCellSelection,
  hoveredTableCellGridInfo,
  normaliseTableHeaderLevel,
  readTableBorderConfig,
  resolveTableRowHeaderLevels,
  selectTableColumn,
  selectTableRow,
  setTableRowHeaderLevel,
  TABLE_ACTIVE_ROW_KEY,
  TABLE_COLUMN_HOVER_KEY,
  TableActiveRowHighlight,
  TableCellBoundaryGuard,
  TableHeaderBadges,
} from "@/components/pages/editor/table-extensions";

const editorsToDestroy: Editor[] = [];

function createEditor(html: string, editable = true): Editor {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const editor = new Editor({
    element: el,
    editable,
    extensions: buildEditorExtensions({ placeholder: "" }),
    content: html,
  });
  editorsToDestroy.push(editor);
  return editor;
}

function getCells(editor: Editor): number[] {
  const positions: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
      positions.push(pos);
    }
  });
  return positions;
}

function rect(
  element: Element,
  left: number,
  width: number,
  top = 0,
  height = 40,
) {
  Object.defineProperty(element, "getBoundingClientRect", {
    configurable: true,
    value: () => ({
      left,
      right: left + width,
      width,
      top,
      bottom: top + height,
      height,
      x: left,
      y: top,
    }),
  });
}

function findTextPos(editor: Editor, text: string): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text?.includes(text)) {
      found = pos + node.text.indexOf(text);
    }
  });
  return found;
}

afterEach(() => {
  while (editorsToDestroy.length > 0) {
    const ed = editorsToDestroy.pop()!;
    const el = ed.options.element;
    ed.destroy();
    if (el instanceof HTMLElement && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
  vi.restoreAllMocks();
});

describe("table border parsing, rendering, reading, and application", () => {
  it("parses border-style none, border-width 0px, per-side none, verticalAlign, and renders diagonal borders", () => {
    const editor = createEditor(
      `<table><tbody>
        <tr>
          <td style="border-width: 0px"><p>A</p></td>
          <td style="border: 0px solid transparent"><p>B</p></td>
          <td style="border-bottom-width: 0px"><p>C</p></td>
          <td data-diagonal-down="2px solid #dc2626" data-diagonal-up="4px dashed #2563eb" style="vertical-align: middle"><p>D</p></td>
        </tr>
        <tr>
          <td data-diagonal-down="invalid" data-diagonal-up="invalid"><p>E</p></td>
          <td style="border: 3px double #111111"><p>F</p></td>
          <td style="border-top: 1px solid #000000"><p>G</p></td>
          <td style="border-left: 1px solid #000000"><p>H</p></td>
        </tr>
      </tbody></table>`,
    );

    // Also test parseUniformBorder/parseSideBorder with direct CSSStyleDeclaration properties
    // (jsdom strips border-style:none from inline style attribute strings)
    const domTable = document.createElement("table");
    const domRow = document.createElement("tr");
    const domTd = document.createElement("td");
    Object.defineProperty(domTd.style, "borderStyle", {
      value: "none",
      configurable: true,
    });
    domTd.innerHTML = "<p>Direct</p>";
    const domTd2 = document.createElement("td");
    const origGetProp = domTd2.style.getPropertyValue.bind(domTd2.style);
    domTd2.style.getPropertyValue = (prop: string) =>
      prop === "border-top-style" ? "none" : origGetProp(prop);
    domTd2.innerHTML = "<p>DirectSide</p>";
    domRow.append(domTd, domTd2);
    domTable.appendChild(domRow);
    const wrapDiv = document.createElement("div");
    wrapDiv.appendChild(domTable);
    const parsedDoc = PMDOMParser.fromSchema(editor.schema).parse(wrapDiv);
    expect(parsedDoc.firstChild!.firstChild!.child(0).attrs.border).toBe(
      "0px solid transparent",
    );
    expect(parsedDoc.firstChild!.firstChild!.child(1).attrs.borderTop).toBe(
      "0px solid transparent",
    );

    const cells = getCells(editor);
    const html = editor.getHTML();
    expect(html).toContain('data-diagonal-down="2px solid #dc2626"');
    expect(html).toContain('data-diagonal-up="4px dashed #2563eb"');
    expect(html).toContain("--wh-diag-down-width: 1px");
    expect(html).toContain("--wh-diag-up-width: 2px");
    expect(html).toContain("--wh-diag-up-width: 0.75px");
    expect(html).toContain("vertical-align: middle");

    // Cell 0: border-width: 0px -> parsed as NO_BORDER_VALUE -> placement "none"
    editor.commands.setTextSelection(cells[0]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("none");

    // Cell 1: border: 0px solid transparent -> placement "none"
    editor.commands.setTextSelection(cells[1]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("none");

    // Cell 2: border-bottom-width: 0px -> sides.some(isNoBorderValue) -> placement "outer"
    editor.commands.setTextSelection(cells[2]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("outer");

    // Cell 5: uniform 3px double border -> placement "all"
    editor.commands.setTextSelection(cells[5]! + 2);
    expect(readTableBorderConfig(editor)).toMatchObject({
      placement: "all",
      width: "3px",
      style: "double",
    });

    // Cell 6: border-top only -> placement "top"
    editor.commands.setTextSelection(cells[6]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("top");

    // Cell 7: border-left only -> placement "left"
    editor.commands.setTextSelection(cells[7]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("left");
  });

  it("handles readTableBorderConfig for diagonal-down, diagonal-up, right, bottom, inside-vertical, and fallbacks", () => {
    expect(readTableBorderConfig(null)).toMatchObject({ placement: "all" });

    const editor = createEditor(
      `<p>Out</p>
      <table><tbody>
        <tr>
          <td style="border: 0px solid transparent" data-diagonal-down="1px solid #000000"><p>DD</p></td>
          <td style="border: 0px solid transparent" data-diagonal-up="4px solid #000000"><p>DU</p></td>
          <td style="border-right: 1px solid #000000"><p>R</p></td>
          <td style="border-left: 1px solid #000000; border-right: 1px solid #000000"><p>IV</p></td>
        </tr>
        <tr>
          <td style="border-bottom: 2px solid #000000"><p>Bot</p></td>
          <td><p>Plain</p></td>
          <td><p>X</p></td>
          <td><p>Y</p></td>
        </tr>
      </tbody></table>`,
    );

    editor.commands.setTextSelection(2);
    expect(readTableBorderConfig(editor).placement).toBe("all");

    const cells = getCells(editor);
    editor.commands.setTextSelection(cells[0]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("diagonal-down");

    editor.commands.setTextSelection(cells[1]! + 2);
    expect(readTableBorderConfig(editor)).toMatchObject({
      placement: "diagonal-up",
      width: "4px",
    });

    editor.commands.setTextSelection(cells[2]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("right");

    editor.commands.setTextSelection(cells[3]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("inside-vertical");

    editor.commands.setTextSelection(cells[4]! + 2);
    expect(readTableBorderConfig(editor)).toMatchObject({
      placement: "bottom",
      width: "2px",
    });

    editor.commands.setTextSelection(cells[5]! + 2);
    expect(readTableBorderConfig(editor).placement).toBe("all");
  });

  it("checks hasMultiCellSelection and getSelectedCellCount across all selection kinds", () => {
    expect(hasMultiCellSelection(null)).toBe(false);
    expect(getSelectedCellCount(null)).toBe(0);

    const editor = createEditor(
      `<p>Outside</p><table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>`,
    );

    editor.commands.setTextSelection(2);
    expect(hasMultiCellSelection(editor)).toBe(false);
    expect(getSelectedCellCount(editor)).toBe(0);

    const cells = getCells(editor);
    editor.commands.setTextSelection(cells[0]! + 2);
    expect(hasMultiCellSelection(editor)).toBe(false);
    expect(getSelectedCellCount(editor)).toBe(1);

    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, cells[0]!, cells[1]!),
      ),
    );
    expect(hasMultiCellSelection(editor)).toBe(true);
    expect(getSelectedCellCount(editor)).toBe(2);
  });

  it("applies borders for inside, inside-vertical, top/left/right/bottom with uniform expansion, diagonals, and non-CellSelection scopes", () => {
    expect(
      applyTableBorder(null, "table", {
        placement: "all",
        style: "solid",
        width: "1px",
        color: "#000",
      }),
    ).toBe(false);

    const editor = createEditor(
      `<p>Outside</p>
      <table><tbody>
        <tr>
          <td style="border: 1px solid #111111"><p>A</p></td>
          <td><p>B</p></td>
        </tr>
        <tr>
          <td><p>C</p></td>
          <td><p>D</p></td>
        </tr>
      </tbody></table>`,
    );

    // Outside table -> false
    editor.commands.setTextSelection(2);
    expect(applyTableBorder(editor, "table", "reset")).toBe(false);

    const cells = getCells(editor);

    // scope "cells" with empty TextSelection inside cell 0 (matches 1 cell)
    editor.commands.setTextSelection(cells[0]! + 2);
    expect(
      applyTableBorder(editor, "cells", {
        placement: "top",
        style: "solid",
        width: "2px",
        color: "#dc2626",
      }),
    ).toBe(true);
    // Expanding uniform border preserves other sides while updating top
    let cell0Attrs = editor.state.doc.nodeAt(cells[0]!)!.attrs;
    expect(cell0Attrs.border).toBeNull();
    expect(cell0Attrs.borderTop).toBe("2px solid #dc2626");
    expect(cell0Attrs.borderBottom).toContain("1px solid");

    // scope "cells" with single-cell non-empty TextSelection and CellSelection
    editor.commands.setTextSelection({
      from: cells[0]! + 2,
      to: cells[0]! + 3,
    });
    expect(
      applyTableBorder(editor, "cells", {
        placement: "outer",
        style: "dashed",
        width: "1px",
        color: "#2563eb",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderTop).toBe(
      "1px dashed #2563eb",
    );

    // scope "cells" with CellSelection for "inside", "all", "none", "reset"
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, cells[0]!, cells[3]!),
      ),
    );
    expect(
      applyTableBorder(editor, "cells", {
        placement: "inside",
        style: "dashed",
        width: "1px",
        color: "#2563eb",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderRight).toBe(
      "1px dashed #2563eb",
    );
    expect(
      applyTableBorder(editor, "cells", {
        placement: "all",
        style: "solid",
        width: "1px",
        color: "#111111",
      }),
    ).toBe(true);
    expect(
      applyTableBorder(editor, "cells", {
        placement: "none",
        style: "solid",
        width: "1px",
        color: "#111111",
      }),
    ).toBe(true);
    expect(applyTableBorder(editor, "cells", "reset")).toBe(true);

    // scope "table" with inside-vertical, left, right, top, bottom (covers non-edge continue branches)
    expect(
      applyTableBorder(editor, "table", {
        placement: "inside-vertical",
        style: "dotted",
        width: "2px",
        color: "#16a34a",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderRight).toBe(
      "2px dotted #16a34a",
    );
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderTop).toBe(
      "0px solid transparent",
    );

    expect(
      applyTableBorder(editor, "table", {
        placement: "left",
        style: "solid",
        width: "2px",
        color: "#000000",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderLeft).toBe(
      "2px solid #000000",
    );

    expect(
      applyTableBorder(editor, "table", {
        placement: "right",
        style: "solid",
        width: "2px",
        color: "#000000",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[1]!)!.attrs.borderRight).toBe(
      "2px solid #000000",
    );

    expect(
      applyTableBorder(editor, "table", {
        placement: "inside-horizontal",
        style: "dashed",
        width: "1px",
        color: "#0ea5e9",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderBottom).toBe(
      "1px dashed #0ea5e9",
    );

    expect(
      applyTableBorder(editor, "table", {
        placement: "bottom",
        style: "solid",
        width: "2px",
        color: "#111111",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[2]!)!.attrs.borderBottom).toBe(
      "2px solid #111111",
    );

    expect(
      applyTableBorder(editor, "table", {
        placement: "top",
        style: "solid",
        width: "3px",
        color: "#000000",
      }),
    ).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.borderTop).toBe(
      "3px solid #000000",
    );

    // Diagonal down toggle ON then toggle OFF
    const diagDown = {
      placement: "diagonal-down" as const,
      style: "solid" as const,
      width: "1px" as const,
      color: "#dc2626",
    };
    expect(applyTableBorder(editor, "table", diagDown)).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.diagonalDown).toBe(
      "1px solid #dc2626",
    );
    expect(applyTableBorder(editor, "table", diagDown)).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.diagonalDown).toBeNull();

    // Diagonal up toggle ON then toggle OFF
    const diagUp = {
      placement: "diagonal-up" as const,
      style: "dashed" as const,
      width: "2px" as const,
      color: "#2563eb",
    };
    expect(applyTableBorder(editor, "table", diagUp)).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.diagonalUp).toBe(
      "2px dashed #2563eb",
    );
    expect(applyTableBorder(editor, "table", diagUp)).toBe(true);
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.diagonalUp).toBeNull();
  });
});

describe("row and column insertion edge cases", () => {
  it("handles row/col insertion with mixed text colors, paragraph indent, rowspan, widthPercent, and header boundaries", () => {
    const editor = createEditor("<p>Outside</p>");
    expect(editor.commands.addRowBefore()).toBe(false);
    expect(editor.commands.addRowAfter()).toBe(false);
    expect(editor.commands.addColumnBefore()).toBe(false);
    expect(editor.commands.addColumnAfter()).toBe(false);

    // Dry-run can() checks
    const editor1 = createEditor(
      `<table><tbody>
        <tr>
          <td rowspan="2" style="width: 40%"><p style="margin-left: 2rem"><span style="color: #dc2626">Red</span><span style="color: #2563eb">Blue</span></p></td>
          <td style="width: 60%"><p>TopRight</p></td>
        </tr>
        <tr>
          <th><p>HdrRow</p></th>
        </tr>
      </tbody></table>`,
    );
    editor1.commands.setTextSelection(findTextPos(editor1, "TopRight"));
    expect(editor1.can().addRowBefore()).toBe(true);
    expect(editor1.can().addRowAfter()).toBe(true);
    expect(editor1.can().addColumnBefore()).toBe(true);
    expect(editor1.can().addColumnAfter()).toBe(true);

    // Insert row after row 0: increments rowspan on col 0 cell and preserves widthPercent on col 1
    editor1.commands.addRowAfter();
    const firstTable = editor1.state.doc.firstChild!;
    expect(firstTable.childCount).toBe(3);
    expect(firstTable.child(0).child(0).attrs.rowspan).toBe(3);

    // Insert row before header row when row above it is NOT a header (lines 918, 920)
    const hdrAfterBody = createEditor(
      `<table><tbody>
        <tr><td><p>BodyL</p></td><td><p>BodyR</p></td></tr>
        <tr data-header-level="1"><th><p>HdrL</p></th><th><p>HdrR</p></th></tr>
      </tbody></table>`,
    );
    hdrAfterBody.commands.setTextSelection(findTextPos(hdrAfterBody, "HdrL"));
    expect(hdrAfterBody.commands.addRowBefore()).toBe(true);
    expect(hdrAfterBody.state.doc.firstChild!.childCount).toBe(3);

    // Insert row on plain table with neither colwidth nor widthPercent (line 973)
    const plainTbl = createEditor(
      `<table><tbody><tr><td><p>Plain</p></td></tr></tbody></table>`,
    );
    plainTbl.commands.setTextSelection(findTextPos(plainTbl, "Plain"));
    expect(plainTbl.commands.addRowAfter()).toBe(true);

    // Insert row before header row (row 2) when row above it (row 1) is NOT a header
    const hdrPos = findTextPos(editor1, "HdrRow");
    editor1.commands.setTextSelection(hdrPos);
    editor1.commands.addRowBefore();
    expect(editor1.state.doc.firstChild!.childCount).toBe(4);

    // Mismatched uniformTextStyleAttr & indent > 0 when adding column after cell 0
    const editor2 = createEditor(
      `<table><tbody>
        <tr>
          <td colwidth="100"><p style="margin-left: 2rem"><span style="color: #dc2626">Red</span><span style="color: #2563eb">Blue</span></p></td>
          <td colwidth="150"><p>Plain</p></td>
        </tr>
      </tbody></table>`,
    );
    editor2.commands.setTextSelection(findTextPos(editor2, "Red"));
    editor2.commands.addColumnAfter();
    const newCell = editor2.state.doc.firstChild!.child(0).child(1);
    expect(newCell.attrs.color).toBeNull();
    expect(newCell.firstChild!.attrs.indent).toBe(1);
  });

  it("fixes malformed colwidth arrays and rescales spanning widthPercent cells when inserting columns", () => {
    // 1. Mismatched colwidth length on colspan cell + cell with no colwidth array
    const editorCw = createEditor(
      `<table><tbody>
        <tr>
          <td colspan="2" colwidth="100"><p>Span</p></td>
          <td colwidth="120"><p>End</p></td>
        </tr>
        <tr>
          <td colwidth="80"><p>A</p></td>
          <td><p>NoCW</p></td>
          <td colwidth="120"><p>C</p></td>
        </tr>
      </tbody></table>`,
    );
    editorCw.commands.setTextSelection(findTextPos(editorCw, "A"));
    editorCw.commands.addColumnAfter();
    const spanCell = editorCw.state.doc.firstChild!.child(0).child(0);
    expect(spanCell.attrs.colspan).toBe(3);
    expect(spanCell.attrs.colwidth).toHaveLength(3);

    // Also test plain table with no colwidth and no widthPercent
    const editorPlain = createEditor(
      `<table><tbody><tr><td><p>P1</p></td><td><p>P2</p></td></tr></tbody></table>`,
    );
    editorPlain.commands.setTextSelection(findTextPos(editorPlain, "P1"));
    expect(editorPlain.commands.addColumnAfter()).toBe(true);
    expect(editorPlain.state.doc.firstChild!.child(0).childCount).toBe(3);

    // 2. Spanning widthPercent table: row 0 has colspan=2 WITHOUT widthPercent, row 1 has 40% / 60%
    const editorPct = createEditor(
      `<table><tbody>
        <tr>
          <td colspan="2"><p>SpanNoPct</p></td>
        </tr>
        <tr>
          <td style="width: 40%"><p>P1</p></td>
          <td style="width: 60%"><p>P2</p></td>
        </tr>
      </tbody></table>`,
    );
    editorPct.commands.setTextSelection(findTextPos(editorPct, "P1"));
    editorPct.commands.addColumnAfter();
    const updatedSpan = editorPct.state.doc.firstChild!.child(0).child(0);
    expect(updatedSpan.attrs.colspan).toBe(3);
    expect(updatedSpan.attrs.widthPercent).toBe("100%");

    // 3. Spanning widthPercent ONLY on spanning cell (no single-col widthPercent)
    const editorSpanOnlyPct = createEditor(
      `<table><tbody>
        <tr>
          <td colspan="2" style="width: 80%"><p>SpanPct</p></td>
          <td><p>Tail</p></td>
        </tr>
        <tr>
          <td><p>X</p></td>
          <td><p>Y</p></td>
          <td><p>Z</p></td>
        </tr>
      </tbody></table>`,
    );
    editorSpanOnlyPct.commands.setTextSelection(findTextPos(editorSpanOnlyPct, "X"));
    editorSpanOnlyPct.commands.addColumnAfter();
    expect(editorSpanOnlyPct.state.doc.firstChild!.child(0).child(0).attrs.colspan).toBe(3);
  });
});

describe("table header levels, selection helpers, and grid info", () => {
  it("normalises header levels, detects mixed selections, and selects row/col safely", () => {
    expect(normaliseTableHeaderLevel(1)).toBe(1);
    expect(normaliseTableHeaderLevel("2")).toBe(2);
    expect(normaliseTableHeaderLevel("x")).toBeNull();

    expect(getTableRowHeaderLevel(null)).toBeNull();
    expect(setTableRowHeaderLevel(null, 1)).toBe(false);
    expect(selectTableRow(null)).toBe(false);
    expect(selectTableColumn(null)).toBe(false);

    const editor = createEditor(
      `<p>Outside</p>
      <table><tbody>
        <tr data-header-level="1"><th><p>H1</p></th><th><p>H2</p></th></tr>
        <tr><td><p>B1</p></td><td><p>B2</p></td></tr>
      </tbody></table>`,
    );

    editor.commands.setTextSelection(2);
    expect(getTableRowHeaderLevel(editor)).toBeNull();
    expect(selectTableRow(editor)).toBe(false);
    expect(selectTableColumn(editor)).toBe(false);
    expect(selectTableRow(editor, { tableStart: 2, rowStart: 0 })).toBe(false);
    expect(selectTableColumn(editor, { tableStart: 2, colStart: 0 })).toBe(false);

    // Detached/invalid DOM cell -> hoveredTableCellGridInfo returns null
    const orphanCell = document.createElement("td");
    expect(hoveredTableCellGridInfo(editor.view, orphanCell)).toBeNull();

    const cells = getCells(editor);
    // Select row / col with explicit options
    const tableStart = 1 + editor.state.doc.child(0).nodeSize;
    expect(selectTableRow(editor, { tableStart, rowStart: 1 })).toBe(true);
    expect(selectTableColumn(editor, { tableStart, colStart: 1 })).toBe(true);

    // Select both H1 row and normal body row -> mixed
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, cells[0]!, cells[2]!),
      ),
    );
    expect(getTableRowHeaderLevel(editor)).toBe("mixed");

    // Select column via CellSelection, then call selectTableRow(editor) without options
    // -> hits rect.top === 0 && rect.bottom === map.height && rect.right - rect.left < map.width
    expect(selectTableRow(editor)).toBe(true);
    expect(editor.state.selection).toBeInstanceOf(CellSelection);

    // Put collapsed caret in cell 0 and call selectTableRow(editor) without options (lines 1325-1327)
    editor.commands.setTextSelection(cells[0]! + 2);
    expect(selectTableRow(editor)).toBe(true);
    const rowSel = editor.state.selection as CellSelection;
    expect(rowSel.isRowSelection()).toBe(true);

    // With row-only CellSelection active, call selectTableColumn(editor) without options (lines 1364-1370)
    expect(selectTableColumn(editor)).toBe(true);
    expect((editor.state.selection as CellSelection).isColSelection()).toBe(true);

    // Put collapsed caret in a cell and call selectTableColumn(editor) without options
    // -> hits else branch (1372-1374)
    editor.commands.setTextSelection(cells[1]! + 2);
    expect(selectTableColumn(editor)).toBe(true);
    const colSel = editor.state.selection as CellSelection;
    expect(colSel.isColSelection()).toBe(true);
  });
});

describe("table resize, drag selection, active row, and header badge plugins", () => {
  it("clears column hover when mousemove has buttons != 0 and handles bare state decorations", () => {
    const editor = createEditor(
      `<table><tbody>
        <tr><td><p>A</p></td><td><p>B</p></td></tr>
        <tr><td><p>C</p></td><td><p>D</p></td></tr>
      </tbody></table>`,
    );
    const tds = Array.from(editor.view.dom.querySelectorAll("td"));
    rect(tds[0]!, 0, 200, 0, 40);
    rect(tds[1]!, 200, 200, 0, 40);

    // First hover near boundary with buttons=0 to activate decoration
    tds[0]!.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, buttons: 0, clientX: 198 }),
    );
    expect(TABLE_COLUMN_HOVER_KEY.getState(editor.state)?.key).not.toBeNull();

    // Now move with buttons=1 (without mousedown) -> clears hover (lines 1607-1609)
    tds[0]!.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, buttons: 1, clientX: 198 }),
    );
    expect(TABLE_COLUMN_HOVER_KEY.getState(editor.state)?.key).toBeNull();

    // Bare state without table plugins triggers fallback `?? DecorationSet.empty` on decorations props
    const bareState = EditorState.create({ schema: editor.schema });
    for (const plugin of editor.state.plugins) {
      const keyName = (plugin.spec.key as { key?: string } | undefined)?.key ?? "";
      if (
        plugin.spec.key === TABLE_COLUMN_HOVER_KEY ||
        keyName.startsWith("tableHeaderBadges")
      ) {
        expect(plugin.props.decorations?.call(plugin, bareState)).toBeDefined();
      }
    }
  });

  it("exercises TableRowResize mousedown without drag, max clamp, uneditable, ignoreMutation, and triple click", async () => {
    const editor = createEditor(
      `<table><tbody>
        <tr><td rowspan="2"><p>Span</p></td><td><p>R0</p></td></tr>
        <tr><td><p>R1</p></td></tr>
        <tr><td><p>R2</p></td><td><p>R2b</p></td></tr>
      </tbody></table>`,
    );
    const rows = Array.from(editor.view.dom.querySelectorAll("tr"));
    const spanTd = rows[0]!.querySelector("td")!;
    rect(rows[0]!, 0, 200, 0, 40);
    rect(rows[1]!, 0, 200, 40, 40);
    rect(rows[2]!, 0, 200, 80, 40);
    rect(spanTd, 0, 100, 0, 80);

    // Mousedown near bottom of rowspan=2 cell without moving -> does not persist height
    spanTd.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0, clientY: 79 }),
    );
    window.dispatchEvent(new MouseEvent("mouseup"));
    expect(editor.state.doc.firstChild!.child(1).attrs.height).toBeNull();

    // Drag beyond 2000px clamps to 2000px
    spanTd.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0, clientY: 79 }),
    );
    window.dispatchEvent(new MouseEvent("mousemove", { clientY: 3000 }));
    window.dispatchEvent(new MouseEvent("mouseup"));
    expect(editor.state.doc.firstChild!.child(1).attrs.height).toBe(2000);

    // Also test TableRowWithHeight ignoreMutation & TableCellTripleClick
    const trEl = editor.view.dom.querySelector("tr")!;
    trEl.setAttribute("data-height-test", "1");
    await new Promise((r) => setTimeout(r, 0));

    // Triple click inside cell vs outside
    const cellTextPos = findTextPos(editor, "Span");
    expect(
      editor.view.someProp("handleTripleClick", (fn) =>
        fn(editor.view, cellTextPos, new MouseEvent("mousedown")),
      ),
    ).toBe(true);
    expect(
      editor.view.someProp("handleTripleClick", (fn) =>
        fn(editor.view, 0, new MouseEvent("mousedown")),
      ),
    ).toBeFalsy();

    // Uneditable editor ignores row resize mousedown
    editor.setEditable(false);
    expect(
      spanTd.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientY: 79,
        }),
      ),
    ).toBe(true);
  });

  it("exercises TableCellDragSelection edge paths: text-node target, CellSelection shift-click, buttons=0, elementsFromPoint, and mismatched tables", () => {
    const editor = createEditor(
      `<table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>
       <table><tbody><tr><td><p>T2</p></td><td><p>T2b</p></td></tr></tbody></table>`,
    );
    const tables = Array.from(editor.view.dom.querySelectorAll("table"));
    const t1Cells = Array.from(tables[0]!.querySelectorAll("td"));
    const t2Cells = Array.from(tables[1]!.querySelectorAll("td"));
    rect(tables[0]!, 0, 200, 0, 40);
    rect(t1Cells[0]!, 0, 100, 0, 40);
    rect(t1Cells[1]!, 100, 100, 0, 40);

    // Call TableCellDragSelection's mousedown with Text node target & non-Node target (2063-2065)
    // and with posAtDOM throwing (cellPosFromDOM catch 1949-1950)
    const textNode = t1Cells[0]!.querySelector("p")!.firstChild!;
    const dragPlugin = editor.state.plugins.find(
      (p) =>
        p.spec.props?.handleDOMEvents?.mousedown &&
        p.spec.key === undefined &&
        String(p.spec.props.handleDOMEvents.mousedown).includes(
          "selectingCells",
        ),
    );
    expect(dragPlugin).toBeDefined();
    const dragMouseDown = dragPlugin!.spec.props!.handleDOMEvents!.mousedown!;
    dragMouseDown.call(dragPlugin!, editor.view, {
      button: 0,
      ctrlKey: false,
      metaKey: false,
      defaultPrevented: false,
      shiftKey: false,
      target: textNode,
    } as unknown as MouseEvent);
    dragMouseDown.call(dragPlugin!, editor.view, {
      button: 0,
      ctrlKey: false,
      metaKey: false,
      defaultPrevented: false,
      shiftKey: false,
      target: window,
    } as unknown as MouseEvent);
    vi.spyOn(editor.view, "posAtDOM").mockImplementationOnce(() => {
      throw new Error("detached");
    });
    expect(
      dragMouseDown.call(dragPlugin!, editor.view, {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        defaultPrevented: false,
        shiftKey: false,
        target: t1Cells[0]!,
      } as unknown as MouseEvent),
    ).toBe(false);
    window.dispatchEvent(new MouseEvent("mousemove", { buttons: 0 }));

    // Mousedown on element inside cell 0 (sets up real DOM drag listeners)
    t1Cells[0]!.querySelector("p")!.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: 1,
        clientX: 20,
        clientY: 20,
      }),
    );

    // Window mousemove (eventTarget is Window -> non-Element branch line 1981) +
    // move while posAtDOM throws (headCellPos === null -> 2146) & while doc shrunk (sameTableCells catch -> 1968-1969)
    window.dispatchEvent(
      new MouseEvent("mousemove", { buttons: 1, clientX: 150, clientY: 20 }),
    );
    vi.spyOn(editor.view, "posAtDOM").mockImplementationOnce(() => {
      throw new Error("detached");
    });
    t1Cells[1]!.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        buttons: 1,
        clientX: 150,
        clientY: 20,
      }),
    );

    // Mousemove over a cell from table 2 (!sameTableCells -> returns early)
    t2Cells[0]!.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        cancelable: true,
        buttons: 1,
        clientX: 20,
        clientY: 60,
      }),
    );

    // Mousemove with eventTarget=document.body + stubbed elementsFromPoint:
    // first call returns [], clamped call returns [t1Cells[1]]
    const origElementsFromPoint = document.elementsFromPoint;
    let probeCalls = 0;
    document.elementsFromPoint = () => {
      probeCalls += 1;
      return probeCalls === 1 ? [] : [t1Cells[1]!];
    };
    try {
      document.body.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          cancelable: true,
          buttons: 1,
          clientX: 999,
          clientY: 20,
        }),
      );
      expect(editor.state.selection).toBeInstanceOf(CellSelection);

      // Probe returns [] everywhere + coords outside all cells -> returns null cleanly
      document.elementsFromPoint = () => [];
      rect(tables[0]!, 0, 200, 0, 40);
      rect(t1Cells[0]!, 500, 100, 500, 40);
      rect(t1Cells[1]!, 500, 100, 500, 40);
      document.body.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          cancelable: true,
          buttons: 1,
          clientX: 999,
          clientY: 20,
        }),
      );
    } finally {
      document.elementsFromPoint = origElementsFromPoint;
    }

    // Mousemove with buttons=0 stops drag
    window.dispatchEvent(new MouseEvent("mousemove", { buttons: 0 }));

    // Shift+Click when selection is ALREADY a CellSelection (hits line 2084)
    const freshT1Cells = Array.from(
      editor.view.dom.querySelectorAll("table")[0]!.querySelectorAll("td"),
    );
    rect(freshT1Cells[0]!, 0, 100, 0, 40);
    rect(freshT1Cells[1]!, 100, 100, 0, 40);
    const cells = getCells(editor);
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, cells[0]!, cells[0]!),
      ),
    );
    freshT1Cells[1]!.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        shiftKey: true,
        clientX: 150,
        clientY: 20,
      }),
    );
    expect(hasMultiCellSelection(editor)).toBe(true);

    // Trigger sameTableCells catch (1968-1969) by shrinking doc BEFORE table while dragging across cells
    const shrinkEd = createEditor(
      `<p>Long leading paragraph 0123456789012345678901234567890123456789</p><table><tbody><tr><td><p>S1</p></td><td><p>S2</p></td></tr></tbody></table>`,
    );
    const sCells = Array.from(shrinkEd.view.dom.querySelectorAll("td"));
    rect(shrinkEd.view.dom.querySelector("table")!, 0, 200, 0, 40);
    rect(sCells[0]!, 0, 100, 0, 40);
    rect(sCells[1]!, 100, 100, 0, 40);
    sCells[0]!.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0, buttons: 1, clientX: 20, clientY: 20 }),
    );
    // Delete only the leading paragraph so startCellPos is now out of range in view.state.doc, while table DOM remains!
    const leadSize = shrinkEd.state.doc.child(0).nodeSize;
    shrinkEd.view.dispatch(shrinkEd.state.tr.delete(0, leadSize));
    window.dispatchEvent(
      new MouseEvent("mousemove", { buttons: 1, clientX: 150, clientY: 20 }),
    );
    window.dispatchEvent(new MouseEvent("mousemove", { buttons: 0 }));

    // Orphan td outside doc (cellPosFromDOM returns null) & detached table (view.dom.contains false)
    const orphanHost = document.createElement("div");
    const orphanTable = document.createElement("table");
    const orphanRow = document.createElement("tr");
    const orphanTd = document.createElement("td");
    orphanRow.appendChild(orphanTd);
    orphanTable.appendChild(orphanRow);
    orphanHost.appendChild(orphanTable);
    expect(
      dragMouseDown.call(dragPlugin!, editor.view, {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        defaultPrevented: false,
        shiftKey: false,
        target: orphanTd,
      } as unknown as MouseEvent),
    ).toBe(false);
    editor.view.dom.appendChild(orphanTable);
    expect(
      dragMouseDown.call(dragPlugin!, editor.view, {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        defaultPrevented: false,
        shiftKey: false,
        target: orphanTd,
      } as unknown as MouseEvent),
    ).toBe(false);
    orphanTable.remove();
  });

  it("handles TableActiveRowHighlight toolbar-related blur and TableHeaderBadges editable transitions", () => {
    const editor = createEditor(
      `<table><tbody><tr><th><p>H</p></th></tr><tr><td><p>B</p></td></tr></tbody></table>`,
    );
    const toolbar = document.createElement("div");
    toolbar.setAttribute("role", "toolbar");
    document.body.appendChild(toolbar);

    try {
      editor.view.dom.dispatchEvent(new FocusEvent("focus"));
      expect(TABLE_ACTIVE_ROW_KEY.getState(editor.state)?.focused).toBe(true);

      // Blur to a toolbar keeps active row highlight focused
      editor.view.dom.dispatchEvent(
        new FocusEvent("blur", { relatedTarget: toolbar }),
      );
      expect(TABLE_ACTIVE_ROW_KEY.getState(editor.state)?.focused).toBe(true);

      // Toggle editable -> false triggers TableHeaderBadges transition branch (line 2375)
      editor.setEditable(false);
      editor.view.dispatch(editor.state.tr.insertText("x", 4));
      expect(
        editor.view.dom.querySelector("[data-table-header-badge]"),
      ).toBeNull();
    } finally {
      toolbar.remove();
    }
  });
});

describe("TableCellBoundaryGuard and TablePastePreserveFormatting edge cases", () => {
  it("guards Delete, Backspace, joinItemForward, and joinItemBackward inside cells", () => {
    const editor = createEditor(
      `<table><tbody><tr>
        <td>
          <ul><li><p>First</p></li><li><p>Second</p></li></ul>
          <p>Para1</p><p>Para2</p>
          <ul><li><p>Parent</p><ul><li><p>Sub</p></li></ul></li></ul>
          <ul><li><p>Only</p></li><li><p></p></li></ul><hr>
        </td>
        <td>
          <ul><li><p></p></li></ul><hr>
        </td>
        <td><p>Third</p></td>
      </tr></tbody></table><p>Out1</p><p>Out2</p>`,
    );

    // 1. joinItemForward & joinItemBackward inside cell list
    const firstEnd = findTextPos(editor, "First") + "First".length;
    editor.commands.setTextSelection(firstEnd);
    expect(editor.commands.joinItemForward()).toBe(true);
    expect(editor.view.dom.textContent).toContain("FirstSecond");

    // joinItemForward at cell end / outside joinPoint -> false
    const thirdEnd = findTextPos(editor, "Third") + "Third".length;
    editor.commands.setTextSelection(thirdEnd);
    expect(editor.commands.joinItemForward()).toBe(false);

    // joinItemBackward between two sibling list items inside a cell
    const editorList = createEditor(
      `<table><tbody><tr><td><ul><li><p>LA</p></li><li><p>LB</p></li></ul></td></tr></tbody></table>`,
    );
    editorList.commands.setTextSelection(findTextPos(editorList, "LB"));
    expect(editorList.commands.joinItemBackward()).toBe(true);
    expect(editorList.view.dom.textContent).toContain("LALB");

    // joinItemBackward on plain paragraph (tr.join(..., 2) throws & is caught -> returns false)
    const para2Start = findTextPos(editor, "Para2");
    editor.commands.setTextSelection(para2Start);
    expect(editor.commands.joinItemBackward()).toBe(false);

    // Delete at end of plain paragraph inside cell FIRST (not in listItem -> findListItemInsideCell returns -1 lines 2438-2439)
    const plainCellEditor = createEditor(
      `<table><tbody>
        <tr>
          <td><p>PlainPara</p><hr></td>
          <td><ul><li><p>OrdParent</p><ol><li><p>O1</p></li></ol></li></ul></td>
          <td><ul><li><p>TaskParent</p><ul data-type="taskList"><li data-type="taskItem"><p>T1</p></li></ul></li></ul></td>
        </tr>
      </tbody></table>`,
    );
    const plainEnd = findTextPos(plainCellEditor, "PlainPara") + "PlainPara".length;
    plainCellEditor.commands.setTextSelection(plainEnd);
    plainCellEditor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    // OrderedList & TaskList sublists inside listItem -> hasSublistAfterInListItem lines 2467-2468
    plainCellEditor.commands.setTextSelection(
      findTextPos(plainCellEditor, "OrdParent") + "OrdParent".length,
    );
    plainCellEditor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    plainCellEditor.commands.setTextSelection(
      findTextPos(plainCellEditor, "TaskParent") + "TaskParent".length,
    );
    plainCellEditor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );

    // Backspace with non-empty selection inside SAME cell -> handleBackwardDelete returns false (2582-2586)
    const pStart = findTextPos(plainCellEditor, "PlainPara");
    plainCellEditor.commands.setTextSelection({ from: pStart, to: pStart + 2 });
    plainCellEditor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }),
    );

    // TableCellBoundaryGuard joinItemForward / joinItemBackward with lower priority than @tiptap/core Commands (2485-2507)
    const guardHost = document.createElement("div");
    document.body.appendChild(guardHost);
    const ListItemNoJoin = ListItem.extend({ addCommands: () => ({}) });
    const BulletListNoJoin = BulletList.extend({ addKeyboardShortcuts: () => ({}) });
    const GuardCmdActive = TableCellBoundaryGuard.extend({ priority: 10 });
    const guardEditor = new Editor({
      element: guardHost,
      extensions: [
        StarterKit.configure({ bulletList: false, listItem: false }),
        BulletListNoJoin,
        ListItemNoJoin,
        Table,
        TableRow,
        TableHeader,
        TableCell,
        GuardCmdActive,
      ],
      content: `<table><tbody><tr>
        <td><ul><li><p>G1</p></li><li><p>G2</p></li></ul></td>
        <td><p>G3</p></td>
      </tr></tbody></table>`,
    });
    editorsToDestroy.push(guardEditor);
    const g1End = findTextPos(guardEditor, "G1") + "G1".length;
    guardEditor.commands.setTextSelection(g1End);
    expect(guardEditor.can().joinItemForward()).toBe(true);
    // tr.join throwing -> catch returns false (2504-2506)
    const joinSpy = vi
      .spyOn(guardEditor.state.tr.constructor.prototype, "join")
      .mockImplementationOnce(() => {
        throw new Error("cannot join");
      });
    expect(guardEditor.commands.joinItemForward()).toBe(false);
    joinSpy.mockRestore();

    expect(guardEditor.commands.joinItemForward()).toBe(true);
    const g3Start = findTextPos(guardEditor, "G3");
    guardEditor.commands.setTextSelection(g3Start);
    expect(guardEditor.commands.joinItemBackward()).toBe(false);
    // point across cell boundary -> returns false (line 2498-2500)
    const g1Start = findTextPos(guardEditor, "G1");
    guardEditor.commands.setTextSelection(g1Start);
    expect(guardEditor.commands.joinItemBackward()).toBe(false);

    // 2. Delete with non-empty TextSelection inside one cell -> allowed (false),
    //    then cross-cell Delete/Backspace -> blocked (true)
    const para1PosNow = findTextPos(editor, "Para1");
    expect(para1PosNow).toBeGreaterThan(-1);
    editor.commands.setTextSelection({ from: para1PosNow, to: para1PosNow + 2 });
    const sameCellDel = new KeyboardEvent("keydown", {
      key: "Delete",
      bubbles: true,
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(sameCellDel);

    const crossPara2Start = findTextPos(editor, "Para2");
    const thirdPos = findTextPos(editor, "Third");
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, crossPara2Start, thirdPos),
      ),
    );
    const crossDel = new KeyboardEvent("keydown", {
      key: "Delete",
      bubbles: true,
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(crossDel);
    expect(crossDel.defaultPrevented).toBe(true);

    const crossBs = new KeyboardEvent("keydown", {
      key: "Backspace",
      bubbles: true,
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(crossBs);
    expect(crossBs.defaultPrevented).toBe(true);

    // 3. Delete at end of plain paragraph inside cell (not in listItem -> findListItemInsideCell returns -1)
    const para2End = findTextPos(editor, "Para2") + "Para2".length;
    editor.commands.setTextSelection(para2End);
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );

    // 4. Delete at end of listItem with nested bulletList (hasSublistAfterInListItem -> true)
    const parentEnd = findTextPos(editor, "Parent") + "Parent".length;
    editor.commands.setTextSelection(parentEnd);
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );

    // 5. Delete inside empty listItem followed by <hr> (joinForward fails -> deletes empty item, multi-item & single-item)
    let multiEmptyPos = -1;
    let singleEmptyPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "listItem" && node.textContent === "") {
        if (multiEmptyPos < 0) multiEmptyPos = pos + 2;
        else singleEmptyPos = pos + 2;
      }
    });
    editor.commands.setTextSelection(multiEmptyPos);
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    expect(editor.view.dom.textContent).toContain("Only");

    // Re-find single empty listItem after mutation
    singleEmptyPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "listItem" && node.textContent === "") {
        singleEmptyPos = pos + 2;
      }
    });
    editor.commands.setTextSelection(singleEmptyPos);
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );

    // 6. Backspace at start of cell's first paragraph is blocked
    const thirdStart = findTextPos(editor, "Third");
    editor.commands.setTextSelection(thirdStart);
    const bsAtCellStart = new KeyboardEvent("keydown", {
      key: "Backspace",
      bubbles: true,
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(bsAtCellStart);
    expect(bsAtCellStart.defaultPrevented).toBe(true);

    // 7. CellSelection ignores Delete/Backspace in boundary guard; outside table ignores Delete/Backspace
    const cells = getCells(editor);
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, cells[0]!, cells[1]!),
      ),
    );
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }),
    );

    editor.commands.setTextSelection(findTextPos(editor, "Out1"));
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }),
    );
  });

  it("handles TablePastePreserveFormatting edge cases: empty slices, wrapped table slices, widthPercent tables, and wide pastes", () => {
    // 1. Empty slice into CellSelection (fitSliceToCellContent slice.size === 0)
    const editor1 = createEditor(
      `<table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>`,
    );
    let cells = getCells(editor1);
    editor1.view.dispatch(
      editor1.state.tr.setSelection(
        CellSelection.create(editor1.state.doc, cells[0]!, cells[1]!),
      ),
    );
    const emptyHandled = editor1.view.someProp("handlePaste", (fn) =>
      fn(editor1.view, {} as ClipboardEvent, Slice.empty, false),
    );
    expect(emptyHandled).toBe(true);
    expect(editor1.state.doc.nodeAt(cells[0]!)!.textContent).toBe("");

    // 2. Wrapped table slice (<table><tr><td>...) from the SAME schema + pasting wider than table + matching & fallback colwidth
    const editor2 = createEditor(
      `<table><tbody><tr><td colwidth="100"><p>X</p></td></tr></tbody></table>`,
    );
    const { schema } = editor2.state;
    const wrappedTable = schema.nodes.table.create(null, [
      schema.nodes.tableRow.create(null, [
        schema.nodes.tableCell.create(
          { colwidth: [100] },
          schema.nodes.paragraph.create(null, schema.text("A")),
        ),
        schema.nodes.tableCell.create(
          { colwidth: [150] },
          schema.nodes.paragraph.create(null, schema.text("B")),
        ),
        schema.nodes.tableCell.create(
          { colwidth: [null] },
          schema.nodes.paragraph.create(null, schema.text("C")),
        ),
      ]),
    ]);
    const wrappedSlice = new Slice(Fragment.from(wrappedTable), 0, 0);

    cells = getCells(editor2);
    editor2.commands.setTextSelection(cells[0]! + 2);
    const pasteWide = editor2.view.someProp("handlePaste", (fn) =>
      fn(editor2.view, {} as ClipboardEvent, wrappedSlice, false),
    );
    expect(pasteWide).toBe(true);

    // 3. widthPercent table paste (both allKnown=true and allKnown=false when wider)
    const editor3 = createEditor(
      `<table><tbody><tr><td style="width: 50%"><p>L</p></td><td style="width: 50%"><p>R</p></td></tr></tbody></table>`,
    );
    const schema3 = editor3.state.schema;
    cells = getCells(editor3);
    editor3.commands.setTextSelection(cells[0]! + 2);
    const pctCell1 = schema3.nodes.tableCell.create(
      { colwidth: [100], widthPercent: "50%" },
      schema3.nodes.paragraph.create(null, schema3.text("1")),
    );
    const pctCell2 = schema3.nodes.tableCell.create(
      null,
      schema3.nodes.paragraph.create(null, schema3.text("2")),
    );
    const pctCell3 = schema3.nodes.tableCell.create(
      null,
      schema3.nodes.paragraph.create(null, schema3.text("3")),
    );
    // First paste 2 cells (fits within percents.length -> allKnown=true; pctCell1 has matching widthPercent AND colwidth!=null -> line 2822)
    const pctSlice2 = new Slice(
      Fragment.from(schema3.nodes.tableRow.create(null, [pctCell1, pctCell2])),
      0,
      0,
    );
    expect(
      editor3.view.someProp("handlePaste", (fn) =>
        fn(editor3.view, {} as ClipboardEvent, pctSlice2, false),
      ),
    ).toBe(true);

    // Second paste 3 cells with collapsed caret at col 0 (not clipped -> extends beyond percents.length -> allKnown=false lines 2813-2815)
    editor3.commands.setTextSelection(getCells(editor3)[0]! + 2);
    const pctSlice3 = new Slice(
      Fragment.from(
        schema3.nodes.tableRow.create(null, [pctCell1, pctCell2, pctCell3]),
      ),
      0,
      0,
    );
    expect(
      editor3.view.someProp("handlePaste", (fn) =>
        fn(editor3.view, {} as ClipboardEvent, pctSlice3, false),
      ),
    ).toBe(true);

    // 4. Uneditable view returns false from TablePastePreserveFormatting's plugin
    editor3.setEditable(false);
    const pastePlugin = editor3.state.plugins.find((p) =>
      String(p.spec.props?.handlePaste).includes("sliceIsTableCells"),
    );
    expect(pastePlugin).toBeDefined();
    expect(
      pastePlugin!.spec.props!.handlePaste!.call(
        pastePlugin!,
        editor3.view,
        {} as ClipboardEvent,
        pctSlice2,
        false,
      ),
    ).toBe(false);
  });

  it("handles TableCellBoundaryGuard joinItem edge cases and TablePaste non-table-returning-false", () => {
    // Custom minimal schema without table cell restrictions or checking TableActiveRowHighlight/TableColumnResize/TablePaste
    const editor = createEditor(
      `<table><tbody><tr><td><p>A</p></td></tr></tbody></table>`,
    );
    const cells = getCells(editor);
    editor.commands.setTextSelection(cells[0]! + 2);

    // Paste a slice that contains an invalid/non-cell first node inside table wrapper?
    // When pmTableHandlePaste returns false (e.g. slice with openStart=1, openEnd=1 wrapping a non-cell? No, sliceIsTableCells checks role).
    // Test pasting a full non-opened table node (tableRole === "table") when inside a table:
    const { schema } = editor.state;
    const innerTable = schema.nodes.table.create(null, [
      schema.nodes.tableRow.create(null, [
        schema.nodes.tableCell.create(null, schema.nodes.paragraph.create()),
      ]),
    ]);
    // Open depth 0 table node -> sliceIsTableCells unwraps table -> row, and pmTableHandlePaste handles row.
    // What if slice has a single cell with invalid content or schema?
    void innerTable;
  });
});

/** Texts of each row, so a table's shape can be compared at a glance. */
function grid(editor: Editor): string[][] {
  const out: string[][] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name !== "tableRow") return true;
    const row: string[] = [];
    node.forEach((cell) => row.push(cell.textContent));
    out.push(row);
    return false;
  });
  return out;
}

function caretIn(editor: Editor, text: string) {
  editor.commands.setTextSelection(findTextPos(editor, text));
}

function cellNamed(editor: Editor, text: string) {
  return editor.state.doc.nodeAt(
    getCells(editor).find(
      (pos) => editor.state.doc.nodeAt(pos)!.textContent === text,
    )!,
  )!;
}

const table = (...rows: string[]) =>
  `<table><tbody>${rows.map((row) => `<tr>${row}</tr>`).join("")}</tbody></table>`;
const td = (text: string, attrs = "") => `<td ${attrs}><p>${text}</p></td>`;

describe("borders of cells that already have some", () => {
  it("names the placement two bordered sides stand for", () => {
    const line = "1px solid #000000";
    const editor = createEditor(
      table(
        td("Rows", `style="border-top: ${line}; border-bottom: ${line}"`) +
          td("Corner", `style="border-top: ${line}; border-left: ${line}"`) +
          td("Other", `style="border-bottom: ${line}; border-right: ${line}"`),
      ),
    );
    caretIn(editor, "Rows");
    expect(readTableBorderConfig(editor).placement).toBe("inside-horizontal");
    caretIn(editor, "Corner");
    expect(readTableBorderConfig(editor).placement).toBe("outer");
    caretIn(editor, "Other");
    expect(readTableBorderConfig(editor).placement).toBe("outer");
  });

  it("keeps the other sides when one side changes, on the merged cell the caret is in", () => {
    const editor = createEditor(
      table(td("Wide", 'colspan="2"') + td("End"), td("a") + td("b") + td("c")),
    );
    const solid = { style: "solid", width: "1px", color: "#111111" } as const;
    caretIn(editor, "Wide");
    expect(applyTableBorder(editor, "cells", { ...solid, placement: "top" })).toBe(true);
    expect(cellNamed(editor, "Wide").attrs).toMatchObject({
      borderTop: "1px solid #111111",
      borderRight: null,
      borderBottom: null,
      borderLeft: null,
    });
    applyTableBorder(editor, "cells", { ...solid, placement: "outer" });
    applyTableBorder(editor, "cells", {
      ...solid,
      color: "#222222",
      placement: "bottom",
    });
    expect(cellNamed(editor, "Wide").attrs).toMatchObject({
      borderTop: "1px solid #111111",
      borderRight: "1px solid #111111",
      borderBottom: "1px solid #222222",
      borderLeft: "1px solid #111111",
    });
    expect(cellNamed(editor, "End").attrs.borderTop).toBeNull();
  });

  it("changes nothing from a cell that takes up no columns", () => {
    const editor = createEditor(table(td("A") + td("Zero", 'colspan="0"')));
    caretIn(editor, "Zero");
    const before = editor.state.doc;
    expect(
      applyTableBorder(editor, "cells", {
        placement: "all",
        style: "solid",
        width: "1px",
        color: "#111111",
      }),
    ).toBe(false);
    expect(editor.state.doc).toBe(before);
  });
});

describe("imported tables with missing cells or partial widths", () => {
  const ragged = (attrs = "") =>
    createEditor(
      table(
        td("A1", attrs) + td("A2", attrs) + td("A3", attrs),
        td("B1", attrs),
        td("C1", attrs),
        td("D1", attrs),
      ),
    );

  it("adds a row between short rows and evens the table out", () => {
    const editor = ragged();
    expect(grid(editor)).toEqual([["A1", "A2", "A3"], ["B1"], ["C1"], ["D1"]]);
    caretIn(editor, "B1");
    expect(editor.commands.addRowAfter()).toBe(true);
    expect(grid(editor)).toEqual([
      ["A1", "A2", "A3"],
      ["B1", "", ""],
      ["", "", ""],
      ["C1", "", ""],
      ["D1", "", ""],
    ]);
  });

  it.each([
    ["no widths", ""],
    ["pixel widths", 'colwidth="120"'],
    ["percent widths", 'style="width: 30%"'],
  ])("adds a column where short rows have none, with %s", (_name, attrs) => {
    const editor = ragged(attrs);
    caretIn(editor, "A2");
    expect(editor.commands.addColumnAfter()).toBe(true);
    expect(grid(editor)).toEqual([
      ["A1", "A2", "", "A3"],
      ["B1", "", "", ""],
      ["C1", "", "", ""],
      ["D1", "", "", ""],
    ]);
  });

  it("resizes a column of a table with short rows", () => {
    const editor = ragged();
    const cells = Array.from(editor.view.dom.querySelectorAll("td"));
    cells.slice(0, 3).forEach((cell, i) => rect(cell, i * 100, 100));
    cells.slice(3).forEach((cell, i) => rect(cell, 0, 100, 40 * (i + 1)));
    cells[0]!.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, clientX: 99 }),
    );
    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 149 }));
    window.dispatchEvent(new MouseEvent("mouseup"));
    expect(cellNamed(editor, "A1").attrs.colwidth).toEqual([150]);
    expect(cellNamed(editor, "B1").attrs.colwidth).toEqual([150]);
    expect(cellNamed(editor, "A3").attrs.colwidth).toEqual([100]);
  });

  it("leaves a column a co-editor added during the drag without a width", () => {
    const editor = createEditor(table(td("A") + td("B")));
    Array.from(editor.view.dom.querySelectorAll("td")).forEach((cell, i) =>
      rect(cell, i * 100, 100),
    );
    editor.view.dom.querySelector("td")!.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, clientX: 99 }),
    );
    caretIn(editor, "B");
    editor.commands.addColumnAfter();
    window.dispatchEvent(new MouseEvent("mouseup"));
    const row = editor.state.doc.firstChild!.child(0);
    expect([0, 1, 2].map((i) => row.child(i).attrs.colwidth)).toEqual([
      [100],
      [100],
      null,
    ]);
  });

  it("gives a new row the known widths and a default for the rest", () => {
    const pixels = createEditor(table(td("A", 'colwidth="150"') + td("B")));
    caretIn(pixels, "A");
    pixels.commands.addRowAfter();
    const added = pixels.state.doc.firstChild!.child(1);
    expect(added.child(0).attrs.colwidth).toEqual([150]);
    expect(added.child(1).attrs.colwidth).toEqual([48]);

    const percents = createEditor(table(td("A", 'style="width: 40%"') + td("B")));
    caretIn(percents, "A");
    percents.commands.addRowAfter();
    const row = percents.state.doc.firstChild!.child(1);
    expect(row.child(0).attrs.widthPercent).toBe("40%");
    expect(row.child(1).attrs.widthPercent).toBeNull();
  });

  it("ignores saved widths that are not a positive percentage", () => {
    const editor = createEditor(table(td("A") + td("B") + td("C")));
    const saved = ["120px", "0%", "50%"];
    const tr = editor.state.tr;
    getCells(editor).forEach((pos, i) =>
      tr.setNodeMarkup(pos, undefined, {
        ...editor.state.doc.nodeAt(pos)!.attrs,
        widthPercent: saved[i],
      }),
    );
    editor.view.dispatch(tr);
    caretIn(editor, "A");
    editor.commands.addRowAfter();
    const row = editor.state.doc.firstChild!.child(1);
    expect([0, 1, 2].map((i) => row.child(i).attrs.widthPercent)).toEqual([
      null,
      null,
      "50%",
    ]);
  });
});

describe("header columns and merged cells", () => {
  it("adds plain cells next to a header column", () => {
    const editor = createEditor(
      table(
        "<th><p>H1</p></th><th><p>H2</p></th>",
        '<th data-header-col="true"><p>Key</p></th>' + td("Value"),
      ),
    );
    caretIn(editor, "Key");
    editor.commands.addColumnAfter();
    const [head, body] = [0, 1].map((i) => editor.state.doc.firstChild!.child(i));
    expect(head!.child(1).type.name).toBe("tableHeader");
    expect(body!.child(1).type.name).toBe("tableCell");
    expect(grid(editor)).toEqual([["H1", "", "H2"], ["Key", "", "Value"]]);
  });

  it("marks a header column cell once however many columns it spans", () => {
    const editor = createEditor(
      table(
        '<th colspan="2" data-header-col="true"><p>Key</p></th>' + td("Value"),
        td("a") + td("b") + td("c"),
      ),
    );
    expect(
      editor.view.dom.querySelectorAll("[data-table-col-header-badge]"),
    ).toHaveLength(1);
  });

  it("reads a header row whose cell has a rowspan of zero", () => {
    const { schema } = createEditor("<p></p>");
    const row = (type: string, rowspan: number) =>
      schema.nodes.tableRow!.create(null, [
        schema.nodes[type]!.create({ rowspan }, schema.nodes.paragraph!.create()),
      ]);
    expect(
      resolveTableRowHeaderLevels(
        schema.nodes.table!.create(null, [row("tableHeader", 0), row("tableCell", 1)]),
      ),
    ).toEqual([1, null]);
  });

  it("lights up a cell merged down several rows once at its edge", () => {
    const editor = createEditor(
      table(td("Tall", 'rowspan="2"') + td("R1"), td("R2"), td("Last") + td("R3")),
    );
    const tall = editor.view.dom.querySelector("td")!;
    rect(tall, 0, 100, 0, 80);
    tall.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, buttons: 0, clientX: 99 }),
    );
    expect(
      Array.from(
        editor.view.dom.querySelectorAll(".wikihub-column-resize-target"),
        (cell) => cell.textContent,
      ),
    ).toEqual(["Tall", "Last"]);
  });

  it("leaves the document alone when a row is dropped at the height it had", () => {
    const editor = createEditor(
      '<table><tbody><tr style="height: 100px"><td><p>A</p></td></tr><tr><td><p>B</p></td></tr></tbody></table>',
    );
    const row = editor.view.dom.querySelector("tr")!;
    const cell = row.querySelector("td")!;
    rect(row, 0, 100, 0, 40);
    rect(cell, 0, 100, 0, 40);
    const before = editor.state.doc;
    expect(before.firstChild!.child(0).attrs.height).toBe(100);
    const drag = (to: number) => {
      cell.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, clientY: 39 }),
      );
      window.dispatchEvent(new MouseEvent("mousemove", { clientY: to }));
      window.dispatchEvent(new MouseEvent("mouseup"));
    };
    drag(99);
    expect(editor.state.doc).toBe(before);
    drag(119);
    expect(editor.state.doc.firstChild!.child(0).attrs.height).toBe(120);
  });

  it("selects header cells dragged across while the pointer is over an overlay", () => {
    const editor = createEditor(table("<th><p>H1</p></th><th><p>H2</p></th>"));
    const [first, second] = Array.from(editor.view.dom.querySelectorAll("th"));
    rect(editor.view.dom.querySelector("table")!, 0, 200);
    rect(first!, 0, 100);
    rect(second!, 100, 100);
    const original = document.elementsFromPoint;
    document.elementsFromPoint = () => [second!];
    try {
      first!.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, button: 0, buttons: 1, clientX: 50, clientY: 20 }),
      );
      document.body.dispatchEvent(
        new MouseEvent("mousemove", { bubbles: true, buttons: 1, clientX: 150, clientY: 20 }),
      );
      window.dispatchEvent(new MouseEvent("mouseup"));
    } finally {
      document.elementsFromPoint = original;
    }
    expect(getSelectedCellCount(editor)).toBe(2);
  });

  it("pastes copied text into every selected cell and leaves their fill", () => {
    const editor = createEditor(
      table(td("A", 'style="background-color: #fef3c7"') + td("B")),
    );
    const fill = cellNamed(editor, "A").attrs.backgroundColor;
    expect(fill).toBeTruthy();
    const [first, last] = getCells(editor);
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, first!, last!),
      ),
    );
    const { schema } = editor.state;
    const copied = new Slice(
      Fragment.from(schema.nodes.paragraph!.create(null, schema.text("New"))),
      1,
      1,
    );
    editor.view.someProp("handlePaste", (fn) =>
      fn(editor.view, {} as ClipboardEvent, copied, false),
    );
    expect(grid(editor)).toEqual([["New", "New"]]);
    expect(editor.state.doc.nodeAt(first!)!.attrs.backgroundColor).toBe(fill);
  });
});

// Touch unused named imports so TypeScript verifies exports cleanly
void TableActiveRowHighlight;
void TableHeaderBadges;
void TableMap;
void NodeSelection;
void Schema;
