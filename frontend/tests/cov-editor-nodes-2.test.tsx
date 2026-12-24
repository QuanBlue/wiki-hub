import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const dropPointOverride = vi.hoisted(() => ({
  next: null as number | null,
}));

vi.mock("@tiptap/pm/transform", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tiptap/pm/transform")>();
  return {
    ...actual,
    dropPoint: (
      doc: Parameters<typeof actual.dropPoint>[0],
      pos: Parameters<typeof actual.dropPoint>[1],
      slice: Parameters<typeof actual.dropPoint>[2],
    ) => {
      if (dropPointOverride.next !== null) {
        const val = dropPointOverride.next;
        dropPointOverride.next = null;
        return val;
      }
      return actual.dropPoint(doc, pos, slice);
    },
  };
});

import {
  BlockDragHandle,
  moveBlockNode,
  resolveBlockDropTarget,
} from "@/components/pages/editor/block-drag-handle";
import { RichTextEditor } from "@/components/pages/rich-text-editor";
import { LocaleProvider } from "@/lib/i18n/context";

type TestEditor = {
  state: import("@tiptap/pm/state").EditorState;
  view: import("@tiptap/pm/view").EditorView;
  getHTML: () => string;
  isEditable: boolean;
  commands: {
    setContent: (content: string) => boolean;
  };
};

async function renderEditor(html: string) {
  const onChange = vi.fn();
  const view = render(
    <LocaleProvider initialLocale="en">
      <RichTextEditor content={html} onChange={onChange} />
    </LocaleProvider>,
  );
  const dom = await waitFor(() => {
    const found = view.container.querySelector(
      '.ProseMirror[contenteditable="true"]',
    );
    expect(found).not.toBeNull();
    return found as HTMLElement & { editor: TestEditor };
  });
  return { ...view, dom, editor: dom.editor, onChange };
}

function findNodePos(editor: TestEditor, typeName: string, nth = 0): number {
  let count = 0;
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && node.type.name === typeName) {
      if (count === nth) {
        found = pos;
        return false;
      }
      count += 1;
    }
    return true;
  });
  return found;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveBlockDropTarget & moveBlockNode edge cases", () => {
  it("handles null coords, atom blocks (hr), missing nodeDOM, list top-edge vs nest, and dropPoint fallbacks", async () => {
    const { editor } = await renderEditor(
      "<hr><ul><li><p>First item</p></li><li><p>Second item</p></li></ul><blockquote><p>Move me</p></blockquote><p>Plain text</p>",
    );
    const quotePos = findNodePos(editor, "blockquote");
    const quoteNode = editor.state.doc.nodeAt(quotePos)!;
    const hrPos = findNodePos(editor, "horizontalRule");
    const hrNode = editor.state.doc.nodeAt(hrPos)!;
    const firstItemPos = findNodePos(editor, "listItem", 0);
    const firstParaPos = firstItemPos + 1;
    const secondItemPos = findNodePos(editor, "listItem", 1);
    const secondParaPos = secondItemPos + 1;
    const secondPara = editor.state.doc.nodeAt(secondParaPos)!;
    const plainParaPos = findNodePos(editor, "paragraph", 3);

    // 1. posAtCoords returns null
    vi.spyOn(editor.view, "posAtCoords").mockReturnValueOnce(null);
    expect(
      resolveBlockDropTarget(editor.view, 50, 50, quoteNode, quotePos),
    ).toBeNull();

    // 2. Direct atom block (hr) upper half and lower half
    const hrEl = document.createElement("hr");
    hrEl.getBoundingClientRect = () =>
      ({ top: 10, bottom: 30, left: 20, right: 320, width: 300, height: 20 }) as DOMRect;
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: hrPos, inside: -1, affinity: 1 });
    vi.spyOn(editor.view, "nodeDOM").mockReturnValue(hrEl);

    const beforeHr = resolveBlockDropTarget(editor.view, 50, 12, quoteNode, quotePos);
    expect(beforeHr?.pos).toBe(hrPos);
    expect(beforeHr?.lineTop).toBe(10);

    const afterHr = resolveBlockDropTarget(editor.view, 50, 28, quoteNode, quotePos);
    expect(afterHr?.pos).toBe(hrPos + hrNode.nodeSize);
    expect(afterHr?.lineTop).toBe(30);

    // 3. Depth loop with non-Element nodeDOM (rect is null -> falls back to editor rect)
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: plainParaPos + 1,
      inside: plainParaPos,
      affinity: 1,
    });
    vi.spyOn(editor.view, "nodeDOM").mockReturnValue(null);
    const noDomTarget = resolveBlockDropTarget(
      editor.view,
      60,
      200,
      quoteNode,
      quotePos,
    );
    expect(noDomTarget?.lineTop).toBe(200);

    // 4. Depth loop with upper half of top-level paragraph -> beforePos
    const plainEl = document.createElement("p");
    plainEl.getBoundingClientRect = () =>
      ({ top: 300, bottom: 340, left: 20, right: 320, width: 300, height: 40 }) as DOMRect;
    vi.spyOn(editor.view, "nodeDOM").mockReturnValue(plainEl);
    const upperPlain = resolveBlockDropTarget(
      editor.view,
      60,
      305,
      quoteNode,
      quotePos,
    );
    expect(upperPlain?.pos).toBe(plainParaPos);
    expect(upperPlain?.lineTop).toBe(300);

    // Lower half of top-level paragraph -> afterPos with rect.bottom
    const lowerPlain = resolveBlockDropTarget(
      editor.view,
      60,
      335,
      quoteNode,
      quotePos,
    );
    expect(lowerPlain?.lineTop).toBe(340);

    // 5. First list item: near top edge (<25% height) escapes to before bulletList; >25% nests after paragraph
    const itemEl = document.createElement("p");
    itemEl.getBoundingClientRect = () =>
      ({ top: 100, bottom: 140, left: 40, right: 340, width: 300, height: 40 }) as DOMRect;
    const listEl = document.createElement("ul");
    listEl.getBoundingClientRect = () =>
      ({ top: 100, bottom: 200, left: 20, right: 340, width: 320, height: 100 }) as DOMRect;

    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: firstParaPos + 1,
      inside: firstParaPos,
      affinity: 1,
    });
    vi.spyOn(editor.view, "nodeDOM").mockImplementation((p) =>
      p === firstParaPos ? itemEl : listEl,
    );

    const nearTop = resolveBlockDropTarget(editor.view, 60, 102, quoteNode, quotePos);
    const bulletListPos = findNodePos(editor, "bulletList");
    expect(nearTop?.pos).toBe(bulletListPos);

    const lowerInUpperHalf = resolveBlockDropTarget(
      editor.view,
      60,
      115,
      quoteNode,
      quotePos,
    );
    expect(lowerInUpperHalf?.pos).toBe(firstParaPos + editor.state.doc.nodeAt(firstParaPos)!.nodeSize);

    // 6. Second list item upper half -> nests inside second listItem
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: secondParaPos + 1,
      inside: secondParaPos,
      affinity: 1,
    });
    vi.spyOn(editor.view, "nodeDOM").mockReturnValue(itemEl);
    const inSecondItem = resolveBlockDropTarget(
      editor.view,
      60,
      102,
      quoteNode,
      quotePos,
    );
    expect(inSecondItem?.pos).toBe(secondParaPos + secondPara.nodeSize);

    // 7. Depth 0 at end of doc hits dropPoint fallback:
    // non-overlapping block returns target; block ending at doc end returns null
    const docEnd = editor.state.doc.content.size;
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: docEnd,
      inside: -1,
      affinity: 1,
    });
    const atDocEnd = resolveBlockDropTarget(editor.view, 50, 15, quoteNode, quotePos);
    expect(atDocEnd?.pos).toBe(docEnd);

    dropPointOverride.next = quotePos;
    expect(
      resolveBlockDropTarget(editor.view, 50, 15, quoteNode, quotePos),
    ).toBeNull();

    // 8. A node that fits nowhere (the doc itself) has no drop point at all
    expect(
      resolveBlockDropTarget(editor.view, 50, 15, editor.state.doc, docEnd + 1),
    ).toBeNull();
  });

  it("handles moveBlockNode invalid pos, dropPoint snap, uninsertable target, TextSelection, and NodeSelection", async () => {
    const { editor } = await renderEditor(
      "<hr><p>Hello<br>world</p><ul><li><p>Item</p></li></ul><p>Dest</p>",
    );
    const hrPos = findNodePos(editor, "horizontalRule");
    const paraPos = findNodePos(editor, "paragraph");
    const listItemPos = findNodePos(editor, "listItem");

    // End-of-doc position has nodeAt(pos) === null -> returns false
    expect(moveBlockNode(editor.view, editor.state.doc.content.size, 0)).toBe(false);

    // Target inside textblock snaps via dropPoint to valid boundary & selects via NodeSelection
    act(() => {
      expect(moveBlockNode(editor.view, hrPos, paraPos + 3)).toBe(true);
    });
    expect(editor.state.selection.constructor.name).toBe("NodeSelection");

    // Moving an inline text node (NodeSelection.isSelectable === false) selects via TextSelection.near
    const helloPos = findNodePos(editor, "paragraph") + 1;
    const destInsidePos = findNodePos(editor, "paragraph", 2) + 1;
    act(() => {
      expect(moveBlockNode(editor.view, helloPos, destInsidePos)).toBe(true);
    });
    expect(editor.state.selection.constructor.name).toBe("TextSelection");

    // Moving listItem to doc start (pos 0) fails canInsertNodeAt check
    expect(moveBlockNode(editor.view, listItemPos, 0)).toBe(false);

    // If dropPoint returns NaN, canInsertNodeAt catches doc.resolve(NaN) and returns false
    dropPointOverride.next = Number.NaN;
    expect(moveBlockNode(editor.view, listItemPos, 0)).toBe(false);
    expect(editor.getHTML()).toContain("<li><p>Item</p></li>");
  });
});

describe("BlockDragHandle UI & drag lifecycle", () => {
  it("renders nothing when editor is null or non-editable", () => {
    const ref = { current: document.createElement("div") };
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <BlockDragHandle editor={null} containerRef={ref} />
      </LocaleProvider>,
    );
    expect(container.firstChild).toBeNull();

    const { container: c2 } = render(
      <LocaleProvider initialLocale="en">
        <BlockDragHandle
          editor={{ isEditable: false } as never}
          containerRef={ref}
        />
      </LocaleProvider>,
    );
    expect(c2.firstChild).toBeNull();
  });

  it("handles hovering tables, atom blocks, gutter, dragstart, dragover indicator, deleted node, scroll & resize", async () => {
    const { editor, dom, container } = await renderEditor(
      "<table><tbody><tr><td><p>Cell</p></td></tr></tbody></table><hr><p>Plain</p>",
    );

    const tableEl = dom.querySelector("table")!;
    const tableDom = (editor.view.nodeDOM(findNodePos(editor, "table")) as Element) ?? tableEl;
    const hrEl = dom.querySelector("hr")!;
    const plainEl = Array.from(dom.querySelectorAll("p")).at(-1)!;
    const tablePos = findNodePos(editor, "table");
    const hrPos = findNodePos(editor, "horizontalRule");
    const plainPos = findNodePos(editor, "paragraph", 1);

    Object.defineProperty(tableDom, "getBoundingClientRect", {
      configurable: true,
      value: () =>
        ({ top: 100, bottom: 180, left: 60, right: 400, width: 340, height: 80 }) as DOMRect,
    });
    Object.defineProperty(hrEl, "getBoundingClientRect", {
      configurable: true,
      value: () =>
        ({ top: 200, bottom: 210, left: 60, right: 400, width: 340, height: 10 }) as DOMRect,
    });

    vi.spyOn(editor.view, "posAtDOM").mockImplementation((node) => {
      if (node === tableEl || tableEl.contains(node as Node)) return tablePos + 2;
      if (node === hrEl) return hrPos;
      if (node === plainEl) return plainPos + 1;
      throw new Error("outside");
    });

    // Hovering table shows handle positioned above table (top - 22 = 78)
    fireEvent.mouseMove(tableEl, { clientX: 80, clientY: 120 });
    const handle = await screen.findByRole("button", {
      name: "Drag to move block",
    });
    expect(handle.style.top).toBe("78px");

    // Mousemove over the handle itself is ignored
    fireEvent.mouseMove(handle, { clientX: 45, clientY: 82 });
    expect(screen.getByRole("button", { name: "Drag to move block" })).toBeInTheDocument();

    // Mouseleave onto the handle keeps it visible
    fireEvent.mouseLeave(dom, { relatedTarget: handle });
    expect(screen.getByRole("button", { name: "Drag to move block" })).toBeInTheDocument();

    // Mousemove in the narrow gutter (on plainEl / dom outside node) keeps handle visible
    vi.spyOn(editor.view, "posAtDOM").mockImplementationOnce(() => {
      throw new Error("gutter");
    });
    fireEvent.mouseMove(dom, { clientX: 50, clientY: 120 });
    expect(screen.getByRole("button", { name: "Drag to move block" })).toBeInTheDocument();

    // Mousemove far away on plain paragraph hides handle
    fireEvent.mouseMove(plainEl, { clientX: 300, clientY: 400 });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Drag to move block" })).toBeNull(),
    );

    // Hover atom block (hr) directly via direct node path
    vi.spyOn(editor.view, "posAtDOM").mockReturnValue(hrPos);
    fireEvent.mouseMove(hrEl, { clientX: 80, clientY: 205 });
    const hrHandle = await screen.findByRole("button", {
      name: "Drag to move block",
    });
    fireEvent.mouseDown(hrHandle);

    // Mouseleave away from handle hides it, then re-hover hr
    fireEvent.mouseLeave(dom, { relatedTarget: document.body });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Drag to move block" })).toBeNull(),
    );
    fireEvent.mouseMove(hrEl, { clientX: 80, clientY: 205 });
    const dragHandle = await screen.findByRole("button", {
      name: "Drag to move block",
    });

    // Dragover before dragStart is ignored
    const wrapperContainer = container.firstElementChild as HTMLElement;
    fireEvent.dragOver(wrapperContainer, { clientX: 80, clientY: 120 });
    expect(screen.queryByTestId("block-drop-indicator")).toBeNull();

    // Start dragging hr
    const dataTransfer = {
      effectAllowed: "none",
      dropEffect: "none",
      setData: vi.fn(),
      setDragImage: vi.fn(),
    };
    fireEvent.dragStart(dragHandle, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(
      "application/x-wikihub-block",
      String(hrPos),
    );
    expect(dataTransfer.setDragImage).toHaveBeenCalled();

    // Mousemove during active drag returns early
    fireEvent.mouseMove(plainEl, { clientX: 300, clientY: 400 });

    // Dragover resolves drop target and renders drop indicator
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: plainPos + 1,
      inside: plainPos,
      affinity: 1,
    });
    vi.spyOn(editor.view, "nodeDOM").mockImplementation((p) =>
      p === tablePos ? tableDom : tableEl,
    );
    fireEvent.dragOver(wrapperContainer, { clientX: 80, clientY: 160 });
    expect(await screen.findByTestId("block-drop-indicator")).toBeInTheDocument();

    // DragEnd clears visuals & dispatches internal-node-drag-end
    fireEvent.dragEnd(dragHandle);
    await waitFor(() => {
      expect(screen.queryByTestId("block-drop-indicator")).toBeNull();
      expect(screen.queryByRole("button", { name: "Drag to move block" })).toBeNull();
    });

    // Window scroll/resize also clears indicator and handle
    vi.spyOn(editor.view, "posAtDOM").mockReturnValue(hrPos);
    fireEvent.mouseMove(hrEl, { clientX: 80, clientY: 205 });
    expect(
      await screen.findByRole("button", { name: "Drag to move block" }),
    ).toBeInTheDocument();
    fireEvent.scroll(window);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Drag to move block" })).toBeNull(),
    );
    fireEvent(window, new Event("resize"));

    // Hover hr, start drag, then replace doc so hrPos equals doc.content.size (nodeAt returns null)
    vi.spyOn(editor.view, "posAtDOM").mockReturnValue(hrPos);
    fireEvent.mouseMove(hrEl, { clientX: 80, clientY: 205 });
    const hrDragHandle2 = await screen.findByRole("button", {
      name: "Drag to move block",
    });
    fireEvent.dragStart(hrDragHandle2, { dataTransfer });
    act(() => {
      editor.commands.setContent(`<p>${"x".repeat(Math.max(1, hrPos - 2))}</p>`);
    });
    expect(editor.state.doc.nodeAt(hrPos)).toBeNull();
    fireEvent.dragOver(wrapperContainer, { clientX: 80, clientY: 120 });
    expect(screen.queryByTestId("block-drop-indicator")).toBeNull();
    fireEvent.dragEnd(hrDragHandle2);

    // DragStart when node at hovered pos became non-draggable prevents default
    vi.spyOn(editor.view, "posAtDOM").mockReturnValue(0);
    // Temporarily spoof hovered via a table then swap content before dragStart
    act(() => {
      editor.commands.setContent("<blockquote><p>Q</p></blockquote>");
    });
    const qEl = dom.querySelector("blockquote")!;
    qEl.getBoundingClientRect = () =>
      ({ top: 50, bottom: 90, left: 40, right: 300, width: 260, height: 40 }) as DOMRect;
    vi.spyOn(editor.view, "posAtDOM").mockReturnValue(1);
    fireEvent.mouseMove(qEl, { clientX: 60, clientY: 60 });
    const qHandle = await screen.findByRole("button", {
      name: "Drag to move block",
    });
    act(() => {
      editor.commands.setContent("<p>Not draggable</p>");
    });
    expect(fireEvent.dragStart(qHandle, { dataTransfer })).toBe(false);
  });
});
