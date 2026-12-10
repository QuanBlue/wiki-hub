import { Editor } from "@tiptap/core";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import { CellSelection } from "@tiptap/pm/tables";
import StarterKit from "@tiptap/starter-kit";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SelectionAssistant } from "@/components/pages/selection-assistant";
import { WritingAssistant } from "@/components/pages/writing-assistant";
import { ApiError, api } from "@/lib/api-client";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("@/lib/ai-summary", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai-summary")>()),
  aiStatus: async () => ({ enabled: true, can_configure: false }),
}));

vi.mock("next/dynamic", () => ({
  default: () =>
    function MockPreview({ content }: { content: string }) {
      return <div data-testid="result-preview">{content}</div>;
    },
}));

const mockedApi = vi.mocked(api);
let activeEditor: Editor | null = null;

function makeEditor(html: string) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const instance = new Editor({
    element,
    extensions: [StarterKit, Table, TableRow, TableHeader, TableCell],
    content: html,
  });
  instance.view.coordsAtPos = () => ({
    left: 40,
    right: 40,
    top: 10,
    bottom: 30,
  });
  activeEditor = instance;
  return instance;
}

const RECT = {
  left: 10,
  right: 120,
  top: 10,
  bottom: 30,
  width: 110,
  height: 20,
  x: 10,
  y: 10,
  toJSON: () => ({}),
} as DOMRect;

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.get.mockResolvedValue({ enabled: true, can_configure: false });
  Range.prototype.getClientRects = (() => [RECT]) as unknown as () => DOMRectList;
  Range.prototype.getBoundingClientRect = (() => RECT) as unknown as () => DOMRect;
});

afterEach(() => {
  activeEditor?.destroy();
  activeEditor = null;
  vi.restoreAllMocks();
});

describe("WritingAssistant uncovered branches", () => {
  it("handles cross-table selections, TextSelection across cells, DOM selectedCell rects, and table coordsAtPos catch", async () => {
    const instance = makeEditor(
      "<table><tbody><tr><th>H1</th><th>H2</th></tr><tr><td>Ada</td><td>Eng</td></tr></tbody></table><p>Outside</p>",
    );
    render(<WritingAssistant editor={instance} spaceKey="ENG" />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    // 1. Selection starting inside table and ending outside table (hits sharedTableDepth return null)
    const cells: number[] = [];
    let outsidePos = 0;
    instance.state.doc.descendants((node, pos) => {
      if (node.type.name === "tableCell") cells.push(pos);
      if (node.type.name === "paragraph" && node.textContent === "Outside") {
        outsidePos = pos + 2;
      }
    });
    await act(async () => {
      instance.commands.setTextSelection({ from: cells[0]! + 2, to: outsidePos });
    });
    expect(screen.queryByRole("button", { name: "Writing assistant" })).toBeNull();

    // 2. TextSelection spanning two cells inside the table -> uses TextSelection branch in readTableTarget
    // Also test coordsAtPos catch block (lines 238-239) first
    const origCoords = instance.view.coordsAtPos;
    instance.view.coordsAtPos = () => {
      throw new Error("coords failed");
    };
    await act(async () => {
      instance.commands.setTextSelection({
        from: cells[0]! + 2,
        to: cells[1]! + 3,
      });
    });
    expect(screen.queryByRole("button", { name: "Writing assistant" })).toBeNull();
    instance.view.coordsAtPos = origCoords;

    // 3. TextSelection spanning two cells succeeds (use different range so ProseMirror emits selectionUpdate), and selection-format-menu hides trigger
    await act(async () => {
      instance.commands.setTextSelection({
        from: cells[0]! + 2,
        to: cells[1]! + 4,
      });
    });
    expect(
      await screen.findByRole("button", { name: "Writing assistant" }),
    ).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new CustomEvent("wikihub:selection-format-menu", {
          detail: { open: true },
        }),
      );
    });
    expect(screen.queryByRole("button", { name: "Writing assistant" })).toBeNull();
    act(() => {
      window.dispatchEvent(
        new CustomEvent("wikihub:selection-format-menu", {
          detail: { open: false },
        }),
      );
    });

    // 4. CellSelection with non-zero DOM .selectedCell bounding rect
    const rectSpy = vi
      .spyOn(HTMLTableCellElement.prototype, "getBoundingClientRect")
      .mockReturnValue({
        ...RECT,
        right: 220,
        bottom: 80,
      });
    await act(async () => {
      instance.view.dispatch(
        instance.state.tr.setSelection(
          CellSelection.create(instance.state.doc, cells[0]!, cells[1]!),
        ),
      );
    });
    expect(rectSpy).toHaveBeenCalled();
    rectSpy.mockRestore();

    // 5. TextSelection spanning two cells: $from and $to are in different <p> parents, hitting multi-cell insert below (lines 737-749)
    await act(async () => {
      instance.commands.setTextSelection({
        from: cells[0]! + 2,
        to: cells[1]! + 4,
      });
    });
    mockedApi.post.mockResolvedValueOnce({
      result: "Updated row 1\nUpdated row 2\n",
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Writing assistant" }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Ask the AI" }),
      "Rewrite table{Enter}",
    );
    expect(await screen.findByText(/Updated row 1/)).toBeInTheDocument();

    // Insert below for multi-cell table edit (paragraphs split path)
    fireEvent.click(screen.getByRole("button", { name: "Insert below" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(instance.getText()).toContain("Updated row 1");
    expect(instance.getText()).toContain("Updated row 2");

    // TextSelection spanning two cells insert with `html` provided
    mockedApi.post.mockResolvedValueOnce({
      result: "HTML summary",
      html: "<p>HTML summary</p>",
    });
    await act(async () => {
      instance.commands.setTextSelection({
        from: cells[0]! + 2,
        to: cells[1]! + 4,
      });
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Writing assistant" }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Ask the AI" }),
      "Summarize table{Enter}",
    );
    await screen.findByTestId("result-preview");
    fireEvent.click(screen.getByRole("button", { name: "Insert below" }));
    expect(instance.getText()).toContain("HTML summary");
  });

  it("validates short non-write text, supports mode:'prompt' event, and handles file paste, drag-leave, items-only drag/drop, failed uploads, and chip removal", async () => {
    const instance = makeEditor("<p>Hi</p>");
    render(<WritingAssistant editor={instance} spaceKey="ENG" />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    // 1. Select 2-char text "Hi" -> Fix grammar hits text.trim().length < 3 validation
    await act(async () => {
      instance.commands.setTextSelection({ from: 1, to: 3 });
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Writing assistant" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Fix grammar/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Write a few words first/i,
    );

    // Close with Escape
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // 2. Open with wikihub:ai-assist detail: { mode: "prompt" }
    await act(async () => {
      instance.commands.setTextSelection({ from: 1, to: 3 });
      window.dispatchEvent(
        new CustomEvent("wikihub:ai-assist", { detail: { mode: "prompt" } }),
      );
      await new Promise((r) => setTimeout(r, 20));
    });
    const dialog = await screen.findByRole("dialog");
    const promptInput = screen.getByRole("textbox", { name: "Ask the AI" });

    // 3. Upload multiple files simultaneously: one succeeds, one fails with ChatFileError custom message, one fails with generic error
    mockedApi.post
      .mockResolvedValueOnce({ id: "att-ok", filename: "ok.md" })
      .mockRejectedValueOnce(new ApiError(400, "bad_file", "Bad file format"))
      .mockRejectedValueOnce(new Error("network down"));

    const okFile = new File(["hello"], "ok.md", { type: "text/markdown" });
    const badFile = new File(["bad"], "bad.bin", {
      type: "application/octet-stream",
    });
    const errFile = new File(["err"], "err.txt", { type: "text/plain" });

    // Paste with no files (no-op) then paste 2 files
    fireEvent.paste(promptInput, { clipboardData: { files: [] } });
    fireEvent.paste(promptInput, {
      clipboardData: { files: [okFile, badFile] },
    });

    expect(await screen.findByText("ok.md")).toBeInTheDocument();
    expect(await screen.findByText("bad.bin")).toBeInTheDocument();
    // Failed chip gets danger styling & custom error title
    expect(screen.getByTitle("Bad file format")).toBeInTheDocument();

    // Drag events with items-only dataTransfer (types: []), dragLeave to outside element, and drop using items fallback
    const itemsOnlyDt = {
      types: [],
      files: [],
      items: [{ kind: "file", getAsFile: () => errFile }],
      dropEffect: "none",
    };
    fireEvent.dragEnter(dialog, { dataTransfer: itemsOnlyDt });
    fireEvent.dragOver(dialog, { dataTransfer: itemsOnlyDt });
    fireEvent.dragLeave(dialog, { relatedTarget: document.body });
    fireEvent.drop(dialog, { dataTransfer: itemsOnlyDt });

    expect(await screen.findByText("err.txt")).toBeInTheDocument();

    // Remove a chip via its close button
    const chipRemoveBtns = dialog.querySelectorAll("span button");
    expect(chipRemoveBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(chipRemoveBtns[0]!);
    expect(screen.queryByText("ok.md")).toBeNull();
  });
});

describe("SelectionAssistant uncovered branches", () => {
  it("extracts table selections when range endpoints are Text nodes and tolerates intersectsNode exceptions", async () => {
    mockedApi.post.mockResolvedValue({ result: "Explained cells." });

    render(
      <SelectionAssistant spaceKey="ENG" pageSlug="runbook">
        <table>
          <thead>
            <tr>
              <th>Col1</th>
              <th>Col2</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td data-testid="c1">Alpha</td>
              <td data-testid="c2">Beta</td>
            </tr>
            <tr>
              <td data-testid="c3">Gamma</td>
              <td>Delta</td>
            </tr>
          </tbody>
        </table>
      </SelectionAssistant>,
    );

    const c1 = screen.getByTestId("c1");
    const c2 = screen.getByTestId("c2");
    const origIntersects = Range.prototype.intersectsNode;
    let callCount = 0;
    vi.spyOn(Range.prototype, "intersectsNode").mockImplementation(function (
      this: Range,
      node: Node,
    ) {
      callCount += 1;
      // Throw on the last cell to cover the catch { return false; } path
      if (callCount === 4) {
        throw new Error("detached cell");
      }
      if (typeof origIntersects === "function") {
        return origIntersects.call(this, node);
      }
      return node === c1 || node === c2;
    });

    await act(async () => {
      const range = document.createRange();
      // Text nodes inside <td> so startContainer/endContainer are NOT Element instances
      range.setStart(c1.firstChild!, 0);
      range.setEnd(c2.firstChild!, 4);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
      await new Promise((r) => setTimeout(r, 180));
    });

    const btn = await screen.findByRole("button", {
      name: "Explain or translate with AI",
    });
    fireEvent.click(btn);
    expect(await screen.findByText("Explained cells.")).toBeInTheDocument();
  });
});
