import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Slice } from "@tiptap/pm/model";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AttachmentDetailsModal } from "@/components/pages/editor/attachment-details-modal";
import { activateFormatPainter } from "@/components/pages/editor/format-painter";
import { TABLE_COLUMN_HOVER_KEY } from "@/components/pages/editor/table-extensions";
import {
  RichTextContent,
  RichTextEditor,
} from "@/components/pages/rich-text-editor";

let throwInOfficePreview = false;
let throwInOfficeEditor = false;

vi.mock("@/components/pages/office-attachment-preview", () => ({
  OfficeAttachmentPreview: ({
    filename,
    expanded,
    onExpandedChange,
  }: {
    filename: string;
    expanded: boolean;
    onExpandedChange: (value: boolean) => void;
  }) => {
    if (throwInOfficePreview) {
      throw new Error("Office preview crashed");
    }
    return (
      <button type="button" onClick={() => onExpandedChange(!expanded)}>
        office preview {filename} {expanded ? "expanded" : "collapsed"}
      </button>
    );
  },
}));

vi.mock("@/components/pages/office-attachment-editor", () => ({
  OfficeAttachmentEditor: ({ filename }: { filename: string }) => {
    if (throwInOfficeEditor) {
      throw new Error("");
    }
    return <div>office editor {filename}</div>;
  },
}));

vi.mock("@/components/pages/pdf-attachment-preview", () => ({
  PdfAttachmentPreview: ({ filename }: { filename: string }) => (
    <div>pdf preview {filename}</div>
  ),
}));

vi.mock("@/components/pages/video-attachment-preview", () => ({
  VideoAttachmentPreview: ({ filename }: { filename: string }) => (
    <div>video preview {filename}</div>
  ),
}));

vi.mock("@/components/pages/writing-assistant", () => ({
  WritingAssistant: () => <div data-testid="writing-assistant" />,
}));

type TestEditor = {
  state: import("@tiptap/pm/state").EditorState;
  view: import("@tiptap/pm/view").EditorView;
  commands: {
    setTextSelection: (pos: number | { from: number; to: number }) => boolean;
  };
  getHTML: () => string;
};

function plugin(editor: TestEditor, name: string, ...args: unknown[]) {
  const view = editor.view as unknown as {
    someProp: (
      name: string,
      run: (handler: (...a: unknown[]) => unknown) => unknown,
    ) => unknown;
  };
  return view.someProp(name, (handler) => handler(editor.view, ...args));
}

const ID = "11111111-1111-1111-1111-111111111111";

afterEach(() => {
  throwInOfficePreview = false;
  throwInOfficeEditor = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AttachmentDetailsModal error boundary, polling, and syntax-highlighted text", () => {
  it("renders nothing when attachmentId is null and handles error boundary retry & back-to-preview", async () => {
    const { container } = render(
      <AttachmentDetailsModal attachmentId={null} onClose={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: ID,
            page_id: "p1",
            filename: "plan.docx",
            content_type: "application/msword",
            size_bytes: 1024,
            created_at: "2026-10-14T08:00:00Z",
            office_revision: 1,
          }),
          { headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => {});

    // 1. Preview throws with message -> Try again recovers
    throwInOfficePreview = true;
    render(
      <AttachmentDetailsModal
        attachmentId={ID}
        canEditOffice
        onClose={vi.fn()}
      />,
    );
    expect(
      await screen.findByText("Office preview crashed"),
    ).toBeInTheDocument();

    throwInOfficePreview = false;
    fireEvent.click(screen.getByRole("button", { name: "common.tryAgain" }));
    expect(
      await screen.findByRole("button", { name: /office preview plan.docx/ }),
    ).toBeInTheDocument();

    // 2. Editor throws with empty message -> fallback description + Back to preview recovers
    throwInOfficeEditor = true;
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(
      await screen.findByText(
        "Something went wrong while loading this attachment view.",
      ),
    ).toBeInTheDocument();

    throwInOfficeEditor = false;
    fireEvent.click(
      screen.getAllByRole("button", { name: "Back to preview" }).at(-1)!,
    );
    expect(
      await screen.findByRole("button", { name: /office preview plan.docx/ }),
    ).toBeInTheDocument();

    consoleErr.mockRestore();
  });

  it("polls office_revision after exiting editor: handles transient fetch rejection, revision bump, and maxAttempts timeout", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    let pollCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return new Response(
            JSON.stringify({
              id: ID,
              page_id: "p1",
              filename: "deck.docx",
              content_type: "application/msword",
              size_bytes: 1024,
              created_at: "2026-10-14T08:00:00Z",
              office_revision: 1,
            }),
            { headers: { "content-type": "application/json" } },
          );
        }
        if (pollCount === 2) {
          throw new Error("transient network failure");
        }
        return new Response(
          JSON.stringify({
            id: ID,
            page_id: "p1",
            filename: "deck.docx",
            content_type: "application/msword",
            size_bytes: 2048,
            created_at: "2026-10-14T08:00:00Z",
            office_revision: 2,
          }),
          { headers: { "content-type": "application/json" } },
        );
      }),
    );

    const view1 = render(
      <AttachmentDetailsModal
        attachmentId={ID}
        canEditOffice
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole("button", { name: /office preview deck.docx/ });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    await screen.findByText("office editor deck.docx");
    fireEvent.click(screen.getByRole("button", { name: "Back to preview" }));

    // Tick 1: network error caught (line 610) & revision incremented once
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1550);
    });
    // Tick 2: office_revision bumped to 2 -> updates metadata & stops polling (lines 600-606)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1550);
    });
    expect(
      document.querySelector('a[download="deck.docx"]')?.getAttribute("href"),
    ).toContain("?v=4");
    view1.unmount();

    // Second scenario: 12 attempts without revision bump stops polling at maxAttempts (lines 616-617)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: ID,
            page_id: "p1",
            filename: "deck.docx",
            content_type: "application/msword",
            size_bytes: 1024,
            created_at: "2026-10-14T08:00:00Z",
            office_revision: 1,
          }),
          { headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const view2 = render(
      <AttachmentDetailsModal
        attachmentId={ID}
        canEditOffice
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole("button", { name: /office preview deck.docx/ });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to preview" }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500 * 13);
    });
    const callsAfterMax = (fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      callsAfterMax,
    );
    view2.unmount();
  });

  it("syntax-highlights code files and slices tokens across search matches", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/content")) {
          return new Response(
            'const greeting = "hello world";\n// empty line next\n\nreturn greeting;',
          );
        }
        return new Response(
          JSON.stringify({
            id: ID,
            page_id: "p1",
            filename: "sample.ts",
            content_type: "application/typescript",
            size_bytes: 64,
            created_at: "2026-10-14T08:00:00Z",
          }),
          { headers: { "content-type": "application/json" } },
        );
      }),
    );

    render(<AttachmentDetailsModal attachmentId={ID} onClose={vi.fn()} />);
    const search = await screen.findByPlaceholderText("Search content...");
    await user.type(search, "greeting");
    expect(screen.getByText("1/2")).toBeInTheDocument();
  });

  it("marks search matches in a file of a kind it cannot colour", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.endsWith("/content")
          ? new Response("alpha beta alpha")
          : new Response(
              JSON.stringify({
                id: ID,
                page_id: "p1",
                filename: "server.log",
                content_type: "text/plain",
                size_bytes: 16,
                created_at: "2026-10-14T08:00:00Z",
              }),
              { headers: { "content-type": "application/json" } },
            ),
      ),
    );

    render(<AttachmentDetailsModal attachmentId={ID} onClose={vi.fn()} />);
    await user.type(await screen.findByPlaceholderText("Search content..."), "alpha");

    const marks = Array.from(document.querySelectorAll("mark"));
    expect(marks.map((mark) => mark.textContent)).toEqual(["alpha", "alpha"]);
    expect(document.querySelector('[class*="hljs-"]')).toBeNull();
  });
});

describe("RichTextEditor and RichTextContent full coverage", () => {
  it("handles internal block node drops (valid target and null target), inline image moves, onTransaction skips, and WritingAssistant", async () => {
    const onChange = vi.fn();
    const view = render(
      <RichTextEditor
        content={`<blockquote><p>Move block</p></blockquote><p>Target line</p><img src="/img.png" alt="Pic">`}
        onChange={onChange}
        pageLinkContext={{ spaceKey: "ENG", currentPageId: "p1" }}
      />,
    );

    expect(await screen.findByTestId("writing-assistant")).toBeInTheDocument();

    const dom = view.container.querySelector(
      '.ProseMirror[contenteditable="true"]',
    ) as HTMLElement & { editor: TestEditor & import("@tiptap/core").Editor };
    const editor = dom.editor;

    // 1. Block drag drop onto Target line (covers lines 241-253!)
    let quotePos = -1;
    let targetParaPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (quotePos < 0 && node.type.name === "blockquote") quotePos = pos;
      if (node.type.name === "paragraph" && node.textContent === "Target line") {
        targetParaPos = pos;
      }
    });

    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: targetParaPos + 2,
      inside: targetParaPos,
      affinity: 1,
    });
    vi.spyOn(editor.view, "nodeDOM").mockReturnValue({
      getBoundingClientRect: () => ({
        top: 50,
        bottom: 90,
        left: 20,
        right: 300,
        width: 280,
        height: 40,
      }),
    } as unknown as Element);

    act(() => {
      dom.dispatchEvent(
        new CustomEvent("wikihub:internal-node-drag-start", {
          bubbles: true,
          detail: { pos: quotePos, isBlock: true },
        }),
      );
    });
    expect(
      plugin(editor, "handleDrop", { clientX: 60, clientY: 85 }, null, true),
    ).toBe(true);
    expect(editor.getHTML()).toMatch(
      /<p>Target line<\/p><blockquote><p>Move block<\/p><\/blockquote>/,
    );

    // 2. Block drag drop back onto itself (resolveBlockDropTarget returns null -> no-op)
    let newQuotePos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (newQuotePos < 0 && node.type.name === "blockquote") newQuotePos = pos;
    });
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: newQuotePos + 2,
      inside: newQuotePos,
      affinity: 1,
    });
    act(() => {
      dom.dispatchEvent(
        new CustomEvent("wikihub:internal-node-drag-start", {
          bubbles: true,
          detail: { pos: newQuotePos, isBlock: true },
        }),
      );
    });
    expect(
      plugin(editor, "handleDrop", { clientX: 60, clientY: 85 }, null, true),
    ).toBe(true);

    // 3. Inline image drag drop to start of document (lines 265-278)
    let newImgPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "image") newImgPos = pos;
    });
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({
      pos: 1,
      inside: 0,
      affinity: 1,
    });
    act(() => {
      dom.dispatchEvent(
        new CustomEvent("wikihub:internal-node-drag-start", {
          bubbles: true,
          detail: { pos: newImgPos },
        }),
      );
    });
    expect(
      plugin(editor, "handleDrop", { clientX: 10, clientY: 10 }, null, true),
    ).toBe(true);

    // 4. onTransaction ignores TABLE_COLUMN_HOVER_KEY and non-docChanged FORMAT_PAINTER_KEY
    const callsBefore = onChange.mock.calls.length;
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setMeta(TABLE_COLUMN_HOVER_KEY, {
          key: "test",
          decorations: undefined,
        }),
      );
      activateFormatPainter(editor, "once");
    });
    expect(onChange).toHaveBeenCalledTimes(callsBefore);

    // Toggle wrap text from toolbar
    fireEvent.click(screen.getByRole("button", { name: "Unwrap text" }));
    expect(screen.getByRole("button", { name: "Wrap text" })).toBeInTheDocument();
  });

  it("handles attachment clicks, paste, drag/drop files, and RichTextContent image context menu + sync + onReady", async () => {
    const href = `/api/v1/attachments/${ID}/content`;
    const onReady = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 404 })),
    );

    const { container, rerender, unmount } = render(
      <RichTextContent
        content={`<p><img src="/one.png" alt="One"><img src="/two.png"></p><p><a href="${href}" data-attachment="a.zip">a.zip</a></p>`}
        onReady={onReady}
      />,
    );

    await waitFor(() => expect(onReady).toHaveBeenCalled());
    const imgs = container.querySelectorAll(
      'img[src="/one.png"], img[src="/two.png"]',
    );
    expect(imgs).toHaveLength(2);

    // 1. Default-prevented contextmenu is ignored (line 628)
    const preventedCtx = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    preventedCtx.preventDefault();
    imgs[0]!.dispatchEvent(preventedCtx);
    expect(screen.queryByRole("menu", { name: "Image options" })).toBeNull();

    // 2. Contextmenu on non-img element is ignored
    fireEvent.contextMenu(container.querySelector("p")!);
    expect(screen.queryByRole("menu", { name: "Image options" })).toBeNull();

    // 3. Contextmenu on image with empty alt opens menu -> click Zoom image -> opens lightbox (lines 630-642, 695!)
    fireEvent.contextMenu(imgs[1]!, { clientX: 80, clientY: 90 });
    const menu = await screen.findByRole("menu", { name: "Image options" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Zoom image" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // 4. Contextmenu on image with alt -> Escape dismisses menu (onClose -> line 694)
    fireEvent.contextMenu(imgs[0]!, { clientX: 40, clientY: 50 });
    await screen.findByRole("menu", { name: "Image options" });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Image options" })).toBeNull(),
    );

    // 5. Updating content prop syncs RichTextContent, then unmount first view so only one wikihub:open-attachment-modal listener is mounted
    rerender(
      <RichTextContent content="<p>Updated page body</p>" onReady={onReady} />,
    );
    expect(await screen.findByText("Updated page body")).toBeInTheDocument();
    unmount();

    const contentAttView = render(
      <RichTextContent
        content={`<p><a href="${href}">view.zip</a><img src="/zoom.png" alt="ZoomMe"></p>`}
      />,
    );
    const viewLink = await contentAttView.findByRole("link", {
      name: "view.zip",
    });
    fireEvent.mouseDown(viewLink);
    fireEvent.click(viewLink);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Mousedown on attachment link then click on sibling element opens via pendingId (lines 606-611)
    fireEvent.mouseDown(viewLink);
    fireEvent.click(contentAttView.container.querySelector("p")!);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Left-click image opens ImageLightbox (lines 620-624)
    const zoomImg = contentAttView.container.querySelector('img[src="/zoom.png"]')!;
    fireEvent.click(zoomImg);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Custom event opens modal in RichTextContent (lines 645-649)
    act(() => {
      window.dispatchEvent(
        new CustomEvent("wikihub:open-attachment-modal", {
          detail: { attachmentId: ID },
        }),
      );
    });
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    contentAttView.unmount();

    // 6. Editor attachment click (125-162), paste (206-219), file drop (305-416, 490-492), LinkFloatingToolbar onEditLink (484-486)
    const onOpenLinkDialog = vi.fn();
    window.addEventListener("wikihub:open-link-dialog", onOpenLinkDialog);
    const edView = render(
      <RichTextEditor
        content={`<p><a href="${href}">a.zip</a> <a href="https://ext.test">Ext</a></p>`}
        onChange={vi.fn()}
      />,
    );
    const tile = await waitFor(() => {
      const a = edView.getByText("a.zip").closest("a");
      expect(a).not.toBeNull();
      return a as HTMLAnchorElement;
    });
    fireEvent.mouseDown(tile);
    fireEvent.click(tile);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // PendingId fallback when non-draggable mousedown lands on attachment link and click lands outside (lines 146, 158-162)
    tile.draggable = false;
    fireEvent.mouseDown(tile);
    fireEvent.click(edView.container.querySelector("p")!);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // wikihub:open-attachment-modal in RichTextEditor (lines 412-415)
    act(() => {
      window.dispatchEvent(
        new CustomEvent("wikihub:open-attachment-modal", {
          detail: { attachmentId: ID },
        }),
      );
    });
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // LinkFloatingToolbar onEditLink callback in RichTextEditor (lines 484-486)
    const extLink = await edView.findByRole("link", { name: "Ext" });
    fireEvent.mouseOver(extLink);
    fireEvent.click(await screen.findByTitle("Edit link"));
    expect(onOpenLinkDialog).toHaveBeenCalled();
    window.removeEventListener("wikihub:open-link-dialog", onOpenLinkDialog);
    if (screen.queryByRole("dialog")) {
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }

    // handlePaste image-only (206-219) and image+text (returns false on 214)
    const edDom = edView.container.querySelector(
      '.ProseMirror[contenteditable="true"]',
    ) as HTMLElement & { editor: TestEditor & import("@tiptap/core").Editor };
    const imgFile = new File(["png"], "clip.png", { type: "image/png" });
    const editorFilesEvents: File[][] = [];
    edDom.addEventListener("wikihub:editor-files", (e) => {
      editorFilesEvents.push((e as CustomEvent<File[]>).detail);
    });
    expect(
      plugin(
        edDom.editor,
        "handlePaste",
        {
          clipboardData: {
            files: [imgFile],
            getData: (t: string) =>
              t === "text/plain"
                ? "text alongside"
                : t === "text/html"
                  ? "<p>text</p>"
                  : "",
          },
          preventDefault: vi.fn(),
        },
        Slice.empty,
      ),
    ).toBeFalsy();
    expect(
      plugin(
        edDom.editor,
        "handlePaste",
        {
          clipboardData: {
            files: [imgFile],
            getData: () => "",
          },
          preventDefault: vi.fn(),
        },
        Slice.empty,
      ),
    ).toBe(true);
    expect(editorFilesEvents).toHaveLength(1);

    const wrapper = edView.container.firstElementChild as HTMLElement;
    const dropFile = new File(["x"], "f.txt", { type: "text/plain" });
    const transfer = {
      types: ["Files"],
      files: [dropFile],
      dropEffect: "none",
      effectAllowed: "all",
    };
    fireEvent.dragEnter(wrapper, { dataTransfer: transfer });
    fireEvent.dragOver(wrapper, { dataTransfer: transfer });
    expect(
      await screen.findByText("Drop images or files to upload"),
    ).toBeInTheDocument();
    const innerLeaveEvt = createEvent.dragLeave(wrapper, { dataTransfer: transfer });
    Object.defineProperty(innerLeaveEvt, "relatedTarget", { value: edDom });
    fireEvent(wrapper, innerLeaveEvt);
    expect(screen.getByText("Drop images or files to upload")).toBeInTheDocument();
    const leaveEvt = createEvent.dragLeave(wrapper, { dataTransfer: transfer });
    Object.defineProperty(leaveEvt, "relatedTarget", { value: document.body });
    fireEvent(wrapper, leaveEvt);
    await waitFor(() =>
      expect(screen.queryByText("Drop images or files to upload")).toBeNull(),
    );

    // Drop files onto wrapper -> handleDroppedFiles (lines 305-313, 358-368)
    vi.spyOn(edDom.editor.view, "posAtCoords").mockReturnValueOnce({
      pos: 1,
      inside: 0,
      affinity: 1,
    });
    fireEvent.drop(wrapper, { dataTransfer: transfer, clientX: 20, clientY: 20 });
    expect(editorFilesEvents.length).toBeGreaterThanOrEqual(2);

    // Internal node drag over & drop cleanup & drag end (327-331, 348-357, 382-386, 392-396)
    act(() => {
      edDom.dispatchEvent(
        new CustomEvent("wikihub:internal-node-drag-start", {
          bubbles: true,
          detail: { pos: 1, isBlock: true },
        }),
      );
    });
    fireEvent.dragOver(wrapper, { dataTransfer: transfer });
    fireEvent.drop(wrapper, { dataTransfer: transfer });
    act(() => {
      edDom.dispatchEvent(
        new CustomEvent("wikihub:internal-node-drag-end", { bubbles: true }),
      );
    });
    void menu;
  });
});
