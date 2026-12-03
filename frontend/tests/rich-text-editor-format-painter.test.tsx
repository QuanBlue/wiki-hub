import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CellSelection } from "@tiptap/pm/tables";
import { type Editor } from "@tiptap/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyCopiedFormat,
  captureFormatFromState,
  copyFormatOnly,
  getFormatPainterState,
} from "@/components/pages/editor/format-painter";
import { RichTextEditor } from "@/components/pages/rich-text-editor";

type TestEditor = Editor;

async function renderEditor(html: string) {
  const onChange = vi.fn();
  const view = render(<RichTextEditor content={html} onChange={onChange} />);
  const dom = await waitFor(() => {
    const found = view.container.querySelector(
      '.ProseMirror[contenteditable="true"]',
    );
    expect(found).not.toBeNull();
    return found as HTMLElement & { editor: TestEditor };
  });
  return {
    ...view,
    dom,
    editor: dom.editor,
    onChange,
    user: userEvent.setup(),
  };
}

function getMainCopyFormatButton() {
  const toolbar = screen.getByRole("toolbar", { name: "Page formatting" });
  const button = toolbar.querySelector(
    "button[data-format-painter-mode]",
  ) as HTMLButtonElement | null;
  expect(button).not.toBeNull();
  return button!;
}

/** Syncs both ProseMirror and browser Selection so userEvent clicks don't snap the caret back to (dom, 0). */
function placeCaret(editor: TestEditor, position: number) {
  editor.commands.setTextSelection(position);
  const { node, offset } = editor.view.domAtPos(position);
  window.getSelection()!.collapse(node, offset);
}

async function openTableToolbar(
  editor: TestEditor,
  dom: HTMLElement,
  cellPos: number,
  cellIndex = 0,
) {
  act(() => {
    dom.focus();
    placeCaret(editor, cellPos);
  });
  const cell = dom.querySelectorAll("td, th")[cellIndex];
  expect(cell).toBeDefined();
  act(() => {
    cell!.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 140,
      }),
    );
  });
  const toolbar = await screen.findByRole("toolbar", { name: "Table actions" });
  const copyBtn = toolbar.querySelector(
    "button[data-format-painter-mode]",
  ) as HTMLButtonElement | null;
  expect(copyBtn).not.toBeNull();
  return { toolbar, copyBtn: copyBtn! };
}

function clickInEditorAndRelease(
  _dom: HTMLElement,
  targetElement: Element,
  afterMouseDown?: () => void,
  coords?: { clientX: number; clientY: number },
) {
  act(() => {
    fireEvent.mouseDown(targetElement, {
      button: 0,
      bubbles: true,
      clientX: coords?.clientX ?? 50,
      clientY: coords?.clientY ?? 20,
    });
    afterMouseDown?.();
    fireEvent.mouseUp(window, {
      button: 0,
      bubbles: true,
      clientX: coords?.clientX ?? 50,
      clientY: coords?.clientY ?? 20,
    });
  });
}

function layOutTableCells(table: HTMLTableElement, colWidth = 100, rowHeight = 40) {
  const rows = Array.from(table.querySelectorAll("tr"));
  const maxCols = Math.max(1, ...rows.map((r) => r.children.length));
  Object.defineProperty(table, "getBoundingClientRect", {
    configurable: true,
    value: () => ({
      left: 0,
      right: maxCols * colWidth,
      width: maxCols * colWidth,
      top: 0,
      bottom: rows.length * rowHeight,
      height: rows.length * rowHeight,
      x: 0,
      y: 0,
    }),
  });
  rows.forEach((row, r) => {
    let left = 0;
    Array.from(row.children).forEach((cell) => {
      const span = Math.max(1, Number((cell as HTMLTableCellElement).colSpan) || 1);
      const width = span * colWidth;
      const cellLeft = left;
      left += width;
      Object.defineProperty(cell, "getBoundingClientRect", {
        configurable: true,
        value: () => ({
          left: cellLeft,
          right: cellLeft + width,
          width,
          top: r * rowHeight,
          bottom: (r + 1) * rowHeight,
          height: rowHeight,
          x: cellLeft,
          y: r * rowHeight,
        }),
      });
    });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Format Painter — text formatting", () => {
  it("copies rich inline + block marks and replaces target marks in single-use mode", async () => {
    const { editor, dom, onChange, user } = await renderEditor(
      '<p style="text-align: center; margin-left: 2rem"><strong><em><u><s><code><span style="color: #dc2626; background-color: #fef08a">Styled</span></code></s></u></em></strong></p><p><a href="https://example.com">Target</a></p>',
    );

    const firstParagraph = dom.querySelectorAll("p")[0]!;
    const secondParagraph = dom.querySelectorAll("p")[1]!;

    // Select source word
    act(() => {
      dom.focus();
      editor.commands.setTextSelection({ from: 1, to: 7 });
    });

    const initialCalls = onChange.mock.calls.length;
    const copyBtn = getMainCopyFormatButton();
    await user.click(copyBtn);

    // Activating Copy Format must not trigger dirty onChange
    expect(onChange).toHaveBeenCalledTimes(initialCalls);
    expect(getFormatPainterState(editor.state).mode).toBe("once");
    expect(dom).toHaveClass("wikihub-format-painter-active");
    expect(dom).toHaveAttribute("data-format-painter", "once");

    // Simulate clicking/selecting the second paragraph (Target link)
    clickInEditorAndRelease(dom, secondParagraph, () => {
      // pos 9..15 covers "Target" inside second <p>
      const secondParaStart = firstParagraph
        ? editor.state.doc.child(0).nodeSize + 1
        : 9;
      editor.commands.setTextSelection({
        from: secondParaStart,
        to: secondParaStart + 6,
      });
    });

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const html = editor.getHTML();
    expect(html).toContain('href="https://example.com"');
    expect(editor.state.doc.child(1).attrs.textAlign).toBe("center");
    expect(editor.state.doc.child(1).attrs.indent).toBe(1);
    const secondText = editor.state.doc.child(1).firstChild!;
    const markNames = secondText.marks.map((m) => m.type.name);
    expect(markNames).toEqual(
      expect.arrayContaining([
        "bold",
        "italic",
        "underline",
        "strike",
        "code",
        "textStyle",
        "link",
      ]),
    );
    const textStyle = secondText.marks.find(
      (m) => m.type.name === "textStyle",
    );
    expect(textStyle?.attrs.color).toBeTruthy();
    expect(textStyle?.attrs.backgroundColor).toBeTruthy();
    expect(dom).not.toHaveClass("wikihub-format-painter-active");
  });

  it("removes existing target marks that are absent in the copied format and ignores link marks", async () => {
    const { editor, dom, user } = await renderEditor(
      '<p><a href="https://source.dev">Plain link</a></p><p><strong><em><u>Old formatting</u></em></strong></p>',
    );

    act(() => {
      dom.focus();
      editor.commands.setTextSelection({ from: 1, to: 11 });
    });

    await user.click(getMainCopyFormatButton());

    const secondStart = editor.state.doc.child(0).nodeSize + 1;
    clickInEditorAndRelease(dom, dom.querySelectorAll("p")[1]!, () => {
      editor.commands.setTextSelection({
        from: secondStart,
        to: secondStart + 14,
      });
    });

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const secondPara = editor.state.doc.child(1);
    expect(secondPara.firstChild?.marks ?? []).toHaveLength(0);
    expect(editor.getHTML()).not.toContain("https://source.dev\" >Old");
    expect(editor.getHTML()).toContain("<p>Old formatting</p>");
  });

  it("applies only inline marks on a partial substring selection without changing heading or alignment", async () => {
    const { editor, dom, user } = await renderEditor(
      '<h2 style="text-align: right"><strong><span style="color: #2563eb">Heading</span></strong></h2><p>Hello world again</p>',
    );

    act(() => {
      dom.focus();
      editor.commands.setTextSelection({ from: 1, to: 8 });
    });
    await user.click(getMainCopyFormatButton());

    const secondStart = editor.state.doc.child(0).nodeSize + 1;
    // Partial selection "world" inside "Hello world again"
    clickInEditorAndRelease(dom, dom.querySelectorAll("p")[0]!, () => {
      editor.commands.setTextSelection({
        from: secondStart + 6,
        to: secondStart + 11,
      });
    });

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const targetPara = editor.state.doc.child(1);
    expect(targetPara.type.name).toBe("paragraph");
    expect(targetPara.attrs.textAlign).not.toBe("right");
    expect(targetPara.childCount).toBe(3);
    expect(targetPara.child(1).text).toBe("world");
    expect(targetPara.child(1).marks.some((m) => m.type.name === "bold")).toBe(
      true,
    );
  });

  it("paints the whole Vietnamese/Unicode word under a collapsed caret + converts block heading/alignment", async () => {
    const { editor, dom, user } = await renderEditor(
      '<h1 style="text-align: center"><em><span style="color: #16a34a">Tiêu đề</span></em></h1><p>Xin chào tiếng Việt nhé</p>',
    );

    act(() => {
      dom.focus();
      editor.commands.setTextSelection(2);
    });
    await user.click(getMainCopyFormatButton());

    const secondStart = editor.state.doc.child(0).nodeSize + 1;
    // Place collapsed caret inside "Việt" (offset 16 inside "Xin chào tiếng Việt nhé")
    clickInEditorAndRelease(dom, dom.querySelectorAll("p")[0]!, () => {
      editor.commands.setTextSelection(secondStart + 16);
    });

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const converted = editor.state.doc.child(1);
    expect(converted.type.name).toBe("heading");
    expect(converted.attrs.level).toBe(1);
    expect(converted.attrs.textAlign).toBe("center");

    const styledWord = converted.content.content.find(
      (n) => n.isText && n.text === "Việt",
    );
    expect(styledWord).toBeDefined();
    expect(styledWord!.marks.some((m) => m.type.name === "italic")).toBe(true);
    expect(
      styledWord!.marks.find((m) => m.type.name === "textStyle")?.attrs.color,
    ).toBeTruthy();
  });

  it("supports double-click locked continuous mode and exits on Escape or button re-click", async () => {
    const { editor, dom, user } = await renderEditor(
      "<p><strong>Bold</strong></p><p>First</p><p>Second</p>",
    );

    act(() => {
      dom.focus();
      editor.commands.setTextSelection(2);
    });

    const copyBtn = getMainCopyFormatButton();
    await user.dblClick(copyBtn);

    expect(getFormatPainterState(editor.state).mode).toBe("locked");
    expect(copyBtn).toHaveAttribute("data-format-painter-mode", "locked");
    expect(copyBtn).toHaveAttribute("aria-pressed", "true");

    const p1Start = editor.state.doc.child(0).nodeSize + 1;
    const p2Start = p1Start + editor.state.doc.child(1).nodeSize;

    // Apply #1
    clickInEditorAndRelease(dom, dom.querySelectorAll("p")[1]!, () => {
      editor.commands.setTextSelection({ from: p1Start, to: p1Start + 5 });
    });
    await waitFor(() =>
      expect(editor.state.doc.child(1).firstChild?.marks.some((m) => m.type.name === "bold")).toBe(true),
    );
    expect(getFormatPainterState(editor.state).mode).toBe("locked");

    // Apply #2 while still locked
    clickInEditorAndRelease(dom, dom.querySelectorAll("p")[2]!, () => {
      editor.commands.setTextSelection({ from: p2Start, to: p2Start + 6 });
    });
    await waitFor(() =>
      expect(editor.state.doc.child(2).firstChild?.marks.some((m) => m.type.name === "bold")).toBe(true),
    );
    expect(getFormatPainterState(editor.state).mode).toBe("locked");

    // Escape cancels locked mode
    fireEvent.keyDown(window, { key: "Escape" });
    expect(getFormatPainterState(editor.state).mode).toBe("idle");

    // Single click on active button also cancels
    await user.click(copyBtn);
    expect(getFormatPainterState(editor.state).mode).toBe("once");
    await user.click(copyBtn);
    expect(getFormatPainterState(editor.state).mode).toBe("idle");
  });

  it("integrates with right-click SelectionFormatMenu and closes it on activation", async () => {
    const { editor, dom, user } = await renderEditor(
      "<p><u>Source</u></p><p>Dest</p>",
    );

    act(() => {
      dom.focus();
      editor.commands.setTextSelection({ from: 1, to: 7 });
    });

    const p = dom.querySelectorAll("p")[0]!;
    act(() => {
      p.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: 100,
          clientY: 120,
        }),
      );
      p.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 100,
          clientY: 120,
        }),
      );
    });

    const popup = await screen.findByRole("toolbar", {
      name: "Text formatting",
    });
    const popupCopyBtn = popup.querySelector(
      "button[data-format-painter-mode]",
    ) as HTMLButtonElement | null;
    expect(popupCopyBtn).not.toBeNull();

    await user.click(popupCopyBtn!);
    expect(getFormatPainterState(editor.state).mode).toBe("once");
    await waitFor(() =>
      expect(
        screen.queryByRole("toolbar", { name: "Text formatting" }),
      ).toBeNull(),
    );
  });
});

describe("Format Painter — table and cross-format", () => {
  function getCellPos(editor: TestEditor, rowIdx: number, colIdx: number) {
    const table = editor.state.doc.firstChild!;
    let rowPos = 1;
    for (let r = 0; r < rowIdx; r += 1) {
      rowPos += table.child(r).nodeSize;
    }
    const row = table.child(rowIdx);
    let cellPos = rowPos + 1;
    for (let c = 0; c < colIdx; c += 1) {
      cellPos += row.child(c).nodeSize;
    }
    return {
      cellPos,
      cellNode: row.child(colIdx),
    };
  }

  it("keeps TableActionsMenu icon-only and copies single-cell styles while preserving colwidth & spans", async () => {
    const { editor, dom, user } = await renderEditor(
      '<table><tbody><tr><td style="background-color: #dbeafe; border: 2px solid #2563eb; vertical-align: middle; text-align: center" data-diagonal-down="1px solid #2563eb"><p><strong><span style="color: #1e40af; font-size: 16px">Src</span></strong></p></td><td style="background-color: #fee2e2; width: 45%" colwidth="180,120" colspan="2"><p><em>Dst</em></p></td></tr><tr><td><p>B1</p></td><td><p>B2</p></td><td><p>B3</p></td></tr></tbody></table>',
    );
    layOutTableCells(dom.querySelector("table")!);

    const src = getCellPos(editor, 0, 0);
    const dst = getCellPos(editor, 0, 1);

    const { toolbar, copyBtn } = await openTableToolbar(
      editor,
      dom,
      src.cellPos + 2,
    );
    expect(toolbar.textContent).toBe("");

    await user.click(copyBtn);
    expect(getFormatPainterState(editor.state).mode).toBe("once");

    // Click inside center of destination cell (away from col/row resize borders)
    const dstTd = dom.querySelectorAll("td")[1]!;
    clickInEditorAndRelease(
      dom,
      dstTd,
      () => {
        placeCaret(editor, dst.cellPos + 2);
      },
      { clientX: 150, clientY: 20 },
    );

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const updatedDst = getCellPos(editor, 0, 1).cellNode;
    expect(updatedDst.attrs.backgroundColor).toBeTruthy();
    expect(updatedDst.attrs.border).toBeTruthy();
    expect(updatedDst.attrs.verticalAlign).toBe("middle");
    expect(updatedDst.attrs.diagonalDown).toBeTruthy();
    // Preserved destination sizing and spans!
    expect(updatedDst.attrs.colwidth).toEqual([180, 120]);
    expect(updatedDst.attrs.widthPercent).toBe("45%");
    expect(updatedDst.attrs.colspan).toBe(2);

    const dstText = updatedDst.firstChild!.firstChild!;
    expect(dstText.marks.some((m) => m.type.name === "bold")).toBe(true);
    expect(dstText.marks.some((m) => m.type.name === "italic")).toBe(false);
    expect(
      dstText.marks.find((m) => m.type.name === "textStyle")?.attrs.fontSize,
    ).toBe("16px");
  });

  it("clears destination cell fills and borders when copying a plain cell onto a styled cell", async () => {
    const { editor, dom, user } = await renderEditor(
      '<table><tbody><tr><td><p>Plain</p></td><td style="background-color: #fbcfe8; border: 2px solid #db2777"><p><strong>Pink</strong></p></td></tr></tbody></table>',
    );
    layOutTableCells(dom.querySelector("table")!);

    const plain = getCellPos(editor, 0, 0);
    const pink = getCellPos(editor, 0, 1);
    const { copyBtn } = await openTableToolbar(editor, dom, plain.cellPos + 2);
    await user.click(copyBtn);

    clickInEditorAndRelease(
      dom,
      dom.querySelectorAll("td")[1]!,
      () => {
        placeCaret(editor, pink.cellPos + 2);
      },
      { clientX: 150, clientY: 20 },
    );

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const cleared = getCellPos(editor, 0, 1).cellNode;
    expect(cleared.attrs.backgroundColor).toBeNull();
    expect(cleared.attrs.border).toBeNull();
    expect(cleared.firstChild!.firstChild!.marks).toHaveLength(0);
  });

  it("tiles a multi-row CellSelection pattern across a larger CellSelection and undoes atomically", async () => {
    const { editor, dom } = await renderEditor(
      '<table><tbody><tr><td style="background-color: #dbeafe"><p><strong>R0C0</strong></p></td><td style="background-color: #dcfce7"><p>R0C1</p></td></tr><tr><td style="background-color: #fef3c7"><p>R1C0</p></td><td style="background-color: #fce7f3"><p><em>R1C1</em></p></td></tr><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr><tr><td><p>E</p></td><td><p>F</p></td></tr><tr><td><p>G</p></td><td><p>H</p></td></tr></tbody></table>',
    );

    const r0c0 = getCellPos(editor, 0, 0).cellPos;
    const r1c1 = getCellPos(editor, 1, 1).cellPos;
    act(() => {
      dom.focus();
      editor.view.dispatch(
        editor.state.tr.setSelection(
          CellSelection.create(editor.state.doc, r0c0, r1c1),
        ),
      );
    });

    fireEvent.keyDown(dom, { key: "c", ctrlKey: true, altKey: true });

    const r2c0 = getCellPos(editor, 2, 0).cellPos;
    const r5c1 = getCellPos(editor, 5, 1).cellPos;
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          CellSelection.create(editor.state.doc, r2c0, r5c1),
        ),
      );
    });

    fireEvent.keyDown(dom, { key: "v", ctrlKey: true, altKey: true });

    expect(getCellPos(editor, 2, 0).cellNode.attrs.backgroundColor).toBe(
      getCellPos(editor, 0, 0).cellNode.attrs.backgroundColor,
    );
    expect(getCellPos(editor, 2, 1).cellNode.attrs.backgroundColor).toBe(
      getCellPos(editor, 0, 1).cellNode.attrs.backgroundColor,
    );
    expect(getCellPos(editor, 3, 1).cellNode.attrs.backgroundColor).toBe(
      getCellPos(editor, 1, 1).cellNode.attrs.backgroundColor,
    );
    expect(
      getCellPos(editor, 4, 0).cellNode.firstChild!.firstChild!.marks.some(
        (m) => m.type.name === "bold",
      ),
    ).toBe(true);
    expect(
      getCellPos(editor, 5, 1).cellNode.firstChild!.firstChild!.marks.some(
        (m) => m.type.name === "italic",
      ),
    ).toBe(true);

    // Single undo reverts all 8 cells at once
    act(() => {
      editor.commands.undo();
    });
    expect(getCellPos(editor, 2, 0).cellNode.attrs.backgroundColor).toBeNull();
    expect(getCellPos(editor, 5, 1).cellNode.attrs.backgroundColor).toBeNull();
  });

  it("propagates sticky Header 1 row level when copying a full header row onto another full row", async () => {
    const { editor, dom, user } = await renderEditor(
      '<table><tbody><tr data-header-level="1"><th style="background-color: #1d4ed8"><p>H1</p></th><th style="background-color: #1d4ed8"><p>H2</p></th></tr><tr style="height: 64px"><td><p>B1</p></td><td><p>B2</p></td></tr></tbody></table>',
    );

    const h1 = getCellPos(editor, 0, 0).cellPos;
    const { toolbar, copyBtn } = await openTableToolbar(editor, dom, h1 + 2);
    // Select whole row 0 then copy format
    const selectRowBtn = toolbar.querySelector(
      'button[aria-label="Select row"]',
    ) as HTMLButtonElement;
    await user.click(selectRowBtn);
    await user.click(copyBtn);

    // Paint row 1 via Select row inside row 1
    const b1 = getCellPos(editor, 1, 0).cellPos;
    const { toolbar: row1Toolbar } = await openTableToolbar(
      editor,
      dom,
      b1 + 2,
      2,
    );
    await user.click(
      row1Toolbar.querySelector(
        'button[aria-label="Select row"]',
      ) as HTMLButtonElement,
    );

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const table = editor.state.doc.firstChild!;
    const secondRow = table.child(1);
    expect(secondRow.attrs.headerLevel).toBe(1);
    expect(secondRow.attrs.height).toBe(64);
    expect(secondRow.child(0).type.name).toBe("tableHeader");
    expect(secondRow.child(1).type.name).toBe("tableHeader");
  });

  it("applies Format Painter when clicking quick-select row/column handles", async () => {
    const { editor, dom, user } = await renderEditor(
      '<table><tbody><tr><td style="background-color: #bbf7d0"><p><strong>Src</strong></p></td><td><p>Top</p></td></tr><tr><td><p>BotL</p></td><td><p>BotR</p></td></tr></tbody></table>',
    );

    const table = dom.querySelector("table")!;
    Object.defineProperty(table, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ left: 0, right: 200, width: 200, top: 0, bottom: 80, height: 80, x: 0, y: 0 }),
    });
    table.querySelectorAll("td").forEach((cell, idx) => {
      const r = Math.floor(idx / 2);
      const c = idx % 2;
      Object.defineProperty(cell, "getBoundingClientRect", {
        configurable: true,
        value: () => ({
          left: c * 100,
          right: (c + 1) * 100,
          width: 100,
          top: r * 40,
          bottom: (r + 1) * 40,
          height: 40,
          x: c * 100,
          y: r * 40,
        }),
      });
    });

    const src = getCellPos(editor, 0, 0).cellPos;
    const { copyBtn } = await openTableToolbar(editor, dom, src + 2);
    await user.click(copyBtn);

    // Hover col 1 top cell to reveal Quick-select column pill
    fireEvent.mouseMove(table.querySelectorAll("td")[1]!, {
      clientX: 150,
      clientY: 20,
    });

    const colHandle = await screen.findByRole("button", {
      name: "Quick-select column",
    });
    await user.click(colHandle);

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    expect(getCellPos(editor, 0, 1).cellNode.attrs.backgroundColor).toBeTruthy();
    expect(getCellPos(editor, 1, 1).cellNode.attrs.backgroundColor).toBeTruthy();
    expect(getCellPos(editor, 1, 0).cellNode.attrs.backgroundColor).toBeNull();
  });

  it("transfers formatting cleanly between table cells and regular prose without leaking cell fill onto partial text copy", async () => {
    // 1. Table cell -> outside paragraph
    const { editor, dom, user } = await renderEditor(
      '<table><tbody><tr><th style="background-color: #1e3a8a; color: #ffffff; font-size: 15px; text-align: right"><p>Header cell</p></th><td style="background-color: #fecaca; border: 1px solid #ef4444"><p>Hello <strong><em>world</em></strong> end</p></td></tr></tbody></table><p>Outside prose</p><p><strong><u>Outside styled</u></strong></p>',
    );

    const headerCell = getCellPos(editor, 0, 0);
    const bodyCell = getCellPos(editor, 0, 1);

    act(() => {
      dom.focus();
      placeCaret(editor, headerCell.cellPos + 2);
    });
    await user.click(getMainCopyFormatButton());

    const proseIdx = 1;
    const prosePos = editor.state.doc.firstChild!.nodeSize + 1;
    clickInEditorAndRelease(
      dom,
      dom.querySelectorAll(".ProseMirror > p")[0]!,
      () => {
        editor.commands.setTextSelection({
          from: prosePos,
          to: prosePos + "Outside prose".length,
        });
      },
    );

    await waitFor(() =>
      expect(getFormatPainterState(editor.state).mode).toBe("idle"),
    );

    const outsidePara = editor.state.doc.child(proseIdx);
    expect(outsidePara.attrs.textAlign).toBe("right");
    const outsideMarks = outsidePara.firstChild!.marks;
    expect(outsideMarks.some((m) => m.type.name === "bold")).toBe(true);
    const outsideStyle = outsideMarks.find((m) => m.type.name === "textStyle");
    expect(outsideStyle?.attrs.color).toBeTruthy();
    expect(outsideStyle?.attrs.fontSize).toBe("15px");

    // 2. Partial substring inside styled cell copies ONLY text format (table: null)
    const partialFrom = bodyCell.cellPos + 2 + "Hello ".length;
    act(() => {
      editor.commands.setTextSelection({
        from: partialFrom,
        to: partialFrom + "world".length,
      });
    });
    const partialCopied = captureFormatFromState(editor.state);
    expect(partialCopied.table).toBeNull();
    expect(partialCopied.text.bold).toBe(true);
    expect(partialCopied.text.italic).toBe(true);

    // 3. Regular styled text -> table CellSelection keeps each cell's fill & borders
    const styledParaStart = prosePos + editor.state.doc.child(1).nodeSize;
    act(() => {
      editor.commands.setTextSelection({
        from: styledParaStart,
        to: styledParaStart + "Outside styled".length,
      });
    });
    expect(copyFormatOnly(editor)).toBe(true);

    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          CellSelection.create(
            editor.state.doc,
            headerCell.cellPos,
            bodyCell.cellPos,
          ),
        ),
      );
    });
    expect(applyCopiedFormat(editor)).toBe(true);

    const updatedHeader = getCellPos(editor, 0, 0).cellNode;
    const updatedBody = getCellPos(editor, 0, 1).cellNode;
    expect(updatedHeader.attrs.backgroundColor).toBeTruthy();
    expect(updatedBody.attrs.backgroundColor).toBeTruthy();
    expect(updatedBody.attrs.border).toBeTruthy();
    expect(
      updatedBody.firstChild!.firstChild!.marks.some(
        (m) => m.type.name === "underline",
      ),
    ).toBe(true);
  });
});
