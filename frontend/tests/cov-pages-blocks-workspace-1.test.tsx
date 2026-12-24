import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WhiteboardNode } from "@/components/pages/whiteboard-block";
import { LocaleProvider } from "@/lib/i18n/context";

let activeEditor: Editor | null = null;

function TestEditor({
  content = "<p>Intro</p>",
  editable = true,
  locale = "en",
}: {
  content?: string;
  editable?: boolean;
  locale?: "en" | "vi";
}) {
  const editor = useEditor({
    extensions: [StarterKit, WhiteboardNode],
    content,
    editable,
    immediatelyRender: true,
  });
  useEffect(() => {
    activeEditor = editor;
  }, [editor]);
  return (
    <LocaleProvider initialLocale={locale}>
      <EditorContent editor={editor} />
    </LocaleProvider>
  );
}

function getCanvasSvg(container: HTMLElement): SVGSVGElement {
  const svg = container.querySelector('svg[viewBox="0 0 800 420"]');
  expect(svg).not.toBeNull();
  return svg as SVGSVGElement;
}

function mockSvgGeometry(svg: SVGSVGElement) {
  vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    right: 800,
    bottom: 420,
    width: 800,
    height: 420,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

function drawOnSvg(
  svg: SVGSVGElement,
  from: { x: number; y: number },
  to: { x: number; y: number },
  mid?: { x: number; y: number },
) {
  act(() => {
    fireEvent.pointerDown(svg, { clientX: from.x, clientY: from.y, pointerId: 1 });
  });
  if (mid) {
    act(() => {
      fireEvent.pointerMove(svg, { clientX: mid.x, clientY: mid.y, pointerId: 1 });
    });
  }
  act(() => {
    fireEvent.pointerMove(svg, { clientX: to.x, clientY: to.y, pointerId: 1 });
  });
  act(() => {
    fireEvent.pointerUp(svg, { clientX: to.x, clientY: to.y, pointerId: 1 });
  });
}

describe("WhiteboardNode & WhiteboardNodeView", () => {
  let nowTick = 1000;

  beforeEach(() => {
    nowTick = 1000;
    vi.stubGlobal("PointerEvent", MouseEvent);
    vi.spyOn(Date, "now").mockImplementation(() => ++nowTick);
    if (!SVGElement.prototype.setPointerCapture) {
      SVGElement.prototype.setPointerCapture = vi.fn();
    } else {
      vi.spyOn(SVGElement.prototype, "setPointerCapture").mockImplementation(
        () => {},
      );
    }
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:whiteboard-svg"),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    act(() => {
      activeEditor?.destroy();
    });
    activeEditor = null;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("draws every shape, freehand path, sticky note, and text, and supports select/drag/recolor/undo/redo/export/delete", () => {
    let container!: HTMLElement;
    act(() => {
      ({ container } = render(
        <TestEditor content='<div data-type="whiteboard"></div>' />,
      ));
    });
    const editor = activeEditor!;
    expect(editor).not.toBeNull();

    // Select the whiteboard node in ProseMirror so `selected && editable` styling is covered
    act(() => {
      editor.commands.setNodeSelection(0);
    });

    // Empty placeholder shown initially
    expect(
      screen.getByText(/Click and drag to draw shapes/i),
    ).toBeInTheDocument();

    const svg = getCanvasSvg(container);
    mockSvgGeometry(svg);

    // No-op pointerMove and pointerUp when not actively drawing
    act(() => {
      fireEvent.pointerMove(svg, { clientX: 10, clientY: 10 });
      fireEvent.pointerUp(svg, { clientX: 10, clientY: 10 });
    });

    // 1. Draw rect (default tool)
    drawOnSvg(svg, { x: 20, y: 20 }, { x: 120, y: 90 });
    expect(svg.querySelectorAll("g")).toHaveLength(1);

    // 2. Draw ellipse
    act(() => {
      fireEvent.click(screen.getByTitle("Ellipse"));
    });
    drawOnSvg(svg, { x: 150, y: 30 }, { x: 240, y: 110 });
    expect(svg.querySelectorAll("ellipse")).toHaveLength(1);

    // 3. Draw diamond
    act(() => {
      fireEvent.click(screen.getByTitle("Diamond"));
    });
    drawOnSvg(svg, { x: 260, y: 30 }, { x: 340, y: 110 });
    expect(svg.querySelectorAll("polygon")).toHaveLength(1);

    // 4. Draw arrow
    act(() => {
      fireEvent.click(screen.getByTitle("Arrow"));
    });
    drawOnSvg(svg, { x: 360, y: 40 }, { x: 440, y: 100 });
    expect(svg.querySelectorAll("line")).toHaveLength(1);

    // 5. Draw sticky note
    act(() => {
      fireEvent.click(screen.getByTitle("Sticky"));
    });
    drawOnSvg(svg, { x: 460, y: 30 }, { x: 560, y: 120 });
    expect(screen.getByText("Note")).toBeInTheDocument();

    // 6. Draw pen freehand with 3+ points
    act(() => {
      fireEvent.click(screen.getByTitle("Freehand"));
    });
    drawOnSvg(svg, { x: 50, y: 200 }, { x: 160, y: 260 }, { x: 100, y: 230 });
    expect(svg.querySelector("g path")).not.toBeNull();

    // 7. Text tool: open, cancel, escape, empty submit, then create text via Enter
    act(() => {
      fireEvent.click(screen.getByTitle("Text"));
    });
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 200, clientY: 220, pointerId: 1 });
    });
    expect(screen.getByPlaceholderText("Enter label...")).toBeInTheDocument();

    // Cancel button closes without adding
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    });
    expect(screen.queryByPlaceholderText("Enter label...")).toBeNull();

    // Escape closes without adding
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 200, clientY: 220, pointerId: 1 });
    });
    act(() => {
      fireEvent.keyDown(screen.getByPlaceholderText("Enter label..."), {
        key: "Escape",
      });
    });
    expect(screen.queryByPlaceholderText("Enter label...")).toBeNull();

    // Empty text submit closes without adding element
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 200, clientY: 220, pointerId: 1 });
    });
    act(() => {
      fireEvent.change(screen.getByPlaceholderText("Enter label..."), {
        target: { value: "   " },
      });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
    });
    expect(screen.queryByPlaceholderText("Enter label...")).toBeNull();

    // Valid text with special XML chars & Enter key
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 200, clientY: 220, pointerId: 1 });
    });
    const textInput = screen.getByPlaceholderText("Enter label...");
    act(() => {
      fireEvent.change(textInput, { target: { value: 'A & B <C> "D"' } });
      fireEvent.keyDown(textInput, { key: "Enter" });
    });
    expect(screen.getByText('A & B <C> "D"')).toBeInTheDocument();

    // 8. Double-click existing rect group to add label, then double-click again to clear it
    act(() => {
      fireEvent.doubleClick(svg.querySelectorAll("g")[0]!);
    });
    act(() => {
      fireEvent.change(screen.getByPlaceholderText("Enter label..."), {
        target: { value: "Box 1" },
      });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
    });
    expect(screen.getByText("Box 1")).toBeInTheDocument();

    act(() => {
      fireEvent.doubleClick(svg.querySelectorAll("g")[0]!);
    });
    act(() => {
      fireEvent.change(screen.getByPlaceholderText("Enter label..."), {
        target: { value: "  " },
      });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
    });
    expect(screen.queryByText("Box 1")).toBeNull();

    // 9. Select tool: drag rect, drag pen (no-op position change), click empty svg to deselect
    act(() => {
      fireEvent.click(screen.getByTitle("Select"));
    });
    // Drag rect
    act(() => {
      fireEvent.pointerDown(svg.querySelectorAll("g")[0]!, {
        clientX: 50,
        clientY: 50,
      });
    });
    act(() => {
      fireEvent.pointerMove(svg, { clientX: 70, clientY: 70 });
    });
    act(() => {
      fireEvent.pointerUp(svg, { clientX: 70, clientY: 70 });
    });

    // Drag pen element (group index 5)
    act(() => {
      fireEvent.pointerDown(svg.querySelectorAll("g")[5]!, {
        clientX: 100,
        clientY: 230,
      });
    });
    act(() => {
      fireEvent.pointerMove(svg, { clientX: 120, clientY: 250 });
    });
    act(() => {
      fireEvent.pointerUp(svg, { clientX: 120, clientY: 250 });
    });

    // Select rect again, change tone color while selected, then delete selected shape
    act(() => {
      fireEvent.pointerDown(svg.querySelectorAll("g")[0]!, {
        clientX: 70,
        clientY: 70,
      });
    });
    act(() => {
      fireEvent.pointerUp(svg, { clientX: 70, clientY: 70 });
    });
    act(() => {
      fireEvent.click(screen.getByTitle("success"));
    });
    act(() => {
      fireEvent.click(screen.getByTitle("Delete selected shape"));
    });

    // Select a shape then deselect by clicking empty SVG with Select tool
    act(() => {
      fireEvent.pointerDown(svg.querySelectorAll("g")[0]!, {
        clientX: 180,
        clientY: 60,
      });
    });
    act(() => {
      fireEvent.pointerUp(svg, { clientX: 180, clientY: 60 });
    });
    expect(screen.getByTitle("Delete selected shape")).toBeInTheDocument();
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 10, clientY: 10 });
    });
    expect(screen.queryByTitle("Delete selected shape")).toBeNull();

    // Recolor palette without selection
    act(() => {
      fireEvent.click(screen.getByTitle("danger"));
    });

    // 10. Undo & Redo
    act(() => {
      fireEvent.click(screen.getByTitle("Undo"));
    });
    act(() => {
      fireEvent.click(screen.getByTitle("Redo"));
    });

    // 11. Download SVG (default filename before caption, then with caption)
    act(() => {
      fireEvent.click(screen.getByTitle("Download SVG"));
    });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.change(
        screen.getByPlaceholderText("Whiteboard caption (optional)..."),
        { target: { value: "Architecture" } },
      );
    });
    act(() => {
      fireEvent.click(screen.getByTitle("Download SVG"));
    });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);

    // 12. Fullscreen toggle
    act(() => {
      fireEvent.click(screen.getByTitle("Fullscreen"));
    });
    expect(screen.getByTitle("Exit fullscreen")).toBeInTheDocument();
    act(() => {
      fireEvent.click(screen.getByTitle("Exit fullscreen"));
    });
    expect(screen.getByTitle("Fullscreen")).toBeInTheDocument();

    // Verify rendered HTML includes whiteboard attributes
    const html = editor.getHTML();
    expect(html).toContain('data-type="whiteboard"');
    expect(html).toContain('data-caption="Architecture"');
    expect(html).toContain("data-svg=");

    // 13. Delete whiteboard node
    act(() => {
      fireEvent.click(screen.getByTitle("Delete whiteboard"));
    });
    expect(container.querySelector('div[data-type="whiteboard"]')).toBeNull();
  });

  it("saves a shape of an unknown colour in the primary one", () => {
    const scene = JSON.stringify({
      elements: [{ id: "u1", type: "rect", x: 10, y: 10, w: 40, h: 30, tone: "mauve" }],
    }).replace(/"/g, "&quot;");
    let container!: HTMLElement;
    act(() => {
      ({ container } = render(
        <TestEditor content={`<div data-type="whiteboard" data-scene="${scene}"></div>`} />,
      ));
    });
    const svg = getCanvasSvg(container);
    mockSvgGeometry(svg);
    act(() => {
      fireEvent.click(screen.getByTitle("danger"));
      fireEvent.click(screen.getByTitle("Arrow"));
    });
    drawOnSvg(svg, { x: 200, y: 200 }, { x: 300, y: 300 });

    const picture = atob(
      String(activeEditor!.getJSON().content![0]!.attrs!.svg).split(",")[1]!,
    );
    expect(picture).toMatch(/<rect [^>]*stroke="#216fc0"/);
    expect(picture).toMatch(/<line [^>]*stroke="#b91c1c"/);
  });

  it("moves a shape by as much as it is dragged", () => {
    const scene = JSON.stringify({
      elements: [{ id: "u1", type: "rect", x: 10, y: 10, w: 40, h: 30, tone: "primary" }],
    }).replace(/"/g, "&quot;");
    let container!: HTMLElement;
    act(() => {
      ({ container } = render(
        <TestEditor content={`<div data-type="whiteboard" data-scene="${scene}"></div>`} />,
      ));
    });
    const svg = getCanvasSvg(container);
    mockSvgGeometry(svg);
    act(() => {
      fireEvent.click(screen.getByTitle("Select"));
    });
    act(() => {
      fireEvent.pointerDown(svg.querySelector("g rect")!, { clientX: 20, clientY: 20 });
    });
    act(() => {
      fireEvent.pointerMove(svg, { clientX: 25, clientY: 60 });
    });
    act(() => {
      fireEvent.pointerMove(svg, { clientX: 50, clientY: 100 });
    });
    act(() => {
      fireEvent.pointerUp(svg);
    });

    const shape = svg.querySelector("g rect")!;
    expect([shape.getAttribute("x"), shape.getAttribute("y")]).toEqual(["40", "90"]);
  });

  it("saves the last move of a drag released before it was drawn", () => {
    const scene = JSON.stringify({
      elements: [{ id: "u1", type: "rect", x: 10, y: 10, w: 40, h: 30, tone: "primary" }],
    }).replace(/"/g, "&quot;");
    let container!: HTMLElement;
    act(() => {
      ({ container } = render(
        <TestEditor content={`<div data-type="whiteboard" data-scene="${scene}"></div>`} />,
      ));
    });
    const svg = getCanvasSvg(container);
    mockSvgGeometry(svg);
    act(() => {
      fireEvent.click(screen.getByTitle("Select"));
    });
    act(() => {
      fireEvent.pointerDown(svg.querySelector("g rect")!, { clientX: 20, clientY: 20 });
    });
    act(() => {
      // One batch: the release arrives before React has rendered the move.
      fireEvent.pointerMove(svg, { clientX: 50, clientY: 100 });
      fireEvent.pointerUp(svg);
    });

    const saved = JSON.parse(
      String(activeEditor!.getJSON().content![0]!.attrs!.scene),
    ) as { elements: { x: number; y: number }[] };
    expect(saved.elements[0]).toMatchObject({ x: 40, y: 90 });
  });

  it("names an untitled board to readers, and labels its text box in Vietnamese", () => {
    let view!: ReturnType<typeof render>;
    act(() => {
      view = render(
        <TestEditor editable={false} content='<div data-type="whiteboard"></div>' />,
      );
    });
    expect(screen.getByText("Whiteboard")).toBeInTheDocument();
    act(() => {
      view.unmount();
      activeEditor?.destroy();
    });

    act(() => {
      view = render(
        <TestEditor locale="vi" content='<div data-type="whiteboard"></div>' />,
      );
    });
    const svg = getCanvasSvg(view.container);
    mockSvgGeometry(svg);
    act(() => {
      fireEvent.click(screen.getByTitle("Văn bản"));
    });
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 20, clientY: 20, pointerId: 1 });
    });
    act(() => {
      fireEvent.change(screen.getByPlaceholderText("Nhập nội dung chữ..."), {
        target: { value: "Bỏ đi" },
      });
    });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    });
    expect(screen.queryByText("Bỏ đi")).toBeNull();
    act(() => {
      fireEvent.pointerDown(svg, { clientX: 20, clientY: 20, pointerId: 1 });
    });
    act(() => {
      fireEvent.change(screen.getByPlaceholderText("Nhập nội dung chữ..."), {
        target: { value: "Máy chủ" },
      });
    });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    });
    expect(screen.getByText("Máy chủ")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Nhập nội dung chữ...")).toBeNull();
  });

  it("handles parseScene edge cases, unknown tone, encodeSvgDataUri failure, Vietnamese labels, and read-only mode", () => {
    // Broken JSON falls back to DEFAULT_SCENE
    let broken!: ReturnType<typeof render>;
    act(() => {
      broken = render(
        <TestEditor content='<div data-type="whiteboard" data-scene="{bad-json"></div>' />,
      );
    });
    expect(getCanvasSvg(broken.container).querySelectorAll("g")).toHaveLength(0);
    act(() => {
      broken.unmount();
      activeEditor?.destroy();
    });
    activeEditor = null;

    // Partial JSON (missing width, height, elements) + unknown tone + 1-point pen + negative drag
    const scenePayload = JSON.stringify({
      elements: [
        {
          id: "u1",
          type: "rect",
          x: 100,
          y: 100,
          w: -40,
          h: -30,
          tone: "unknown-tone",
          text: "Reverse",
        },
        {
          id: "u2",
          type: "pen",
          x: 10,
          y: 10,
          w: 0,
          h: 0,
          tone: "foreground",
          points: [{ x: 10, y: 10 }],
        },
        {
          id: "u3",
          type: "text",
          x: 20,
          y: 40,
          w: 100,
          h: 24,
          tone: "warning",
          text: "Label",
        },
      ],
    });
    const encoded = scenePayload.replace(/"/g, "&quot;");

    // Read-only Vietnamese mode without caption
    let roNoCaption!: ReturnType<typeof render>;
    act(() => {
      roNoCaption = render(
        <TestEditor
          editable={false}
          locale="vi"
          content={`<div data-type="whiteboard" data-scene="${encoded}" data-svg="data:image/svg+xml;base64,AA=="></div>`}
        />,
      );
    });
    expect(screen.getByText("Bảng vẽ")).toBeInTheDocument();
    const roSvg = getCanvasSvg(roNoCaption.container);
    const roGroup = roSvg.querySelector("g")!;
    // Pointer interactions & doubleClick are ignored when not editable
    act(() => {
      fireEvent.pointerDown(roSvg, { clientX: 20, clientY: 20 });
      fireEvent.pointerMove(roSvg, { clientX: 50, clientY: 50 });
      fireEvent.pointerUp(roSvg);
      fireEvent.pointerDown(roGroup, { clientX: 80, clientY: 80 });
      fireEvent.doubleClick(roGroup);
    });
    expect(screen.queryByPlaceholderText(/Nhập nội dung chữ/)).toBeNull();
    // Fullscreen works in Vietnamese read-only mode
    act(() => {
      fireEvent.click(screen.getByTitle("Toàn màn hình"));
    });
    expect(screen.getByTitle("Thu nhỏ")).toBeInTheDocument();
    act(() => {
      roNoCaption.unmount();
      activeEditor?.destroy();
    });
    activeEditor = null;

    // Read-only English mode with caption & empty renderHTML fallback
    let roEn!: ReturnType<typeof render>;
    act(() => {
      roEn = render(
        <TestEditor
          editable={false}
          locale="en"
          content='<div data-type="whiteboard" data-caption="System Map"></div>'
        />,
      );
    });
    expect(screen.getByText("System Map")).toBeInTheDocument();
    expect(activeEditor!.getHTML()).toContain('data-caption="System Map"');
    act(() => {
      roEn.unmount();
      activeEditor?.destroy();
    });
    activeEditor = null;

    // Editable Vietnamese mode + encodeSvgDataUri btoa error fallback + sticky note Vietnamese default
    const btoaSpy = vi.spyOn(globalThis, "btoa").mockImplementation(() => {
      throw new Error("btoa failed");
    });
    let viEdit!: ReturnType<typeof render>;
    act(() => {
      viEdit = render(
        <TestEditor
          editable={true}
          locale="vi"
          content='<div data-type="whiteboard" data-scene="{}"></div>'
        />,
      );
    });
    const viSvg = getCanvasSvg(viEdit.container);
    mockSvgGeometry(viSvg);
    act(() => {
      fireEvent.click(screen.getByTitle("Ghi chú"));
    });
    drawOnSvg(viSvg, { x: 30, y: 30 }, { x: 160, y: 120 });
    expect(screen.getByText("Ghi chú")).toBeInTheDocument();
    expect(btoaSpy).toHaveBeenCalled();

    // Test renderHTML when scene is explicitly empty string
    act(() => {
      activeEditor!
        .chain()
        .setNodeSelection(0)
        .updateAttributes("whiteboard", { scene: "", svg: "", caption: "" })
        .run();
    });
    expect(activeEditor!.getHTML()).toContain('data-type="whiteboard"');
    expect(activeEditor!.getHTML()).not.toContain("data-svg=");
    expect(activeEditor!.getHTML()).not.toContain("data-caption=");
  });
});
