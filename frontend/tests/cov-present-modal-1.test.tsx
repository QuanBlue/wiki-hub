import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mermaidMock = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn().mockResolvedValue({ svg: '<svg data-testid="mmd-svg"><g /></svg>' }),
}));

vi.mock("mermaid", () => ({
  default: mermaidMock,
}));

import { PagePresentationModal } from "@/components/pages/page-presentation-modal";
import { resetAiStatus } from "@/lib/ai-summary";
import { api } from "@/lib/api-client";
import { FRONTEND_SLIDE_THEMES } from "@/lib/frontend-slides-themes";
import { LocaleProvider } from "@/lib/i18n/context";
import * as pagePresentation from "@/lib/page-presentation";

function createRichDeckHtml() {
  const manyBullets = Array.from({ length: 6 })
    .map((_, i) => `<li>Bullet point item number ${i + 1} with extra detail to raise density metrics cleanly</li>`)
    .join("");
  return `
    <p>Executive lead paragraph for cover subtitle</p>
    <h2>Empty Section Header</h2>
    <h2>01. Architecture &amp; Diagrams With A Very Long Heading Exceeding Forty Eight Characters</h2>
    <p>System summary text</p>
    <div data-diagram-block data-code="flowchart LR\nA --> B"></div>
    <h2>02. Visuals &amp; Captions</h2>
    <p><img src="https://example.com/diagram.png" alt="Topology" />System diagram caption</p>
    <img src="https://example.com/plain.png" alt="Plain image" />
    <h2>03. Data Table &amp; Code</h2>
    <table><thead><tr><th>Service</th><th>Port</th></tr></thead><tbody><tr><td>API</td><td>8000</td></tr></tbody></table>
    <pre><code class="language-ts">const x = 1;</code></pre>
    <h2>04. Dense Bullets</h2>
    <p>This single comprehensive paragraph intentionally exceeds four hundred and fifty characters by a wide margin so that computeDensity classifies this standalone content slide as high density and renders the body text at twenty six pixels instead of thirty two or thirty eight pixels across the full stage width without needing to split across multiple child nodes or lose its high density classification when rendered inside the presentation modal viewport stage for all viewers.</p>
    <ul>${manyBullets}</ul>
  `;
}

describe("PagePresentationModal — Layouts, AutoFit, Mermaid, Themes & Motion (part 1)", () => {
  beforeEach(async () => {
    window.localStorage.clear();
    resetAiStatus();
    vi.spyOn(api, "get").mockResolvedValue({ enabled: false, can_configure: false });
    vi.spyOn(api, "post").mockResolvedValue({ slides: [], cached: false, too_short: false });
    mermaidMock.initialize.mockClear();
    mermaidMock.render.mockClear();
    mermaidMock.render.mockResolvedValue({ svg: '<svg data-testid="mmd-svg"><g /></svg>' });
    const actual = await vi.importActual<{ default: { initialize: (...a: unknown[]) => unknown; render: (...a: unknown[]) => Promise<{ svg: string }> } }>("mermaid");
    if (actual?.default && actual.default !== mermaidMock) {
      vi.spyOn(actual.default, "initialize").mockImplementation((...args) => mermaidMock.initialize(...args));
      vi.spyOn(actual.default, "render").mockImplementation((...args) => mermaidMock.render(...args));
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    document.getElementById("wikihub-frontend-slides-font")?.remove();
  });

  it("returns null when closed and renders cover/section/split/visual/content slides when open", async () => {
    const onOpenChange = vi.fn();
    const { rerender, container } = render(
      <PagePresentationModal
        open={false}
        onOpenChange={onOpenChange}
        title="Short Deck"
        content={createRichDeckHtml()}
        spaceName="Engineering"
        spaceKey="ENG"
      />,
    );
    expect(container.innerHTML).toBe("");

    // Render open with long cover title (> 55 chars), no author/date -> callout falls back to spaceName
    const longTitle =
      "Comprehensive Platform Architecture Strategy And Multi-Region Failover Overview 2026";
    rerender(
      <PagePresentationModal
        open={true}
        onOpenChange={onOpenChange}
        title={longTitle}
        content={createRichDeckHtml()}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="arch"
        labels={["infra", "k8s"]}
      />,
    );

    // Cover slide assertions
    expect(screen.getByRole("dialog")).toHaveAttribute(
      "aria-label",
      `Slide presentation for ${longTitle}`,
    );
    expect(screen.getByRole("heading", { name: longTitle })).toBeInTheDocument();
    expect(screen.getByText("Executive lead paragraph for cover subtitle")).toBeInTheDocument();
    expect(screen.getByText("#infra")).toBeInTheDocument();
    expect(screen.getByText("#k8s")).toBeInTheDocument();

    // Jump to section slide (index 1: Empty Section Header) via breadcrumb dot
    fireEvent.click(screen.getByRole("button", { name: "Slide 2" }));
    expect(screen.getByText("Empty Section Header")).toBeInTheDocument();

    // Jump to split slide with Mermaid diagram (index 2)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => expect(document.querySelector('[data-testid="mmd-svg"]')).not.toBeNull(), { timeout: 3000 });
    expect(document.querySelector('[data-testid="mmd-svg"]')).toBeInTheDocument();

    // Jump to visual slide with image with & without caption (index 3)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByAltText("Topology")).toBeInTheDocument();
    expect(screen.getByText("System diagram caption")).toBeInTheDocument();
    expect(screen.getByAltText("Plain image")).toBeInTheDocument();

    // Jump to slide with table (index 4), then code (index 5)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Service")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("const x = 1;")).toBeInTheDocument();

    // Jump to dense paragraph slide (index 6) and dense bullet list slide (index 7)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/This single comprehensive paragraph/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Slide 1" }));
    expect(screen.getByRole("heading", { name: longTitle })).toBeInTheDocument();

    // Switch theme to notebook-tabs on Cover slide so non-bold-signal subtitle & label colors run
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.keyDown(window, { key: "t" });
    fireEvent.click(screen.getAllByText("Notebook Tabs")[0]!);
    expect(screen.getByText("#infra")).toBeInTheDocument();
  });

  it("scales AutoFitSlideBody and AutoFitSlideBlock via ResizeObserver and handles zero/unchanged dimensions", () => {
    const observers: Array<{ cb: ResizeObserverCallback }> = [];
    const OrigRO = window.ResizeObserver;
    window.ResizeObserver = class {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
        observers.push({ cb });
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;

    // Mock layout metrics so AutoFitSlideBody & AutoFitSlideBlock compute real scales
    let mockScrollH = 1200;
    let mockClientW = 800;
    let mockScrollW = 1600;
    const descClientW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    const descScrollW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
    const descScrollH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
    const descOffsetW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    const descOffsetH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");

    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => mockClientW });
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => mockScrollW });
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => mockScrollH });
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => mockScrollW });
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => mockScrollH });

    try {
      const html = `
        <h2>Overflow Slide</h2>
        <p>Line 1</p>
        <table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
      `;
      render(
        <PagePresentationModal
          open={true}
          onOpenChange={vi.fn()}
          title="AutoFit Test"
          content={html}
          spaceName="ENG"
          spaceKey="ENG"
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Next" }));

      // Trigger ResizeObserver again with identical dimensions -> hits Math.abs(prev - next) < 0.01 early branches
      act(() => {
        observers.forEach((o) => o.cb([], {} as ResizeObserver));
      });

      // Trigger with small values (fits at scale 1)
      mockScrollH = 100;
      mockScrollW = 400;
      act(() => {
        observers.forEach((o) => o.cb([], {} as ResizeObserver));
      });

      // Trigger with zero clientWidth & zero scrollHeight -> hits early return guards (lines 439, 504, 507)
      mockClientW = 0;
      mockScrollH = 0;
      act(() => {
        observers.forEach((o) => o.cb([], {} as ResizeObserver));
      });

      mockClientW = 800;
      mockScrollW = 0;
      mockScrollH = 0;
      act(() => {
        observers.forEach((o) => o.cb([], {} as ResizeObserver));
      });
    } finally {
      window.ResizeObserver = OrigRO;
      if (descClientW) Object.defineProperty(HTMLElement.prototype, "clientWidth", descClientW);
      if (descScrollW) Object.defineProperty(HTMLElement.prototype, "scrollWidth", descScrollW);
      if (descScrollH) Object.defineProperty(HTMLElement.prototype, "scrollHeight", descScrollH);
      if (descOffsetW) Object.defineProperty(HTMLElement.prototype, "offsetWidth", descOffsetW);
      if (descOffsetH) Object.defineProperty(HTMLElement.prototype, "offsetHeight", descOffsetH);
    }
  });

  it("handles Mermaid loading, success, spotlight click, Error & non-Error failures, and unmount cleanup", async () => {
    const rejectors: Array<(err: unknown) => void> = [];
    const resolvers: Array<(v: { svg: string }) => void> = [];

    // 1. Loading -> Error("Mermaid parse error")
    mermaidMock.render.mockImplementation(
      () => new Promise((_, rej) => { rejectors.push(rej); }),
    );

    const html = `
      <h2>Diagram 1</h2>
      <div data-diagram-block data-code="graph TD; A-->B;"></div>
      <h2>Diagram 2</h2>
      <div data-diagram-block data-code="graph TD; C-->D;"></div>
    `;
    const { unmount } = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Mermaid Deck"
        content={html}
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );

    // Go to Diagram 1 -> shows loading state
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Rendering diagram…")).toBeInTheDocument();
    await waitFor(() => expect(rejectors.length).toBeGreaterThanOrEqual(2));

    // Reject with Error instance
    await act(async () => {
      rejectors.forEach((rej) => rej(new Error("Syntax error in diagram")));
    });
    expect(screen.getByText("graph TD; A-->B;")).toBeInTheDocument();

    // 2. Next slide -> reject with non-Error value ("raw fail")
    mermaidMock.render.mockRejectedValue("raw fail");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("graph TD; C-->D;")).toBeInTheDocument();

    // 3. Switch to light theme (notebook-tabs, index 4) and navigate back to Diagram 1 for success + spotlight
    mermaidMock.render.mockResolvedValue({ svg: '<svg data-testid="ok-mmd"><rect /></svg>' });
    fireEvent.click(screen.getByRole("button", { name: "Prev" }));
    fireEvent.keyDown(window, { key: "e" });
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Next theme" }));
    }
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => expect(document.querySelector('[data-testid="ok-mmd"]')).not.toBeNull(), { timeout: 3000 });
    expect(document.querySelector('[data-testid="ok-mmd"]')).toBeInTheDocument();
    expect(mermaidMock.initialize).toHaveBeenCalledWith(expect.objectContaining({ theme: "default" }));
    fireEvent.click(screen.getByTitle("Click to spotlight zoom"));
    expect(screen.getByTitle("Zoom in (+)")).toBeInTheDocument();

    // 4. Unmount while mermaid.render is still pending (both resolve and reject paths)
    mermaidMock.render.mockImplementation(
      () => new Promise((res) => { resolvers.push(res); }),
    );
    fireEvent.keyDown(window, { key: "Escape" }); // close spotlight
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(resolvers.length).toBeGreaterThanOrEqual(1));
    unmount();
    await act(async () => {
      resolvers.forEach((res) => res({ svg: "<svg/>" }));
    });

    // Unmount with pending rejection
    const lateRejectors: Array<(e: unknown) => void> = [];
    mermaidMock.render.mockImplementation(
      () => new Promise((_, rej) => { lateRejectors.push(rej); }),
    );
    const second = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Mermaid Deck 2"
        content={html}
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(lateRejectors.length).toBeGreaterThanOrEqual(1));
    second.unmount();
    await act(async () => {
      lateRejectors.forEach((rej) => rej(new Error("late error")));
    });
  });

  it("renders all 12 themes, Theme Gallery filters, theme cycling, and Google font link", () => {
    render(
      <LocaleProvider initialLocale="vi">
        <PagePresentationModal
          open={true}
          onOpenChange={vi.fn()}
          title="Theme Test"
          content="<h2>Slide A</h2><p>Body</p>"
          spaceName="ENG"
          spaceKey="ENG"
        />
      </LocaleProvider>,
    );

    // Open Edit sidebar and browse all 12 themes via shortcut T
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.keyDown(window, { key: "t" });

    // Test category filters (Vietnamese locale labels)
    fireEvent.click(screen.getByText("Nền tối (Dark)"));
    fireEvent.click(screen.getByText("Nền sáng (Light)"));
    fireEvent.click(screen.getByText("Đặc biệt (Specialty)"));
    fireEvent.click(screen.getByText("Tất cả (12)"));

    // Select each of the 12 themes so ThemeSignatureDecoration covers every switch case
    for (let i = 0; i < FRONTEND_SLIDE_THEMES.length; i++) {
      const th = FRONTEND_SLIDE_THEMES[i]!;
      // Use getAllByText in case theme name also appears in sidebar theme box
      const matches = screen.getAllByText(th.name);
      fireEvent.click(matches[matches.length - 1]!);
    }

    // Cycle theme backward & forward
    fireEvent.click(screen.getByTitle("Theme trước"));
    fireEvent.click(screen.getByTitle("Theme tiếp theo"));

    // Google Font link should be injected
    const fontLink = document.getElementById("wikihub-frontend-slides-font") as HTMLLinkElement;
    expect(fontLink).toBeTruthy();
    expect(fontLink.href).toContain("fonts.googleapis.com");
  });

  it("renders Theme Sample Preview Modal in vi and en with tabs, keyboard, wheel, and actions", () => {
    const { unmount } = render(
      <LocaleProvider initialLocale="vi">
        <PagePresentationModal
          open={true}
          onOpenChange={vi.fn()}
          title="Theme Preview Test"
          content="<h2>Slide A</h2><p>Body</p>"
          spaceName="ENG"
          spaceKey="ENG"
        />
      </LocaleProvider>,
    );

    fireEvent.keyDown(window, { key: "e" });
    fireEvent.keyDown(window, { key: "t" });

    // Open Sample Preview Modal for notebook-tabs (tests vi vibeVi + notebook-tabs padding)
    const previewNotebookBtn = screen.getByLabelText("Xem trước Notebook Tabs");
    fireEvent.click(previewNotebookBtn);
    expect(screen.getByText(/Sổ tay biên tập tinh tế/)).toBeInTheDocument();

    // Switch preview tabs and navigate via keyboard
    fireEvent.click(screen.getByText("03 Chỉ số"));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "PageDown" });
    fireEvent.keyDown(window, { key: " " });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    fireEvent.keyDown(window, { key: "PageUp" });
    fireEvent.keyDown(window, { key: " ", shiftKey: true });
    fireEvent.keyDown(window, { key: "End" });
    fireEvent.keyDown(window, { key: "Home" });

    // Wheel inside preview modal (sub-threshold, deltaY, deltaX, time gap > 200ms)
    const viPreviewDialog = screen.getByText("1 / 7").closest("[role='dialog']") as HTMLElement;
    const previewStage = viPreviewDialog.querySelector(".overflow-hidden.p-5") as HTMLElement;
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(1000);
    fireEvent.wheel(previewStage, { deltaY: 20 }); // steps === 0
    nowSpy.mockReturnValue(1050);
    fireEvent.wheel(previewStage, { deltaY: 90 }); // +1
    nowSpy.mockReturnValue(1400); // > 200ms gap resets acc
    fireEvent.wheel(previewStage, { deltaX: 90, deltaY: 10 }); // horizontal +1
    nowSpy.mockReturnValue(1450);
    fireEvent.wheel(previewStage, { deltaY: -170 }); // backward
    nowSpy.mockRestore();

    // Footer Prev / Next / Back to themes
    fireEvent.click(within(viPreviewDialog).getByText("Tiếp"));
    fireEvent.click(within(viPreviewDialog).getByText("Trước"));
    fireEvent.click(within(viPreviewDialog).getByText("Quay lại danh sách"));

    // Re-render fresh in English for terminal-green (tests vibeEn + terminal-green padding + Use this theme)
    unmount();
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Theme Test EN"
        content="<h2>Slide A</h2><p>Body</p>"
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.keyDown(window, { key: "t" });

    fireEvent.click(screen.getByLabelText("Preview Terminal Green"));
    expect(screen.getByText(/Developer-focused hacker console/)).toBeInTheDocument();

    // Backdrop click closes preview
    const previewDialogs = screen.getAllByRole("dialog");
    const previewBackdrop = previewDialogs[previewDialogs.length - 1]!;
    fireEvent.click(previewBackdrop);

    // Open again and click X button, then open and click "Use this theme"
    fireEvent.click(screen.getByLabelText("Preview Bold Signal"));
    const closeBtns = screen.getAllByTitle("Close");
    fireEvent.click(closeBtns[closeBtns.length - 1]!);

    fireEvent.click(screen.getByLabelText("Preview Bold Signal"));
    fireEvent.click(screen.getByText("Use this theme"));

    // Re-open gallery and close via gallery X button
    fireEvent.click(screen.getByText("Browse all 12 themes"));
    const galleryClose = screen.getAllByTitle("Close");
    fireEvent.click(galleryClose[galleryClose.length - 1]!);
  });

  it("handles motion styles, localStorage errors, and fallback null visual block", () => {
    // 1. Corrupt/throwing localStorage for getSavedMotionStyle & saveMotionStyle
    const getItemSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });

    const { unmount } = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Motion Deck"
        content="<h2>One</h2><p>First</p><h2>Two</h2><p>Second</p>"
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    getItemSpy.mockRestore();

    // Open edit mode and toggle all 4 motion styles while setItem throws
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "Minimal Fade" }));
    fireEvent.click(screen.getByRole("button", { name: "Soft Zoom" }));
    fireEvent.click(screen.getByRole("button", { name: "Gentle Glide" }));
    // Navigate forward and backward to hit glide-fwd & glide-bwd
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Prev" }));
    fireEvent.click(screen.getByRole("button", { name: "Subtle (Default)" }));
    setItemSpy.mockRestore();
    unmount();

    // 2. Saved "glide" loaded from localStorage + unknown visual block returning null
    window.localStorage.setItem("wikihub.present.motionStyle", "glide");
    const spyBuild = vi.spyOn(pagePresentation, "buildSlidesFromPage").mockReturnValue([
      {
        id: "s-0",
        index: 0,
        title: "Cover",
        eyebrow: "ENG",
        layout: "cover",
        bodyHtml: "",
        bullets: [],
        visuals: [],
        speakerNotes: [],
        density: "low",
      },
      {
        id: "s-1",
        index: 1,
        title: "Unknown Visual",
        eyebrow: "ENG",
        layout: "visual",
        bodyHtml: "",
        bullets: [],
        visuals: [{ id: "v-empty-img", kind: "image", html: "" }],
        speakerNotes: [],
        density: "low",
      },
    ]);

    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Custom Build"
        content=""
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Unknown Visual")).toBeInTheDocument();
    spyBuild.mockRestore();
  });

  it("removes what Mermaid leaves in the page after a failed render", async () => {
    mermaidMock.render.mockImplementation(async (...args: unknown[]) => {
      const id = String(args[0]);
      for (const leftover of [`d${id}`, id]) {
        const node = document.createElement("div");
        node.id = leftover;
        node.className = "mermaid-leftover";
        document.body.appendChild(node);
      }
      throw new Error("Parse error");
    });
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Broken diagram"
        content={'<h2>Diagram</h2><div data-diagram-block data-code="graph TD; A--"></div>'}
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("graph TD; A--")).toBeInTheDocument();
    expect(mermaidMock.render).toHaveBeenCalled();
    expect(document.querySelectorAll(".mermaid-leftover")).toHaveLength(0);
  });

  it("gives tables and code less height on a slide that also has text", () => {
    const table = "<table><tbody><tr><td>API</td><td>8000</td></tr></tbody></table>";
    const code = "<pre><code>const x = 1;</code></pre>";
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Heights"
        content={`<h2>Table only</h2>${table}<h2>Code only</h2>${code}<h2>Table and text</h2><p>One</p><p>Two</p>${table}<h2>Code and text</h2><p>One</p><p>Two</p>${code}`}
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    const heights = ["650px", "640px", "560px", "540px"].map((height) => {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      return document.querySelector(`[style*="max-height: ${height}"]`) !== null;
    });
    expect(heights).toEqual([true, true, true, true]);
  });

  it("shows a page without sections as one finished slide", () => {
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Only a cover"
        content="<p>Lead</p>"
        spaceName="ENG"
        spaceKey="ENG"
      />,
    );
    expect(screen.getByText("1 / 1")).toBeInTheDocument();
    expect(document.querySelector('[style*="width: 100%"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("falls back to the deck title and an empty alt when a slide has no words", () => {
    window.localStorage.setItem(
      "wikihub.present.deck:ENG:untitled",
      JSON.stringify({ granularity: "standard", slideEdits: { "slide-1": { title: "" } } }),
    );
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Deck title"
        content={'<h2>Picture</h2><img src="https://example.com/no-alt.png" />'}
        spaceName="ENG"
        spaceKey="ENG"
        pageSlug="untitled"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(document.querySelector('img[src$="no-alt.png"]')).toHaveAttribute("alt", "");
    fireEvent.click(screen.getByTitle("Click to spotlight zoom"));
    const overlay = screen.getByTitle("Zoom in (+)").closest(".z-30") as HTMLElement;
    expect(within(overlay).getByText("Deck title")).toBeInTheDocument();
    expect(overlay.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("renders nothing on the server, where no motion preference can be read", () => {
    const modal = (
      <PagePresentationModal
        open={false}
        onOpenChange={vi.fn()}
        title="Server"
        content="<p>Lead</p>"
        spaceName="ENG"
        spaceKey="ENG"
      />
    );
    vi.stubGlobal("window", undefined);
    try {
      expect(renderToString(modal)).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
