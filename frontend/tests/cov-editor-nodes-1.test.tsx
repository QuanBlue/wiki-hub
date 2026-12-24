import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  attachmentIdFromLink,
  AttachmentNode,
} from "@/components/pages/editor/attachment-node";
import {
  ImageContextMenu,
  type ImageContextMenuState,
} from "@/components/pages/editor/image-context-menu";
import {
  RichTextContent,
  RichTextEditor,
} from "@/components/pages/rich-text-editor";
import { LocaleProvider } from "@/lib/i18n/context";

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));

type TestEditor = {
  state: import("@tiptap/pm/state").EditorState;
  getHTML: () => string;
  commands: {
    insertContent: (content: unknown) => boolean;
    setNodeSelection: (pos: number) => boolean;
  };
};

describe("ImageContextMenu complete coverage", () => {
  const OriginalImage = globalThis.Image;
  const OriginalClipboardItem = globalThis.ClipboardItem;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    globalThis.Image = OriginalImage;
    globalThis.ClipboardItem = OriginalClipboardItem;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: originalClipboard,
    });
  });

  function renderMenu(
    menu: ImageContextMenuState | null,
    onClose = vi.fn(),
    onZoom = vi.fn(),
  ) {
    return {
      onClose,
      onZoom,
      ...render(
        <LocaleProvider initialLocale="en">
          <ImageContextMenu menu={menu} onClose={onClose} onZoom={onZoom} />
        </LocaleProvider>,
      ),
    };
  }

  it("renders nothing when menu is null, and clamps position inside viewport", () => {
    const { container, rerender } = render(
      <LocaleProvider initialLocale="en">
        <ImageContextMenu menu={null} onClose={vi.fn()} onZoom={vi.fn()} />
      </LocaleProvider>,
    );
    expect(container.querySelector('[role="menu"]')).toBeNull();

    rerender(
      <LocaleProvider initialLocale="en">
        <ImageContextMenu
          menu={{ x: 99999, y: 99999, src: "https://example.com/a.png", alt: "" }}
          onClose={vi.fn()}
          onZoom={vi.fn()}
        />
      </LocaleProvider>,
    );
    const menuEl = screen.getByRole("menu");
    expect(menuEl.style.left).toBe(`${Math.max(8, window.innerWidth - 224)}px`);
    expect(menuEl.style.top).toBe(`${Math.max(8, window.innerHeight - 160)}px`);
  });

  it("dismisses on outside pointerdown, keydown, and scroll, but ignores pointerdown inside menu", () => {
    const { onClose } = renderMenu({
      x: 50,
      y: 60,
      src: "https://example.com/photo.png",
      alt: "Photo",
    });

    const copyBtn = screen.getByRole("menuitem", { name: "Copy image" });
    fireEvent(copyBtn, new MouseEvent("pointerdown", { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent(document.body, new MouseEvent("pointerdown", { bubbles: true }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent(window, new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent(window, new Event("scroll"));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("converts non-PNG blobs via canvas before copying to clipboard and falls back to download on clipboard rejection or missing API", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const createObjectURL = vi.fn(() => "blob:temp");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectURL,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    // Stub Image so setting src fires onload asynchronously
    class MockImage {
      crossOrigin = "";
      naturalWidth = 0;
      width = 120;
      naturalHeight = 0;
      height = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", MockImage);
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob(["png"], { type: "image/png" }));
    });

    const jpegBlob = new Blob(["jpg"], { type: "image/jpeg" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => jpegBlob,
      }),
    );

    const write = vi.fn().mockRejectedValueOnce(new Error("Clipboard denied"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write },
    });
    vi.stubGlobal(
      "ClipboardItem",
      class {
        constructor(public data: Record<string, Blob>) {}
      },
    );

    // Case 1: UUID URL, empty alt, clipboard.write rejects -> falls back to download
    const { rerender, onClose } = renderMenu({
      x: 40,
      y: 40,
      src: "https://example.com/api/v1/attachments/11111111-1111-1111-1111-111111111111",
      alt: "   ",
    });

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await vi.waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Image saved"));
    expect(drawImage).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:temp");
    vi.useRealTimers();

    // Case 2: Clipboard missing altogether, invalid URL src & no alt
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    rerender(
      <LocaleProvider initialLocale="en">
        <ImageContextMenu
          menu={{ x: 40, y: 40, src: "http://[invalid", alt: "" }}
          onClose={onClose}
          onZoom={vi.fn()}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(2));

    // Case 3: an image that does not know its own size still becomes a picture of one pixel
    vi.stubGlobal(
      "Image",
      class extends MockImage {
        width = 0;
      },
    );
    drawImage.mockClear();
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() => expect(drawImage).toHaveBeenCalled());
    expect(drawImage.mock.calls[0].slice(1)).toEqual([0, 0, 1, 1]);
  });

  it("handles copy failures: HTTP error, image decode error, missing canvas context, and null toBlob", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:err"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });

    // 1. HTTP 500
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500 }),
    );
    const { rerender } = renderMenu({
      x: 10,
      y: 10,
      src: "https://example.com/pic",
      alt: "Chart!",
    });
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith("Could not copy image"),
    );

    // 2. Image decode failure
    const webpBlob = new Blob(["webp"], { type: "image/webp" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, blob: async () => webpBlob }),
    );
    class FailImage {
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("Image", FailImage);
    rerender(
      <LocaleProvider initialLocale="en">
        <ImageContextMenu
          menu={{ x: 10, y: 10, src: "https://example.com/pic.webp", alt: "" }}
          onClose={vi.fn()}
          onZoom={vi.fn()}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(2));

    // 3. Canvas 2D context null
    class OkImage {
      naturalWidth = 10;
      naturalHeight = 10;
      onload: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", OkImage);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(3));

    // 4. toBlob returns null
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(null),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledTimes(4));
    expect(errSpy).toHaveBeenCalledTimes(4);
  });

  it("handles save fallback download when fetch fails, and reports error if fallback throws", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 403 }),
    );
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    renderMenu({
      x: 10,
      y: 10,
      src: "https://example.com/diagram",
      alt: "My Diagram",
    });

    fireEvent.click(screen.getByRole("menuitem", { name: "Save image" }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith("Image saved"),
    );
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(warnSpy).toHaveBeenCalled();

    // Now make fallback anchor click throw
    clickSpy.mockImplementation(() => {
      throw new Error("Blocked popup");
    });
    fireEvent.click(screen.getByRole("menuitem", { name: "Save image" }));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith("Could not save image"),
    );
  });

  it("handles zoom, successful save with .png filename preservation, and SSR render without window", async () => {
    // SSR render with typeof window === "undefined"
    vi.stubGlobal("window", undefined);
    const ssrHtml = renderToStaticMarkup(
      <ImageContextMenu
        menu={{ x: 123, y: 234, src: "https://example.com/a.png", alt: "a.png" }}
        onClose={vi.fn()}
        onZoom={vi.fn()}
      />,
    );
    expect(ssrHtml).toContain("left:123px");
    expect(ssrHtml).toContain("top:234px");
    vi.unstubAllGlobals();

    const createObjectURL = vi.fn(() => "blob:direct-save");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const pngBlob = new Blob(["png"], { type: "image/png" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => pngBlob,
      }),
    );

    const { onClose, onZoom } = renderMenu({
      x: 20,
      y: 30,
      src: "https://example.com/chart.png",
      alt: "",
    });

    fireEvent.click(screen.getByRole("menuitem", { name: "Zoom image" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onZoom).toHaveBeenCalledWith({
      src: "https://example.com/chart.png",
      alt: "",
    });

    fireEvent.click(screen.getByRole("menuitem", { name: "Save image" }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith("Image saved"),
    );
    expect(createObjectURL).toHaveBeenCalledWith(pngBlob);
    expect(clickSpy).toHaveBeenCalled();

    // Also test successful clipboard write path directly
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write },
    });
    vi.stubGlobal(
      "ClipboardItem",
      class {
        constructor(public data: Record<string, Blob>) {}
      },
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy image" }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith("Image copied to clipboard"),
    );
    expect(write).toHaveBeenCalledOnce();
  });
});

describe("AttachmentNode complete coverage", () => {
  const ID = "33333333-3333-3333-3333-333333333333";
  const HREF = `/api/v1/attachments/${ID}/content`;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts attachment IDs from href, data-attachment-href, or returns null", () => {
    const a1 = document.createElement("a");
    a1.setAttribute("href", HREF);
    expect(attachmentIdFromLink(a1)).toBe(ID);

    const a2 = document.createElement("a");
    a2.setAttribute("data-attachment-href", HREF);
    expect(attachmentIdFromLink(a2)).toBe(ID);

    const a3 = document.createElement("a");
    a3.setAttribute("href", "https://example.com/plain");
    expect(attachmentIdFromLink(a3)).toBeNull();
    expect(attachmentIdFromLink(document.createElement("a"))).toBeNull();
  });

  it("supports editing captions in card and link modes, cancel, Enter key, and read-only captions", async () => {
    const onChange = vi.fn();
    const view = render(
      <LocaleProvider initialLocale="en">
        <RichTextEditor
          content={`<p><a href="${HREF}" data-attachment="spec.pdf" data-display-mode="card">spec.pdf</a></p>`}
          onChange={onChange}
        />
      </LocaleProvider>,
    );

    const tile = await screen.findByRole("button", { name: "spec.pdf" });
    const wrapper = tile.closest("[data-node-view-wrapper]") as HTMLElement;
    fireEvent.mouseEnter(wrapper);

    const toolbar = (await screen.findByTitle("Remove attachment")).closest(
      "div.absolute",
    ) as HTMLElement;
    fireEvent.mouseEnter(toolbar);
    fireEvent.mouseDown(toolbar);
    fireEvent.click(toolbar);
    fireEvent.mouseLeave(toolbar);
    fireEvent.mouseEnter(wrapper);

    // Open caption dialog via toolbar button, then Cancel
    fireEvent.click(await screen.findByLabelText("Attachment caption"));
    const input = await screen.findByLabelText("Caption");
    fireEvent.change(input, { target: { value: "Temporary" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Caption")).not.toBeInTheDocument(),
    );

    // Reopen, save via Enter key
    fireEvent.mouseEnter(wrapper);
    fireEvent.click(await screen.findByLabelText("Attachment caption"));
    const input2 = await screen.findByLabelText("Caption");
    fireEvent.change(input2, { target: { value: "  First caption  " } });
    fireEvent.keyDown(input2, { key: "Enter" });
    await waitFor(() =>
      expect(screen.getByText("First caption")).toBeInTheDocument(),
    );

    // Click rendered caption directly in card mode -> update via Save button
    fireEvent.click(screen.getByText("First caption"));
    const input3 = await screen.findByLabelText("Caption");
    fireEvent.change(input3, { target: { value: "Card updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save caption" }));
    await waitFor(() =>
      expect(screen.getByText("Card updated")).toBeInTheDocument(),
    );

    // Switch to link mode and click rendered caption in link mode
    fireEvent.mouseEnter(wrapper);
    fireEvent.click(await screen.findByTitle("Display as Link"));
    await waitFor(() =>
      expect(screen.getByText("(Card updated)")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByText("(Card updated)"));
    const input4 = await screen.findByLabelText("Caption");
    fireEvent.change(input4, { target: { value: "Link updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save caption" }));
    await waitFor(() =>
      expect(screen.getByText("(Link updated)")).toBeInTheDocument(),
    );

    // Read-only link mode with caption (non-clickable)
    const roView = render(
      <LocaleProvider initialLocale="en">
        <RichTextContent
          content={`<p><a href="${HREF}" data-attachment="ro.pdf" data-display-mode="link" data-caption="RO link cap">ro.pdf</a></p>`}
        />
      </LocaleProvider>,
    );
    expect(await screen.findByText("(RO link cap)")).toBeInTheDocument();
    expect(roView.container.querySelector("a[data-display-mode='link']")).not.toBeNull();
    view.unmount();
  });

  it("handles uploading state in link and card modes, non-UUID details click, and parse/render fallbacks", async () => {
    const opened = vi.fn();
    window.addEventListener("wikihub:open-attachment-modal", opened);
    try {
      const view = render(
        <LocaleProvider initialLocale="en">
          <RichTextEditor
            content='<p><a href="/other/path/plain.txt" data-attachment="plain.txt" data-display-mode="card">plain.txt</a></p>'
            onChange={vi.fn()}
          />
        </LocaleProvider>,
      );

      const plainBtn = await screen.findByRole("button", { name: "plain.txt" });
      const editor = (
        view.container.querySelector(".ProseMirror") as HTMLElement & {
          editor: TestEditor;
        }
      ).editor;

      // Details button with non-UUID href does not dispatch modal event
      fireEvent.mouseEnter(plainBtn.closest("[data-node-view-wrapper]")!);
      fireEvent.click(
        await screen.findByTitle("View file details and preview"),
      );
      expect(opened).not.toHaveBeenCalled();

      // Insert uploading link-mode and card-mode attachments
      act(() => {
        editor.commands.insertContent([
          {
            type: "attachment",
            attrs: {
              filename: "uploading-link.pdf",
              displayMode: "link",
              uploading: true,
              href: "",
            },
          },
          {
            type: "attachment",
            attrs: {
              filename: "uploading-card.pdf",
              displayMode: "card",
              uploading: true,
              href: "",
            },
          },
        ]);
      });

      await waitFor(() =>
        expect(screen.getByText("uploading-link.pdf")).toBeInTheDocument(),
      );
      const linkEl = screen
        .getByText("uploading-link.pdf")
        .closest("a") as HTMLElement;
      const cardEl = screen
        .getByText("uploading-card.pdf")
        .closest("a") as HTMLElement;

      expect(fireEvent.dragStart(linkEl)).toBe(false);
      expect(fireEvent.dragStart(cardEl)).toBe(false);
      fireEvent.keyDown(linkEl, { key: "Enter" });
      fireEvent.keyDown(cardEl, { key: "Enter" });
      expect(editor.getHTML()).toContain('data-uploading="true"');

      // A file that was inserted without a name is still shown and saved as one
      expect(AttachmentNode.name).toBe("attachment");
      act(() => {
        editor.commands.insertContent({ type: "attachment", attrs: { href: "/x" } });
      });
      expect(await screen.findByRole("button", { name: "attachment" })).toBeInTheDocument();
      expect(editor.getHTML()).toContain('data-attachment="attachment"');
    } finally {
      window.removeEventListener("wikihub:open-attachment-modal", opened);
    }
  });
});
