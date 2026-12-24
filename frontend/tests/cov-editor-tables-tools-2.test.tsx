import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Editor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Schema } from "@tiptap/pm/model";
import { EditorState, NodeSelection, TextSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import { EditorView } from "@tiptap/pm/view";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildEditorExtensions } from "@/components/pages/editor/extensions";
import {
  activateFormatPainter,
  applyCopiedFormat,
  applyFormatPainterIfActive,
  applyFormatToView,
  cancelFormatPainter,
  captureFormatFromState,
  copyFormatOnly,
  FormatPainter,
  isFormatPainterActive,
} from "@/components/pages/editor/format-painter";
import { TableBorderMenu } from "@/components/pages/editor/table-border-menu";
import {
  classifyTableHeaderBlocks,
  computeActiveStickyHeaders,
  TableStickyHeaders,
} from "@/components/pages/editor/table-sticky-headers";
import { RichTextContent } from "@/components/pages/rich-text-editor";
import { TooltipProvider } from "@/components/ui/tooltip";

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

function findTextPos(editor: Editor, text: string): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text?.includes(text)) {
      found = pos + node.text.indexOf(text);
    }
  });
  return found;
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

afterEach(() => {
  while (editorsToDestroy.length > 0) {
    const ed = editorsToDestroy.pop()!;
    const el = ed.options.element;
    ed.destroy();
    if (el instanceof HTMLElement && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
  document.documentElement.lang = "";
  vi.restoreAllMocks();
});

describe("Format Painter core and edge cases", () => {
  it("handles null/uneditable guards, locale vi toast, Escape shortcut, and focus on activate", () => {
    expect(isFormatPainterActive(null)).toBe(false);
    expect(activateFormatPainter(null, "once")).toBe(false);
    expect(copyFormatOnly(null)).toBe(false);
    expect(cancelFormatPainter(null)).toBe(false);
    expect(applyCopiedFormat(null)).toBe(false);
    expect(applyFormatPainterIfActive(null)).toBe(false);

    const editor = createEditor("<p><strong>Hi</strong></p><p>There</p>");
    expect(isFormatPainterActive(editor)).toBe(false);
    expect(cancelFormatPainter(editor)).toBe(false);
    expect(applyCopiedFormat(editor)).toBe(false);
    expect(applyFormatPainterIfActive(editor)).toBe(false);

    // Escape shortcut returns false when idle
    const idleEsc = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(idleEsc);
    expect(idleEsc.defaultPrevented).toBe(false);

    // Unfocused editor gets focused when activated
    const focusSpy = vi.spyOn(editor.view, "focus");
    expect(activateFormatPainter(editor, "once")).toBe(true);
    expect(focusSpy).toHaveBeenCalled();
    expect(isFormatPainterActive(editor)).toBe(true);

    // Escape shortcut cancels when active
    const activeEsc = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    editor.view.dom.dispatchEvent(activeEsc);
    expect(isFormatPainterActive(editor)).toBe(false);

    // Vietnamese locale on copyFormatOnly
    document.documentElement.lang = "vi";
    expect(copyFormatOnly(editor)).toBe(true);

    // Uneditable editor refuses format painter operations
    editor.setEditable(false);
    expect(activateFormatPainter(editor, "once")).toBe(false);
    expect(copyFormatOnly(editor)).toBe(false);
    expect(applyCopiedFormat(editor)).toBe(false);
    expect(applyFormatPainterIfActive(editor)).toBe(false);
    expect(
      applyFormatToView(editor.view, captureFormatFromState(editor.state)),
    ).toBe(false);
  });

  it("captures and applies formats for code blocks, invalid heading levels, empty paragraphs, adjacent spans, and non-paragraph cells", () => {
    const editor = createEditor(
      `<h1>Head</h1>
       <pre><code>code line</code></pre>
       <p></p>
       <p><strong>hel</strong><em>lo</em> world</p>
       <blockquote><p>Quoted</p></blockquote>
       <p><u><em><s><code>UISC</code></s></em></u><a href="https://example.org">Lnk</a> PlainNoop</p>
       <table><tbody>
         <tr>
           <td style="text-align: center"><ul><li><p>Item</p></li></ul><p>CellTail</p></td>
           <td><p><span style="color: #dc2626; font-size: 18px">StyledText</span></p></td>
           <td><p></p></td>
           <td style="color: #dc2626; font-size: 18px"><p>Target</p></td>
         </tr>
       </tbody></table>
       <img src="/a.png" alt="img">
       <p>OutPara</p>`,
    );

    // 1. Out-of-range heading level (level 5) -> normaliseHeadingLevel falls back to 1
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(0, undefined, { level: 5 }),
    );
    editor.commands.setTextSelection(2);
    const badHeadingFmt = captureFormatFromState(editor.state);
    expect(badHeadingFmt.block.headingLevel).toBe(1);

    // 2. CodeBlock -> blockToFormat default + findBlockForTextSelection fallback
    const codePos = findTextPos(editor, "code line");
    editor.commands.setTextSelection(codePos);
    const codeFmt = captureFormatFromState(editor.state);
    expect(codeFmt.block.blockType).toBe("paragraph");
    expect(codeFmt.block.headingLevel).toBeNull();

    // Selection spanning from codeBlock into empty paragraph hits nodesBetween inside findBlockForTextSelection
    editor.commands.setTextSelection({
      from: codePos,
      to: codePos + "code line".length + 3,
    });
    const spanFmt = captureFormatFromState(editor.state);
    expect(spanFmt.block.blockType).toBe("paragraph");

    // 3. Empty paragraph -> sampleMarksFromTextSelection falls back to $from.marks()
    let emptyParaPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (
        emptyParaPos < 0 &&
        node.type.name === "paragraph" &&
        node.textContent === ""
      ) {
        emptyParaPos = pos + 1;
      }
    });
    editor.commands.setTextSelection(emptyParaPos);
    expect(captureFormatFromState(editor.state).text.bold).toBe(false);

    // 4. NodeSelection inside editor returns false in applyFormatToView
    let imgPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "image") imgPos = pos;
    });
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, imgPos)),
    );
    expect(applyFormatToView(editor.view, badHeadingFmt)).toBe(false);

    // 5. Merged text segments (`hel` + `lo`) + caret at end of word
    const helPos = findTextPos(editor, "hel");
    const wordEndPos = helPos + "hello".length;
    editor.commands.setTextSelection(wordEndPos);
    expect(applyFormatToView(editor.view, badHeadingFmt)).toBe(true);

    // 6. Full-block selection covering blockquote -> paragraph (hits line 867)
    const quotedPos = findTextPos(editor, "Quoted");
    editor.commands.setTextSelection({
      from: quotedPos - 1,
      to: quotedPos + "Quoted".length + 1,
    });
    expect(applyFormatToView(editor.view, badHeadingFmt)).toBe(true);

    // Copy & apply underline/italic/strike/code/link + collapsed caret inside middle of word (133-153, 437-447, 598, 613-614)
    const lnkPos = findTextPos(editor, "Lnk");
    editor.commands.setTextSelection({ from: lnkPos, to: lnkPos + 3 });
    expect(captureFormatFromState(editor.state).text.bold).toBe(false);

    const styledSpan = findTextPos(editor, "UISC");
    editor.commands.setTextSelection({
      from: styledSpan,
      to: styledSpan + "UISC".length,
    });
    const allMarksFmt = captureFormatFromState(editor.state);
    expect(allMarksFmt.text.italic).toBe(true);
    expect(allMarksFmt.text.underline).toBe(true);
    expect(allMarksFmt.text.strike).toBe(true);
    expect(allMarksFmt.text.code).toBe(true);

    // Apply allMarksFmt with collapsed caret at START of "PlainNoop" (hits 598 & 613-614)
    const noopPos = findTextPos(editor, "PlainNoop");
    editor.commands.setTextSelection(noopPos);
    expect(applyFormatToView(editor.view, allMarksFmt)).toBe(true);

    // 7. Apply identical format to non-empty selection without exitAfterApply -> returns false (line 893)
    const samePos = findTextPos(editor, "OutPara");
    editor.commands.setTextSelection({
      from: samePos,
      to: samePos + "OutPara".length,
    });
    const sameFmt = captureFormatFromState(editor.state);
    expect(
      applyFormatToView(editor.view, sameFmt, { exitAfterApply: false }),
    ).toBe(false);

    // Also test applyCopiedFormat & applyFormatPainterIfActive when copied exists + EN toast (943, 965-968, 974-977)
    document.documentElement.lang = "en";
    copyFormatOnly(editor);
    editor.commands.setTextSelection(noopPos);
    expect(applyCopiedFormat(editor)).toBe(true);
    activateFormatPainter(editor, "once");
    expect(applyFormatPainterIfActive(editor)).toBe(true);

    // 8. Table cell containing a list + copying styled cell text to empty cell (lines 642, 709-718)
    const cells = getCells(editor);
    editor.commands.setTextSelection(cells[1]! + 2);
    const styledCellFmt = captureFormatFromState(editor.state);
    editor.commands.setTextSelection(cells[2]! + 2);
    expect(applyFormatToView(editor.view, styledCellFmt)).toBe(true);
    const emptyTargetCell = editor.state.doc.nodeAt(getCells(editor)[2]!)!;
    expect(emptyTargetCell.attrs.color).toBeTruthy();
    expect(emptyTargetCell.attrs.fontSize).toBe("18px");

    // 9. Prose text format (with color/fontSize/align) applied to cell with list AND empty cell AND cell with textAlign (lines 775-800)
    const proseSource = createEditor(
      '<p style="text-align: right"><span style="color: #2563eb; font-size: 14px">Prose</span></p>',
    );
    proseSource.commands.setTextSelection({ from: 1, to: 6 });
    const proseFmt = captureFormatFromState(proseSource.state);

    const updatedCells = getCells(editor);
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(
          editor.state.doc,
          updatedCells[0]!,
          updatedCells[3]!,
        ),
      ),
    );
    expect(applyFormatToView(editor.view, proseFmt)).toBe(true);
    expect(editor.state.doc.nodeAt(getCells(editor)[0]!)!.attrs.textAlign).toBe(
      "right",
    );

    // 10. Cross-boundary selection starting OUTSIDE table (Head) and ending INSIDE cell 0 (findEnclosingCell($from) === null lines 235-236)
    const crossState = EditorState.create({
      doc: editor.state.doc,
      selection: TextSelection.create(
        editor.state.doc,
        findTextPos(editor, "Head"),
        findTextPos(editor, "Item"),
      ),
    });
    expect(captureFormatFromState(crossState).table).toBeNull();

    // 11. Full-row selection capture & apply onto body row AND reverse null-headerLevel row onto header row (lines 349-350, 721, 737-762)
    const rowTable = createEditor(
      `<table><tbody>
        <tr data-header-level="1"><th><p>RH1</p></th><th><p>RH2</p></th></tr>
        <tr><td><p>RB1</p></td><td><p>RB2</p></td></tr>
      </tbody></table>`,
    );
    const rCells = getCells(rowTable);
    rowTable.view.dispatch(
      rowTable.state.tr.setSelection(
        CellSelection.create(rowTable.state.doc, rCells[0]!, rCells[1]!),
      ),
    );
    const fullRowFmt = captureFormatFromState(rowTable.state);
    expect(fullRowFmt.table?.isFullRowSelection).toBe(true);
    rowTable.view.dispatch(
      rowTable.state.tr.setSelection(
        CellSelection.create(rowTable.state.doc, rCells[2]!, rCells[3]!),
      ),
    );
    expect(applyFormatToView(rowTable.view, fullRowFmt)).toBe(true);
    expect(rowTable.state.doc.firstChild!.child(1).attrs.headerLevel).toBe(1);

    // Apply row with null headerLevel onto header row -> exercises ?? null (line 745)
    const plainRowTable = createEditor(
      `<table><tbody><tr><td><p>P1</p></td><td><p>P2</p></td></tr></tbody></table>`,
    );
    const prCells = getCells(plainRowTable);
    plainRowTable.view.dispatch(
      plainRowTable.state.tr.setSelection(
        CellSelection.create(plainRowTable.state.doc, prCells[0]!, prCells[1]!),
      ),
    );
    const plainRowFmt = captureFormatFromState(plainRowTable.state);
    const r2Cells = getCells(rowTable);
    rowTable.view.dispatch(
      rowTable.state.tr.setSelection(
        CellSelection.create(rowTable.state.doc, r2Cells[0]!, r2Cells[1]!),
      ),
    );
    expect(applyFormatToView(rowTable.view, plainRowFmt)).toBe(true);
    expect(rowTable.state.doc.firstChild!.child(0).attrs.headerLevel).toBeNull();
  });

  it("covers NodeSelection inside table cell, heading-locked container schema, and plugin mouse/timer guards", async () => {
    // 1. NodeSelection on an image inside a table cell (lines 241-242)
    const imgInTableEditor = createEditor(
      `<table><tbody><tr><td><img src="/x.png" alt="cellimg"></td></tr></tbody></table>`,
    );
    let imgPos = -1;
    imgInTableEditor.state.doc.descendants((node, pos) => {
      if (node.type.name === "image") imgPos = pos;
    });
    imgInTableEditor.view.dispatch(
      imgInTableEditor.state.tr.setSelection(
        NodeSelection.create(imgInTableEditor.state.doc, imgPos),
      ),
    );
    expect(captureFormatFromState(imgInTableEditor.state).table).toBeNull();

    // 2. Custom schema where container allows ONLY heading (cannot replace heading with paragraph -> line 535)
    const customSchema = new Schema({
      nodes: {
        doc: { content: "heading+" },
        paragraph: {
          content: "text*",
          group: "block",
          attrs: { textAlign: { default: null }, indent: { default: 0 } },
          toDOM: () => ["p", 0],
        },
        heading: {
          content: "text*",
          attrs: { level: { default: 2 }, textAlign: { default: null }, indent: { default: 0 } },
          toDOM: (node) => [`h${node.attrs.level}`, 0],
        },
        text: { group: "inline" },
      },
    });
    const host = document.createElement("div");
    document.body.appendChild(host);
    const view = new EditorView(host, {
      state: EditorState.create({
        schema: customSchema,
        doc: customSchema.node("doc", null, [
          customSchema.node("heading", { level: 2 }, [customSchema.text("Title")]),
        ]),
      }),
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
    const paraFmt = captureFormatFromState(
      createEditor('<p style="text-align: center">P</p>').state,
    );
    expect(applyFormatToView(view, paraFmt)).toBe(true);
    expect(view.state.doc.firstChild!.type.name).toBe("heading");
    expect(view.state.doc.firstChild!.attrs.textAlign).toBe("center");
    view.destroy();
    host.remove();

    // 3. Plugin mouse/timer guards: defaultPrevented, button inside editor, text-node target, rapid click timer reset
    const editor = createEditor(
      `<p>First</p><p>Second</p><button type="button">Btn</button>`,
    );
    editor.commands.setTextSelection({ from: 1, to: 6 });
    activateFormatPainter(editor, "locked");

    const p2 = editor.view.dom.querySelectorAll("p")[1]!;
    // Ignored: defaultPrevented mousedown (not shift+CellSelection)
    const prevented = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    prevented.preventDefault();
    p2.dispatchEvent(prevented);

    // Ignored: mousedown on a button element
    const fakeBtn = document.createElement("button");
    p2.appendChild(fakeBtn);
    fakeBtn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));

    // Valid: mousedown on a Text node + rapid click timer clear + async mouseup paint + window Escape (1037-1039, 1059-1060, 1081-1088, 1097-1098)
    // Use standalone StarterKit + FormatPainter editor so DOM Text-node mousedown isn't blocked by TableRowResize
    const fpHost = document.createElement("div");
    document.body.appendChild(fpHost);
    const fpEditor = new Editor({
      element: fpHost,
      extensions: [StarterKit, FormatPainter],
      content: `<p><strong>Source</strong></p><p>PlainTarget</p>`,
    });
    editorsToDestroy.push(fpEditor);
    fpEditor.commands.setTextSelection({ from: 1, to: 7 });
    activateFormatPainter(fpEditor, "once");

    const fpTargetP = fpEditor.view.dom.querySelectorAll("p")[1]!;
    const textNode = fpTargetP.firstChild!;
    textNode.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0 }),
    );
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0 }));
    // Second rapid click clears previous applyTimer (1037-1039)
    textNode.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0 }),
    );
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0 }));
    fpEditor.commands.setTextSelection({ from: 11, to: 22 });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(isFormatPainterActive(fpEditor)).toBe(false);

    // Re-activate once mode and press Escape via window keydown (1097-1098)
    activateFormatPainter(fpEditor, "once");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(isFormatPainterActive(fpEditor)).toBe(false);

    // Shift+mousedown with defaultPrevented when CellSelection is active (lines 1048-1054)
    const tblEditor = createEditor(
      `<table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>`,
    );
    const cells = getCells(tblEditor);
    tblEditor.commands.setTextSelection(cells[0]! + 2);
    activateFormatPainter(tblEditor, "once");
    tblEditor.view.dispatch(
      tblEditor.state.tr.setSelection(
        CellSelection.create(tblEditor.state.doc, cells[0]!, cells[1]!),
      ),
    );
    const shiftPrevented = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 0,
      shiftKey: true,
    });
    shiftPrevented.preventDefault();
    tblEditor.view.dom.querySelector("td")!.dispatchEvent(shiftPrevented);
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0 }));
  });
});

describe("table sticky headers edge cases", () => {
  it("handles tableBottomOffset, sticky chrome, enclosing scroll box, col style/cell fallbacks, rowspan clamping, horizontal scroll, read-only link clicks, and null containerRef", async () => {
    // 1. computeActiveStickyHeaders tableBottomOffset (line 146)
    const blocks = classifyTableHeaderBlocks([
      { index: 0, explicitLevel: 1, allHeaderCells: true, top: -20, bottom: 20, height: 40 },
      { index: 1, explicitLevel: null, allHeaderCells: false, top: 20, bottom: 80, height: 60 },
    ]).blocks;
    const pushed = computeActiveStickyHeaders({ top: -20, bottom: 80 }, blocks, 50);
    expect(pushed.translateY).toBe(-10);

    // 2. Null containerRef covers lines 520-522 and 637
    const NullContainerTest = () => {
      const ref = useRef<HTMLDivElement | null>(null);
      return <TableStickyHeaders containerRef={ref} editable />;
    };
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = (cb: FrameRequestCallback) =>
      window.setTimeout(() => cb(performance.now()), 0);
    window.cancelAnimationFrame = (id: number) => window.clearTimeout(id);

    try {
      const nullView = render(<NullContainerTest />);
      await new Promise((r) => setTimeout(r, 20));
      nullView.unmount();

      // 3. Sticky chrome + enclosing scroll container + col style.width fallback + rowspan clamping + horizontal scroll + posAtDOM catch
      const headerChrome = document.createElement("header");
      headerChrome.style.position = "sticky";
      rect(headerChrome, 0, 1000, 0, 48);
      document.body.appendChild(headerChrome);

      const fixedHeader = document.createElement("header");
      fixedHeader.style.position = "fixed";
      rect(fixedHeader, 0, 1000, 0, 40);
      document.body.appendChild(fixedHeader);

      const plainHeader = document.createElement("header");
      rect(plainHeader, 0, 1000, 0, 32);
      document.body.appendChild(plainHeader);

      const hiddenChrome = document.createElement("div");
      hiddenChrome.setAttribute("data-sticky-chrome", "true");
      hiddenChrome.style.display = "none";
      document.body.appendChild(hiddenChrome);

      const editor = createEditor(
        `<table><tbody>
          <tr data-header-level="1"><th rowspan="3" colwidth="140"><p>H1a</p></th><th colwidth="160"><p>H1b</p></th></tr>
          <tr data-header-level="1"><th><p>H1c</p></th></tr>
          <tr><td><p>Body1</p></td><td><p>Body2</p></td></tr>
        </tbody></table>`,
      );

      let containerNode: HTMLDivElement | null = null;
      const StickyHarness = () => {
        const ref = useRef<HTMLDivElement | null>(null);
        return (
          <div
            id="scroll-box"
            style={{ overflowY: "auto", height: "300px" }}
          >
            <div
              ref={(el) => {
                ref.current = el;
                containerNode = el;
              }}
            >
              <EditorContent editor={editor} />
              <TableStickyHeaders editor={editor} containerRef={ref} editable />
            </div>
          </div>
        );
      };

      const view = render(<StickyHarness />);
      const scrollBox = view.container.querySelector("#scroll-box") as HTMLDivElement;
      Object.defineProperty(scrollBox, "scrollHeight", {
        configurable: true,
        value: 1000,
      });
      Object.defineProperty(scrollBox, "clientHeight", {
        configurable: true,
        value: 300,
      });
      rect(scrollBox, 0, 800, 60, 300);
      const scrollBySpy = vi.fn();
      scrollBox.scrollBy = scrollBySpy;

      const wrapper = view.container.querySelector(".tableWrapper") as HTMLElement;
      const table = view.container.querySelector("table") as HTMLTableElement;
      rect(wrapper, 10, 500, -100, 600);
      rect(table, 10, 500, -100, 600);
      const rows = Array.from(table.querySelectorAll("tr"));
      rect(rows[0]!, 10, 500, -40, 40);
      rect(rows[1]!, 10, 500, 0, 40);
      rect(rows[2]!, 10, 500, 40, 400);
      // Set col.style.width while rectWidth remains 0 -> hits lines 260-265
      table.querySelectorAll("col").forEach((col) => {
        (col as HTMLElement).style.width = "140px";
      });

      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });

      const overlay = await waitFor(() => {
        const found = view.container.querySelector(
          '[data-sticky-table-overlay="true"]',
        );
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      // Row 0 had rowspan=3 across a 2-row H1 block -> clamped to rowspan=2 (line 332)
      expect(overlay.querySelector("th")!.getAttribute("rowspan")).toBe("2");

      // Horizontal scroll on wrapper updates overlay track transform (lines 397-400)
      wrapper.scrollLeft = 45;
      await waitFor(() => {
        fireEvent.scroll(wrapper);
        expect(
          (overlay.firstElementChild as HTMLElement).style.transform,
        ).toContain("-45px");
      });

      // Click overlay while posAtDOM throws -> scrolls scrollBox (line 443) and hits catch focus (lines 458-459)
      const posSpy = vi.spyOn(editor.view, "posAtDOM").mockImplementation(() => {
        throw new Error("detached");
      });
      fireEvent.click(overlay.querySelector("th")!);
      expect(scrollBySpy).toHaveBeenCalled();
      posSpy.mockRestore();

      // Clear containerRef.current -> recompute clears overlays (lines 520-522)
      void containerNode;
      view.unmount();
      headerChrome.remove();
      fixedHeader.remove();
      plainHeader.remove();
      hiddenChrome.remove();

      // 3b. <col> with 0/empty style.width (line 263) + sub-pixel wrapper/table width rounding to 0 fallback (line 280)
      const zeroWidthHost = document.createElement("div");
      zeroWidthHost.innerHTML = `<div class="tableWrapper"><table><colgroup><col style="width: 0px"><col></colgroup><tbody>
        <tr data-header-level="1"><th><p>Z1</p></th><th><p>Z2</p></th></tr>
        <tr><td><p>D1</p></td><td><p>D2</p></td></tr>
      </tbody></table></div>`;
      const ZeroWidthTest = () => {
        const ref = useRef<HTMLDivElement | null>(null);
        return (
          <div>
            <div ref={ref} />
            <TableStickyHeaders containerRef={ref} editable={false} />
          </div>
        );
      };
      const zeroView = render(<ZeroWidthTest />);
      const zeroContainer = zeroView.container.firstElementChild!.firstElementChild as HTMLDivElement;
      zeroContainer.appendChild(zeroWidthHost);
      const zeroWrapper = zeroWidthHost.querySelector(".tableWrapper") as HTMLElement;
      const zeroTable = zeroWidthHost.querySelector("table") as HTMLTableElement;
      const zeroRows = Array.from(zeroTable.querySelectorAll("tr"));
      rect(zeroWrapper, 0, 0.4, -100, 400);
      rect(zeroTable, 0, 0, -100, 400);
      rect(zeroRows[0]!, 0, 0, -40, 40);
      rect(zeroRows[1]!, 0, 0, 0, 300);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      await waitFor(() => {
        expect(zeroView.container.querySelector('[data-sticky-table-overlay="true"]')).not.toBeNull();
      });
      zeroView.unmount();

      // 4. Read-only RichTextContent sticky overlay: no <col>, colspan cell fallback, rowspan=1 clamp, and link click forwarding (lines 268-286, 331, 420-436)
      const readView = render(
        <RichTextContent
          content={`<table><tbody>
            <tr data-header-level="1"><th rowspan="2"><p><a href="#sec">Section</a></p></th><th><p>Side</p></th></tr>
            <tr><td><p>Data 2</p></td></tr>
            <tr><td><p>Data 3</p></td><td><p>Data 4</p></td></tr>
          </tbody></table>`}
        />,
      );
      const readTable = await waitFor(() => {
        const t = readView.container.querySelector("table");
        expect(t).not.toBeNull();
        return t as HTMLTableElement;
      });
      // Remove <col> elements so measureTableColumnWidths falls back to firstRow cells (268-286)
      readTable.querySelectorAll("col").forEach((c) => c.remove());
      const readWrapper = readTable.closest(".tableWrapper") as HTMLElement;
      rect(readWrapper, 0, 400, -100, 500);
      rect(readTable, 0, 400, -100, 500);
      const readRows = Array.from(readTable.querySelectorAll("tr"));
      rect(readRows[0]!, 0, 400, -40, 40);
      rect(readRows[1]!, 0, 400, 0, 150);
      if (readRows[2]) rect(readRows[2], 0, 400, 150, 150);
      rect(readRows[0]!.querySelector("th")!, 0, 200, -40, 40);

      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      const readOverlay = await waitFor(() => {
        const el = readView.container.querySelector(
          '[data-sticky-table-overlay="true"]',
        );
        expect(el).not.toBeNull();
        return el as HTMLElement;
      });
      // 1-row H1 block with rowspan=2 -> removes rowspan attribute (line 331)
      expect(readOverlay.querySelector("th")!.hasAttribute("rowspan")).toBe(false);

      const realLink = readTable.querySelector("a")!;
      const realLinkClick = vi.spyOn(realLink, "click").mockImplementation(() => {});
      const overlayCell = readOverlay.querySelector("th")!;
      const overlayLink = readOverlay.querySelector("a")!;
      // Link click when cloned cell has no matching link index hits `: undefined` branch (line 429)
      Object.defineProperty(overlayCell, "querySelectorAll", {
        configurable: true,
        value: () => [],
      });
      fireEvent.click(overlayLink);
      expect(realLinkClick).not.toHaveBeenCalled();
      delete (overlayCell as unknown as Record<string, unknown>).querySelectorAll;

      fireEvent.click(overlayLink);
      expect(realLinkClick).toHaveBeenCalled();

      // Click non-link area of read-only overlay
      fireEvent.click(readOverlay.querySelector("th")!);
      readView.unmount();
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
    }
  });
});

describe("TableBorderMenu full interactions", () => {
  it("supports hex color sync, diagonal placement label fallback, hover/focus, custom color, palette swatches, groove style, and reset", async () => {
    const user = userEvent.setup();
    const onSelectComplete = vi.fn();

    // Null editor renders disabled button
    const nullView = render(
      <TooltipProvider>
        <TableBorderMenu editor={null} />
      </TooltipProvider>,
    );
    expect(screen.getByRole("button", { name: "Table borders" })).toBeDisabled();
    nullView.unmount();

    const editor = createEditor(
      `<table><tbody>
        <tr>
          <td style="border: 0px solid transparent" data-diagonal-down="1px solid #dc2626"><p>A</p></td>
          <td><p>B</p></td>
        </tr>
        <tr><td><p>C</p></td><td><p>D</p></td></tr>
      </tbody></table>`,
    );
    const cells = getCells(editor);
    editor.commands.setTextSelection(cells[0]! + 2);

    render(
      <TooltipProvider>
        <TableBorderMenu editor={editor} onSelectComplete={onSelectComplete} />
      </TooltipProvider>,
    );

    // 1. Open on diagonal-down cell -> placementLabelMap["diagonal-down"] falls back to "All borders" (line 298) & hex color syncs (lines 238-239)
    await user.click(screen.getByRole("button", { name: "Table borders" }));
    expect(screen.getByText("All borders")).toBeInTheDocument();

    // Hover & focus placement buttons, then mouseLeave
    const outerBtn = screen.getByRole("radio", { name: "Outside borders" });
    fireEvent.mouseEnter(outerBtn);
    expect(screen.getByText("Outside borders")).toBeInTheDocument();
    fireEvent.mouseLeave(outerBtn.parentElement!);

    // Click No border -> then click Width "2px" (upgrades "none" -> "all", line 446!) -> then click "3px" (keeps placement, line 447!)
    await user.click(screen.getByRole("radio", { name: "No border" }));
    await user.click(screen.getByRole("radio", { name: "2px" }));
    expect(editor.getHTML()).toContain("border: 2px");
    await user.click(screen.getByRole("radio", { name: "3px" }));
    expect(editor.getHTML()).toContain("border: 3px");

    // Open Style menu while width="2px" and pick Groove (upgrades width to "3px", line 487!)
    await user.click(screen.getByRole("radio", { name: "2px" }));
    await user.click(screen.getByRole("button", { name: "Style" }));
    await user.click(screen.getByRole("radio", { name: "Groove (3D engrave)" }));
    expect(editor.getHTML()).toContain("groove");
    expect(editor.getHTML()).toContain("3px");

    // Open Style menu while width="3px" and pick Dashed (width="3px" unchanged -> keeps config.width, line 488!)
    await user.click(screen.getByRole("button", { name: "Style" }));
    await user.click(screen.getByRole("radio", { name: "Dashed" }));
    expect(editor.getHTML()).toContain("dashed");

    // Click No border -> then change custom border color input (lines 529-537!)
    await user.click(screen.getByRole("radio", { name: "No border" }));
    fireEvent.change(screen.getByLabelText("Custom border colour"), {
      target: { value: "#123456" },
    });
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.border).toContain("#123456");

    // Custom color again when placement !== "none"
    fireEvent.change(screen.getByLabelText("Custom border colour"), {
      target: { value: "#654321" },
    });
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.border).toContain("#654321");

    // Click No border -> then click palette swatch (lines 569-574!)
    await user.click(screen.getByRole("radio", { name: "No border" }));
    await user.click(screen.getByRole("gridcell", { name: "Colour 11" }));
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.border).toContain("#dc2626");

    // Open Style menu and pick Groove (hits BOX_PREVIEW_STYLES)
    await user.click(screen.getByRole("button", { name: "Style" }));
    await user.click(screen.getByRole("radio", { name: "Groove (3D engrave)" }));
    expect(editor.getHTML()).toContain("groove");

    // Click palette swatch when placement !== "none"
    await user.click(screen.getByRole("gridcell", { name: "Colour 14" }));

    // Click Default reset
    await user.click(screen.getByRole("button", { name: "Default" }));
    expect(onSelectComplete).toHaveBeenCalled();

    // Reopen when cell has hex color (border: 1px solid #dc2626 directly in attrs)
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(cells[0]!, undefined, {
        ...editor.state.doc.nodeAt(cells[0]!)!.attrs,
        border: "1px solid #dc2626",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Table borders" }));
    expect(
      (screen.getByLabelText("Custom border colour") as HTMLInputElement).value,
    ).toBe("#dc2626");
  });
});

describe("Format Painter on unusual selections", () => {
  const boldFormat = () => {
    const source = createEditor("<p><strong>Bold</strong></p>");
    source.commands.setTextSelection({ from: 1, to: 5 });
    return captureFormatFromState(source.state);
  };

  it("reads a blank saved alignment as none, and a selection without text as plain", () => {
    const editor = createEditor("<p>One</p>");
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(0, undefined, { textAlign: "  " }),
    );
    expect(captureFormatFromState(editor.state).block.textAlign).toBeNull();

    const empty = createEditor("<p></p><p></p>");
    empty.commands.setTextSelection({ from: 1, to: 3 });
    expect(empty.state.selection.empty).toBe(false);
    expect(captureFormatFromState(empty.state)).toMatchObject({
      text: { bold: false, textStyle: { color: null } },
      block: { blockType: "paragraph" },
      table: null,
    });
  });

  it("takes the block format from the first paragraph after a code block", () => {
    const editor = createEditor(
      `<pre><code>x</code></pre><p style="text-align: center">a</p><p style="text-align: right">b</p>`,
    );
    editor.commands.setTextSelection({
      from: findTextPos(editor, "x"),
      to: findTextPos(editor, "b") + 1,
    });
    expect(captureFormatFromState(editor.state).block.textAlign).toBe("center");
  });

  it("captures heading cells, empty cells, and the marks at a caret in a cell", () => {
    const editor = createEditor(
      `<table><tbody><tr><td><h2>Big</h2></td><td><p></p></td><td><p>a<strong>b</strong></p></td></tr></tbody></table>`,
    );
    const cells = getCells(editor);
    editor.view.dispatch(
      editor.state.tr.setSelection(
        CellSelection.create(editor.state.doc, cells[0]!, cells[1]!),
      ),
    );
    const [heading, blank] = captureFormatFromState(editor.state).table!.cells[0]!;
    expect(heading!.block).toMatchObject({ blockType: "heading", headingLevel: 2 });
    expect(blank!.text).toMatchObject({ bold: false, textStyle: { color: null } });

    const boldAt = (pos: number) => {
      editor.commands.setTextSelection(pos);
      return captureFormatFromState(editor.state).table!.cells[0]![0]!.text.bold;
    };
    const text = findTextPos(editor, "a");
    expect(boldAt(text)).toBe(false);
    expect(boldAt(text + 2)).toBe(true);
    expect(boldAt(cells[1]! + 2)).toBe(false);
    editor.commands.setTextSelection(text);
    editor.commands.toggleBold();
    expect(editor.state.storedMarks).not.toBeNull();
    expect(
      captureFormatFromState(editor.state).table!.cells[0]![0]!.text.bold,
    ).toBe(true);
  });

  it("only sets the marks for typing when the caret touches no word", () => {
    const format = boldFormat();
    const paint = (editor: Editor, pos: number) => {
      editor.commands.setTextSelection(pos);
      const before = editor.getHTML();
      expect(applyFormatToView(editor.view, format)).toBe(true);
      expect(editor.getHTML()).toBe(before);
      expect(editor.state.storedMarks?.map((mark) => mark.type.name)).toEqual(["bold"]);
    };
    paint(createEditor("<p></p>"), 1);
    paint(createEditor("<p>a -- b</p>"), 4);
    paint(createEditor("<pre><code>let a</code></pre>"), 2);

    const breaks = createEditor("<p></p>");
    breaks.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "hardBreak" }, { type: "hardBreak" }] },
      ],
    });
    paint(breaks, 2);
  });

  it("paints the cell when all its text is selected, and only the text otherwise", () => {
    const editor = createEditor(
      `<table><tbody><tr><td style="background-color: #fef3c7"><p><strong>From</strong></p></td><td><p>Target</p></td></tr></tbody></table>`,
    );
    const [from, target] = getCells(editor);
    const cell = (pos: number) => editor.state.doc.nodeAt(pos)!;
    const fill = cell(from!).attrs.backgroundColor;
    expect(fill).toBeTruthy();
    editor.commands.setTextSelection(from! + 3);
    const format = captureFormatFromState(editor.state);

    const start = findTextPos(editor, "Target");
    editor.commands.setTextSelection({ from: start, to: start + 3 });
    applyFormatToView(editor.view, format);
    expect(cell(target!).attrs.backgroundColor).toBeNull();
    expect(editor.getHTML()).toContain("<strong>Tar</strong>get");

    editor.commands.setTextSelection({ from: start, to: start + 6 });
    applyFormatToView(editor.view, format);
    expect(cell(target!).attrs.backgroundColor).toBe(fill);
    expect(editor.getHTML()).toContain("<strong>Target</strong>");
  });
});

describe("table sticky headers on read-only pages", () => {
  let frames: FrameRequestCallback[] = [];
  const flush = () => act(() => frames.splice(0).forEach((run) => run(0)));

  beforeEach(() => {
    frames = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) =>
      frames.push(run),
    );
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  });

  function Page({ html, shown = true }: { html: string; shown?: boolean }) {
    const ref = useRef<HTMLDivElement | null>(null);
    return (
      <div>
        {shown ? (
          <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />
        ) : null}
        <TableStickyHeaders containerRef={ref} editable />
      </div>
    );
  }

  /** Every table starts 40px above the top of the window; rows are 40px. */
  function open(...tables: string[]) {
    const html = tables
      .map((rows) => `<div class="tableWrapper"><table><tbody>${rows}</tbody></table></div>`)
      .join("");
    const view = render(<Page html={html} />);
    view.container.querySelectorAll(".tableWrapper").forEach((wrapper) => {
      rect(wrapper, 0, 400, -40, 600);
      rect(wrapper.querySelector("table")!, 0, 400, -40, 600);
      wrapper
        .querySelectorAll("tr")
        .forEach((row, i) => rect(row, 0, 400, -40 + 40 * i, 40));
    });
    flush();
    const overlays = () =>
      Array.from(
        view.container.querySelectorAll<HTMLElement>("[data-sticky-table-overlay]"),
      );
    return { ...view, html, overlays };
  }

  const HEADER = '<tr data-header-level="1"><th>Name</th></tr><tr><td>Ann</td></tr>';

  it("pins a second-level header that has no first level above it", () => {
    const { overlays } = open(
      '<tr data-header-level="2"><th>Sub</th></tr><tr><td>Ann</td></tr>',
    );
    expect(overlays()).toHaveLength(1);
    expect(overlays()[0]).toHaveTextContent(/^Sub$/);
    expect(overlays()[0]!.querySelector("tr")!.style.height).toBe("40px");
  });

  it("stays below the top bar in a window that reports no height", () => {
    const bar = document.createElement("header");
    rect(bar, 0, 1000, 0, 56);
    document.body.appendChild(bar);
    const height = window.innerHeight;
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 0 });
    try {
      expect(open(HEADER).overlays()[0]!.style.top).toBe("56px");
    } finally {
      Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
      bar.remove();
    }
  });

  it("skips tables without rows or headers", () => {
    const { overlays } = open("", "<tr><td>Plain</td></tr>", HEADER);
    expect(overlays()).toHaveLength(1);
    expect(overlays()[0]).toHaveTextContent("Name");
  });

  it("jumps to a row only when a header cell that still exists is clicked", () => {
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const { overlays, container } = open(HEADER);
    const [overlay] = overlays();
    fireEvent.click(overlay!);
    expect(scroll).not.toHaveBeenCalled();
    fireEvent.click(overlay!.querySelector("th")!);
    expect(scroll).toHaveBeenCalledTimes(1);

    container.querySelectorAll(".tableWrapper tr").forEach((row) => row.remove());
    fireEvent.click(overlay!.querySelector("th")!);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("clears the pinned header when the page content goes away", () => {
    const { overlays, rerender, html } = open(HEADER);
    expect(overlays()).toHaveLength(1);
    rerender(<Page html={html} shown={false} />);
    fireEvent.scroll(window);
    flush();
    expect(overlays()).toHaveLength(0);
  });

  it("pins nothing for rows removed before the header is drawn", () => {
    const { overlays, container } = open(HEADER);
    fireEvent.scroll(window);
    act(() => {
      frames.splice(0).forEach((run) => run(0));
      container.querySelectorAll(".tableWrapper tr").forEach((row) => row.remove());
    });
    expect(overlays()[0]!.querySelectorAll("tr")).toHaveLength(0);
  });

  it("pins a header column that the first row is too short to measure", () => {
    const { overlays } = open(
      `<tr data-header-level="1"><th>Title</th></tr>
       <tr data-header-level="1"><th>A</th><th data-header-col="true">Key</th></tr>
       <tr><td>1</td><td>2</td></tr>`,
    );
    const key = overlays()[0]!.querySelector('[data-header-col="true"]')!;
    expect(key).toHaveTextContent("Key");
    expect(key).toHaveAttribute("data-sticky-col-left", "0");
    expect(key).toHaveAttribute("data-sticky-col-natural-left", "0");
  });
});

it("previews the border placement that has keyboard focus", async () => {
  const user = userEvent.setup();
  const editor = createEditor(
    "<table><tbody><tr><td><p>A</p></td></tr></tbody></table>",
  );
  editor.commands.setTextSelection(4);
  render(
    <TooltipProvider>
      <TableBorderMenu editor={editor} />
    </TooltipProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Table borders" }));
  expect(screen.queryByText("Outside borders")).not.toBeInTheDocument();
  act(() => screen.getByRole("radio", { name: "Outside borders" }).focus());
  expect(screen.getByText("Outside borders")).toBeInTheDocument();
});
