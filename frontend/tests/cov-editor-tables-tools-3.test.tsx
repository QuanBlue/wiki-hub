import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { EditorContent } from "@tiptap/react";
import userEvent from "@testing-library/user-event";
import { Editor } from "@tiptap/core";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import { CellSelection } from "@tiptap/pm/tables";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildEditorExtensions } from "@/components/pages/editor/extensions";
import {
  LinkFloatingToolbar,
  SelectionFormatMenu,
  TableActionsMenu,
  TableSelectionHandles,
} from "@/components/pages/editor/floating-menus";
import { activateFormatPainter } from "@/components/pages/editor/format-painter";
import {
  EditorSpacePageProvider,
  useEditorSpacePageContext,
} from "@/components/pages/editor/page-context";
import { RichTextToolbar } from "@/components/pages/editor/rich-text-toolbar";
import {
  CellColorMenu,
  ColorMenu,
  colorsMatch,
  FormatPainterButton,
  MoreFormattingMenu,
  OverflowToolbarButton,
  TableActionButton,
  TablePicker,
  ToolbarButton,
} from "@/components/pages/editor/toolbar-controls";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api, ApiError } from "@/lib/api-client";
import type { WikiPage } from "@/types/api";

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

function findTextPos(editor: Editor, text: string): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text?.includes(text)) {
      found = pos + node.text.indexOf(text);
    }
  });
  return found;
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
  cleanup();
  while (editorsToDestroy.length > 0) {
    const ed = editorsToDestroy.pop()!;
    const el = ed.options.element;
    ed.destroy();
    if (el instanceof HTMLElement && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .scrollWidth;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .clientWidth;
  vi.restoreAllMocks();
});

describe("EditorSpacePageContext", () => {
  it("returns null outside provider and returns value inside provider", () => {
    function Consumer() {
      const ctx = useEditorSpacePageContext();
      return <div data-testid="ctx">{ctx ? ctx.spaceKey : "none"}</div>;
    }

    const { rerender } = render(<Consumer />);
    expect(screen.getByTestId("ctx")).toHaveTextContent("none");

    const samplePages: WikiPage[] = [];
    rerender(
      <EditorSpacePageProvider
        value={{
          spaceKey: "ENG",
          currentPageId: "p1",
          currentPageSlug: "home",
          pages: samplePages,
        }}
      >
        <Consumer />
      </EditorSpacePageProvider>,
    );
    expect(screen.getByTestId("ctx")).toHaveTextContent("ENG");
  });
});

describe("toolbar-controls unit coverage", () => {
  it("normalizes short hex, full hex, rgb, and custom color strings in colorsMatch", () => {
    expect(colorsMatch("#000", "#000000")).toBe(true);
    expect(colorsMatch("#aBc", "#aabbcc")).toBe(true);
    expect(colorsMatch("rgb(220, 38, 38)", "#dc2626")).toBe(true);
    expect(colorsMatch("var(--border)", "var(--border)")).toBe(true);
    expect(colorsMatch(null, "#000000")).toBe(false);
    expect(colorsMatch("", undefined)).toBe(false);
  });

  it("renders FormatPainterButton with null editor in table variant, disabled TableActionButton, CellColorMenu, TablePicker, and MoreFormattingMenu", async () => {
    const user = userEvent.setup();
    const onActivated = vi.fn();

    render(
      <TooltipProvider>
        <div>
          <ToolbarButton editor={null} label="NullBtn" onClick={vi.fn()}>
            <span>N</span>
          </ToolbarButton>
          <OverflowToolbarButton label="Overflow" active onClick={vi.fn()}>
            <span>O</span>
          </OverflowToolbarButton>
          <TableActionButton editor={null} label="DisabledTbl" onClick={vi.fn()}>
            <span>D</span>
          </TableActionButton>
          <FormatPainterButton editor={null} variant="table" />
          <TablePicker editor={null} />
          <CellColorMenu editor={null} />
          <ColorMenu editor={null} kind="text" compact />
          <MoreFormattingMenu>
            <button type="button" onClick={vi.fn()}>
              InsideMore
            </button>
          </MoreFormattingMenu>
        </div>
      </TooltipProvider>,
    );

    expect(screen.getByRole("button", { name: "NullBtn" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "DisabledTbl" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy format" })).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: "More formatting actions" }),
    );
    await user.click(screen.getByRole("button", { name: "InsideMore" }));

    // Now test FormatPainterButton & CellColorMenu & ColorMenu & HeadingMenu & AlignmentMenu with active editor in table
    const editor = createEditor(
      `<table><tbody><tr><th style="color: #dc2626; background-color: #fee2e2"><p>Header</p></th><td><p>Body</p></td></tr></tbody></table>`,
    );
    const cells = getCells(editor);
    editor.commands.setTextSelection({
      from: cells[0]! + 2,
      to: cells[0]! + 5,
    });

    const completeSpy = vi.fn();
    render(
      <TooltipProvider>
        <div>
          <FormatPainterButton
            editor={editor}
            variant="table"
            onActivated={onActivated}
          />
          <CellColorMenu editor={editor} onSelectComplete={completeSpy} />
          <ColorMenu editor={editor} kind="text" />
          <TablePicker editor={editor} />
          <RichTextToolbar editor={editor} wrapText={false} onToggleWrap={vi.fn()} />
        </div>
      </TooltipProvider>,
    );

    // Exercise HeadingMenu H1/H3/H4 (135, 151, 159), AlignmentMenu right on paragraph (182), and ColorPaletteContent custom color (406-408)
    for (const h of ["Heading 1", "Heading 3", "Heading 4"]) {
      await user.click(screen.getByRole("button", { name: "Text style" }));
      await user.click(await screen.findByRole("menuitem", { name: h }));
    }
    await user.click(screen.getByRole("button", { name: "Text style" }));
    await user.click(await screen.findByRole("menuitem", { name: "Paragraph" }));
    await user.click(screen.getByRole("button", { name: "Text alignment" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Align right" }),
    );
    await user.click(
      screen.getAllByRole("button", { name: "Text colour" })[0]!,
    );
    fireEvent.change(screen.getByLabelText("Custom text colour"), {
      target: { value: "#123456" },
    });

    const fpBtn = screen
      .getAllByRole("button", { name: /Copy format/ })
      .find((b) => !b.hasAttribute("disabled"))!;
    await user.click(fpBtn);
    expect(onActivated).toHaveBeenCalled();
    await user.click(fpBtn); // cancels
    await user.dblClick(fpBtn); // locked
    expect(fpBtn).toHaveAttribute("data-format-painter-mode", "locked");

    await user.click(
      screen
        .getAllByRole("button", { name: "Cell colour" })
        .find((b) => !b.hasAttribute("disabled"))!,
    );
    await user.click(
      await screen.findByRole("button", { name: "Clear cell colour" }),
    );
    expect(completeSpy).toHaveBeenCalled();

    // Clear text color inside tableHeader clears cell color attribute too
    await user.click(
      screen
        .getAllByRole("button", { name: "Text colour" })
        .find((b) => !b.hasAttribute("disabled"))!,
    );
    await user.click(await screen.findByRole("button", { name: "Clear colour" }));
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.color).toBeNull();
  });
});

describe("RichTextToolbar full workflows including ResizeObserver overflow", () => {
  it("recalculates overflow actions on ResizeObserver callback and invokes overflow + main toolbar buttons", async () => {
    const toolbarCallbacks: Array<() => void> = [];
    const origRO = window.ResizeObserver;
    window.ResizeObserver = class {
      private cb: () => void;
      constructor(cb: () => void) {
        this.cb = cb;
      }
      observe(target: Element) {
        if (target instanceof HTMLElement && isStrip(target)) {
          toolbarCallbacks.push(this.cb);
        }
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;

    const isStrip = (el: HTMLElement) =>
      el.className.includes("min-w-0 flex-1 flex-nowrap");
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

    try {
      const user = userEvent.setup();
      const editor = createEditor("<p>Hello world</p>");
      editor.commands.setTextSelection({ from: 1, to: 6 });

      let resolveSlowUpload: ((v: {
        filename: string;
        content_type: string;
        content_url: string;
      }) => void) | null = null;
      const slowUpload = vi.fn(
        () =>
          new Promise<{
            filename: string;
            content_type: string;
            content_url: string;
          }>((res) => {
            resolveSlowUpload = res;
          }),
      );

      function Harness() {
        const [wrap, setWrap] = useState(true);
        return (
          <RichTextToolbar
            editor={editor}
            wrapText={wrap}
            onToggleWrap={() => setWrap((w) => !w)}
            onUploadFile={slowUpload}
          />
        );
      }

      render(<Harness />);
      expect(toolbarCallbacks.length).toBeGreaterThan(0);

      // Fire ResizeObserver callback -> covers lines 132-133!
      act(() => {
        toolbarCallbacks.forEach((cb) => cb());
      });

      // Trigger slow upload while visibleOverflowActionCount < 10 -> MoreFormattingMenu shows Uploading states (914, 921, 935)
      act(() => {
        editor.view.dom.dispatchEvent(
          new CustomEvent("wikihub:editor-files", {
            detail: [new File(["u"], "up.png", { type: "image/png" })],
          }),
        );
      });
      await user.click(
        screen.getByRole("button", { name: "More formatting actions" }),
      );
      expect(
        await screen.findByRole("button", { name: "Uploading image" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Uploading file" }),
      ).toBeDisabled();
      await act(async () => {
        resolveSlowUpload?.({
          filename: "up.png",
          content_type: "image/png",
          content_url: "/img/up.png",
        });
      });
      await user.keyboard("{Escape}");

      const inputClickSpy = vi
        .spyOn(HTMLInputElement.prototype, "click")
        .mockImplementation(() => {});

      const overflowLabels = [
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
      for (const label of overflowLabels) {
        await user.click(
          screen.getByRole("button", { name: "More formatting actions" }),
        );
        const menu = await screen.findByRole("toolbar", {
          name: "Hidden formatting actions",
        });
        const btn = Array.from(menu.querySelectorAll("button")).find(
          (b) => b.getAttribute("aria-label") === label,
        );
        expect(btn, label).toBeDefined();
        await user.click(btn!);
        if (screen.queryByRole("dialog")) {
          await user.keyboard("{Escape}");
        }
      }
      expect(inputClickSpy).toHaveBeenCalled();

      // Main formatting buttons
      for (const label of [
        "Bold",
        "Italic",
        "Underline",
        "Strikethrough",
        "Inline code",
        "Insert table of contents",
        "Insert diagram (Mermaid)",
        "Undo",
        "Redo",
      ]) {
        await user.click(screen.getByRole("button", { name: label }));
      }

      // Main toolbar list buttons when strip is wide (658, 670)
      Object.defineProperty(HTMLElement.prototype, "clientWidth", {
        configurable: true,
        get(this: HTMLElement) {
          return isStrip(this) ? 2000 : 0;
        },
      });
      Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
        configurable: true,
        get(this: HTMLElement) {
          return isStrip(this) ? 500 : 0;
        },
      });
      act(() => {
        toolbarCallbacks.forEach((cb) => cb());
      });
      await user.click(screen.getByRole("button", { name: "Bulleted list" }));
      await user.click(screen.getByRole("button", { name: "Numbered list" }));

      // Clear text colour & highlight on selection and collapsed caret (lines 619-634)
      act(() => {
        editor.commands.setContent("<p>ColorClear</p>");
        editor.commands.setTextSelection({ from: 1, to: 6 });
      });
      await user.click(
        screen.getByRole("button", { name: "Clear text colour and highlight" }),
      );
      act(() => {
        editor.commands.setTextSelection(2);
      });
      await user.click(
        screen.getByRole("button", { name: "Clear text colour and highlight" }),
      );
    } finally {
      window.ResizeObserver = origRO;
    }
  });

  it("handles Link dialog, file uploads (with and without onUploadFile), Page picker, and Subpage creation", async () => {
    const user = userEvent.setup();
    const onUploadFile = vi
      .fn()
      .mockResolvedValueOnce({
        filename: "pic.png",
        content_type: "image/png",
        content_url: "/img/pic.png",
      })
      .mockResolvedValueOnce({
        filename: "doc.zip",
        content_type: "application/zip",
        content_url: "/api/v1/attachments/11111111-1111-1111-1111-111111111111/content",
      })
      .mockRejectedValueOnce(new Error("Too large"))
      .mockRejectedValueOnce("raw-err");

    const onSubpageCreated = vi.fn();
    vi.spyOn(api, "get")
      .mockResolvedValueOnce([
        { id: "p1", title: "Current", slug: "current" },
        { id: "p2", title: "Roadmap", slug: "roadmap" },
      ] as WikiPage[])
      .mockResolvedValueOnce({
        query: "road",
        spaces: [],
        terms: ["road"],
        pages: [
          {
            id: "p2",
            title: "Roadmap",
            slug: "roadmap",
            space_key: "ENG",
            space_name: "Engineering",
            snippet: "",
            updated_at: null,
            title_match: true,
          },
        ],
      })
      .mockRejectedValueOnce(new Error("fail"));
    vi.spyOn(api, "post")
      .mockResolvedValueOnce({
        id: "p3",
        title: "SubOne",
        slug: "subone",
      } as WikiPage)
      .mockRejectedValueOnce(new ApiError(409, "conflict", "Exists"))
      .mockRejectedValueOnce(new Error("offline"));

    const editor = createEditor('<p><a href="/prev">Prev</a> Hello world</p>');
    editor.commands.setTextSelection({ from: 2, to: 5 });

    const { container, rerender } = render(
      <RichTextToolbar
        editor={editor}
        wrapText
        onToggleWrap={vi.fn()}
        onUploadFile={onUploadFile}
        pageLinkContext={{ spaceKey: "ENG", currentPageId: "p1" }}
        onSubpageCreated={onSubpageCreated}
      />,
    );

    // 0. Open link dialog while inside /prev link (without target on cursor), then test collapsed insert via event lacking target (162-163, 255-262)
    act(() => {
      editor.commands.setTextSelection(3);
    });
    await user.click(screen.getByRole("button", { name: "Add link" }));
    expect(await screen.findByLabelText("Url")).toHaveValue("/prev");
    await user.keyboard("{Escape}");

    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    });
    act(() => {
      window.dispatchEvent(
        new CustomEvent("wikihub:open-link-dialog", {
          detail: { href: "/notarget", text: "CollapsedLink" },
        }),
      );
    });
    expect(await screen.findByLabelText("Url")).toHaveValue("/notarget");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(editor.getHTML()).toContain('href="/notarget"');
    act(() => {
      const hPos = findTextPos(editor, "Hello");
      editor.commands.setTextSelection({ from: hPos, to: hPos + 5 });
    });
    await user.click(screen.getByRole("button", { name: "Add link" }));
    await user.type(await screen.findByLabelText("Url"), "same.example");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(editor.getHTML()).toContain('href="https://same.example"');
    act(() => {
      const wPos = findTextPos(editor, "world");
      editor.commands.setTextSelection({ from: wPos, to: wPos + 5 });
    });

    // 1. Heading, Alignment, TextColor, Highlight, TablePicker
    await user.click(screen.getByRole("button", { name: "Text style" }));
    await user.click(await screen.findByRole("menuitem", { name: "Heading 2" }));
    await user.click(screen.getByRole("button", { name: "Text style" }));
    await user.click(await screen.findByRole("menuitem", { name: "Paragraph" }));

    await user.click(screen.getByRole("button", { name: "Text alignment" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Align center" }),
    );

    await user.click(screen.getByRole("button", { name: "Text colour" }));
    await user.click(await screen.findByRole("gridcell", { name: "Colour 3" }));

    await user.click(screen.getByRole("button", { name: "Text highlight" }));
    await user.click(await screen.findByRole("gridcell", { name: "Colour 5" }));

    await user.click(screen.getByRole("button", { name: "Insert table" }));
    await user.click(
      await screen.findByRole("gridcell", { name: "2 rows by 2 columns" }),
    );
    expect(editor.getHTML()).toContain("<table");

    // 2. Link dialog: bare URL + custom text + _self + clear URL
    act(() => {
      const worldPos = findTextPos(editor, "world");
      editor.commands.setTextSelection({ from: worldPos, to: worldPos + 5 });
    });
    await user.click(screen.getByRole("button", { name: "Add link" }));
    const urlInput = await screen.findByLabelText("Url");
    await user.clear(urlInput);
    await user.type(urlInput, "example.com");
    const linkText = screen.getByLabelText("Link text");
    await user.clear(linkText);
    await user.type(linkText, "Site");
    await user.type(screen.getByLabelText("Title"), "MySite");
    await user.click(screen.getByRole("button", { name: "Open link in" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Same window" }),
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(editor.getHTML()).toContain('href="https://example.com"');

    // Edit link via event & remove via clearing URL
    act(() => {
      window.dispatchEvent(
        new CustomEvent("wikihub:open-link-dialog", {
          detail: { href: "https://example.com", text: "Site", target: "_self" },
        }),
      );
    });
    const editUrl = await screen.findByLabelText("Url");
    await user.clear(editUrl);
    await user.click(screen.getByRole("button", { name: "Save" }));

    // 3. Uploads via input & wikihub:editor-files event
    const fileInputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(fileInputs[0]!, {
      target: { files: [new File(["x"], "pic.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(editor.getHTML()).toContain("/img/pic.png"));

    fireEvent.change(fileInputs[1]!, {
      target: {
        files: [new File(["y"], "doc.zip", { type: "application/zip" })],
      },
    });
    await waitFor(() => expect(editor.getHTML()).toContain("doc.zip"));

    // Upload errors (Error & non-Error)
    act(() => {
      editor.view.dom.dispatchEvent(
        new CustomEvent("wikihub:editor-files", {
          detail: [new File(["z"], "bad.png", { type: "image/png" })],
        }),
      );
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Too large");

    act(() => {
      editor.view.dom.dispatchEvent(
        new CustomEvent("wikihub:editor-files", {
          detail: [new File(["z"], "bad2.png", { type: "image/png" })],
        }),
      );
    });
    await waitFor(() =>
      expect(screen.getByRole("alert")).not.toHaveTextContent("Too large"),
    );

    // Also cover uploading state inside MoreFormattingMenu (now covered cleanly in test 3)
    void fileInputs;

    // 4. Slash page picker: load, filter, select; then error load
    act(() => {
      document.dispatchEvent(new Event("wikihub:slash-link-to-page"));
    });
    const search = await screen.findByRole("combobox");
    await user.type(search, "road");
    await user.click(await screen.findByRole("option", { name: /Roadmap/ }));
    expect(editor.getHTML()).toContain("/spaces/ENG/pages/roadmap");

    act(() => {
      document.dispatchEvent(new Event("wikihub:slash-link-to-page"));
    });
    expect(await screen.findByText("No matching pages.")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    // 5. Slash subpage creation: success + ApiError + generic error
    act(() => {
      document.dispatchEvent(new Event("wikihub:slash-create-subpage"));
    });
    await user.type(await screen.findByLabelText("Title"), "SubOne");
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /create/i,
      }),
    );
    await waitFor(() => expect(onSubpageCreated).toHaveBeenCalled());

    act(() => {
      document.dispatchEvent(new Event("wikihub:slash-create-subpage"));
    });
    await user.type(await screen.findByLabelText("Title"), "Dup");
    const createBtn = () =>
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /create/i,
      });
    await user.click(createBtn());
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    await user.click(createBtn());
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(3));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // 6. Without onUploadFile or pageLinkContext: FileReader fallback & no-op slash events
    rerender(
      <RichTextToolbar editor={editor} wrapText={false} onToggleWrap={vi.fn()} />,
    );
    act(() => {
      editor.view.dom.dispatchEvent(
        new CustomEvent("wikihub:editor-files", {
          detail: [new File(["img"], "local.png", { type: "image/png" })],
        }),
      );
      document.dispatchEvent(new Event("wikihub:slash-link-to-page"));
      document.dispatchEvent(new Event("wikihub:slash-create-subpage"));
    });
    await waitFor(() => expect(editor.getHTML()).toContain("data:image/png"));
  });
});

describe("floating-menus complete coverage", () => {
  it("exercises TableSelectionHandles gutter, mousemove buttons != 0, handle hover, null gridInfo, and mouseleave branches", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const editor = createEditor(
        `<table><tbody>
          <tr><td><p>A</p></td><td><p>B</p></td></tr>
          <tr><td><p>C</p></td><td><p>D</p></td></tr>
        </tbody></table><p>Out</p>`,
      );
      const table = editor.view.dom.querySelector("table")!;
      const tds = Array.from(table.querySelectorAll("td"));
      rect(editor.view.dom, 0, 600, 0, 200);
      rect(table, 100, 400, 100, 80);
      rect(tds[0]!, 100, 200, 100, 40);
      rect(tds[1]!, 300, 200, 100, 40);
      rect(tds[2]!, 100, 200, 140, 40);
      rect(tds[3]!, 300, 200, 140, 40);

      render(<TableSelectionHandles editor={editor} />);

      // Hover cell 1 -> shows col and row handles
      fireEvent.mouseMove(tds[1]!, { clientX: 350, clientY: 120 });
      const colHandle = await screen.findByRole("button", {
        name: "Quick-select column",
      });
      const rowHandle = screen.getByRole("button", {
        name: "Quick-select row",
      });

      // Mousemove whose target is colHandle cancels hide (lines 196-198)
      fireEvent.mouseMove(colHandle, { clientX: 390, clientY: 95 });
      expect(
        screen.getByRole("button", { name: "Quick-select column" }),
      ).toBeInTheDocument();

      // Mouseleave editorDom toward colHandle & rowHandle stays open (lines 250, 252-253)
      fireEvent.mouseLeave(editor.view.dom, { relatedTarget: colHandle });
      fireEvent.mouseLeave(editor.view.dom, { relatedTarget: rowHandle });
      expect(
        screen.getByRole("button", { name: "Quick-select column" }),
      ).toBeInTheDocument();

      // mouseOut triggers React's onMouseLeave -> toward editorDom & colHandle/rowHandle stays open (lines 296-301)
      fireEvent.mouseOut(colHandle, { relatedTarget: tds[1]! });
      fireEvent.mouseOut(rowHandle, { relatedTarget: colHandle });
      fireEvent.mouseOut(colHandle, { relatedTarget: rowHandle });
      expect(
        screen.getByRole("button", { name: "Quick-select column" }),
      ).toBeInTheDocument();

      // Mousemove outside cell inside handle gutter keeps handles open (lines 204-206)
      const colStyleLeft = Number.parseFloat(colHandle.style.left);
      const colStyleTop = Number.parseFloat(colHandle.style.top);
      fireEvent.mouseMove(editor.view.dom, {
        clientX: colStyleLeft + 5,
        clientY: colStyleTop + 5,
      });
      expect(
        screen.getByRole("button", { name: "Quick-select column" }),
      ).toBeInTheDocument();

      // Mousemove outside cell & outside gutter hides handles (lines 208-209)
      fireEvent.mouseMove(editor.view.dom, { clientX: 900, clientY: 900 });
      expect(
        screen.queryByRole("button", { name: "Quick-select column" }),
      ).toBeNull();

      // Re-hover cell 1 on minimal table without TableColumnResize so posAtDOM error tests gridInfo === null (lines 213-216)
      const minHost = document.createElement("div");
      document.body.appendChild(minHost);
      const minEditor = new Editor({
        element: minHost,
        extensions: [StarterKit, Table, TableRow, TableHeader, TableCell],
        content: `<table><tbody><tr><td><p>M1</p></td><td><p>M2</p></td></tr></tbody></table>`,
      });
      editorsToDestroy.push(minEditor);
      const minView = render(<TableSelectionHandles editor={minEditor} />);
      const minTds = Array.from(minEditor.view.dom.querySelectorAll("td"));
      const minTbl = minEditor.view.dom.querySelector("table")!;
      rect(minEditor.view.dom, 0, 600, 0, 400);
      rect(minTbl, 100, 400, 100, 80);
      rect(minTds[0]!, 100, 200, 100, 80);
      rect(minTds[1]!, 300, 200, 100, 80);
      fireEvent.mouseMove(minTds[1]!, { clientX: 350, clientY: 120 });
      expect(
        await screen.findByRole("button", { name: "Quick-select column" }),
      ).toBeInTheDocument();
      vi.spyOn(minEditor.view, "posAtDOM").mockImplementationOnce(() => {
        throw new Error("detached");
      });
      fireEvent.mouseMove(minTds[1]!, { clientX: 350, clientY: 120 });
      expect(
        screen.queryByRole("button", { name: "Quick-select column" }),
      ).toBeNull();
      minView.unmount();

      // Re-hover cell 1 on main editor, then mousemove with buttons=1 clears handles (lines 187-189)
      fireEvent.mouseMove(tds[1]!, { clientX: 350, clientY: 120 });
      expect(
        await screen.findByRole("button", { name: "Quick-select column" }),
      ).toBeInTheDocument();
      fireEvent.mouseMove(tds[1]!, { buttons: 1, clientX: 350, clientY: 120 });
      expect(
        screen.queryByRole("button", { name: "Quick-select column" }),
      ).toBeNull();

      // Re-hover, mouseleave toward document.body -> timer hides after 120ms
      fireEvent.mouseMove(tds[1]!, { clientX: 350, clientY: 120 });
      const activeCol = await screen.findByRole("button", {
        name: "Quick-select column",
      });
      fireEvent.mouseLeave(activeCol, { relatedTarget: document.body });
      await act(async () => {
        vi.advanceTimersByTime(150);
      });
      expect(
        screen.queryByRole("button", { name: "Quick-select column" }),
      ).toBeNull();

      // Click col & row handles with FormatPainter active
      fireEvent.mouseMove(tds[0]!, { clientX: 150, clientY: 120 });
      const cHandle = await screen.findByRole("button", {
        name: "Quick-select column",
      });
      fireEvent.mouseDown(cHandle);
      fireEvent.mouseEnter(cHandle);
      fireEvent.click(cHandle);
      expect(editor.state.selection).toBeInstanceOf(CellSelection);

      const rHandle = screen.getByRole("button", { name: "Quick-select row" });
      fireEvent.mouseDown(rHandle);
      fireEvent.click(rHandle);
      expect(editor.state.selection).toBeInstanceOf(CellSelection);

      // Scroll clears handles
      fireEvent.scroll(window);
      expect(
        screen.queryByRole("button", { name: "Quick-select column" }),
      ).toBeNull();

      void rowHandle;
    } finally {
      vi.useRealTimers();
    }
  });

  it("exercises TableActionsMenu contextmenu fallback, multi-cell clear, collapsed header clear, and all actions", async () => {
    const user = userEvent.setup();
    const editor = createEditor(
      `<p>Outside</p>
       <table><tbody>
         <tr><th style="color: #dc2626"><p><span style="color: #dc2626">H1</span></p></th><td><p>C2</p></td></tr>
         <tr><td><p>C3</p></td><td><p>C4</p></td></tr>
       </tbody></table>`,
    );
    render(
      <TooltipProvider>
        <TableActionsMenu editor={editor} />
      </TooltipProvider>,
    );

    const cells = getCells(editor);
    const th = editor.view.dom.querySelector("th")!;
    const tds = Array.from(editor.view.dom.querySelectorAll("td"));

    // 1. Right-click cell while caret is OUTSIDE table & posAtCoords returns valid pos (line 572)
    editor.commands.setTextSelection(2);
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce({
      pos: cells[0]! + 2,
      inside: cells[0]!,
      affinity: 1,
    });
    // Target is a Text node inside <th> -> covers targetElement text-node branch (lines 510-511)
    const thText = th.querySelector("span")!.firstChild!;
    act(() => {
      thText.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });
    const toolbar = await screen.findByRole("toolbar", {
      name: "Table actions",
    });

    // Collapsed caret inside <th> with color -> Clear text colour & highlight covers lines 375, 389-390!
    await user.click(
      within(toolbar).getByRole("button", {
        name: "Clear text colour and highlight",
      }),
    );
    expect(editor.state.doc.nodeAt(cells[0]!)!.attrs.color).toBeNull();

    // 2. Right-click cell while caret is OUTSIDE table & posAtCoords returns null (lines 574-585!)
    editor.commands.setTextSelection(2);
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce(null);
    act(() => {
      tds[0]!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 150,
          clientY: 160,
        }),
      );
    });
    expect(
      await screen.findByRole("toolbar", { name: "Table actions" }),
    ).toBeInTheDocument();

    // Also hit catch block when posAtDOM throws while !isActive("table")
    editor.commands.setTextSelection(2);
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce(null);
    vi.spyOn(editor.view, "posAtDOM").mockImplementationOnce(() => {
      throw new Error("detached");
    });
    act(() => {
      tds[0]!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 150,
          clientY: 160,
        }),
      );
    });

    // 2b. Right-click with button=2 mousedown on selection (line 546), inside non-empty cell selection (defers lines 564-570), and Escape key (607-610)
    const c2Start = findTextPos(editor, "C2");
    editor.commands.setTextSelection({ from: c2Start, to: c2Start + 2 });
    tds[0]!.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 2 }),
    );
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce({
      pos: c2Start + 1,
      inside: cells[1]!,
      affinity: 1,
    });
    tds[0]!.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 150,
        clientY: 160,
      }),
    );

    // 3. Multi-cell CellSelection + Clear cell contents + Select row/col/Merge/Split/Header/Add/Delete/Underline (lines 377-390, 437-444, 693-1067)
    // Test clearTableTextStyle with non-empty selection inside cell (lines 377-384)
    const h1Start = findTextPos(editor, "H1");
    editor.commands.setTextSelection({ from: h1Start, to: h1Start + 2 });
    expect(editor.state.selection.empty).toBe(false);
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce(null);
    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });
    const tbSpan = await screen.findByRole("toolbar", { name: "Table actions" });
    fireEvent.click(
      within(tbSpan).getByRole("button", {
        name: "Clear text colour and highlight",
      }),
    );

    // Select row/column, Underline, Merge, Split, Header levels (Normal row, Header 1, Header 2)
    fireEvent.click(within(tbSpan).getByRole("button", { name: "Underline" }));
    fireEvent.click(within(tbSpan).getByRole("button", { name: "Select row" }));
    fireEvent.click(within(tbSpan).getByRole("button", { name: "Select column" }));
    fireEvent.click(
      within(tbSpan).getByRole("button", { name: "Merge selected cells" }),
    );
    // Reopen on merged cell and split
    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });
    const tbSplit = await screen.findByRole("toolbar", { name: "Table actions" });
    fireEvent.click(within(tbSplit).getByRole("button", { name: "Split cell" }));

    // Header row dropdown (Normal row, Header 1, Header 2)
    for (const opt of ["Normal row", "Header 1", "Header 2"]) {
      act(() => {
        editor.view.dom.querySelector("th, td")!.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 120,
            clientY: 140,
          }),
        );
      });
      await user.click(
        await screen.findByRole("button", { name: "Header row" }),
      );
      await user.click(await screen.findByRole("menuitem", { name: opt }));
    }

    // Add row above/below, column left/right, insert sub-table
    const openAdd = async () => {
      act(() => {
        editor.view.dom.querySelector("th, td")!.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 120,
            clientY: 140,
          }),
        );
      });
      await user.click(await screen.findByRole("button", { name: "Add" }));
    };
    for (const [subName, itemName] of [
      ["Add row", "Add row above"],
      ["Add row", "Add row below"],
      ["Add column", "Add column left"],
      ["Add column", "Add column right"],
    ] as const) {
      await openAdd();
      const sub = await screen.findByRole("menuitem", { name: subName });
      await user.hover(sub);
      fireEvent.click(await screen.findByRole("menuitem", { name: itemName }));
    }

    // Insert sub-table via Add -> Add table (on a collapsed non-inside paragraph or via toolbar)
    await openAdd();
    await user.hover(await screen.findByRole("menuitem", { name: "Add table" }));
    const gridCell = await screen.findByRole("gridcell", {
      name: "1 rows by 2 columns",
    });
    fireEvent.pointerEnter(gridCell);
    fireEvent.click(gridCell);

    // Put caret back in main table before Delete row/col & Clear cell contents (ensures >= 2 cells exist)
    const cellsNow = getCells(editor);
    act(() => {
      editor.commands.setTextSelection(cellsNow[0]! + 2);
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });
    await user.click(await screen.findByRole("button", { name: /^Delete$/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete row" }));

    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });
    await user.click(await screen.findByRole("button", { name: /^Delete$/ }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Delete column" }),
    );

    // Escape closes TableActionsMenu
    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 140,
        }),
      );
    });
    await screen.findByRole("toolbar", { name: "Table actions" });
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await waitFor(() =>
      expect(screen.queryByRole("toolbar", { name: "Table actions" })).toBeNull(),
    );

    // Clear cell contents with non-empty TextSelection inside one cell (line 484)
    const preClearCells = getCells(editor);
    act(() => {
      editor.view.dispatch(
        editor.state.tr.insertText("KeepMe", preClearCells[0]! + 2),
      );
      const kmPos = findTextPos(editor, "KeepMe");
      editor.commands.setTextSelection({ from: kmPos, to: kmPos + 4 });
    });
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce(null);
    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 140,
          clientY: 160,
        }),
      );
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Clear cell contents" }),
    );

    const clearCells = getCells(editor);
    expect(clearCells.length).toBeGreaterThanOrEqual(2);
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          CellSelection.create(
            editor.state.doc,
            clearCells[0]!,
            clearCells[1]!,
          ),
        ),
      );
    });
    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 140,
          clientY: 160,
        }),
      );
    });
    const clearBtn = await screen.findByRole("button", {
      name: "Clear cell contents",
    });
    fireEvent.click(clearBtn);
    expect(editor.state.doc.nodeAt(getCells(editor)[1]!)!.textContent).toBe("");

    // Escape / outside pointerdown / delete table
    act(() => {
      editor.view.dom.querySelector("th, td")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 140,
          clientY: 160,
        }),
      );
    });
    await screen.findByRole("toolbar", { name: "Table actions" });
    await user.click(screen.getByRole("button", { name: /^Delete$/ }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Delete table" }),
    );
    expect(editor.getHTML()).not.toContain("<table");
  });

  it("exercises SelectionFormatMenu AI assist, Clear text colour (selected + collapsed + no textStyle schema), Add link, and Text node target", async () => {
    const user = userEvent.setup();
    const editor = createEditor(
      '<p><span style="color: #dc2626">Hello world</span></p>',
    );
    render(<SelectionFormatMenu editor={editor} />);

    editor.commands.setTextSelection({ from: 1, to: 12 });
    const textNode = editor.view.dom.querySelector("span")!.firstChild!;
    act(() => {
      textNode.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: 100,
          clientY: 100,
        }),
      );
      textNode.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 100,
          clientY: 100,
        }),
      );
    });

    const toolbar = await screen.findByRole("toolbar", {
      name: "Text formatting",
    });

    // 1. Click Clear text colour and highlight with range selected (lines 1328-1332)
    await user.click(
      within(toolbar).getByRole("button", {
        name: "Clear text colour and highlight",
      }),
    );
    expect(editor.getHTML()).not.toContain("color:");

    // 2. Click Clear text colour when selection collapsed right before click (lines 1323-1326)
    const clearBtn = within(toolbar).getByRole("button", {
      name: "Clear text colour and highlight",
    });
    editor.commands.setTextSelection(3);
    fireEvent.click(clearBtn);

    // 3. Reopen and click "Writing assistant" (lines 1261-1267)
    const aiSpy = vi.fn();
    window.addEventListener("wikihub:ai-assist", aiSpy);
    try {
      editor.commands.setTextSelection({ from: 1, to: 6 });
      act(() => {
        editor.view.dom.querySelector("p")!.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 100,
            clientY: 100,
          }),
        );
      });
      const tb2 = await screen.findByRole("toolbar", {
        name: "Text formatting",
      });
      await user.click(
        within(tb2).getByRole("button", { name: "Writing assistant" }),
      );
      expect(aiSpy).toHaveBeenCalledTimes(1);

      // 4. Reopen and click "Add link" (lines 1348-1350)
      const linkSpy = vi.fn();
      window.addEventListener("wikihub:open-link-dialog", linkSpy);
      try {
        editor.commands.setTextSelection({ from: 1, to: 6 });
        act(() => {
          editor.view.dom.querySelector("p")!.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX: 100,
              clientY: 100,
            }),
          );
        });
        const tb3 = await screen.findByRole("toolbar", {
          name: "Text formatting",
        });
        await user.click(within(tb3).getByRole("button", { name: "Add link" }));
        expect(linkSpy).toHaveBeenCalledTimes(1);
      } finally {
        window.removeEventListener("wikihub:open-link-dialog", linkSpy);
      }

      // 5. Reopen and click Underline, Strikethrough, outside pointerdown, scroll
      editor.commands.setTextSelection({ from: 1, to: 6 });
      act(() => {
        editor.view.dom.querySelector("p")!.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 100,
            clientY: 100,
          }),
        );
      });
      const tb4 = await screen.findByRole("toolbar", {
        name: "Text formatting",
      });
      await user.click(within(tb4).getByRole("button", { name: "Underline" }));
      await user.click(
        within(tb4).getByRole("button", { name: "Strikethrough" }),
      );
      act(() => {
        fireEvent.pointerDown(document.body);
      });
      await waitFor(() =>
        expect(
          screen.queryByRole("toolbar", { name: "Text formatting" }),
        ).toBeNull(),
      );
    } finally {
      window.removeEventListener("wikihub:ai-assist", aiSpy);
    }

    // 6. Editor schema without textStyle mark hits `if (!markType) return;` (line 1321)
    const bareEl = document.createElement("div");
    document.body.appendChild(bareEl);
    const bareEditor = new Editor({
      element: bareEl,
      extensions: [StarterKit],
      content: "<p>Minimal</p>",
    });
    editorsToDestroy.push(bareEditor);
    const bareView = render(<SelectionFormatMenu editor={bareEditor} />);
    bareEditor.commands.setTextSelection({ from: 1, to: 5 });
    act(() => {
      bareEditor.view.dom.querySelector("p")!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 50,
          clientY: 50,
        }),
      );
    });
    const bareToolbar = await screen.findByRole("toolbar", {
      name: "Text formatting",
    });
    await user.click(
      within(bareToolbar).getByRole("button", {
        name: "Clear text colour and highlight",
      }),
    );
    bareView.unmount();
  });

  it("exercises LinkFloatingToolbar hover, click, copy, edit, open (_blank & _self), coordsAtPos catch, attachment ignore, and remove", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const editor = createEditor(
      `<p><a href="https://example.org" title="Ex" target="_blank">Link</a> plain <a href="bare.org" target="_self">Bare</a> <a href="/att" data-attachment="f.pdf">Att</a></p>`,
    );
    const onEditLink = vi.fn();
    render(
      <>
        <EditorContent editor={editor} />
        <LinkFloatingToolbar editor={editor} onEditLink={onEditLink} />
      </>,
    );
    // The attachment is a React node view, drawn once EditorContent is mounted.
    await waitFor(() =>
      expect(editor.view.dom.querySelectorAll("a")).toHaveLength(3),
    );

    const links = Array.from(editor.view.dom.querySelectorAll("a"));
    const link = links[0]!;
    const bareLink = links[1]!;
    const attLink = links[2]!;
    const plainP = editor.view.dom.querySelector("p")!;
    rect(link, 20, 80, 10, 20);
    rect(bareLink, 100, 80, 10, 20);

    // Hover & click attachment link ignored (1449-1451, 1495-1496)
    fireEvent.mouseOver(attLink);
    fireEvent.click(attLink);
    // Hover over plain non-link hides (1457-1459) + timer fires (1397-1399)
    fireEvent.mouseOver(link);
    await screen.findByTitle("Copy link URL");
    fireEvent.mouseOver(plainP);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(80);
    });
    expect(screen.queryByTitle("Copy link URL")).toBeNull();

    // Click normal link in editor opens toolbar (1504-1525) + openLink in new tab (1556-1572)
    fireEvent.click(link);
    expect(await screen.findByTitle("Copy link URL")).toBeInTheDocument();
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    fireEvent.click(screen.getByTitle(/Open link in new tab/));
    expect(openSpy).toHaveBeenCalledWith(
      "https://example.org",
      "_blank",
      "noopener,noreferrer",
    );

    // MouseLeave editor toward floating toolbar keeps open (1483-1485)
    const curToolbarEl = screen.getByTitle("Copy link URL").parentElement!;
    editor.view.dom.dispatchEvent(
      new MouseEvent("mouseleave", { relatedTarget: curToolbarEl }),
    );
    expect(screen.getByTitle("Copy link URL")).toBeInTheDocument();

    // Bare link with target="_self" (1566, 1568-1569, 1602)
    const origLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...origLocation, href: "" },
    });
    try {
      fireEvent.click(bareLink);
      fireEvent.click(await screen.findByTitle(/Open link in current/));
      expect(window.location.href).toBe("https://bare.org");
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: origLocation,
      });
    }

    // coordsAtPos throwing inside selectionUpdate (1420-1421)
    vi.spyOn(editor.view, "coordsAtPos").mockImplementationOnce(() => {
      throw new Error("bad coords");
    });
    act(() => {
      editor.commands.setTextSelection(2);
    });

    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    fireEvent.mouseOver(link);
    fireEvent.click(await screen.findByTitle("Copy link URL"));
    expect(writeText).toHaveBeenCalledWith("https://example.org");

    fireEvent.click(screen.getByTitle("Edit link"));
    expect(onEditLink).toHaveBeenCalledWith(
      expect.objectContaining({ href: "https://example.org" }),
    );

    fireEvent.mouseOver(link);
    fireEvent.click(await screen.findByTitle("Remove link"));
    expect(editor.getHTML()).not.toContain("https://example.org");
    vi.useRealTimers();
  });
});

describe("toolbars in less common conditions", () => {
  it("undoes and redoes from the toolbar of a browser without ResizeObserver", async () => {
    vi.stubGlobal("ResizeObserver", undefined);
    try {
      const user = userEvent.setup();
      const editor = createEditor("<p>Hello</p>");
      const toolbar = () => (
        <RichTextToolbar editor={editor} wrapText={false} onToggleWrap={vi.fn()} />
      );
      const { rerender } = render(toolbar());
      act(() => void editor.commands.insertContentAt(6, " there"));
      rerender(toolbar());
      expect(editor.getText()).toBe("Hello there");
      await user.click(screen.getByRole("button", { name: "Undo" }));
      expect(editor.getText()).toBe("Hello");
      rerender(toolbar());
      await user.click(screen.getByRole("button", { name: "Redo" }));
      expect(editor.getText()).toBe("Hello there");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("places the quick-select handles of a table that has no scroll wrapper", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const editor = new Editor({
      element: host,
      extensions: [
        StarterKit,
        Table.configure({ View: null }),
        TableRow,
        TableHeader,
        TableCell,
      ],
      content: "<table><tbody><tr><td><p>M1</p></td><td><p>M2</p></td></tr></tbody></table>",
    });
    editorsToDestroy.push(editor);
    expect(editor.view.dom.querySelector(".tableWrapper")).toBeNull();
    const cell = editor.view.dom.querySelector("td")!;
    rect(editor.view.dom, 0, 600, 0, 400);
    rect(editor.view.dom.querySelector("table")!, 100, 400, 100, 80);
    rect(cell, 100, 200, 100, 80);
    render(<TableSelectionHandles editor={editor} />);

    fireEvent.mouseMove(cell, { clientX: 150, clientY: 120 });
    const handle = screen.getByRole("button", { name: "Quick-select column" });
    expect(handle.style.left).toBe("186px");
    expect(handle.style.top).toBe("92px");

    // Some browsers report the text itself as the target: nothing changes.
    fireEvent.mouseMove(cell.querySelector("p")!.firstChild!, { clientX: 900 });
    expect(handle).toBeInTheDocument();
  });

  it("keeps the caret where it is when the table size grid is pressed", async () => {
    const user = userEvent.setup();
    const editor = createEditor(
      "<table><tbody><tr><td><p>A</p></td></tr></tbody></table>",
    );
    editor.commands.setTextSelection(4);
    render(
      <TooltipProvider>
        <TableActionsMenu editor={editor} />
      </TooltipProvider>,
    );
    fireEvent.contextMenu(editor.view.dom.querySelector("td")!, {
      clientX: 100,
      clientY: 100,
    });
    await user.click(await screen.findByRole("button", { name: /^Add$/ }));
    await user.hover(await screen.findByRole("menuitem", { name: "Add table" }));
    // fireEvent returns false once the default action was prevented.
    expect(
      fireEvent.pointerDown(await screen.findByRole("grid", { name: "Table size" })),
    ).toBe(false);
  });

  it("offers links saved without a target or with an unsafe address", async () => {
    const editor = createEditor("<p></p>");
    const link = (text: string, href: string) => ({
      type: "text",
      text,
      marks: [{ type: "link", attrs: { href, target: null } }],
    });
    editor.commands.setContent({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            link("Safe", "https://example.org"),
            { type: "text", text: " and " },
            link("Unsafe", "javascript:alert(1)"),
          ],
        },
      ],
    });
    vi.spyOn(editor.view, "coordsAtPos").mockReturnValue({
      left: 10,
      right: 10,
      top: 10,
      bottom: 20,
    });
    const pressed = vi.fn();
    render(
      <div onMouseDown={pressed}>
        <LinkFloatingToolbar editor={editor} onEditLink={vi.fn()} />
      </div>,
    );
    const current = "Open link in current window (https://example.org)";

    // The caret moving into the link, then a click on it.
    act(() => void editor.commands.setTextSelection(3));
    expect(screen.getByTitle(current)).toBeInTheDocument();
    const [safe, unsafe] = Array.from(editor.view.dom.querySelectorAll("a"));
    expect(safe).not.toHaveAttribute("target");
    fireEvent.click(safe!);
    expect(screen.getByTitle(current)).toBeInTheDocument();

    // Pressing the toolbar is not a press on the page behind it.
    fireEvent.mouseDown(screen.getByTitle(current));
    expect(pressed).not.toHaveBeenCalled();

    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    fireEvent.mouseOver(unsafe!);
    expect(screen.getByTitle("Open link in current window ()")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Copy link URL"));
    expect(write).not.toHaveBeenCalled();
  });
});

// Keep reference to activateFormatPainter to confirm clean import usage
void activateFormatPainter;
