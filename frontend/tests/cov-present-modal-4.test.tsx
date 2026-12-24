import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PagePresentationModal } from "@/components/pages/page-presentation-modal";
import { resetAiStatus } from "@/lib/ai-summary";
import { api } from "@/lib/api-client";

const richHtml = `
  <p>Lead</p>
  <h2>01. Visuals Slide</h2>
  <img src="https://example.com/chart.png" alt="Architecture Chart" />
  <h2>02. Table Slide</h2>
  <table><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody><tr><td>RPS</td><td>5000</td></tr></tbody></table>
  <h2>03. Code Slide</h2>
  <pre><code class="language-ts">export const ok = true;</code></pre>
`;

describe("PagePresentationModal — Draw, Eraser, Laser, Spotlight, ContextMenu, Export, Fullscreen & Presenter View (part 4)", () => {
  let origSetPointerCapture: typeof HTMLElement.prototype.setPointerCapture | undefined;
  let origCreateObjectUrl: typeof URL.createObjectURL | undefined;
  let origRevokeObjectUrl: typeof URL.revokeObjectURL | undefined;

  beforeEach(() => {
    window.localStorage.clear();
    resetAiStatus();
    vi.stubGlobal("PointerEvent", MouseEvent);
    vi.spyOn(api, "get").mockResolvedValue({ enabled: false, can_configure: false });
    vi.spyOn(api, "post").mockResolvedValue({ slides: [], cached: false, too_short: false });
    origSetPointerCapture = HTMLElement.prototype.setPointerCapture;
    HTMLElement.prototype.setPointerCapture = vi.fn();
    origCreateObjectUrl = URL.createObjectURL;
    origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-url");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    if (origSetPointerCapture) {
      HTMLElement.prototype.setPointerCapture = origSetPointerCapture;
    }
    if (origCreateObjectUrl) URL.createObjectURL = origCreateObjectUrl;
    if (origRevokeObjectUrl) URL.revokeObjectURL = origRevokeObjectUrl;
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-theme");
    document.getElementById("wikihub-frontend-slides-font")?.remove();
  });

  it("handles stage Freehand Drawing, 1-pt drop, Undo/Redo, Eraser hover & erase, Clear, and Laser trail decay", async () => {
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Draw Deck"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );

    const dialog = screen.getByRole("dialog");
    const stageEl = dialog.querySelector('[style*="1920px"]') as HTMLElement;

    // 1. Pointer move/down when rect has width=0 -> hits zero-rect guard
    fireEvent.keyDown(window, { key: "d" });
    fireEvent.pointerDown(stageEl, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(stageEl, { pointerId: 1 });

    // Stub non-zero stage bounding rect
    vi.spyOn(stageEl, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1920,
      height: 1080,
      right: 1920,
      bottom: 1080,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Empty-history Undo/Redo/Clear are safe no-ops
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    fireEvent.keyDown(window, { key: "c" });

    // Guards: non-left mouse button & clicking on button child & when pen inactive
    fireEvent.pointerDown(stageEl, { button: 2, pointerId: 1, clientX: 50, clientY: 50 });
    const breadcrumbBtn = screen.getByRole("button", { name: "Slide 1" });
    fireEvent.pointerDown(breadcrumbBtn, { button: 0, pointerId: 1 });

    // 1-point phantom stroke dropped on pointerUp
    fireEvent.pointerDown(stageEl, { button: 0, pointerId: 1, clientX: 200, clientY: 200 });
    fireEvent.pointerUp(stageEl, { pointerId: 1 });
    expect(screen.queryByRole("button", { name: /Clear/ })).not.toBeInTheDocument();

    // Multi-point stroke #1 (vertical + diagonal) -> kept
    fireEvent.pointerDown(stageEl, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(stageEl, { pointerId: 1, clientX: 400, clientY: 100 });
    fireEvent.pointerMove(stageEl, { pointerId: 1, clientX: 400, clientY: 400 });
    fireEvent.pointerUp(stageEl, { pointerId: 1 });
    expect(screen.getByRole("button", { name: /Clear/ })).toBeInTheDocument();

    // Select Warning amber ink in dock palette & draw stroke #2
    fireEvent.click(screen.getByLabelText("Warning amber ink"));
    fireEvent.pointerDown(stageEl, { button: 0, pointerId: 2, clientX: 800, clientY: 500 });
    fireEvent.pointerMove(stageEl, { pointerId: 2, clientX: 900, clientY: 600 });
    fireEvent.pointerCancel(stageEl, { pointerId: 2 });

    // Undo (Ctrl+Z) and Redo (Ctrl+Shift+Z and Ctrl+Y)
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    fireEvent.keyDown(window, { key: "z", ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(window, { key: "z", metaKey: true });
    fireEvent.keyDown(window, { key: "y", metaKey: true });

    // Eraser mode: hover near segment midpoint (250, 100), hover miss (1500, 900), then drag to erase stroke #1
    fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
    fireEvent.pointerMove(stageEl, { pointerId: 3, clientX: 250, clientY: 100 }); // hits segment!
    fireEvent.pointerMove(stageEl, { pointerId: 3, clientX: 1500, clientY: 900 }); // miss!
    fireEvent.pointerDown(stageEl, { button: 0, pointerId: 3, clientX: 100, clientY: 100 }); // erases stroke #1
    fireEvent.pointerMove(stageEl, { pointerId: 3, clientX: 850, clientY: 550 }); // erases stroke #2 in same gesture
    fireEvent.pointerUp(stageEl, { pointerId: 3 });

    // Undo back so stroke exists, then clear via dock Clear button
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    fireEvent.click(screen.getByRole("button", { name: /Clear/ }));
    expect(screen.queryByRole("button", { name: /Clear/ })).not.toBeInTheDocument();

    // Toggle Draw off via dock button, then toggle Laser on via dock button (and test mutual exclusion)
    fireEvent.click(screen.getByRole("button", { name: /Draw/ }));
    fireEvent.click(screen.getByRole("button", { name: /Laser/ }));
    expect(screen.getByRole("button", { name: /Laser/ })).toHaveAttribute("aria-pressed", "true");

    // Draw button disables Laser when toggled on, and Laser button disables Draw when toggled on
    fireEvent.click(screen.getByRole("button", { name: /Draw/ }));
    expect(screen.getByRole("button", { name: /Laser/ })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: /Laser/ }));
    expect(screen.getByRole("button", { name: /Draw/ })).toHaveAttribute("aria-pressed", "false");

    // Laser pointer trail + decay timer
    vi.useFakeTimers();
    fireEvent.pointerMove(stageEl, { pointerId: 4, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(stageEl, { pointerId: 4, clientX: 350, clientY: 350 });
    expect(stageEl.querySelector("circle")).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(450);
    });
    expect(stageEl.querySelector("circle")).toBeNull();
    vi.useRealTimers();
  });

  it("handles Spotlight Zoom Overlay (image/table/code), Spotlight Draw/Eraser/Laser/Undo/Redo & Context Menu", async () => {
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Spotlight Deck"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );

    // Go to Slide 2 (Image), open Spotlight
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.click(screen.getByTitle("Click to spotlight zoom"));
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Zoom buttons & keyboard +, =, -
    fireEvent.click(screen.getByTitle("Zoom in (+)"));
    expect(screen.getByText("125%")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Zoom out (-)"));
    expect(screen.getByText("100%")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "=" });
    expect(screen.getByText("125%")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "-" });
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Spotlight shortcuts: l (laser), d (draw), c (clear)
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "d" }); // disables laser, enables pen

    const spotlightOverlay = screen.getByTitle("Zoom in (+)").closest(".z-30") as HTMLElement;
    const spotlightCanvas = spotlightOverlay.querySelector(".overflow-auto.p-8") as HTMLElement;

    // Zero rect guard first
    fireEvent.pointerDown(spotlightCanvas, { button: 0, pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerUp(spotlightCanvas, { pointerId: 1 });

    // Non-zero rect
    vi.spyOn(spotlightCanvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 700,
      right: 1000,
      bottom: 700,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Guards: non-left button & button target
    fireEvent.pointerDown(spotlightCanvas, { button: 2, pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerDown(screen.getByTitle("Zoom in (+)"), { button: 0, pointerId: 1 });

    // 1-point drop in spotlight
    fireEvent.pointerDown(spotlightCanvas, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(spotlightCanvas, { pointerId: 1 });

    // Multi-point stroke in spotlight
    fireEvent.pointerDown(spotlightCanvas, { button: 0, pointerId: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(spotlightCanvas, { pointerId: 2, clientX: 300, clientY: 200 });
    fireEvent.pointerUp(spotlightCanvas, { pointerId: 2 });

    // Undo / Redo in spotlight
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });

    // ContextMenu on Spotlight overlay (with spotlightStrokes > 0 -> shows Eraser & Clear!)
    fireEvent.contextMenu(spotlightOverlay, { clientX: 100, clientY: 100 });
    const ctxMenu = screen.getByRole("menu");
    fireEvent.click(ctxMenu); // stopPropagation
    fireEvent.click(screen.getByRole("menuitem", { name: "Eraser" }));

    // Reopen Spotlight ContextMenu while penActive && eraserActive === true (covers 5468 & 5477) and test Overview active state (line 5300)
    fireEvent.contextMenu(spotlightOverlay, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Overview/ }));
    fireEvent.contextMenu(spotlightOverlay, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Overview/ })); // toggle Overview off again

    // Hover & erase in spotlight
    fireEvent.pointerMove(spotlightCanvas, { pointerId: 3, clientX: 200, clientY: 150 }); // hover hit
    fireEvent.pointerMove(spotlightCanvas, { pointerId: 3, clientX: 800, clientY: 600 }); // hover miss
    fireEvent.pointerDown(spotlightCanvas, { button: 0, pointerId: 3, clientX: 200, clientY: 150 });
    fireEvent.pointerMove(spotlightCanvas, { pointerId: 3, clientX: 220, clientY: 160 });
    fireEvent.pointerUp(spotlightCanvas, { pointerId: 3 });

    // Undo back so spotlightStrokes > 0 again, then click Clear in ContextMenu (lines 5486-5488)
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    fireEvent.contextMenu(spotlightOverlay, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /^Clear\b/ }));

    // Clear with C shortcut in spotlight (with stroke redo)
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    fireEvent.keyDown(window, { key: "c" });

    // Spotlight laser trail + decay
    fireEvent.keyDown(window, { key: "l" });
    vi.useFakeTimers();
    fireEvent.pointerMove(spotlightCanvas, { pointerId: 4, clientX: 120, clientY: 120 });
    fireEvent.pointerMove(spotlightCanvas, { pointerId: 4, clientX: 180, clientY: 180 });
    expect(spotlightCanvas.querySelector("circle")).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(450);
    });
    expect(spotlightCanvas.querySelector("circle")).toBeNull();
    vi.useRealTimers();

    // Close Spotlight via button
    const closeBtns = screen.getAllByRole("button", { name: /Close/ });
    fireEvent.click(closeBtns[0]!);

    // Table & Code HTML spotlight
    fireEvent.keyDown(window, { key: "ArrowRight" }); // Table slide
    fireEvent.click(screen.getByRole("button", { name: /Spotlight/ }));
    expect(screen.getAllByText("5000").length).toBeGreaterThanOrEqual(2);
    fireEvent.keyDown(window, { key: "Escape" });

    fireEvent.keyDown(window, { key: "ArrowRight" }); // Code slide
    fireEvent.click(screen.getByRole("button", { name: /Spotlight/ }));
    expect(screen.getAllByText("export const ok = true;").length).toBeGreaterThanOrEqual(2);
    fireEvent.keyDown(window, { key: "Escape" });

    // Context menu on main viewport (and ignored when Overview/Gallery open)
    const stageViewport = screen.getByRole("dialog").querySelector(".transition-colors.duration-300") as HTMLElement;
    fireEvent.keyDown(window, { key: "g" }); // overview open -> contextMenu ignored
    fireEvent.contextMenu(stageViewport);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });

    // Open Edit mode so Motion section appears inside context menu, plus click all context menu actions
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: "Prev" }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: "Next" }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Overview/ }));
    fireEvent.keyDown(window, { key: "g" });

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Step Reveal/ }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Laser/ }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Draw/ }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    const menuEl = screen.getByRole("menu");
    fireEvent.click(menuEl.querySelector('button[title="Highlight red ink"]')!);

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Notes/ }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Soft Zoom" }));

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(screen.getByRole("menuitem", { name: /Edit/ }));

    // Backdrop click & backdrop contextMenu on stageContextMenu + viewport click clearing contextMenu
    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    const ctxBackdrop = screen.getByRole("menu").parentElement!;
    fireEvent.contextMenu(ctxBackdrop);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    const ctxBackdrop2 = screen.getByRole("menu").parentElement!;
    fireEvent.click(ctxBackdrop2);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
    fireEvent.click(stageViewport);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("handles Export HTML, Print, and PDF Export (no pageSlug, fetch ok, fetch !ok, fetch error)", async () => {
    const mockPopupDoc = { open: vi.fn(), write: vi.fn(), close: vi.fn() };
    const print = vi.fn();
    const addEventListener = vi.fn();
    const mockPopupWin = {
      document: mockPopupDoc,
      closed: false,
      close: vi.fn(),
      addEventListener,
      print,
    } as unknown as Window;
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { unmount } = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="!!!"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug={null}
      />,
    );

    // Print when window.open returns null (early return)
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(openSpy).toHaveBeenCalledTimes(1);

    // Print when window.open returns popup window
    openSpy.mockReturnValue(mockPopupWin);
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(mockPopupDoc.write).toHaveBeenCalled();
    expect(mockPopupDoc.close).toHaveBeenCalled();
    // The print dialog opens from here: an inline script would be refused by the CSP.
    const [eventName, onLoad] = addEventListener.mock.calls[0]!;
    expect(eventName).toBe("load");
    onLoad();
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));

    // Export HTML (non-alphanumeric title -> "presentation" fallback slug)
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Export HTML (.html)" }));
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();

    // Export PDF without pageSlug -> falls back to handlePrintSlides
    const writesBefore = mockPopupDoc.write.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Export PDF (.pdf)" }));
    expect(mockPopupDoc.write.mock.calls.length).toBe(writesBefore + 1);

    unmount();

    // With pageSlug: fetch ok -> downloads PDF; fetch !ok -> fallback print; fetch reject -> fallback print
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="PDF Deck"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="pdf-deck"
      />,
    );

    // 1. Success
    let resolveFetch!: (v: unknown) => void;
    fetchSpy.mockImplementationOnce(() => new Promise((res) => { resolveFetch = res; }));
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Export PDF (.pdf)" }));
    expect(screen.getByText("Generating PDF…")).toBeInTheDocument();
    await act(async () => {
      resolveFetch({ ok: true, status: 200, blob: async () => new Blob(["%PDF"]) });
    });
    expect(screen.getByText("Export")).toBeInTheDocument();

    // 2. Non-OK HTTP response -> fallback print
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 500 });
    const writesBeforeErr = mockPopupDoc.write.mock.calls.length;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Export PDF (.pdf)" }));
    });
    expect(mockPopupDoc.write.mock.calls.length).toBe(writesBeforeErr + 1);

    // 3. Network error -> fallback print
    fetchSpy.mockRejectedValueOnce(new Error("offline"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Export PDF (.pdf)" }));
    });
    expect(mockPopupDoc.write.mock.calls.length).toBe(writesBeforeErr + 2);
  });

  it("handles Fullscreen (standard, webkit prefixed, errors, auto-hide chrome) and Dual-Screen Presenter View", async () => {
    const mockBroadcastInstances: Array<{
      name: string;
      onmessage: ((ev: { data: unknown }) => void) | null;
      postMessage: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    }> = [];

    class MockBroadcastChannel {
      name: string;
      onmessage: ((ev: { data: unknown }) => void) | null = null;
      postMessage = vi.fn();
      close = vi.fn();
      constructor(name: string) {
        this.name = name;
        mockBroadcastInstances.push(this);
      }
    }
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);

    const mockPopupDoc = { open: vi.fn(), write: vi.fn(), close: vi.fn() };
    const mockPopupWin = { document: mockPopupDoc, closed: false, close: vi.fn() } as unknown as Window;
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    let fsEl: Element | null = null;
    let webkitFsEl: Element | null = null;
    const origExitFs = document.exitFullscreen;
    const origFsDesc = Object.getOwnPropertyDescriptor(document, "fullscreenElement");
    const origWebkitFsDesc = Object.getOwnPropertyDescriptor(document, "webkitFullscreenElement");
    const origWebkitExitDesc = Object.getOwnPropertyDescriptor(document, "webkitExitFullscreen");

    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fsEl });
    Object.defineProperty(document, "webkitFullscreenElement", { configurable: true, get: () => webkitFsEl });
    document.exitFullscreen = vi.fn(async () => { fsEl = null; });

    const onOpenChange = vi.fn();
    const { unmount } = render(
      <PagePresentationModal
        open={true}
        onOpenChange={onOpenChange}
        title="FS & Presenter"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );

    const dialog = screen.getByRole("dialog");

    // 1. Standard requestFullscreen throwing -> caught
    dialog.requestFullscreen = vi.fn(() => { throw new Error("fs blocked"); });
    fireEvent.keyDown(window, { key: "f" });

    // 2. Standard requestFullscreen returning rejected promise -> caught
    dialog.requestFullscreen = vi.fn(() => Promise.reject(new Error("rejected")));
    fireEvent.click(screen.getByLabelText("Enter fullscreen (F)"));

    // 3. Standard requestFullscreen succeeding -> fullscreenchange -> mousemove / mouseleave / header & footer hover
    dialog.requestFullscreen = vi.fn(async () => {
      fsEl = dialog;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Enter fullscreen (F)"));
    });

    // Auto-hide chrome mouse events & Spotlight during fullscreen (covers lines 4923-4930)
    fireEvent.mouseMove(window, { clientY: 20 });
    fireEvent.mouseMove(window, { clientY: window.innerHeight - 20 });
    fireEvent.mouseMove(window, { clientY: 300 });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.click(screen.getByTitle("Click to spotlight zoom"));
    fireEvent.mouseMove(window, { clientY: 20 }); // show fsTopVisible while spotlight is open -> covers line 4928
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "Home" });
    const header = dialog.querySelector("header")!;
    const footer = dialog.querySelector("footer")!;
    fireEvent.mouseEnter(header);
    fireEvent.mouseLeave(header);
    fireEvent.mouseEnter(footer);
    fireEvent.mouseLeave(footer);
    fireEvent.mouseLeave(document);

    // SlideShow menu shows "Exit fullscreen" when fullscreen is active -> click exits
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /Exit fullscreen/ }));
    });
    fsEl = null;
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });

    // 4. Webkit-prefixed fallback (no standard requestFullscreen / exitFullscreen)
    delete (dialog as unknown as { requestFullscreen?: unknown }).requestFullscreen;
    delete (document as unknown as { exitFullscreen?: unknown }).exitFullscreen;
    const webkitReq = vi.fn(() => {
      webkitFsEl = dialog;
      document.dispatchEvent(new Event("webkitfullscreenchange"));
    });
    const webkitExit = vi.fn(() => {
      webkitFsEl = null;
      document.dispatchEvent(new Event("webkitfullscreenchange"));
    });
    (dialog as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen = webkitReq;
    (document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen = webkitExit;

    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Fullscreen/ }));
    expect(webkitReq).toHaveBeenCalled();

    // Toggle fullscreen OFF via toggleFullscreen webkitExitFullscreen branch (line 1595)
    fireEvent.click(screen.getByLabelText("Exit fullscreen (F)"));
    expect(webkitExit).toHaveBeenCalledTimes(1);

    // Re-enter webkit fullscreen and unmount to test cleanup exit (lines 1622-1626)
    fireEvent.click(screen.getByLabelText("Enter fullscreen (F)"));
    unmount();
    expect(webkitExit).toHaveBeenCalledTimes(2);
    webkitFsEl = null;

    // 5. Dual-Screen Presenter View (dark mode, extended screen, popup null vs mock window, BroadcastChannel, needsFsPrompt)
    document.documentElement.classList.add("dark");
    const screenSpy = vi.spyOn(window, "screen", "get").mockReturnValue({
      availWidth: 1920,
      availLeft: 0,
      availTop: 0,
      isExtended: true,
    } as unknown as Screen);

    document.exitFullscreen = vi.fn(async () => { fsEl = null; });

    const pvView = render(
      <PagePresentationModal
        open={true}
        onOpenChange={onOpenChange}
        title="Presenter Deck"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );
    const pvDialog = screen.getByRole("dialog");
    pvDialog.requestFullscreen = vi.fn(async () => {}); // stays non-fullscreen to trigger needsFsPrompt

    // Start presenter view when window.open returns null -> triggers 220ms needsFsPrompt pill
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Presenter View/ }));
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    vi.useRealTimers();

    expect(screen.getByText("Click to enter Fullscreen (F)")).toBeInTheDocument();
    // Dismiss pill X button
    const pillClose = screen.getByText("Click to enter Fullscreen (F)").closest("button")!.parentElement!.querySelectorAll("button")[1]!;
    fireEvent.click(pillClose);
    expect(screen.queryByText("Click to enter Fullscreen (F)")).not.toBeInTheDocument();

    // Test exitConfirmOpen Enter key while presenterViewOpen is true + throwing channel/popup close + webkitExitFullscreen in endPresenterView
    const chFirst = mockBroadcastInstances[mockBroadcastInstances.length - 1]!;
    chFirst.postMessage.mockImplementation((msg: unknown) => {
      if ((msg as { type?: string } | null)?.type === "close") {
        throw new Error("ch closed");
      }
    });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "Enter" });

    // Re-start Presenter View with data-theme="dark" (without .dark class), mock popup window, isExtended with availLeft != 0
    document.documentElement.classList.remove("dark");
    document.documentElement.setAttribute("data-theme", "dark");
    openSpy.mockReturnValue(mockPopupWin);
    screenSpy.mockReturnValue({
      availWidth: 1920,
      availLeft: 1920,
      availTop: 0,
      isExtended: true,
    } as unknown as Screen);

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Presenter View/ }));
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    vi.useRealTimers();

    // Click "Click to enter Fullscreen (F)" button on pill
    fireEvent.click(screen.getByText("Click to enter Fullscreen (F)"));

    // BroadcastChannel incoming messages: ready, goto, end
    const ch = mockBroadcastInstances[mockBroadcastInstances.length - 1]!;
    act(() => {
      ch.onmessage?.({ data: { type: "ready" } });
      ch.onmessage?.({ data: { type: "goto", index: 1 } });
    });
    expect(screen.getByText("2 / 4")).toBeInTheDocument();

    // Exit confirm button while presenterViewOpen + fsEl === pvDialog -> calls endPresenterView & document.exitFullscreen (1650-1651), and popup.close throws (1644)
    fsEl = pvDialog;
    (mockPopupWin.close as ReturnType<typeof vi.fn>).mockImplementationOnce(() => { throw new Error("win close err"); });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Exit" }));
    expect(mockPopupWin.close).toHaveBeenCalled();
    fsEl = null;

    // Also test light appTheme (line 2548), endPresenterView webkitExitFullscreen (1652), and "end" message + screen non-extended
    document.documentElement.removeAttribute("data-theme");
    screenSpy.mockReturnValue({ availWidth: 1920 } as unknown as Screen);
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Presenter View/ }));
    delete (document as unknown as { exitFullscreen?: unknown }).exitFullscreen;
    const pvWebkitExit = vi.fn(() => { webkitFsEl = null; });
    (document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen = pvWebkitExit;
    webkitFsEl = pvDialog;
    const ch2 = mockBroadcastInstances[mockBroadcastInstances.length - 1]!;
    act(() => {
      ch2.onmessage?.({ data: { type: "end" } });
    });
    expect(pvWebkitExit).toHaveBeenCalled();
    webkitFsEl = null;

    // Re-open presenter view, then set open=false to trigger unmount/close cleanup
    document.exitFullscreen = vi.fn(async () => { fsEl = null; });
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Presenter View/ }));
    fsEl = pvDialog;
    pvView.rerender(
      <PagePresentationModal
        open={false}
        onOpenChange={onOpenChange}
        title="Presenter Deck"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );
    expect(document.exitFullscreen).toHaveBeenCalled();

    screenSpy.mockRestore();
    if (origExitFs) document.exitFullscreen = origExitFs;
    if (origFsDesc) Object.defineProperty(document, "fullscreenElement", origFsDesc);
    if (origWebkitFsDesc) Object.defineProperty(document, "webkitFullscreenElement", origWebkitFsDesc);
    if (origWebkitExitDesc) Object.defineProperty(document, "webkitExitFullscreen", origWebkitExitDesc);
  });

  it("switches between laser and pen from the slide's context menu", () => {
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Tools"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );
    const stageViewport = screen.getByRole("dialog").querySelector(".transition-colors.duration-300") as HTMLElement;
    const choose = (name: RegExp) => {
      fireEvent.contextMenu(stageViewport, { clientX: 100, clientY: 100 });
      fireEvent.click(screen.getByRole("menuitem", { name }));
    };
    const pressed = (name: RegExp) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

    choose(/Draw/);
    expect(pressed(/Draw/)).toBe("true");
    choose(/Laser/);
    expect([pressed(/Laser/), pressed(/Draw/)]).toEqual(["true", "false"]);
    choose(/Laser/);
    expect([pressed(/Laser/), pressed(/Draw/)]).toEqual(["false", "false"]);

    // With the eraser in hand, Draw means "back to the pen", not "put the pen down".
    const stageEl = screen.getByRole("dialog").querySelector('[style*="1920px"]') as HTMLElement;
    vi.spyOn(stageEl, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080, x: 0, y: 0, toJSON: () => ({}) });
    choose(/Draw/);
    fireEvent.pointerDown(stageEl, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(stageEl, { pointerId: 1, clientX: 400, clientY: 400 });
    fireEvent.pointerUp(stageEl, { pointerId: 1 });
    choose(/Eraser/);
    expect(pressed(/Eraser/)).toBe("true");
    choose(/Draw/);
    expect([pressed(/Eraser/), pressed(/Draw/)]).toEqual(["false", "true"]);
    choose(/Draw/);
    expect(pressed(/Draw/)).toBe("false");
  });

  it("keeps the spotlight closed when zoom keys arrive right after Escape", () => {
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Fast keys"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );
    fireEvent.keyDown(window, { key: "ArrowRight" });
    for (const key of ["+", "-"]) {
      fireEvent.click(screen.getByTitle("Click to spotlight zoom"));
      expect(screen.getByText("100%")).toBeInTheDocument();
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      });
      expect(screen.queryByTitle("Zoom in (+)")).not.toBeInTheDocument();
    }
  });

  it("sends the laser trail to the audience window only while the laser is on", () => {
    const sent: { type: string; trail?: unknown[] }[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        onmessage = null;
        postMessage(message: { type: string }) {
          sent.push(message);
        }
        close() {}
      },
    );
    vi.spyOn(window, "open").mockReturnValue(null);
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Audience"
        content={richHtml}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );
    const stageEl = screen.getByRole("dialog").querySelector('[style*="1920px"]') as HTMLElement;
    vi.spyOn(stageEl, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Presenter View/ }));
    const lastTrail = () => sent.filter((message) => message.type === "laser").at(-1)?.trail;
    expect(lastTrail()).toEqual([]);
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.pointerMove(stageEl, { pointerId: 1, clientX: 960, clientY: 540 });
    expect(lastTrail()).toHaveLength(1);
    fireEvent.keyDown(window, { key: "l" });
    expect(lastTrail()).toEqual([]);
  });
});
