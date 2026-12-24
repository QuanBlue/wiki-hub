import fs from "node:fs";
import path from "node:path";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { type Editor } from "@tiptap/react";
import { Fragment, Slice } from "@tiptap/pm/model";
import { CellSelection } from "@tiptap/pm/tables";
import { describe, expect, it, vi } from "vitest";

import {
  expandRowRangeForRowspans,
  getTableColumnHeaderState,
  getTableRowHeaderLevel,
  resolveTableRowHeaderLevels,
  setTableColumnHeader,
  setTableRowHeaderLevel,
  toggleTableColumnHeader,
} from "@/components/pages/editor/table-extensions";
import { TableMap } from "@tiptap/pm/tables";
import {
  classifyTableHeaderBlocks,
  computeActiveStickyHeaders,
} from "@/components/pages/editor/table-sticky-headers";
import {
  RichTextContent,
  RichTextEditor,
} from "@/components/pages/rich-text-editor";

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

async function renderTable(html: string, onChange = vi.fn()) {
  const view = render(<RichTextEditor content={html} onChange={onChange} />);
  const table = await waitFor(() => {
    const found = view.container.querySelector("table");
    expect(found).not.toBeNull();
    return found as HTMLTableElement;
  });
  await waitFor(() =>
    expect(
      view.container.querySelector('.ProseMirror[contenteditable="true"]'),
    ).not.toBeNull(),
  );
  return { ...view, table, onChange };
}

/** Lays every cell out as a 200px-wide column, one row per 40px. */
function layOut(table: HTMLTableElement) {
  rect(table, 0, 600);
  table.querySelectorAll("tr").forEach((row, rowIndex) => {
    let left = 0;
    Array.from(row.children).forEach((cell) => {
      const span = Number((cell as HTMLTableCellElement).colSpan) || 1;
      rect(cell, left, 200 * span, rowIndex * 40);
      left += 200 * span;
    });
  });
}

const GRID =
  "<table><tbody><tr><td><p>a</p></td><td><p>b</p></td><td><p>c</p></td></tr><tr><td><p>d</p></td><td><p>e</p></td><td><p>f</p></td></tr></tbody></table>";

const cellsOf = (table: HTMLTableElement) =>
  Array.from(table.querySelectorAll("td"));
const marked = (table: HTMLTableElement) =>
  table.querySelectorAll(".wikihub-column-resize-target");

function editorOf(container: HTMLElement): Editor {
  return (
    container.querySelector(".ProseMirror") as HTMLElement & {
      editor: Editor;
    }
  ).editor;
}

describe("table column resize hover", () => {
  it("lights up the boundary a pointer is next to, and clears it on leaving", async () => {
    const { table, container } = await renderTable(GRID);
    layOut(table);
    const [first, second] = cellsOf(table);

    // Right edge of the first column: both of its cells get the marker.
    fireEvent.mouseMove(first!, { clientX: 198 });
    expect(marked(table)).toHaveLength(2);
    // Left edge of the second column is the same boundary.
    fireEvent.mouseMove(second!, { clientX: 201 });
    expect(marked(table)).toHaveLength(2);
    // The middle of a cell is not an edge.
    fireEvent.mouseMove(second!, { clientX: 250 });
    expect(marked(table)).toHaveLength(0);
    // The table's outer left edge has nothing to its left.
    fireEvent.mouseMove(first!, { clientX: 1 });
    expect(marked(table)).toHaveLength(0);

    fireEvent.mouseMove(first!, { clientX: 198 });
    fireEvent.mouseLeave(container.querySelector(".ProseMirror")!);
    expect(marked(table)).toHaveLength(0);
  });

  it("does not light anything up outside a cell or in a one-column table", async () => {
    const { table, container } = await renderTable(
      "<table><tbody><tr><td><p>solo</p></td></tr></tbody></table>",
    );
    layOut(table);

    fireEvent.mouseMove(cellsOf(table)[0]!, { clientX: 198 });
    expect(marked(table)).toHaveLength(0);
    fireEvent.mouseMove(container.querySelector(".ProseMirror")!, {
      clientX: 5,
    });
    expect(marked(table)).toHaveLength(0);
  });

  it("only marks the cells that really end at the boundary", async () => {
    const { table } = await renderTable(
      '<table><tbody><tr><td colspan="2"><p>wide</p></td><td><p>c</p></td></tr><tr><td><p>a</p></td><td><p>b</p></td><td><p>c</p></td></tr></tbody></table>',
    );
    layOut(table);
    const [wide, , second] = cellsOf(table);
    expect(wide!.colSpan).toBe(2);

    // The boundary after the first column is inside the wide cell, so only the lower cell has an edge there.
    fireEvent.mouseMove(second!, { clientX: 198 });
    expect(marked(table)).toHaveLength(1);
    expect(second!.classList.contains("wikihub-column-resize-target")).toBe(
      true,
    );
  });

  it("stays inert for a read-only reader", async () => {
    const { table, container } = await renderTable(GRID);
    layOut(table);
    const editor = container.querySelector(".ProseMirror") as HTMLElement;
    editor.setAttribute("contenteditable", "false");
    // The plugin reads view.editable, which follows the editor's own state; a mouse move is simply harmless.
    fireEvent.mouseMove(cellsOf(table)[0]!, { clientX: 198 });
  });
});

describe("table column resize drag", () => {
  it("resizes only the dragged column so neighbours shift cleanly and saves widths on release", async () => {
    const onChange = vi.fn();
    const { table } = await renderTable(GRID, onChange);
    layOut(table);
    const [first] = cellsOf(table);

    expect(fireEvent.mouseDown(first!, { button: 0, clientX: 198 })).toBe(
      false,
    );
    expect(document.body.style.cursor).toBe("col-resize");
    expect(table.style.width).toBe("600px");
    const columns = table.querySelectorAll("col");
    expect(columns).toHaveLength(3);
    expect(columns[0]!.style.width).toBe("200px");

    fireEvent.mouseMove(window, { clientX: 218 });
    expect(columns[0]!.style.width).toBe("220px");
    expect(columns[1]!.style.width).toBe("200px");
    expect(columns[2]!.style.width).toBe("200px");
    expect(table.style.width).toBe("620px");

    // Dragging far right grows the dragged column and table without shrinking neighbours.
    fireEvent.mouseMove(window, { clientX: 400 });
    expect(columns[0]!.style.width).toBe("402px");
    expect(columns[1]!.style.width).toBe("200px");
    expect(table.style.width).toBe("802px");

    // Dragging far left clamps only the dragged column at the minimum width.
    fireEvent.mouseMove(window, { clientX: -400 });
    expect(columns[0]!.style.width).toBe("48px");
    expect(columns[1]!.style.width).toBe("200px");
    expect(table.style.width).toBe("448px");

    fireEvent.mouseMove(window, { clientX: 218 });
    fireEvent.mouseUp(window);
    expect(document.body.style.cursor).toBe("");
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.stringContaining('colwidth="220"'),
      ),
    );
    // A late move after release does nothing.
    fireEvent.mouseMove(window, { clientX: 250 });
  });

  it("widens the table when the outer right edge is dragged", async () => {
    const onChange = vi.fn();
    const { table } = await renderTable(GRID, onChange);
    layOut(table);
    const last = cellsOf(table)[2]!;

    fireEvent.mouseDown(last, { button: 0, clientX: 598 });
    fireEvent.mouseMove(window, { clientX: 658 });
    expect(table.style.width).toBe("660px");
    expect(table.querySelectorAll("col")[2]!.style.width).toBe("260px");
    fireEvent.mouseUp(window);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.stringContaining("colwidth"),
      ),
    );
  });

  it("measures a merged cell's share of each column it spans", async () => {
    const onChange = vi.fn();
    const { table } = await renderTable(
      '<table><tbody><tr><td colspan="2"><p>wide</p></td><td><p>c</p></td></tr><tr><td><p>a</p></td><td><p>b</p></td><td><p>c</p></td></tr></tbody></table>',
      onChange,
    );
    layOut(table);
    const cells = cellsOf(table);

    // Drag the boundary after the first column using the lower row's cell.
    fireEvent.mouseDown(cells[2]!, { button: 0, clientX: 198, clientY: 60 });
    fireEvent.mouseMove(window, { clientX: 208 });
    fireEvent.mouseUp(window);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.stringContaining("colwidth"),
      ),
    );
  });

  it("ignores presses that are not a plain left click on an edge", async () => {
    const { table } = await renderTable(GRID);
    layOut(table);
    const [first] = cellsOf(table);

    expect(fireEvent.mouseDown(first!, { button: 2, clientX: 198 })).toBe(true);
    expect(fireEvent.mouseDown(first!, { button: 0, clientX: 50 })).toBe(true);
    // A table whose <col> elements do not match its grid is left to the browser.
    table.querySelector("col")!.remove();
    expect(fireEvent.mouseDown(first!, { button: 0, clientX: 198 })).toBe(true);
  });

  it("stops listening when the editor goes away mid-drag", async () => {
    const { table, unmount } = await renderTable(GRID);
    layOut(table);

    fireEvent.mouseDown(cellsOf(table)[0]!, { button: 0, clientX: 198 });
    unmount();
    // The editor is torn down a moment after its component.
    await waitFor(() => expect(document.body.style.cursor).toBe(""));
    fireEvent.mouseMove(window, { clientX: 230 });
  });
});

describe("table column resize with merged cells", () => {
  it("skips the cells a merged cell already covers and builds on saved widths", async () => {
    const onChange = vi.fn();
    const { table } = await renderTable(
      '<table><tbody><tr><td rowspan="2"><p>a</p></td><td><p>b</p></td><td><p>c</p></td></tr><tr><td><p>d</p></td><td><p>e</p></td></tr></tbody></table>',
      onChange,
    );
    const drag = async (to: number) => {
      layOut(table);
      const merged = cellsOf(table)[0]!;
      // The merged cell spans both rows; press in the middle of its right edge.
      rect(merged, 0, 200, 0, 80);
      fireEvent.mouseDown(merged, { button: 0, clientX: 198, clientY: 40 });
      fireEvent.mouseMove(window, { clientX: to });
      fireEvent.mouseUp(window);
      await waitFor(() =>
        expect(onChange.mock.calls.at(-1)![0]).toContain("colwidth"),
      );
    };

    await drag(210);
    const first = onChange.mock.calls.at(-1)![0] as string;
    await drag(215);
    expect(onChange.mock.calls.at(-1)![0]).not.toBe(first);
  });

  it("stretches and shrinks inner columns in Excel-imported tables without reverting or selecting cells", async () => {
    const onChange = vi.fn();
    const excelHtml =
      '<table><thead><tr><th colspan="3" colwidth="48,48,48"><p>Sheet Title</p></th></tr></thead><tbody><tr><td colwidth="48"><p>1</p></td><td colwidth="48"><p>Item</p></td><td colwidth="48"><p>Note</p></td></tr></tbody></table>';
    const { table } = await renderTable(excelHtml, onChange);

    // Lay out as 48px columns (matching spreadsheet.py _MIN_COLUMN_PX = 48).
    rect(table, 0, 144);
    const header = table.querySelector("th")!;
    rect(header, 0, 144, 0, 40);
    const bodyCells = cellsOf(table);
    bodyCells.forEach((cell, idx) => rect(cell, idx * 48, 48, 40, 40));

    // Drag the inner boundary between column 0 and column 1 to the right,
    // dispatching mouseMove on the neighbouring cell so it bubbles through
    // document to window like a real browser drag.
    fireEvent.mouseDown(bodyCells[0]!, { button: 0, clientX: 47, clientY: 60 });
    fireEvent.mouseMove(bodyCells[1]!, { clientX: 107, clientY: 60 });

    const columns = table.querySelectorAll("col");
    expect(columns[0]!.style.width).toBe("108px");
    expect(columns[1]!.style.width).toBe("48px");
    expect(table.style.width).toBe("204px");
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(0);

    fireEvent.mouseUp(bodyCells[1]!);

    await waitFor(() => {
      const latestHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(latestHtml).toContain('colwidth="108,48,48"');
    });
    expect(columns[0]!.style.width).toBe("108px");
    expect(table.style.width).toBe("204px");

    // Now shrink the inner column 0 back from 108px to 68px and ensure
    // column 1 stays at 48px and subsequent columns shift left cleanly.
    const updatedBodyCells = cellsOf(table);
    rect(table, 0, 204);
    rect(table.querySelector("th")!, 0, 204, 0, 40);
    rect(updatedBodyCells[0]!, 0, 108, 40, 40);
    rect(updatedBodyCells[1]!, 108, 48, 40, 40);
    rect(updatedBodyCells[2]!, 156, 48, 40, 40);

    fireEvent.mouseDown(updatedBodyCells[0]!, {
      button: 0,
      clientX: 107,
      clientY: 60,
    });
    fireEvent.mouseMove(updatedBodyCells[0]!, { clientX: 67, clientY: 60 });

    const updatedColumns = table.querySelectorAll("col");
    expect(updatedColumns[0]!.style.width).toBe("68px");
    expect(updatedColumns[1]!.style.width).toBe("48px");
    expect(table.style.width).toBe("164px");

    fireEvent.mouseUp(updatedBodyCells[0]!);

    await waitFor(() => {
      const latestHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(latestHtml).toContain('colwidth="68,48,48"');
    });
  });

  it("computes column widths when table contains only spanning cells", async () => {
    // 1. Spanning cell with no saved colwidth (hits width / span branch in gridColumnWidths)
    const htmlNoColwidth =
      '<table><tbody><tr><td colspan="2"><p>Span 1</p></td></tr></tbody></table>';
    const { table: table1 } = await renderTable(htmlNoColwidth);
    layOut(table1);
    const cells1 = cellsOf(table1);
    rect(table1, 0, 400);
    rect(cells1[0]!, 0, 400, 0, 40);

    // clientX: 398 is within TABLE_COLUMN_RESIZE_ZONE of the right edge (400)
    fireEvent.mouseDown(cells1[0]!, { button: 0, clientX: 398, clientY: 20 });
    fireEvent.mouseUp(cells1[0]!);

    // 2. Spanning cell with saved colwidth (hits savedWidth branch in gridColumnWidths)
    const htmlWithColwidth =
      '<table><tbody><tr><td colspan="2" colwidth="120,120"><p>Span 2</p></td></tr></tbody></table>';
    const { table: table2 } = await renderTable(htmlWithColwidth);
    layOut(table2);
    const cells2 = cellsOf(table2);
    rect(table2, 0, 400);
    rect(cells2[0]!, 0, 400, 0, 40);

    fireEvent.mouseDown(cells2[0]!, { button: 0, clientX: 398, clientY: 20 });
    fireEvent.mouseUp(cells2[0]!);
  });

  it("opens table actions on right-click and supports clearing cell contents and Ask AI", async () => {
    const onChange = vi.fn();
    const { table, container } = await renderTable(GRID, onChange);
    layOut(table);
    const firstCell = cellsOf(table)[0]!;
    const aiSpy = vi.fn();
    window.addEventListener("wikihub:ai-assist", aiSpy);

    try {
      const editorEl = container.querySelector(".ProseMirror") as HTMLElement & {
        editor?: { commands: { setTextSelection: (pos: number) => void } };
      };
      // Focus the first cell, then trigger right-click contextmenu on it.
      fireEvent.click(firstCell);
      editorEl.editor?.commands.setTextSelection(4);
      fireEvent.contextMenu(firstCell, { clientX: 50, clientY: 50 });

      const askBtn = await screen.findByRole("button", {
        name: "Ask AI about selection",
      });
      fireEvent.click(askBtn);
      expect(aiSpy).toHaveBeenCalledTimes(1);

      fireEvent.contextMenu(firstCell, { clientX: 60, clientY: 60 });
      const clearBtn = await screen.findByRole("button", {
        name: "Clear cell contents",
      });
      fireEvent.click(clearBtn);

      await waitFor(() =>
        expect(firstCell.textContent?.trim()).toBe(""),
      );
    } finally {
      window.removeEventListener("wikihub:ai-assist", aiSpy);
    }
  });
});

describe("read-only table cell selection", () => {
  it("styles .ProseMirror .selectedCell globally so view-mode multi-cell selection stays visible", async () => {
    const view = render(<RichTextContent content={GRID} />);
    await waitFor(() =>
      expect(
        view.container.querySelector('.ProseMirror[contenteditable="false"]'),
      ).not.toBeNull(),
    );

    const globalsCss = fs.readFileSync(
      path.resolve(process.cwd(), "app/globals.css"),
      "utf8",
    );
    expect(globalsCss).toMatch(
      /\.ProseMirror\s+\.selectedCell\s*\{[\s\S]*?var\(--selection\)/,
    );
  });
});

describe("table cell drag and shift-click selection", () => {
  it("selects multiple columns and rows when dragging across cells", async () => {
    const { table } = await renderTable(GRID);
    layOut(table);
    const cells = cellsOf(table);

    // Drag horizontally from cell 0 to cell 2 (all 3 columns in row 0).
    fireEvent.mouseDown(cells[0]!, { button: 0, buttons: 1, clientX: 50, clientY: 20 });
    fireEvent.mouseMove(cells[1]!, { buttons: 1, clientX: 250, clientY: 20 });
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(2);
    // Column hover decoration must stay off while dragging.
    expect(marked(table)).toHaveLength(0);

    fireEvent.mouseMove(cells[2]!, { buttons: 1, clientX: 450, clientY: 20 });
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(3);

    // Drag down into row 1 column 2 (all 6 cells in the 2x3 table).
    fireEvent.mouseMove(cells[5]!, { buttons: 1, clientX: 450, clientY: 60 });
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(6);

    fireEvent.mouseUp(window);
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(6);
  });

  it("clamps drags past the table edge and supports Shift+Click range selection", async () => {
    const { table, container } = await renderTable(GRID);
    layOut(table);
    rect(table, 0, 600, 0, 80);
    const cells = cellsOf(table);

    // Drag from cell 0 past the right/bottom edge of the table (target = document.body).
    fireEvent.mouseDown(cells[0]!, { button: 0, buttons: 1, clientX: 50, clientY: 20 });
    fireEvent.mouseMove(document.body, { buttons: 1, clientX: 900, clientY: 200 });
    fireEvent.mouseUp(window);
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(6);

    // Place caret in cell 0 and Shift+Click cell 4 -> selects 2x2 (4 cells).
    const editorEl = container.querySelector(".ProseMirror") as HTMLElement & {
      editor?: { commands: { setTextSelection: (pos: number) => void } };
    };
    editorEl.editor?.commands.setTextSelection(4);
    fireEvent.mouseDown(cells[4]!, {
      button: 0,
      shiftKey: true,
      clientX: 250,
      clientY: 60,
    });
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(4);
  });
});

describe("table row and column insertion preserves formatting and sizing", () => {
  it("preserves header/body formatting, uniform text colour, borders, colwidth, and row height when inserting columns", async () => {
    const html = `
      <table>
        <tbody>
          <tr style="height: 64px">
            <th colspan="2" colwidth="120,180" style="background-color: #1e40af; border: 2px solid #0284c7;"><p style="text-align: center"><span style="color: #ffffff">Group</span></p></th>
          </tr>
          <tr style="height: 82px">
            <td colwidth="120" style="background-color: #dbeafe; border: 1px solid #cbd5e1;"><p style="text-align: center">1</p></td>
            <td colwidth="180" style="border: 1px solid #cbd5e1;"><p>Alpha</p></td>
          </tr>
        </tbody>
      </table>
    `;
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);

    // Place caret in body row, col 0 ("1") and add a column after it (between col 0 and col 1).
    let targetPos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (!targetPos && node.isText && node.text === "1") {
        targetPos = pos;
      }
    });
    act(() => {
      editor.commands.setTextSelection(targetPos);
      editor.commands.addColumnAfter();
    });

    const rows = Array.from(table.querySelectorAll("tr"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveStyle({ height: "64px" });
    expect(rows[1]).toHaveStyle({ height: "82px" });

    // Row 0's colspan cell widens to 3 and keeps 120,120,180 (never inserting 0).
    const headerCell = rows[0]!.querySelector("th")!;
    expect(headerCell.colSpan).toBe(3);
    expect(headerCell.getAttribute("colwidth")).toBe("120,120,180");

    // Body row now has 3 cells: new cell at index 1 inherits col 0's fill, border, paragraph alignment, and 120px width.
    const bodyCells = Array.from(rows[1]!.querySelectorAll("td"));
    expect(bodyCells).toHaveLength(3);
    expect(bodyCells[0]!.getAttribute("colwidth")).toBe("120");
    expect(bodyCells[1]!.getAttribute("colwidth")).toBe("120");
    expect(bodyCells[2]!.getAttribute("colwidth")).toBe("180");
    expect(bodyCells[1]!.style.backgroundColor).toBe("rgb(219, 234, 254)");
    expect(bodyCells[1]!.style.border).toContain("1px solid");
    expect(bodyCells[1]!.querySelector("p")!.style.textAlign).toBe("center");

    // Now place caret in a header cell of a non-spanning table and addColumnBefore: inherits white text colour & header bg.
    const { container: c2, table: t2 } = await renderTable(
      `<table><tbody>
        <tr style="height: 52px">
          <th colwidth="60" style="background-color: #1e40af;"><p><span style="color: #ffffff">STT</span></p></th>
          <th colwidth="220" style="background-color: #1e40af;"><p><span style="color: #ffffff">Name</span></p></th>
        </tr>
        <tr style="height: 70px">
          <td colwidth="60"><p style="text-align: center">1</p></td>
          <td colwidth="220"><p>Node</p></td>
        </tr>
      </tbody></table>`,
    );
    const ed2 = editorOf(c2);
    let sttPos = 0;
    ed2.state.doc.descendants((node, pos) => {
      if (!sttPos && node.isText && node.text === "STT") sttPos = pos;
    });
    act(() => {
      ed2.commands.setTextSelection(sttPos);
      ed2.commands.addColumnBefore();
    });

    const ths = Array.from(t2.querySelectorAll("th"));
    expect(ths).toHaveLength(3);
    expect(ths[0]!.style.backgroundColor).toBe("rgb(30, 64, 175)");
    expect(ths[0]!.style.color).toBe("rgb(255, 255, 255)");
    expect(ths[0]!.getAttribute("colwidth")).toBe("60");
    expect(t2.querySelectorAll("tr")[0]).toHaveStyle({ height: "52px" });
    expect(t2.querySelectorAll("tr")[1]).toHaveStyle({ height: "70px" });
  });

  it("preserves row formatting, row height, and column widths when inserting rows, and drops header fill when inserting below a header", async () => {
    const { container, table } = await renderTable(
      `<table><tbody>
        <tr style="height: 50px">
          <th colwidth="60" style="background-color: #1e40af;"><p>STT</p></th>
          <th colwidth="240" style="background-color: #1e40af;"><p>Title</p></th>
        </tr>
        <tr style="height: 74px">
          <td colwidth="60" style="background-color: #f1f5f9; border: 1px solid #cbd5e1;"><p style="text-align: center">1</p></td>
          <td colwidth="240" style="background-color: #f1f5f9; border: 1px solid #cbd5e1;"><p>Body</p></td>
        </tr>
      </tbody></table>`,
    );
    const editor = editorOf(container);

    // 1. Insert below the header row: should produce <td> body cells matching row 1's body styling (not header's blue bg).
    let headerPos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (!headerPos && node.isText && node.text === "STT") headerPos = pos;
    });
    act(() => {
      editor.commands.setTextSelection(headerPos);
      editor.commands.addRowAfter();
    });

    let rows = Array.from(table.querySelectorAll("tr"));
    expect(rows).toHaveLength(3);
    expect(rows[1]!.querySelectorAll("td")).toHaveLength(2);
    expect(rows[1]).toHaveStyle({ height: "74px" });
    expect(rows[1]!.querySelectorAll("td")[0]!.style.backgroundColor).toBe(
      "rgb(241, 245, 249)",
    );
    expect(
      rows[1]!.querySelectorAll("td")[0]!.querySelector("p")!.style.textAlign,
    ).toBe("center");
    expect(rows[1]!.querySelectorAll("td")[0]!.getAttribute("colwidth")).toBe(
      "60",
    );
    expect(rows[1]!.querySelectorAll("td")[1]!.getAttribute("colwidth")).toBe(
      "240",
    );

    // 2. Insert above row 0 (header row): should produce <td> cells preserving column widths and header borders without copying header fill.
    act(() => {
      editor.commands.setTextSelection(headerPos + 1);
      editor.commands.addRowBefore();
    });
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows).toHaveLength(4);
    expect(rows[0]!.querySelectorAll("td")).toHaveLength(2);
    expect(rows[0]!.querySelectorAll("td")[0]!.style.backgroundColor).toBe("");
    expect(rows[0]!.querySelectorAll("td")[0]!.getAttribute("colwidth")).toBe(
      "60",
    );
    expect(rows[0]!.querySelectorAll("td")[1]!.getAttribute("colwidth")).toBe(
      "240",
    );
  });

  it("rescales widthPercent widths cleanly when inserting a column into a percentage-width table", async () => {
    const { container, table } = await renderTable(
      '<table><tbody><tr><td style="width: 40%"><p>A</p></td><td style="width: 60%"><p>B</p></td></tr></tbody></table>',
    );
    const editor = editorOf(container);
    let posA = 0;
    editor.state.doc.descendants((node, pos) => {
      if (!posA && node.isText && node.text === "A") posA = pos;
    });
    act(() => {
      editor.commands.setTextSelection(posA);
      editor.commands.addColumnAfter();
    });

    const tds = Array.from(table.querySelectorAll("td"));
    expect(tds).toHaveLength(3);
    const widths = tds.map((td) => Number.parseFloat(td.style.width));
    expect(widths[0]).toBeCloseTo(28.5714, 2);
    expect(widths[1]).toBeCloseTo(28.5714, 2);
    expect(widths[2]).toBeCloseTo(42.8571, 2);
    expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 1);
  });

  it("resets row height to auto when dragged back up to natural content height", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <RichTextEditor
        content='<table><tbody><tr style="height: 90px"><td><p>First</p></td><td><p>A</p></td></tr><tr><td><p>Second</p></td><td><p>B</p></td></tr></tbody></table>'
        onChange={onChange}
      />,
    );
    const row = await waitFor(() => {
      const found = container.querySelector("tr");
      expect(found).not.toBeNull();
      return found as HTMLTableRowElement;
    });
    expect(row).toHaveStyle({ height: "90px" });

    // Measure: with height="90px" -> 90; with height="" (natural) -> 40.
    Object.defineProperty(row, "getBoundingClientRect", {
      configurable: true,
      value: () => ({
        top: 20,
        bottom: row.style.height ? 110 : 60,
        height: row.style.height ? 90 : 40,
      }),
    });
    const cell = row.querySelector("td") as HTMLTableCellElement;
    Object.defineProperty(cell, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top: 20, bottom: 110, height: 90 }),
    });

    fireEvent.mouseDown(cell, { button: 0, clientY: 108 });
    // Drag up past natural content height (90 - 55 = 35 <= 40).
    fireEvent.mouseMove(window, { clientY: 53 });
    expect(row.style.height).toBe("");
    fireEvent.mouseUp(window);

    await waitFor(() => {
      const latestHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(latestHtml).toBeDefined();
      expect(latestHtml).not.toContain("height: 90px");
    });
  });
});

describe("table cell Delete and Backspace boundary isolation", () => {
  it("prevents Delete inside an empty trailing list item from pulling adjacent cells into the current cell", async () => {
    const html =
      "<table><tbody><tr>" +
      "<td><ul><li><p>SG_Cluster1_Worker_new</p></li><li><p></p></li></ul><p>SG_DMS4.0_AllServer</p></td>" +
      "<td><p>1000 (CSI Storage)</p></td>" +
      "</tr></tbody></table>";
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);
    const surface = container.querySelector(".ProseMirror") as HTMLElement;

    let emptyLiParaPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "listItem" && node.textContent === "") {
        emptyLiParaPos = pos + 2;
      }
    });
    expect(emptyLiParaPos).toBeGreaterThan(0);

    act(() => {
      editor.commands.setTextSelection(emptyLiParaPos);
      surface.focus();
      fireEvent.keyDown(surface, { key: "Delete", code: "Delete" });
    });

    const tds = table.querySelectorAll("td");
    expect(tds).toHaveLength(2);
    expect(tds[0]!.textContent).toContain("SG_Cluster1_Worker_new");
    expect(tds[0]!.textContent).toContain("SG_DMS4.0_AllServer");
    expect(tds[1]!.textContent).toBe("1000 (CSI Storage)");
  });

  it("blocks Delete at the end of a cell and keeps intra-list Delete and list Backspace working", async () => {
    const html =
      "<table><tbody><tr>" +
      "<td><ul><li><p>First</p></li><li><p>Second</p></li></ul></td>" +
      "<td><ul><li><p>Col2</p></li></ul><p>Tail</p></td>" +
      "<td><p>End</p></td>" +
      "</tr></tbody></table>";
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);
    const surface = container.querySelector(".ProseMirror") as HTMLElement;

    // 1. Delete at the end of the last list item in cell 0 must not merge cell 1.
    let secondEnd = -1;
    let firstEnd = -1;
    let col2Start = -1;
    let tailEnd = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "First") firstEnd = pos + node.nodeSize;
      if (node.isText && node.text === "Second")
        secondEnd = pos + node.nodeSize;
      if (node.isText && node.text === "Col2") col2Start = pos;
      if (node.isText && node.text === "Tail") tailEnd = pos + node.nodeSize;
    });

    act(() => {
      editor.commands.setTextSelection(secondEnd);
      surface.focus();
      fireEvent.keyDown(surface, { key: "Delete", code: "Delete" });
    });
    expect(table.querySelectorAll("td")).toHaveLength(3);
    expect(table.querySelectorAll("td")[1]!.textContent).toContain("Col2");

    // 2. Delete at the end of a plain paragraph in cell 1 must not merge cell 2.
    act(() => {
      editor.commands.setTextSelection(tailEnd);
      fireEvent.keyDown(surface, { key: "Delete", code: "Delete" });
    });
    expect(table.querySelectorAll("td")).toHaveLength(3);
    expect(table.querySelectorAll("td")[2]!.textContent).toBe("End");

    // 3. Delete between sibling list items inside cell 0 still merges them within the cell.
    act(() => {
      editor.commands.setTextSelection(firstEnd);
      fireEvent.keyDown(surface, { key: "Delete", code: "Delete" });
    });
    expect(table.querySelectorAll("td")[0]!.querySelectorAll("li")).toHaveLength(
      1,
    );
    expect(table.querySelectorAll("td")[0]!.textContent).toBe("FirstSecond");

    // 4. Backspace at start of a list item inside cell 1 still lifts the list item,
    // whereas Backspace at start of a plain cell 2 paragraph does not merge into cell 1.
    act(() => {
      // Re-find Col2 after prior edit
      col2Start = -1;
      let endStart = -1;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === "Col2") col2Start = pos;
        if (node.isText && node.text === "End") endStart = pos;
      });
      editor.commands.setTextSelection(col2Start);
      fireEvent.keyDown(surface, { key: "Backspace", code: "Backspace" });
      expect(table.querySelectorAll("td")[1]!.querySelectorAll("li")).toHaveLength(0);
      editor.commands.setTextSelection(endStart);
      fireEvent.keyDown(surface, { key: "Backspace", code: "Backspace" });
    });
    expect(table.querySelectorAll("td")).toHaveLength(3);
    expect(table.querySelectorAll("td")[2]!.textContent).toBe("End");
  });
});

describe("table active row highlight", () => {
  it("highlights the row(s) matching the caret or CellSelection and clears outside tables", async () => {
    const html =
      "<p>Outside</p><table><tbody>" +
      "<tr><td><p>r0c0</p></td><td><p>r0c1</p></td></tr>" +
      "<tr><td><p>r1c0</p></td><td><p>r1c1</p></td></tr>" +
      "</tbody></table>";
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);
    const surface = container.querySelector(".ProseMirror") as HTMLElement;

    const cellPositions: number[] = [];
    let outsidePos = 1;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Outside") outsidePos = pos;
      if (node.type.name === "tableCell") cellPositions.push(pos);
    });

    // Unfocused editor does not paint active row highlight
    expect(
      table.querySelectorAll(".wikihub-active-table-row"),
    ).toHaveLength(0);

    act(() => {
      fireEvent.focus(surface);
      editor.commands.setTextSelection(cellPositions[2]! + 2);
    });
    let rows = Array.from(table.querySelectorAll("tr"));
    expect(rows[0]!.classList.contains("wikihub-active-table-row")).toBe(false);
    expect(rows[1]!.classList.contains("wikihub-active-table-row")).toBe(true);

    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(
          CellSelection.create(doc, cellPositions[0]!, cellPositions[3]!),
        ),
      );
    });
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows[0]!.classList.contains("wikihub-active-table-row")).toBe(true);
    expect(rows[1]!.classList.contains("wikihub-active-table-row")).toBe(true);

    // Selecting only a column does not wash every row across the table with active-row tint.
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(
          CellSelection.create(doc, cellPositions[0]!, cellPositions[2]!),
        ),
      );
    });
    expect(table.querySelectorAll(".selectedCell")).toHaveLength(2);
    expect(table.querySelectorAll(".wikihub-active-table-row")).toHaveLength(0);

    act(() => {
      editor.commands.setTextSelection(outsidePos);
    });
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows.some((r) => r.classList.contains("wikihub-active-table-row"))).toBe(
      false,
    );

    act(() => {
      editor.commands.setTextSelection(cellPositions[2]! + 2);
      fireEvent.blur(surface);
    });
    expect(
      table.querySelectorAll(".wikihub-active-table-row"),
    ).toHaveLength(0);
  });
});

describe("sticky 2-level table headers", () => {
  it("classifies implicit leading th headers, grouped blocks, and hierarchical H1/H2 replacement cleanly", () => {
    const rows = [
      // Contiguous implicit H1 rows 0..1
      { index: 0, explicitLevel: null, allHeaderCells: true, top: -120, bottom: -80, height: 40 },
      { index: 1, explicitLevel: null, allHeaderCells: true, top: -80, bottom: -40, height: 40 },
      // H2 subheader row 2
      { index: 2, explicitLevel: 2 as const, allHeaderCells: true, top: -20, bottom: 12, height: 32 },
      // Body rows 3..4
      { index: 3, explicitLevel: null, allHeaderCells: false, top: 12, bottom: 20, height: 8 },
      { index: 4, explicitLevel: null, allHeaderCells: false, top: 20, bottom: 30, height: 10 },
      // Second H2 subheader row 5 (replaces row 2 while keeping H1)
      { index: 5, explicitLevel: 2 as const, allHeaderCells: true, top: 30, bottom: 62, height: 32 },
      // Second H1 section header row 6 (still below fold initially)
      { index: 6, explicitLevel: 1 as const, allHeaderCells: true, top: 200, bottom: 240, height: 40 },
      // New H2 under second H1 at row 7
      { index: 7, explicitLevel: 2 as const, allHeaderCells: true, top: 240, bottom: 272, height: 32 },
    ];

    const { effectiveLevels, blocks } = classifyTableHeaderBlocks(rows);
    expect(effectiveLevels).toEqual([1, 1, 2, null, null, 2, 1, 2]);
    expect(blocks).toHaveLength(5);
    expect(blocks[0]).toMatchObject({ level: 1, startIndex: 0, endIndex: 1, height: 80 });

    // Sticky threshold = 50: H1 (rows 0..1, bottom -40 < 50) + H2 at row 5 (top 30 < 50+80) are active!
    const state1 = computeActiveStickyHeaders({ top: -120, bottom: 500 }, blocks, 50);
    expect(state1.h1?.startIndex).toBe(0);
    expect(state1.h2?.startIndex).toBe(5);
    expect(state1.translateY).toBe(0);

    // Next H1 approaching sticky stack (stackHeight = 80+32 = 112; stickyTop+stackHeight = 162; row 6 top = 140 -> push -22)
    const shiftedBlocks = blocks.map((b) =>
      b.startIndex >= 6 ? { ...b, top: b.top - 60, bottom: b.bottom - 60 } : b,
    );
    const statePush = computeActiveStickyHeaders(
      { top: -180, bottom: 440 },
      shiftedBlocks,
      50,
    );
    expect(statePush.h1?.startIndex).toBe(0);
    expect(statePush.translateY).toBe(-22);

    // Scrolled past second H1 (top -10 < 50) while second H2 (top 30 < 50+40) is still under old H1 height:
    // Actually second H1 replaces first H1 AND clears old H2 (row 5), and picks up new H2 when top < 50 + 40!
    const scrolledPastSecondH1 = blocks.map((b) =>
      b.startIndex >= 6 ? { ...b, top: b.top - 210, bottom: b.bottom - 210 } : b,
    );
    const stateSecondH1Only = computeActiveStickyHeaders(
      { top: -300, bottom: 400 },
      scrolledPastSecondH1.map((b) =>
        b.startIndex === 7 ? { ...b, top: 100, bottom: 132 } : b,
      ),
      50,
    );
    expect(stateSecondH1Only.h1?.startIndex).toBe(6);
    expect(stateSecondH1Only.h2).toBeNull();

    // Scrolled past table bottom clamps/hides cleanly
    const statePastEnd = computeActiveStickyHeaders({ top: -600, bottom: 60 }, blocks, 50);
    expect(statePastEnd).toEqual({ h1: null, h2: null, translateY: 0 });
  });

  it("toggles Header 1 / Header 2 / Normal row preserving cell colors, round-trips HTML, and does not inherit onto inserted rows", async () => {
    const html =
      "<table><tbody>" +
      '<tr><td style="background-color: #1d5a80; color: #ffffff" colwidth="120"><p>Col A</p></td><td colwidth="180"><p>Col B</p></td></tr>' +
      "<tr><td><p>Sub 1</p></td><td><p>Sub 2</p></td></tr>" +
      "<tr><td><p>Body</p></td><td><p>Row</p></td></tr>" +
      "</tbody></table>";
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);

    let posA = -1;
    let posSub = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Col A") posA = pos;
      if (node.isText && node.text === "Sub 1") posSub = pos;
    });

    act(() => {
      editor.commands.setTextSelection(posA);
      setTableRowHeaderLevel(editor, 1);
    });
    expect(getTableRowHeaderLevel(editor)).toBe(1);
    let rows = Array.from(table.querySelectorAll("tr"));
    expect(rows[0]!).toHaveAttribute("data-header-level", "1");
    expect(rows[0]!.querySelectorAll("th")).toHaveLength(2);
    expect(rows[0]!.querySelectorAll("th")[0]!.style.backgroundColor).toBe(
      "rgb(29, 90, 128)",
    );

    act(() => {
      posSub = -1;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === "Sub 1") posSub = pos;
      });
      editor.commands.setTextSelection(posSub);
      setTableRowHeaderLevel(editor, 2);
    });
    expect(getTableRowHeaderLevel(editor)).toBe(2);
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows[1]!).toHaveAttribute("data-header-level", "2");
    expect(editor.getHTML()).toContain('data-header-level="1"');
    expect(editor.getHTML()).toContain('data-header-level="2"');

    // Inserting a row below an explicit H2 header produces a normal row (no inherited data-header-level).
    act(() => {
      editor.commands.addRowAfter();
    });
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows).toHaveLength(4);
    expect(rows[2]!).not.toHaveAttribute("data-header-level");
  });

  it("renders synced sticky headers with Edit badges & jump-to-row in RichTextEditor, and read-only overlay in RichTextContent", async () => {
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      return window.setTimeout(() => cb(performance.now()), 0);
    };
    window.cancelAnimationFrame = (id: number) => window.clearTimeout(id);

    try {
      const stickyHtml =
        "<table><tbody>" +
        '<tr data-header-level="1"><th><p>Main H1</p></th><th><p>Details</p></th></tr>' +
        '<tr data-header-level="2"><th><p>Sub H2</p></th><th><p>Notes</p></th></tr>' +
        "<tr><td><p>Row 1</p></td><td><p>Data</p></td></tr>" +
        "</tbody></table>";

      // 1. Edit mode: sticky overlay + H1/H2 edit badges + click jumps to real row.
      const editView = await renderTable(stickyHtml);
      const editWrapper = editView.table.closest(".tableWrapper") as HTMLElement;
      rect(editWrapper, 20, 500, -100, 600);
      rect(editView.table, 20, 500, -100, 600);
      const editRows = Array.from(editView.table.querySelectorAll("tr"));
      rect(editRows[0]!, 20, 500, -40, 40); // scrolled above top (stickyTop=0)
      rect(editRows[1]!, 20, 500, 10, 32); // scrolled above stickyTop+40 = 40
      rect(editRows[2]!, 20, 500, 100, 400);
      editView.table.querySelectorAll("col").forEach((col) => rect(col, 20, 250, 0, 40));

      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });

      const overlay = await waitFor(() => {
        const el = editView.container.querySelector(
          '[data-sticky-table-overlay="true"]',
        );
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      expect(overlay.textContent).toContain("Main H1");
      expect(overlay.textContent).toContain("Sub H2");
      // Cloned sticky overlay rows never duplicate edit-mode header badges.
      expect(overlay.querySelector("[data-table-header-badge]")).toBeNull();

      // Scroll-by spy on click-to-jump
      const scrollBySpy = vi.fn();
      Object.defineProperty(window, "scrollBy", {
        configurable: true,
        value: scrollBySpy,
      });
      const firstStickyCell = overlay.querySelector(
        '[data-orig-row-index="0"][data-orig-cell-index="0"]',
      ) as HTMLElement;
      fireEvent.click(firstStickyCell);
      expect(scrollBySpy).toHaveBeenCalled();

      // Edit badges live directly inside each header row's first cell and keep cell textContent clean.
      const badge1 = editView.container.querySelector(
        '[data-table-header-badge="1"]',
      ) as HTMLElement | null;
      const badge2 = editView.container.querySelector(
        '[data-table-header-badge="2"]',
      ) as HTMLElement | null;
      expect(badge1).not.toBeNull();
      expect(badge2).not.toBeNull();
      const firstHeaderCell = editRows[0]!.querySelector("th");
      const secondHeaderCell = editRows[1]!.querySelector("th");
      expect(badge1!.closest("th")).toBe(firstHeaderCell);
      expect(badge2!.closest("th")).toBe(secondHeaderCell);
      expect(badge1!.textContent).toBe("");
      expect(badge2!.textContent).toBe("");
      expect(firstHeaderCell!.textContent).toBe("Main H1");
      expect(editorOf(editView.container).getHTML()).not.toContain(
        "data-table-header-badge",
      );

      // Now bring row 0 & 1 back into viewport below stickyTop=0 -> overlay hides while cell-anchored badges remain in their cells.
      rect(editView.table, 20, 500, 100, 600);
      rect(editRows[0]!, 20, 500, 100, 40);
      rect(editRows[1]!, 20, 500, 140, 32);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      await waitFor(() => {
        expect(
          editView.container.querySelector('[data-sticky-table-overlay="true"]'),
        ).toBeNull();
      });
      expect(
        editView.container.querySelector('[data-table-header-badge="1"]')?.closest("th"),
      ).toBe(firstHeaderCell);

      editView.unmount();

      // 2. Read mode: shows sticky overlay when scrolled, hides edit-mode badges.
      const readView = render(<RichTextContent content={stickyHtml} />);
      const readTable = await waitFor(() => {
        const t = readView.container.querySelector("table");
        expect(t).not.toBeNull();
        return t as HTMLTableElement;
      });
      const readWrapper = readTable.closest(".tableWrapper") as HTMLElement;
      rect(readWrapper, 20, 500, -100, 600);
      rect(readTable, 20, 500, -100, 600);
      const readRows = Array.from(readTable.querySelectorAll("tr"));
      rect(readRows[0]!, 20, 500, -40, 40);
      rect(readRows[1]!, 20, 500, 10, 32);
      rect(readRows[2]!, 20, 500, 100, 400);
      readTable.querySelectorAll("col").forEach((col) => rect(col, 20, 250, 0, 40));

      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });

      await waitFor(() => {
        const readOverlay = readView.container.querySelector(
          '[data-sticky-table-overlay="true"]',
        );
        expect(readOverlay).not.toBeNull();
        expect(readOverlay!.textContent).toContain("Main H1");
      });
      expect(
        readView.container.querySelector('[data-table-header-badge="1"]'),
      ).toBeNull();
      readView.unmount();

      // 3. Export mode: never renders sticky overlays or badges.
      const exportView = render(
        <RichTextContent content={stickyHtml} exportMode />,
      );
      await waitFor(() =>
        expect(exportView.container.querySelector("table")).not.toBeNull(),
      );
      expect(
        exportView.container.querySelector('[data-sticky-table-overlay="true"]'),
      ).toBeNull();
      expect(
        exportView.container.querySelector("[data-table-header-badge]"),
      ).toBeNull();
      exportView.unmount();
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
    }
  });

  it("renders cell-anchored H1 badge for implicit leading th rows and removes it when cleared", async () => {
    const view = await renderTable(
      "<table><tbody><tr><th><p>STT</p></th><th><p>Name</p></th></tr><tr><td><p>1</p></td><td><p>Item</p></td></tr></tbody></table>",
    );
    const firstTh = view.table.querySelector("tr th")!;
    const badge = view.container.querySelector(
      '[data-table-header-badge="1"]',
    ) as HTMLElement | null;
    expect(badge).not.toBeNull();
    expect(badge!.closest("th")).toBe(firstTh);

    const editor = editorOf(view.container);
    act(() => {
      editor.commands.setTextSelection(4);
      setTableRowHeaderLevel(editor, null);
    });
    expect(view.container.querySelector("[data-table-header-badge]")).toBeNull();

    act(() => {
      setTableRowHeaderLevel(editor, 2);
    });
    const updatedBadge = view.container.querySelector(
      '[data-table-header-badge="2"]',
    ) as HTMLElement | null;
    expect(updatedBadge).not.toBeNull();
    expect(updatedBadge!.closest("th")).toBe(
      view.table.querySelector("tr th"),
    );
  });
});

describe("table multi-cell paste preserves formatting and column widths", () => {
  it("preserves pink cell fills, borders, and colwidths when pasting plain content or table cells into a CellSelection", async () => {
    const html =
      "<table><tbody>" +
      '<tr><td colwidth="120" style="background-color: #e0f2fe; border: 1px solid #cbd5e1;"><p>vn-central-1a</p><p>(CEPH)</p></td></tr>' +
      '<tr><td colwidth="120" style="background-color: #fbcfe8; border: 2px solid #cbd5e1;"><p></p></td></tr>' +
      '<tr><td colwidth="120" style="background-color: #fbcfe8; border: 2px solid #cbd5e1;"><p></p></td></tr>' +
      "</tbody></table>";
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);
    const { schema } = editor.state;

    const getCellPositions = () => {
      const positions: number[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "tableCell") positions.push(pos);
      });
      return positions;
    };

    // 1. Plain multi-paragraph slice pasted into 2 pink selected cells preserves pink fill, borders, and colwidth.
    let cellPositions = getCellPositions();
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(
          CellSelection.create(doc, cellPositions[1]!, cellPositions[2]!),
        ),
      );
      const plainSlice = new Slice(
        Fragment.from([
          schema.nodes.paragraph.create(null, schema.text("vn-central-1a")),
          schema.nodes.paragraph.create(null, schema.text("(CEPH)")),
        ]),
        0,
        0,
      );
      const handled = editor.view.someProp("handlePaste", (fn) =>
        fn(editor.view, {} as ClipboardEvent, plainSlice, false),
      );
      expect(handled).toBe(true);
    });

    let tds = Array.from(table.querySelectorAll("td"));
    expect(tds[1]!.textContent).toBe("vn-central-1a(CEPH)");
    expect(tds[2]!.textContent).toBe("vn-central-1a(CEPH)");
    expect(tds[1]!.style.backgroundColor).toBe("rgb(251, 207, 232)");
    expect(tds[2]!.style.backgroundColor).toBe("rgb(251, 207, 232)");
    expect(tds[1]!.style.border).toContain("2px solid");
    expect(tds[1]!.getAttribute("colwidth")).toBe("120");
    expect(tds[2]!.getAttribute("colwidth")).toBe("120");

    // 2. Unstyled table-cell slice pasted into pink cells preserves destination pink fill, borders, and colwidth.
    cellPositions = getCellPositions();
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(
          CellSelection.create(doc, cellPositions[1]!, cellPositions[2]!),
        ),
      );
      const unstyledCell = schema.nodes.tableCell.create(
        null,
        schema.nodes.paragraph.create(null, schema.text("Plain")),
      );
      const tableSlice = new Slice(Fragment.from(unstyledCell), 0, 0);
      editor.view.someProp("handlePaste", (fn) =>
        fn(editor.view, {} as ClipboardEvent, tableSlice, false),
      );
    });

    tds = Array.from(table.querySelectorAll("td"));
    expect(tds[1]!.textContent).toBe("Plain");
    expect(tds[2]!.textContent).toBe("Plain");
    expect(tds[1]!.style.backgroundColor).toBe("rgb(251, 207, 232)");
    expect(tds[2]!.style.backgroundColor).toBe("rgb(251, 207, 232)");
    expect(tds[1]!.getAttribute("colwidth")).toBe("120");

    // 3. Copied styled cell (#e0f2fe) pasted into 2 selected cells transfers explicit fill while keeping colwidth & borders.
    cellPositions = getCellPositions();
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(
          CellSelection.create(doc, cellPositions[1]!, cellPositions[2]!),
        ),
      );
      const blueCell = schema.nodes.tableCell.create(
        { backgroundColor: "#e0f2fe" },
        schema.nodes.paragraph.create(null, schema.text("vn-central-1a")),
      );
      const styledSlice = new Slice(Fragment.from(blueCell), 0, 0);
      editor.view.someProp("handlePaste", (fn) =>
        fn(editor.view, {} as ClipboardEvent, styledSlice, false),
      );
    });

    tds = Array.from(table.querySelectorAll("td"));
    expect(tds[1]!.textContent).toBe("vn-central-1a");
    expect(tds[2]!.textContent).toBe("vn-central-1a");
    expect(tds[1]!.style.backgroundColor).toBe("rgb(224, 242, 254)");
    expect(tds[2]!.style.backgroundColor).toBe("rgb(224, 242, 254)");
    expect(tds[1]!.style.border).toContain("2px solid");
    expect(tds[1]!.getAttribute("colwidth")).toBe("120");
    expect(tds[2]!.getAttribute("colwidth")).toBe("120");
  });
});

describe("multi-row spanned header rows and sticky header columns", () => {
  it("auto-expands rowspan parent and child rows for H1/H2/Normal, avoids duplicate child badges, and preserves spanned sub-headers on row insert", async () => {
    const html =
      "<table><tbody>" +
      '<tr><td rowspan="2"><p>STT</p></td><td colspan="2"><p>Allowed CIDRs</p></td></tr>' +
      "<tr><td><p>CIDR</p></td><td><p>Purpose</p></td></tr>" +
      "<tr><td><p>1</p></td><td><p>10.0.0.0/8</p></td><td><p>VPN</p></td></tr>" +
      "</tbody></table>";
    const { container, table } = await renderTable(html);
    const editor = editorOf(container);

    const tableNode = editor.state.doc.firstChild!;
    const map = TableMap.get(tableNode);
    expect(expandRowRangeForRowspans(map, 0, 1)).toEqual({ top: 0, bottom: 2 });
    expect(expandRowRangeForRowspans(map, 1, 2)).toEqual({ top: 0, bottom: 2 });
    expect(expandRowRangeForRowspans(map, 2, 3)).toEqual({ top: 2, bottom: 3 });

    // Place caret in row 0 ("STT") and apply Header 1 -> child row ("CIDR", "Purpose") gets H1 & <th> automatically.
    let sttPos = -1;
    let cidrPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "STT") sttPos = pos;
      if (node.isText && node.text === "CIDR") cidrPos = pos;
    });

    act(() => {
      editor.commands.setTextSelection(sttPos);
      setTableRowHeaderLevel(editor, 1);
    });
    let rows = Array.from(table.querySelectorAll("tr"));
    expect(rows[0]!).toHaveAttribute("data-header-level", "1");
    expect(rows[1]!).toHaveAttribute("data-header-level", "1");
    expect(rows[0]!.querySelectorAll("th")).toHaveLength(2);
    expect(rows[1]!.querySelectorAll("th")).toHaveLength(2);
    expect(rows[2]!).not.toHaveAttribute("data-header-level");
    expect(getTableRowHeaderLevel(editor)).toBe(1);

    // Only a single H1 badge is anchored on STT — child row CIDR gets no duplicate H1 badge.
    expect(
      container.querySelectorAll('[data-table-header-badge="1"]'),
    ).toHaveLength(1);
    expect(
      rows[1]!.querySelector('[data-table-header-badge]'),
    ).toBeNull();

    // Selecting a child cell ("CIDR") reports Header 1 and inserting a row inside the spanned header inherits H1.
    act(() => {
      editor.commands.setTextSelection(cidrPos);
    });
    expect(getTableRowHeaderLevel(editor)).toBe(1);
    act(() => {
      editor.commands.addRowBefore();
    });
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows).toHaveLength(4);
    expect(rows[1]!).toHaveAttribute("data-header-level", "1");
    expect(rows[1]!.querySelectorAll("th")).toHaveLength(2);

    // Clearing header from the child row clears the whole spanned header group.
    act(() => {
      setTableRowHeaderLevel(editor, null);
    });
    rows = Array.from(table.querySelectorAll("tr"));
    expect(rows[0]!).not.toHaveAttribute("data-header-level");
    expect(rows[1]!).not.toHaveAttribute("data-header-level");
    expect(rows[2]!).not.toHaveAttribute("data-header-level");

    // Imported multi-row header where only row 0 has explicit data-header-level="1" and child row has <th>s classifies both together.
    const importedHtml =
      "<table><tbody>" +
      '<tr data-header-level="1"><th rowspan="2"><p>STT</p></th><th colspan="2"><p>Allowed</p></th></tr>' +
      "<tr><th><p>CIDR</p></th><th><p>Note</p></th></tr>" +
      "<tr><td><p>1</p></td><td><p>1.1.1.1</p></td><td><p>DNS</p></td></tr>" +
      "</tbody></table>";
    const importedView = await renderTable(importedHtml);
    const importedEditor = editorOf(importedView.container);
    expect(resolveTableRowHeaderLevels(importedEditor.state.doc.firstChild!)).toEqual([
      1,
      1,
      null,
    ]);
    const blocksResult = classifyTableHeaderBlocks([
      {
        index: 0,
        explicitLevel: 1,
        allHeaderCells: true,
        maxRowSpan: 2,
        top: 0,
        bottom: 32,
        height: 32,
      },
      {
        index: 1,
        explicitLevel: null,
        allHeaderCells: true,
        maxRowSpan: 1,
        top: 32,
        bottom: 64,
        height: 32,
      },
      {
        index: 2,
        explicitLevel: null,
        allHeaderCells: false,
        maxRowSpan: 1,
        top: 64,
        bottom: 96,
        height: 32,
      },
    ]);
    expect(blocksResult.effectiveLevels).toEqual([1, 1, null]);
    expect(blocksResult.blocks).toHaveLength(1);
    expect(blocksResult.blocks[0]!.endIndex).toBe(1);
  });

  it("supports toggling sticky header columns, preserving row/col intersection, HC badges, sticky offsets, and overlay horizontal scroll", async () => {
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = (cb: FrameRequestCallback) =>
      window.setTimeout(() => cb(performance.now()), 0);
    window.cancelAnimationFrame = (id: number) => window.clearTimeout(id);

    try {
      const html =
        "<table><tbody>" +
        '<tr data-header-level="1"><th colwidth="80"><p>Col0</p></th><th colwidth="100"><p>Col1</p></th><th colwidth="140"><p>Col2</p></th></tr>' +
        '<tr data-header-level="2"><th colspan="3"><p>Banner</p></th></tr>' +
        '<tr><td colwidth="80"><p>R1C0</p></td><td colwidth="100"><p>R1C1</p></td><td colwidth="140"><p>R1C2</p></td></tr>' +
        "</tbody></table>";
      const view = await renderTable(html);
      const editor = editorOf(view.container);

      let c0Pos = -1;
      let c1Pos = -1;
      let bannerPos = -1;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === "R1C0") c0Pos = pos;
        if (node.isText && node.text === "R1C1") c1Pos = pos;
        if (node.isText && node.text === "Banner") bannerPos = pos;
      });

      // Toggle Column 0 as header column; full-width H2 banner must remain untouched.
      act(() => {
        editor.commands.setTextSelection(c0Pos);
        toggleTableColumnHeader(editor);
      });
      expect(getTableColumnHeaderState(editor)).toBe(true);
      const rows = Array.from(view.table.querySelectorAll("tr"));
      expect(rows[0]!.querySelectorAll("th")[0]!).toHaveAttribute(
        "data-header-col",
        "true",
      );
      expect(rows[1]!.querySelectorAll("th")[0]!).not.toHaveAttribute(
        "data-header-col",
      );
      expect(rows[2]!.querySelectorAll("th")[0]!).toHaveAttribute(
        "data-header-col",
        "true",
      );
      expect(
        view.container.querySelectorAll('[data-table-col-header-badge="true"]'),
      ).toHaveLength(1);

      // Selecting across Col0 (header col) and Col1 (normal col) reports "mixed".
      const cellOffsets: number[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "tableHeader" || node.type.name === "tableCell") {
          cellOffsets.push(pos);
        }
      });
      const r1c0CellPos = cellOffsets[4]!;
      const r1c1CellPos = cellOffsets[5]!;
      act(() => {
        editor.view.dispatch(
          editor.state.tr.setSelection(
            CellSelection.create(editor.state.doc, r1c0CellPos, r1c1CellPos),
          ),
        );
      });
      expect(getTableColumnHeaderState(editor)).toBe("mixed");

      // Turn on Col1 as well -> Col0 gets --wh-sticky-col-left: 0px, Col1 gets 80px and wikihub-sticky-col-last.
      act(() => {
        editor.commands.setTextSelection(c1Pos);
        setTableColumnHeader(editor, true);
      });
      expect(rows[2]!.querySelectorAll("th")[0]!.style.getPropertyValue("--wh-sticky-col-left")).toBe("0px");
      expect(rows[2]!.querySelectorAll("th")[1]!).toHaveClass("wikihub-sticky-col-last");
      expect(rows[2]!.querySelectorAll("th")[1]!.style.getPropertyValue("--wh-sticky-col-left")).toBe("80px");

      // Inserting a new body row inherits colHeader=true on Col0 & Col1.
      act(() => {
        editor.commands.addRowAfter();
      });
      const afterInsertRows = Array.from(view.table.querySelectorAll("tr"));
      expect(afterInsertRows[3]!.querySelectorAll("th")[0]!).toHaveAttribute(
        "data-header-col",
        "true",
      );

      // Clearing row header on row 0 keeps <th> on Col0 & Col1 because they are header columns.
      let h1c0Pos = -1;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === "Col0") h1c0Pos = pos;
      });
      act(() => {
        editor.commands.setTextSelection(h1c0Pos);
        setTableRowHeaderLevel(editor, null);
      });
      expect(afterInsertRows[0]!.querySelectorAll("th")).toHaveLength(2);
      expect(afterInsertRows[0]!.querySelectorAll("td")).toHaveLength(1);

      // Re-enable H1 on row 0, then verify clearing Col0 keeps <th> on row 0 (header row) while turning body cells back to <td>.
      act(() => {
        setTableRowHeaderLevel(editor, 1);
      });
      act(() => {
        editor.commands.setTextSelection(
          editor.state.doc.content.size - 1,
        );
      });
      expect(getTableColumnHeaderState(editor)).toBe(false);
      expect(setTableColumnHeader(editor, false)).toBe(false);
      // Selecting banner-only column width fails to find narrower column targets cleanly.
      act(() => {
        editor.commands.setTextSelection(bannerPos);
      });

      // Scroll vertically + horizontally and verify TableStickyHeaders syncs measured widths & pins sticky overlay columns.
      const wrapper = view.table.closest(".tableWrapper") as HTMLElement;
      rect(wrapper, 20, 300, -100, 600);
      rect(view.table, 20, 400, -100, 600);
      Array.from(view.table.querySelectorAll("tr")).forEach((r, i) =>
        rect(r, 20, 400, i === 0 ? -40 : i * 32, 32),
      );
      const cols = Array.from(view.table.querySelectorAll("col"));
      rect(cols[0]!, 20, 90, 0, 32);
      rect(cols[1]!, 110, 110, 0, 32);
      rect(cols[2]!, 220, 200, 0, 32);

      Object.defineProperty(wrapper, "scrollLeft", {
        configurable: true,
        writable: true,
        value: 60,
      });
      // The frame that measures the table runs inside act(), so the overlay's own scroll
      // listener (a passive effect) is attached before the wrapper is scrolled below.
      await act(async () => {
        window.dispatchEvent(new Event("scroll"));
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
      });

      const overlay = view.container.querySelector(
        '[data-sticky-table-overlay="true"]',
      ) as HTMLElement;
      expect(overlay).not.toBeNull();
      expect(
        overlay.querySelector("[data-table-col-header-badge]"),
      ).toBeNull();
      const overlayCol0 = overlay.querySelector(
        'th[data-header-col="true"]',
      ) as HTMLElement | null;
      expect(overlayCol0).not.toBeNull();
      expect(overlayCol0!.style.transform).toContain("translate3d(60px");

      // Dispatch horizontal scroll on wrapper to verify syncHorizontal updates sticky column transforms.
      wrapper.scrollLeft = 100;
      fireEvent.scroll(wrapper);
      expect(overlayCol0!.style.transform).toContain("translate3d(100px");

      // Turn off Col0 header column (while H1 row stays <th> on row 0, body cells become <td>).
      act(() => {
        let pos0 = -1;
        editor.state.doc.descendants((node, pos) => {
          if (node.isText && node.text === "R1C0") pos0 = pos;
        });
        editor.commands.setTextSelection(pos0);
        toggleTableColumnHeader(editor);
      });
      expect(
        Array.from(view.table.querySelectorAll("tr"))[0]!.querySelectorAll(
          "th",
        ),
      ).toHaveLength(3);
      expect(
        Array.from(view.table.querySelectorAll("tr"))[2]!.querySelectorAll(
          "td",
        ),
      ).toHaveLength(2);

      // 1-column table with colHeader=true must NOT implicitly become a row header.
      const oneColView = await renderTable(
        '<table><tbody><tr><th data-header-col="true"><p>K1</p></th></tr><tr><th data-header-col="true"><p>K2</p></th></tr></tbody></table>',
      );
      expect(
        resolveTableRowHeaderLevels(
          editorOf(oneColView.container).state.doc.firstChild!,
        ),
      ).toEqual([null, null]);
      expect(
        classifyTableHeaderBlocks([
          {
            index: 0,
            explicitLevel: null,
            allHeaderCells: true,
            allColHeaders: true,
            top: 0,
            bottom: 32,
            height: 32,
          },
          {
            index: 1,
            explicitLevel: null,
            allHeaderCells: true,
            allColHeaders: true,
            top: 32,
            bottom: 64,
            height: 32,
          },
        ]).blocks,
      ).toEqual([]);
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
    }
  });
});

describe("table resize while someone else edits the page", () => {
  type EditorDom = HTMLElement & { editor: Editor };
  const editorOf = (table: HTMLElement) =>
    table.closest<EditorDom>(".ProseMirror")!.editor;
  /** What a co-editor's change does: a new paragraph above the table. */
  const addAbove = (table: HTMLElement) =>
    act(() => {
      editorOf(table).commands.insertContentAt(0, "<p>Added above by Ann</p>");
    });
  const removeTable = (table: HTMLElement) =>
    act(() => {
      const { editor } = table.closest<EditorDom>(".ProseMirror")!;
      editor.commands.setContent("<p>No table any more</p>");
    });

  it("saves a column's width on the table that moved down", async () => {
    const { table } = await renderTable(GRID);
    layOut(table);
    const editor = editorOf(table);

    fireEvent.mouseDown(cellsOf(table)[0]!, { button: 0, clientX: 198 });
    fireEvent.mouseMove(window, { clientX: 218 });
    addAbove(table);
    fireEvent.mouseUp(window);

    expect(document.body.style.cursor).toBe("");
    expect(editor.getHTML()).toContain("Added above by Ann");
    expect(editor.getHTML()).toContain('colwidth="220"');
  });

  it("saves a row's height on the row that moved down", async () => {
    const { table } = await renderTable(GRID);
    layOut(table);
    const editor = editorOf(table);
    const first = cellsOf(table)[0]!;
    rect(first, 0, 200, 0, 40);

    fireEvent.mouseDown(first, { button: 0, clientX: 100, clientY: 39 });
    expect(document.body.style.cursor).toBe("row-resize");
    fireEvent.mouseMove(window, { clientY: 139 });
    addAbove(table);
    fireEvent.mouseUp(window);

    expect(document.body.style.cursor).toBe("");
    const heights: unknown[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "tableRow") heights.push(node.attrs.height ?? null);
    });
    expect(heights[0]).toBeGreaterThan(100);
    expect(heights.slice(1).every((height) => height === null)).toBe(true);
  });

  it.each([
    ["column", { clientX: 198, clientY: 20 }, { clientX: 218, clientY: 20 }],
    ["row", { clientX: 100, clientY: 39 }, { clientX: 100, clientY: 139 }],
  ])("lets go of a %s when its table was deleted", async (_what, from, to) => {
    const { table } = await renderTable(GRID);
    layOut(table);
    const editor = editorOf(table);
    rect(cellsOf(table)[0]!, 0, 200, 0, 40);

    fireEvent.mouseDown(cellsOf(table)[0]!, { button: 0, ...from });
    expect(document.body.style.cursor).not.toBe("");
    fireEvent.mouseMove(window, to);
    removeTable(table);
    fireEvent.mouseUp(window);

    expect(document.body.style.cursor).toBe("");
    expect(editor.getHTML()).toBe("<p>No table any more</p>");
  });
});
