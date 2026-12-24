import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CellSelection } from "@tiptap/pm/tables";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RichTextEditor } from "@/components/pages/rich-text-editor";

type TestEditor = {
  state: import("@tiptap/pm/state").EditorState;
  view: import("@tiptap/pm/view").EditorView;
  commands: {
    setTextSelection: (
      position: number | { from: number; to: number },
    ) => boolean;
  };
  getHTML: () => string;
};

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

/** Puts the caret in the document and in the browser's selection, so the editor does not read it back elsewhere. */
function placeCaret(editor: TestEditor, position: number) {
  editor.commands.setTextSelection(position);
  const { node, offset } = editor.view.domAtPos(position);
  window.getSelection()!.collapse(node, offset);
}

afterEach(() => {
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .scrollWidth;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .clientWidth;
});

describe("a narrow toolbar", () => {
  /** Makes the toolbar's own action strip too wide for its box, so actions spill into the menu. */
  function squeezeToolbar() {
    const isStrip = (element: HTMLElement) =>
      element.className.includes("min-w-0 flex-1 flex-nowrap");
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return isStrip(this) ? 1000 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return isStrip(this) ? 400 : 0;
      },
    });
  }

  it("moves every action into the More menu, where each still works", async () => {
    squeezeToolbar();
    const click = vi
      .spyOn(HTMLInputElement.prototype, "click")
      .mockImplementation(() => {});
    const { editor, user } = await renderEditor("<p>Hello world</p>");
    act(() => {
      editor.commands.setTextSelection({ from: 1, to: 6 });
    });

    const labels = [
      "Unwrap text",
      "Bulleted list",
      "Numbered list",
      "To-do list",
      "Toggle list",
      "Quote",
      "Code block",
      "Insert divider",
      "Add link",
      "Insert image",
      "Upload file",
    ];
    for (const label of labels) {
      await user.click(
        await screen.findByRole("button", { name: "More formatting actions" }),
      );
      const menu = await screen.findByRole("toolbar", {
        name: "Hidden formatting actions",
      });
      const action = Array.from(menu.querySelectorAll("button")).find(
        (candidate) =>
          candidate
            .getAttribute("aria-label")
            ?.toLowerCase()
            .includes(label.toLowerCase().split(" ")[0]!),
      );
      expect(action, label).toBeDefined();
      await user.click(action!);
      // A dialog from "Add link" would trap focus; close it before the next round.
      const dialog = screen.queryByRole("dialog");
      if (dialog) await user.keyboard("{Escape}");
    }
    expect(click).toHaveBeenCalled();
  });

  it("lists each action under its own name, and shows busy labels while uploading", async () => {
    squeezeToolbar();
    const onUploadFile = vi.fn(() => new Promise<never>(() => {}));
    const view = render(
      <RichTextEditor
        content="<p>hi</p>"
        onChange={vi.fn()}
        onUploadFile={onUploadFile}
      />,
    );
    const dom = (await waitFor(() => {
      const found = view.container.querySelector(
        '.ProseMirror[contenteditable="true"]',
      );
      expect(found).not.toBeNull();
      return found;
    })) as HTMLElement;
    act(() => {
      dom.dispatchEvent(
        new CustomEvent("wikihub:editor-files", {
          detail: [new File(["x"], "a.png", { type: "image/png" })],
        }),
      );
    });
    await userEvent
      .setup()
      .click(
        await screen.findByRole("button", { name: "More formatting actions" }),
      );
    const menu = await screen.findByRole("toolbar", {
      name: "Hidden formatting actions",
    });
    expect(menu.querySelector('[aria-label="Uploading image"]')).not.toBeNull();
    expect(menu.querySelector('[aria-label="Uploading file"]')).not.toBeNull();
  });

  it("measures again when the toolbar is resized", async () => {
    let notify: () => void = () => {};
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    await renderEditor("<p>hi</p>");

    act(() => notify());
    expect(
      screen.getByRole("button", { name: "Upload file" }),
    ).toBeInTheDocument();
  });
});

describe("table actions", () => {
  const TABLE =
    "<table><tbody><tr><td><p>one</p></td><td><p>two</p></td></tr><tr><td><p>three</p></td><td><p>four</p></td></tr></tbody></table>";

  async function rightClickCell(
    dom: HTMLElement,
    cellIndex = 0,
    clientX = 120,
    clientY = 140,
  ) {
    const cell = dom.querySelectorAll("td, th")[cellIndex];
    expect(cell).toBeDefined();
    act(() => {
      cell!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
        }),
      );
    });
    return await screen.findByRole("toolbar", { name: "Table actions" });
  }

  async function inTable() {
    const view = await renderEditor(TABLE);
    const cells: number[] = [];
    view.editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "tableCell" || node.type.name === "tableHeader")
        cells.push(pos);
    });
    act(() => {
      view.dom.focus();
      placeCaret(view.editor, cells[0]! + 2);
    });
    const menu = await rightClickCell(view.dom, 0);
    return { ...view, cells, menu };
  }

  it("opens only on right-click inside a table cell and closes when leaving or scrolling", async () => {
    const { editor, dom } = await renderEditor(`<p>outside</p>${TABLE}`);
    expect(screen.queryByRole("toolbar", { name: "Table actions" })).toBeNull();

    let cell = 0;
    editor.state.doc.descendants((node, pos) => {
      if (!cell && node.type.name === "tableCell") cell = pos;
    });
    act(() => {
      dom.focus();
      editor.commands.setTextSelection(cell + 2);
    });
    expect(screen.queryByRole("toolbar", { name: "Table actions" })).toBeNull();

    const menu = await rightClickCell(dom, 0, 130, 150);
    expect(menu).toHaveStyle({ left: "130px", top: "150px" });

    act(() => {
      editor.commands.setTextSelection(2);
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("toolbar", { name: "Table actions" }),
      ).toBeNull(),
    );
    act(() => {
      window.dispatchEvent(new Event("resize"));
      window.dispatchEvent(new Event("scroll"));
    });
  });

  it("merges the selected cells and splits them again", async () => {
    const { editor, dom, cells, user } = await inTable();

    expect(
      screen.getByRole("button", { name: "Merge selected cells" }),
    ).toBeDisabled();
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(CellSelection.create(doc, cells[0]!, cells[1]!)),
      );
    });
    await rightClickCell(dom, 0);
    await user.click(
      await screen.findByRole("button", { name: "Merge selected cells" }),
    );
    expect(editor.getHTML()).toContain('colspan="2"');

    act(() => {
      placeCaret(editor, cells[0]! + 2);
    });
    await rightClickCell(dom, 0);
    await user.click(await screen.findByRole("button", { name: "Split cell" }));
    expect(editor.getHTML()).not.toContain('colspan="2"');
  });

  it("colours a cell, and adds a row and a column", async () => {
    const { editor, dom, user, cells } = await inTable();

    await user.click(screen.getByRole("button", { name: "Cell colour" }));
    await user.click(await screen.findByRole("gridcell", { name: "Colour 4" }));
    expect(editor.getHTML()).toContain("background-color");

    act(() => placeCaret(editor, cells[0]! + 2));
    await rightClickCell(dom, 0);
    await user.click(await screen.findByRole("button", { name: /^Add$/ }));
    await user.hover(await screen.findByRole("menuitem", { name: "Add row" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Add row below" }),
    );
    expect((editor.getHTML().match(/<tr/g) ?? []).length).toBe(3);

    act(() => placeCaret(editor, cells[0]! + 2));
    await rightClickCell(dom, 0);
    await user.click(await screen.findByRole("button", { name: /^Add$/ }));
    await user.hover(await screen.findByRole("menuitem", { name: "Add row" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Add row above" }),
    );
    expect((editor.getHTML().match(/<tr/g) ?? []).length).toBe(4);

    act(() => placeCaret(editor, cells[0]! + 2));
    await rightClickCell(dom, 0);
    await user.click(await screen.findByRole("button", { name: /^Add$/ }));
    await user.hover(
      await screen.findByRole("menuitem", { name: "Add column" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Add column right" }),
    );
    expect((editor.getHTML().match(/<td/g) ?? []).length).toBeGreaterThan(8);

    act(() => placeCaret(editor, cells[0]! + 2));
    await rightClickCell(dom, 0);
    await user.click(await screen.findByRole("button", { name: /^Add$/ }));
    await user.hover(
      await screen.findByRole("menuitem", { name: "Add column" }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Add column left" }),
    );
    expect((editor.getHTML().match(/<td/g) ?? []).length).toBeGreaterThan(12);
  });

  it("edits table borders across the whole table and resets to default", async () => {
    const { editor, dom, user } = await inTable();

    await user.click(screen.getByRole("button", { name: "Table borders" }));

    // Switch to No border across all 4 cells
    await user.click(await screen.findByRole("radio", { name: "No border" }));
    expect(
      (editor.getHTML().match(/border:\s*0px solid transparent/g) ?? []).length,
    ).toBe(4);

    // Selecting Double upgrades from "none" to "all" and bumps thin width to 3px
    await rightClickCell(dom, 0);
    await user.click(screen.getByRole("button", { name: "Table borders" }));
    await user.click(screen.getByRole("button", { name: "Style" }));
    await user.click(screen.getByRole("radio", { name: "Double" }));
    expect(editor.getHTML()).toContain("border: 3px double");

    // Outside borders apply per-side border declarations
    await user.click(screen.getByRole("radio", { name: "Outside borders" }));
    expect(editor.getHTML()).toContain("border-top: 3px double");
    expect(editor.getHTML()).toContain("border-right: 0px solid transparent");

    // Inside horizontal border applies inner row divider only
    await rightClickCell(dom, 0);
    await user.click(screen.getByRole("button", { name: "Table borders" }));
    await user.click(
      screen.getByRole("radio", { name: "Inside horizontal border" }),
    );
    expect(editor.getHTML()).toContain("border-bottom: 3px double");
    expect(editor.getHTML()).toContain("border-left: 0px solid transparent");

    // Single-edge Bottom border sets bottom on the bottom row
    await rightClickCell(dom, 0);
    await user.click(screen.getByRole("button", { name: "Table borders" }));
    await user.click(screen.getByRole("button", { name: "Style" }));
    await user.click(screen.getByRole("radio", { name: "Dashed" }));
    await user.click(screen.getByRole("radio", { name: "2px" }));
    await user.click(screen.getByRole("radio", { name: "Bottom border" }));
    expect(editor.getHTML()).toContain("border-bottom: 2px dashed");

    // Reset clears all inline border styles
    await rightClickCell(dom, 0);
    await user.click(screen.getByRole("button", { name: "Table borders" }));
    await user.click(screen.getByRole("button", { name: "Default" }));
    expect(editor.getHTML()).not.toContain("border");
  });

  it("scopes border edits to selected cells when a multi-cell selection is active", async () => {
    const { editor, dom, cells, user } = await inTable();

    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(CellSelection.create(doc, cells[0]!, cells[1]!)),
      );
    });
    await rightClickCell(dom, 0);

    await user.click(screen.getByRole("button", { name: "Table borders" }));

    await user.click(screen.getByRole("button", { name: "Style" }));
    await user.click(screen.getByRole("radio", { name: "Dotted" }));
    const html = editor.getHTML();
    expect((html.match(/border:\s*1px dotted/g) ?? []).length).toBe(2);
  });

  it("deletes a row and a column", async () => {
    const { editor, dom, user, cells } = await inTable();

    await user.click(screen.getByRole("button", { name: /^Delete$/ }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Delete row" }),
    );
    expect((editor.getHTML().match(/<tr/g) ?? []).length).toBe(1);
    act(() => placeCaret(editor, cells[0]! + 2));
    await rightClickCell(dom, 0);
    await user.click(await screen.findByRole("button", { name: /^Delete$/ }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Delete column" }),
    );
    expect((editor.getHTML().match(/<td/g) ?? []).length).toBe(1);
  });

  it("deletes the whole table", async () => {
    const { editor, user } = await inTable();

    await user.click(screen.getByRole("button", { name: /^Delete$/ }));
    const deleteColumn = await screen.findByRole("menuitem", {
      name: "Delete column",
    });
    const deleteTable = screen.getByRole("menuitem", { name: "Delete table" });
    const separator = screen.getByRole("separator");
    expect(
      deleteColumn.compareDocumentPosition(separator) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      separator.compareDocumentPosition(deleteTable) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await user.click(deleteTable);
    expect(editor.getHTML()).not.toContain("<table");
  });

  it("inserts another table from the Add menu", async () => {
    const { editor, user } = await inTable();

    await user.click(screen.getByRole("button", { name: /^Add$/ }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Add table" }),
    );
    const cell = await screen.findByRole("gridcell", {
      name: "2 rows by 2 columns",
    });
    fireEvent.pointerEnter(cell);
    expect(screen.getAllByText("2×2").length).toBeGreaterThan(0);
    fireEvent.pointerLeave(cell.parentElement!);
    fireEvent.click(cell);
    expect(editor.getHTML()).toContain("<table");
  });

  it("preserves CellSelection and keeps the context menu open at the cursor on right-click", async () => {
    const { editor, dom, cells, user } = await inTable();

    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(CellSelection.create(doc, cells[0]!, cells[1]!)),
      );
    });

    const td = dom.querySelectorAll("td")[1]!;
    const mouseDownEvent = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: 120,
      clientY: 140,
    });
    act(() => {
      td.dispatchEvent(mouseDownEvent);
    });
    expect(mouseDownEvent.defaultPrevented).toBe(true);

    const contextMenuEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 120,
      clientY: 140,
    });
    act(() => {
      td.dispatchEvent(contextMenuEvent);
    });
    expect(contextMenuEvent.defaultPrevented).toBe(true);

    const toolbar = await screen.findByRole("toolbar", { name: "Table actions" });
    expect(toolbar).toHaveStyle({ left: "120px", top: "140px" });
    expect(
      screen.getByRole("button", { name: "Merge selected cells" }),
    ).toBeEnabled();
    expect("$anchorCell" in editor.state.selection).toBe(true);

    // Moving across a column resize edge and leaving the table must not trigger
    // a ProseMirror DOMObserver readDOMChange that collapses CellSelection.
    const allCells = Array.from(dom.querySelectorAll("td"));
    allCells.forEach((cell, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      Object.defineProperty(cell, "getBoundingClientRect", {
        configurable: true,
        value: () => ({
          left: col * 200,
          right: (col + 1) * 200,
          width: 200,
          top: row * 40,
          bottom: (row + 1) * 40,
          height: 40,
          x: col * 200,
          y: row * 40,
        }),
      });
    });

    act(() => {
      fireEvent.mouseMove(allCells[0]!, { clientX: 198 });
    });
    expect(allCells[0]!.classList.contains("wikihub-column-resize-target")).toBe(
      true,
    );
    act(() => {
      fireEvent.mouseMove(allCells[1]!, { clientX: 250 });
      fireEvent.mouseLeave(dom);
    });
    expect(allCells[0]!.classList.contains("wikihub-column-resize-target")).toBe(
      false,
    );

    // Flush any queued MutationObserver records.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect("$anchorCell" in editor.state.selection).toBe(true);
    expect(toolbar).toHaveStyle({ left: "120px", top: "140px" });
    expect(
      screen.getByRole("button", { name: "Merge selected cells" }),
    ).toBeEnabled();

    // Opening a portaled submenu should keep the context menu anchored at the cursor.
    await user.click(screen.getByRole("button", { name: /^Add$/ }));
    const addRowItem = await screen.findByRole("menuitem", { name: "Add row" });
    await user.hover(addRowItem);
    const addRowBelowItem = await screen.findByRole("menuitem", {
      name: "Add row below",
    });
    fireEvent.pointerDown(addRowBelowItem);
    expect(toolbar).toHaveStyle({ left: "120px", top: "140px" });
  });

  it("emits wikihub:table-context-menu open/close events on right-click and dismissal", async () => {
    const { dom } = await inTable();
    const events: boolean[] = [];
    const onCtx = (event: Event) => {
      events.push(
        Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open),
      );
    };
    window.addEventListener("wikihub:table-context-menu", onCtx);

    try {
      const td = dom.querySelector("td")!;
      act(() => {
        td.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 120,
            clientY: 140,
          }),
        );
      });
      await waitFor(() => expect(events.at(-1)).toBe(true));

      act(() => {
        fireEvent.keyDown(document, { key: "Escape" });
      });
      await waitFor(() => expect(events.at(-1)).toBe(false));

      act(() => {
        td.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 130,
            clientY: 150,
          }),
        );
      });
      await waitFor(() => expect(events.at(-1)).toBe(true));

      act(() => {
        fireEvent.pointerDown(document.body);
      });
      await waitFor(() => expect(events.at(-1)).toBe(false));
    } finally {
      window.removeEventListener("wikihub:table-context-menu", onCtx);
    }
  });

  it("selects the whole row or column from the table toolbar and keeps right-click menu anchored", async () => {
    const { editor, dom, user } = await inTable();
    const td = dom.querySelector("td")!;

    act(() => {
      td.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });

    const toolbar = await screen.findByRole("toolbar", { name: "Table actions" });
    expect(toolbar).toHaveStyle({ left: "120px", top: "140px" });

    await user.click(within(toolbar).getByRole("button", { name: "Select row" }));
    expect("$anchorCell" in editor.state.selection).toBe(true);
    expect(dom.querySelectorAll(".selectedCell")).toHaveLength(2);
    expect(toolbar).toHaveStyle({ left: "120px", top: "140px" });

    await user.click(
      within(toolbar).getByRole("button", { name: "Select column" }),
    );
    expect("$anchorCell" in editor.state.selection).toBe(true);
    expect(dom.querySelectorAll(".selectedCell")).toHaveLength(2);
    expect(toolbar).toHaveStyle({ left: "120px", top: "140px" });
  });

  it("shows quick-select edge pills on cell hover that select the entire column or row", async () => {
    const { editor, dom, user } = await renderEditor(
      "<table><tbody><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><td><p>1</p></td><td><p>2</p></td></tr><tr><td><p>3</p></td><td><p>4</p></td></tr></tbody></table>",
    );
    const table = dom.querySelector("table")!;
    Object.defineProperty(table, "getBoundingClientRect", {
      configurable: true,
      value: () => ({
        left: 100,
        right: 500,
        top: 100,
        bottom: 220,
        width: 400,
        height: 120,
      }),
    });
    const rows = Array.from(table.querySelectorAll("tr"));
    rows.forEach((row, rIdx) => {
      Array.from(row.children).forEach((cell, cIdx) => {
        Object.defineProperty(cell, "getBoundingClientRect", {
          configurable: true,
          value: () => ({
            left: 100 + cIdx * 200,
            right: 300 + cIdx * 200,
            top: 100 + rIdx * 40,
            bottom: 140 + rIdx * 40,
            width: 200,
            height: 40,
          }),
        });
      });
    });

    const targetCell = table.querySelectorAll("td")[1]!; // row 1, col 1 ("2")
    fireEvent.mouseMove(targetCell, { clientX: 350, clientY: 160 });

    const colPill = await screen.findByRole("button", {
      name: "Quick-select column",
    });
    const rowPill = await screen.findByRole("button", {
      name: "Quick-select row",
    });
    expect(colPill).toBeInTheDocument();
    expect(rowPill).toBeInTheDocument();

    await user.click(colPill);
    expect("$anchorCell" in editor.state.selection).toBe(true);
    expect(dom.querySelectorAll(".selectedCell")).toHaveLength(3);

    await user.click(rowPill);
    expect("$anchorCell" in editor.state.selection).toBe(true);
    expect(dom.querySelectorAll(".selectedCell")).toHaveLength(2);
  });

  it("applies text formatting from the second row of the table toolbar on single and multi-cell selections", async () => {
    const { editor, dom, cells, user } = await inTable();

    let menu = screen.getByRole("toolbar", { name: "Table actions" });
    expect(menu.textContent).toBe("");

    // Format the first cell via single-cell CellSelection + right-click row 2 buttons.
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(CellSelection.create(doc, cells[0]!, cells[0]!)),
      );
    });
    menu = await rightClickCell(dom, 0);
    await user.click(within(menu).getByRole("button", { name: "Bold" }));
    expect(editor.getHTML()).toContain("<strong>one</strong>");

    await user.click(within(menu).getByRole("button", { name: "Italic" }));
    expect(editor.getHTML()).toContain("<em>one</em>");

    await user.click(within(menu).getByRole("button", { name: "Underline" }));
    expect(editor.getHTML()).toContain("<u>one</u>");

    await user.click(
      within(menu).getByRole("button", { name: "Strikethrough" }),
    );
    expect(editor.getHTML()).toMatch(/<s>[\s\S]*one[\s\S]*<\/s>/);

    await user.click(within(menu).getByRole("button", { name: "Inline code" }));
    expect(editor.getHTML()).toMatch(/<code>[\s\S]*one[\s\S]*<\/code>/);

    // Multi-cell CellSelection: apply text colour, highlight, clear, and alignment.
    act(() => {
      const { doc, tr } = editor.state;
      editor.view.dispatch(
        tr.setSelection(CellSelection.create(doc, cells[0]!, cells[1]!)),
      );
    });
    menu = await rightClickCell(dom, 0);

    await user.click(within(menu).getByRole("button", { name: "Text colour" }));
    await user.click(await screen.findByRole("gridcell", { name: "Colour 31" }));
    expect(editor.getHTML()).toContain("color:");

    await user.click(
      within(menu).getByRole("button", { name: "Text highlight" }),
    );
    await user.click(await screen.findByRole("gridcell", { name: "Colour 14" }));
    expect(editor.getHTML()).toContain("background-color:");

    await user.click(
      within(menu).getByRole("button", {
        name: "Clear text colour and highlight",
      }),
    );
    expect(editor.getHTML()).not.toContain("color:");
    expect(editor.getHTML()).not.toContain("background-color:");

    await user.click(
      within(menu).getByRole("button", { name: "Text alignment" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Align center" }),
    );
    expect(editor.getHTML()).toContain("text-align: center");
  });

  it("renders icon-only controls and shows hover tooltips for enabled and disabled buttons", async () => {
    const { user } = await inTable();
    const toolbar = await screen.findByRole("toolbar", { name: "Table actions" });

    // No inline text labels inside the compact icon toolbar.
    expect(toolbar.textContent).toBe("");

    const askAiBtn = screen.getByRole("button", {
      name: "Ask AI about selection",
    });
    await user.hover(askAiBtn);
    expect(
      await screen.findByRole("tooltip", { name: "Ask AI about selection" }),
    ).toBeInTheDocument();
    await user.unhover(askAiBtn);

    // Disabled buttons are wrapped so hovering still reveals what they do.
    const mergeBtn = screen.getByRole("button", {
      name: "Merge selected cells",
    });
    expect(mergeBtn).toBeDisabled();
    await user.hover(mergeBtn.parentElement!);
    expect(
      await screen.findByRole("tooltip", { name: "Merge selected cells" }),
    ).toBeInTheDocument();
  });

  it("sets and clears Header 1 / Header 2 row levels from the table toolbar", async () => {
    const { editor, dom, menu: initialMenu, user } = await inTable();
    expect(initialMenu.textContent).toBe("");

    await user.click(within(initialMenu).getByRole("button", { name: "Header row" }));
    await user.click(await screen.findByRole("menuitem", { name: "Header 1" }));
    let firstRow = dom.querySelector("tr")!;
    expect(firstRow).toHaveAttribute("data-header-level", "1");
    expect(firstRow.querySelectorAll("th")).toHaveLength(2);

    const h2Menu = await rightClickCell(dom, 0);
    await user.click(within(h2Menu).getByRole("button", { name: "Header row" }));
    await user.click(await screen.findByRole("menuitem", { name: "Header 2" }));
    firstRow = dom.querySelector("tr")!;
    expect(firstRow).toHaveAttribute("data-header-level", "2");
    expect(firstRow.querySelectorAll("th")).toHaveLength(2);

    const normalMenu = await rightClickCell(dom, 0);
    await user.click(within(normalMenu).getByRole("button", { name: "Header row" }));
    await user.click(await screen.findByRole("menuitem", { name: "Normal row" }));
    firstRow = dom.querySelector("tr")!;
    expect(firstRow).not.toHaveAttribute("data-header-level");
    expect(firstRow.querySelectorAll("td")).toHaveLength(2);
    expect(editor.getHTML()).not.toContain("data-header-level");
  });

  it("toggles Header column from the icon-only table toolbar without adding text labels", async () => {
    const { editor, dom, menu, user } = await inTable();
    expect(menu.textContent).toBe("");

    await user.click(
      within(menu).getByRole("button", { name: "Header column" }),
    );
    const rows = Array.from(dom.querySelectorAll("tr"));
    expect(rows[0]!.querySelector("th")).toHaveAttribute(
      "data-header-col",
      "true",
    );
    expect(rows[1]!.querySelector("th")).toHaveAttribute(
      "data-header-col",
      "true",
    );
    expect(editor.getHTML()).toContain('data-header-col="true"');

    const toggleOffMenu = await rightClickCell(dom, 0);
    await user.click(
      within(toggleOffMenu).getByRole("button", { name: "Header column" }),
    );
    expect(editor.getHTML()).not.toContain("data-header-col");
  });
});

describe("the link toolbar", () => {
  const HTML =
    '<p><a href="https://x.test" title="Tip" target="_blank">first</a> plain <a href="#part" target="_self">second</a></p>';

  async function hover(text: string) {
    const view = await renderEditor(HTML);
    const link = Array.from(view.dom.querySelectorAll("a")).find(
      (a) => a.textContent === text,
    ) as HTMLElement;
    link.getBoundingClientRect = () =>
      ({ left: 40, bottom: 60, top: 40, right: 100 }) as DOMRect;
    fireEvent.mouseOver(link);
    return { ...view, link };
  }

  it("shows on hover with the link's actions, and opens it in a new tab", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    await hover("first");

    fireEvent.click(
      await screen.findByTitle("Open link in new tab (https://x.test)"),
    );
    expect(open).toHaveBeenCalledWith(
      "https://x.test",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens a same-window link in place", async () => {
    await hover("second");

    fireEvent.click(
      await screen.findByTitle("Open link in current window (#part)"),
    );
    expect(window.location.hash).toBe("#part");
    window.location.hash = "";
  });

  it("copies the address and shows it was copied", async () => {
    await hover("first");
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);

    fireEvent.click(await screen.findByTitle("Copy link URL"));
    expect(writeText).toHaveBeenCalledWith("https://x.test");
  });

  it("hands the link to the edit dialog", async () => {
    const { editor } = await hover("first");
    expect(editor).toBeDefined();

    fireEvent.click(await screen.findByTitle("Edit link"));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Edit link");
    expect(
      ((await screen.findByLabelText("Url")) as HTMLInputElement).value,
    ).toBe("https://x.test");
  });

  it("removes the link", async () => {
    const { editor } = await hover("first");

    fireEvent.click(await screen.findByTitle("Remove link"));
    expect(editor.getHTML()).not.toContain("https://x.test");
    await waitFor(() => expect(screen.queryByTitle("Remove link")).toBeNull());
  });

  it("goes away shortly after the pointer leaves, unless it moved onto the toolbar", async () => {
    const { dom, link } = await hover("first");
    const toolbar = (await screen.findByTitle("Remove link"))
      .parentElement as HTMLElement;

    const toward = createLeave(dom, toolbar);
    fireEvent(dom, toward);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.getByTitle("Remove link")).toBeInTheDocument();

    fireEvent(dom, createLeave(dom, document.body));
    await waitFor(() => expect(screen.queryByTitle("Remove link")).toBeNull());

    fireEvent.mouseOver(link);
    fireEvent.mouseEnter(
      await screen
        .findByTitle("Remove link")
        .then((button) => button.parentElement!),
    );
    fireEvent.mouseLeave(screen.getByTitle("Remove link").parentElement!);
    await waitFor(() => expect(screen.queryByTitle("Remove link")).toBeNull());
  });

  it("hides when the pointer moves onto plain text", async () => {
    const { dom } = await hover("first");
    await screen.findByTitle("Remove link");

    fireEvent.mouseOver(dom.firstElementChild!);
    await waitFor(() => expect(screen.queryByTitle("Remove link")).toBeNull());
  });

  it("emits wikihub:link-floating-toolbar open and close events while hovered or cleared", async () => {
    const events: boolean[] = [];
    const onLinkToolbar = (event: Event) => {
      events.push(
        Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open),
      );
    };
    window.addEventListener("wikihub:link-floating-toolbar", onLinkToolbar);
    try {
      const { dom } = await hover("first");
      await screen.findByTitle("Remove link");
      expect(events).toContain(true);

      fireEvent.mouseOver(dom.firstElementChild!);
      await waitFor(() => expect(screen.queryByTitle("Remove link")).toBeNull());
      expect(events[events.length - 1]).toBe(false);
    } finally {
      window.removeEventListener("wikihub:link-floating-toolbar", onLinkToolbar);
    }
  });

  it("is selected rather than followed when clicked while editing", async () => {
    const { link, editor } = await hover("first");
    fireEvent.mouseOver(dom_of(link));

    expect(fireEvent.click(link)).toBe(false);
    expect(await screen.findByTitle("Remove link")).toBeInTheDocument();
    expect(editor.state.selection.from).toBeLessThan(editor.state.selection.to);
  });

  it("ignores clicks that are not on a link", async () => {
    const { dom } = await hover("first");

    expect(fireEvent.click(dom.firstElementChild!)).toBe(true);
  });

  it("shows for a caret inside a link, and for a selected part of one", async () => {
    const { editor, dom } = await renderEditor(HTML);
    (editor.view as unknown as { coordsAtPos: () => unknown }).coordsAtPos =
      () => ({ left: 20, bottom: 30 });
    void dom;

    act(() => {
      editor.commands.setTextSelection(3);
    });
    expect(await screen.findByTitle("Remove link")).toBeInTheDocument();
    act(() => {
      editor.commands.setTextSelection({ from: 2, to: 4 });
    });
    expect(await screen.findByTitle("Edit link")).toBeInTheDocument();
    // Leaving the link takes the toolbar away.
    act(() => {
      editor.commands.setTextSelection(9);
    });
    await waitFor(() => expect(screen.queryByTitle("Remove link")).toBeNull());
  });

  it("stays quiet when the caret's position cannot be measured", async () => {
    const { editor } = await renderEditor(HTML);
    (editor.view as unknown as { coordsAtPos: () => never }).coordsAtPos =
      () => {
        throw new Error("no layout");
      };

    act(() => {
      editor.commands.setTextSelection(3);
    });
    expect(screen.queryByTitle("Remove link")).toBeNull();
  });

  it("leaves attachment tiles to their own tools", async () => {
    const { dom } = await renderEditor(
      '<p><a href="/api/v1/attachments/55555555-5555-5555-5555-555555555555/content" data-attachment="a.zip">a.zip</a></p>',
    );
    const tile = dom.querySelector("a[data-attachment-href]") as HTMLElement;

    fireEvent.mouseOver(tile);
    fireEvent.click(tile);
    expect(screen.queryByTitle("Remove link")).toBeNull();
  });

  it("prefixes a bare address before opening it", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { dom } = await renderEditor(
      '<p><a href="example.org" target="_blank">bare</a></p>',
    );
    const link = dom.querySelector("a") as HTMLElement;
    link.getBoundingClientRect = () => ({ left: 0, bottom: 0 }) as DOMRect;

    fireEvent.mouseOver(link);
    fireEvent.click(await screen.findByTitle(/Open link in new tab/));
    expect(open).toHaveBeenCalledWith(
      "https://example.org",
      "_blank",
      "noopener,noreferrer",
    );
  });
});

function createLeave(target: Element, related: Element) {
  const event = new MouseEvent("mouseleave", { bubbles: false });
  Object.defineProperty(event, "relatedTarget", { value: related });
  void target;
  return event;
}

function dom_of(link: HTMLElement) {
  return link;
}

describe("removing a link from the hover toolbar", () => {
  /** Hover a link (no click, so the caret stays where it was) and press Remove link. */
  async function removeHovered(html: string, text: string, nth = 0) {
    const view = await renderEditor(html);
    const link = Array.from(view.dom.querySelectorAll("a")).filter(
      (a) => a.textContent === text,
    )[nth] as HTMLElement;
    link.getBoundingClientRect = () =>
      ({ left: 40, bottom: 60, top: 40, right: 100 }) as DOMRect;
    fireEvent.mouseOver(link);
    fireEvent.click(await screen.findByTitle("Remove link"));
    return view.editor.getHTML();
  }

  it("removes a link in the middle of a paragraph, not just one at the caret", async () => {
    const html = await removeHovered(
      '<p>one <a href="/spaces/5MOB/pages/account">Account</a> two</p>',
      "Account",
    );
    expect(html).toBe("<p>one Account two</p>");
  });

  it("removes a link inside a table header cell", async () => {
    const html = await removeHovered(
      '<table><tbody><tr><th>IP</th><th><a href="/spaces/5MOB/pages/account">Account</a> SSH</th></tr></tbody></table>',
      "Account",
    );
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("/spaces/5MOB/pages/account");
    expect(html).toContain("Account SSH");
  });

  it("removes a link whose text is also bold, keeping the bold", async () => {
    const html = await removeHovered(
      '<p>one <strong><a href="/x">Account</a></strong> two</p>',
      "Account",
    );
    expect(html).toBe("<p>one <strong>Account</strong> two</p>");
  });

  it("removes only the link that was hovered when two sit side by side", async () => {
    const html = await removeHovered(
      '<p>a <a href="/first">Account</a><a href="/second">Account</a> b</p>',
      "Account",
      1,
    );
    expect(html).toContain('href="/first"');
    expect(html).not.toContain("/second");
  });
});

describe("right-click text formatting menu", () => {
  it("opens on right-click when text is selected and applies formatting", async () => {
    const { editor, dom, user } = await renderEditor("<p>Hello world</p>");
    const paragraph = dom.querySelector("p")!;

    // Right-clicking with a collapsed caret does not hijack the native menu.
    act(() => {
      editor.commands.setTextSelection(2);
    });
    const emptyCtx = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 100,
      clientY: 120,
    });
    act(() => {
      paragraph.dispatchEvent(emptyCtx);
    });
    expect(emptyCtx.defaultPrevented).toBe(false);
    expect(
      screen.queryByRole("toolbar", { name: "Text formatting" }),
    ).toBeNull();

    // Selecting text and right-clicking opens the floating formatting bar.
    act(() => {
      editor.commands.setTextSelection({ from: 1, to: 6 });
    });
    const mouseDown = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: 120,
      clientY: 140,
    });
    act(() => {
      paragraph.dispatchEvent(mouseDown);
    });
    expect(mouseDown.defaultPrevented).toBe(true);

    const formatEvents: boolean[] = [];
    const onFormatEvent = (event: Event) => {
      formatEvents.push(
        Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open),
      );
    };
    window.addEventListener("wikihub:selection-format-menu", onFormatEvent);

    const ctx = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 120,
      clientY: 140,
    });
    act(() => {
      paragraph.dispatchEvent(ctx);
    });
    expect(ctx.defaultPrevented).toBe(true);

    const toolbar = await screen.findByRole("toolbar", {
      name: "Text formatting",
    });
    expect(toolbar).toBeInTheDocument();
    expect(formatEvents.at(-1)).toBe(true);
    expect(
      toolbar.querySelector('button[aria-label="Writing assistant"]'),
    ).not.toBeNull();

    await user.click(
      toolbar.querySelector('button[aria-label="Bold"]') as HTMLButtonElement,
    );
    expect(editor.getHTML()).toContain("<strong>Hello</strong>");

    await user.click(
      toolbar.querySelector('button[aria-label="Italic"]') as HTMLButtonElement,
    );
    expect(editor.getHTML()).toContain("<em>Hello</em>");

    await user.click(
      toolbar.querySelector(
        'button[aria-label="Inline code"]',
      ) as HTMLButtonElement,
    );
    expect(editor.getHTML()).toContain("<code>");

    // Escape dismisses the menu and notifies WritingAssistant to restore its trigger.
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("toolbar", { name: "Text formatting" }),
      ).toBeNull(),
    );
    expect(formatEvents.at(-1)).toBe(false);
    window.removeEventListener("wikihub:selection-format-menu", onFormatEvent);
  });

  it("defers to text formatting when right-clicking selected text inside a table cell", async () => {
    const { editor, dom } = await renderEditor(
      "<table><tbody><tr><td><p>hello cell</p></td><td><p>two</p></td></tr></tbody></table>",
    );
    let cellPos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (!cellPos && node.type.name === "tableCell") cellPos = pos;
    });
    const from = cellPos + 2;
    const to = cellPos + 7;
    act(() => {
      dom.focus();
      editor.commands.setTextSelection({ from, to });
    });

    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: from + 1,
      inside: cellPos + 1,
      affinity: 1,
    });

    const td = dom.querySelector("td")!;
    const ctx = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 150,
      clientY: 160,
    });
    act(() => {
      td.dispatchEvent(ctx);
    });
    expect(ctx.defaultPrevented).toBe(true);
    expect(
      await screen.findByRole("toolbar", { name: "Text formatting" }),
    ).toBeInTheDocument();
  });
});
