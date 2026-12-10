import { afterEach, describe, expect, it, vi } from "vitest";

const { mockApiPost } = vi.hoisted(() => ({
  mockApiPost: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  api: {
    post: mockApiPost,
  },
}));

import {
  FRONTEND_SLIDE_THEMES,
  generateAudienceSyncHtml,
  generatePresenterPopupHtml,
  generateStandaloneFrontendSlidesHtml,
  getSavedSlideThemeId,
  getSlideThemeById,
  saveSlideThemeId,
  type FrontendSlideThemeId,
} from "@/lib/frontend-slides-themes";
import {
  PRESENT_OPEN_EVENT,
  buildSlidesFromAiDeck,
  buildSlidesFromPage,
  fetchAiSlideDeck,
  openPagePresentation,
  type PresentationSlide,
} from "@/lib/page-presentation";

describe("frontend-slides-themes storage & HTML generators", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reads, saves, and falls back slide theme IDs in browser and SSR contexts", () => {
    expect(getSavedSlideThemeId()).toBe("bold-signal");

    saveSlideThemeId("neon-cyber");
    expect(getSavedSlideThemeId()).toBe("neon-cyber");

    window.localStorage.setItem("wikihub:frontend-slides-theme", "unknown-theme");
    expect(getSavedSlideThemeId()).toBe("bold-signal");

    const getSpy = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("storage blocked");
      });
    const setSpy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota exceeded");
      });
    expect(getSavedSlideThemeId()).toBe("bold-signal");
    expect(() => saveSlideThemeId("dark-botanical")).not.toThrow();
    getSpy.mockRestore();
    setSpy.mockRestore();

    expect(
      getSlideThemeById("non-existent" as FrontendSlideThemeId).id,
    ).toBe(FRONTEND_SLIDE_THEMES[0]!.id);

    vi.stubGlobal("window", undefined);
    try {
      expect(getSavedSlideThemeId()).toBe("bold-signal");
      expect(() => saveSlideThemeId("paper-ink")).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders cover, section, split, visual, and multi-part slides plus stroke SVGs in standalone HTML", () => {
    const theme = getSlideThemeById("dark-botanical");
    const slides: PresentationSlide[] = [
      {
        id: "s-cover-full",
        index: 0,
        title: "Cover Full",
        subtitle: "Deck Subtitle",
        eyebrow: "ENG",
        layout: "cover",
        bodyHtml: "",
        bullets: ["platform", "wiki"],
        callout: "alice • 2026",
        visuals: [],
        speakerNotes: [],
        density: "low",
      },
      {
        id: "s-cover-min",
        index: 1,
        title: "Cover Minimal",
        layout: "cover",
        bodyHtml: "",
        bullets: [],
        visuals: [],
        speakerNotes: [],
        density: "low",
      },
      {
        id: "s-sec-full",
        index: 2,
        title: "Part One",
        subtitle: "Section Subtitle",
        eyebrow: "Chapter 1",
        layout: "section",
        bodyHtml: "",
        bullets: [],
        visuals: [],
        speakerNotes: [],
        density: "low",
      },
      {
        id: "s-sec-min",
        index: 3,
        title: "Part Two",
        layout: "section",
        bodyHtml: "",
        bullets: [],
        visuals: [],
        speakerNotes: [],
        density: "low",
      },
      {
        id: "s-split",
        index: 4,
        title: "Topology",
        layout: "split",
        bodyHtml: "<p>Left prose</p>",
        bullets: ["Left prose"],
        partIndex: 1,
        partTotal: 2,
        visuals: [
          {
            id: "v-img",
            kind: "image",
            html: "<img src='/arch.png' />",
            imageSrc: "/arch.png",
            imageAlt: "Architecture diagram",
          },
          {
            id: "v-img-no-alt",
            kind: "image",
            html: "<img src='/noalt.png' />",
            imageSrc: "/noalt.png",
          },
          {
            id: "v-img-empty",
            kind: "image",
            html: "<img />",
          },
          {
            id: "v-table",
            kind: "table",
            html: "<table><tr><td>Cell</td></tr></table>",
          },
          {
            id: "v-code",
            kind: "code",
            html: "<pre><code>echo 1</code></pre>",
          },
          {
            id: "v-mermaid",
            kind: "mermaid",
            html: "<div data-diagram-block></div>",
            mermaidCode: "flowchart LR\nA-->B",
          },
          {
            id: "v-mermaid-empty",
            kind: "mermaid",
            html: "<div data-diagram-block></div>",
          },
        ],
        speakerNotes: ["Note 1"],
        density: "high",
      },
      {
        id: "s-empty-body",
        index: 5,
        title: "Visual Only",
        eyebrow: "",
        layout: "visual",
        bodyHtml: "",
        bullets: [],
        visuals: [],
        speakerNotes: [],
        density: "low",
      },
    ];

    const html = generateStandaloneFrontendSlidesHtml({
      title: "Engineering <Deck>",
      spaceName: "Engineering",
      slides,
      theme,
      strokesBySlide: {
        "s-cover-full": [],
        "s-cover-min": [{ color: "#fff", points: [{ x: 10, y: 10 }] }],
        "s-split": [
          {
            color: "#38bdf8",
            points: [
              { x: 10, y: 20 },
              { x: 50, y: 60 },
            ],
          },
        ],
      },
    });

    expect(html).toContain("#platform");
    expect(html).toContain("#wiki");
    expect(html).toContain("Deck Subtitle");
    expect(html).toContain("alice • 2026");
    expect(html).toContain("section-slide");
    expect(html).toContain("Section Subtitle");
    expect(html).toContain("Topology (1/2)");
    expect(html).toContain("split-grid");
    expect(html).toContain('src="/arch.png"');
    expect(html).toContain("flowchart LR");
    expect(html).toContain("Engineering &lt;Deck&gt;");
    expect(html).toContain("slide-draw-overlay");
  });

  it("generates audience sync HTML and presenter popup HTML in light/en and dark/vi variants", () => {
    const slides = buildSlidesFromPage({
      title: "Deck <Title>",
      content: "<h2>Empty Section</h2><h2>Step 1</h2><p>Detail</p><h2>Step 2</h2><p>More</p>",
      spaceName: "Infra",
      spaceKey: "INF",
      granularity: "standard",
    });

    const audienceDefault = generateAudienceSyncHtml({
      title: "Deck <Title>",
      spaceName: "Infra",
      slides,
      theme: getSlideThemeById("pastel-geometry"),
      channelName: "wh-channel-1",
    });
    expect(audienceDefault).toContain("wh-channel-1");
    expect(audienceDefault).toContain("audience-laser-svg");

    const audienceCustom = generateAudienceSyncHtml({
      title: "Deck <Title>",
      spaceName: "Infra",
      slides,
      theme: getSlideThemeById("neon-cyber"),
      channelName: "wh-channel-2",
      initialIndex: 1,
      strokesBySlide: {
        [slides[0]!.id]: [
          {
            color: "#00ffcc",
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
            ],
          },
        ],
      },
    });
    expect(audienceCustom).toContain("var currentIdx = 1");

    const popupEnLight = generatePresenterPopupHtml({
      title: "Deck <Title>",
      slides,
      theme: getSlideThemeById("swiss-modern"),
      channelName: "wh-pres-1",
    });
    expect(popupEnLight).toContain('<html lang="en">');
    expect(popupEnLight).toContain("Presenter View");
    expect(popupEnLight).not.toContain("<base href=");

    const popupViDark = generatePresenterPopupHtml({
      title: "Deck <Title>",
      spaceName: "Hạ tầng",
      slides,
      customNotesBySlide: {
        [slides[1]!.id]: "<p>Custom speaker note</p>",
      },
      strokesBySlide: {
        [slides[1]!.id]: [
          {
            color: "#39d353",
            points: [
              { x: 5, y: 5 },
              { x: 25, y: 25 },
            ],
          },
        ],
      },
      theme: getSlideThemeById("terminal-green"),
      channelName: "wh-pres-2",
      initialIndex: 1,
      locale: "vi",
      appTheme: "dark",
      baseHref: "https://wiki.internal/",
    });
    expect(popupViDark).toContain('<html lang="vi">');
    expect(popupViDark).toContain("Chế độ Diễn giả");
    expect(popupViDark).toContain('<base href="https://wiki.internal/" />');
    expect(popupViDark).toContain("\\u003c");
  });
});

describe("page-presentation helpers & edge branches", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    mockApiPost.mockReset();
  });

  it("openPagePresentation dispatches custom event in browser and no-ops without window", () => {
    const listener = vi.fn();
    window.addEventListener(PRESENT_OPEN_EVENT, listener);
    openPagePresentation();
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(PRESENT_OPEN_EVENT, listener);

    vi.stubGlobal("window", undefined);
    try {
      expect(() => openPagePresentation()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("fetchAiSlideDeck builds query parameters properly", async () => {
    mockApiPost.mockResolvedValue({ slides: [], cached: false, too_short: false });

    await fetchAiSlideDeck("ENG/1", "doc slug");
    expect(mockApiPost).toHaveBeenLastCalledWith(
      "/api/v1/ai/spaces/ENG%2F1/pages/doc%20slug/slides",
    );

    await fetchAiSlideDeck("ENG", "doc", { lang: "page" });
    expect(mockApiPost).toHaveBeenLastCalledWith(
      "/api/v1/ai/spaces/ENG/pages/doc/slides",
    );

    await fetchAiSlideDeck("ENG", "doc", { lang: "vi", refresh: true });
    expect(mockApiPost).toHaveBeenLastCalledWith(
      "/api/v1/ai/spaces/ENG/pages/doc/slides?lang=vi&refresh=true",
    );
  });

  it("buildSlidesFromPage supports markdown, missing spaceKey, and missing DOMParser fallback", () => {
    const mdSlides = buildSlidesFromPage({
      title: "Markdown Doc",
      content: "## Intro\n\n- **Bold** item\n\n## Next",
      contentFormat: "markdown",
      spaceName: "Engineering",
      spaceKey: "",
      granularity: "standard",
    });
    expect(mdSlides[0]?.eyebrow).toBe("Engineering");
    expect(mdSlides[1]?.title).toBe("Intro");
    expect(mdSlides[2]?.layout).toBe("section");

    vi.stubGlobal("DOMParser", undefined);
    try {
      const ssrSlides = buildSlidesFromPage({
        title: "SSR Fallback",
        content: "<p>Ignored</p>",
        spaceName: "Ops",
        spaceKey: "OPS",
        granularity: "standard",
      });
      expect(ssrSlides).toHaveLength(1);
      expect(ssrSlides[0]?.layout).toBe("cover");
      expect(ssrSlides[0]?.eyebrow).toBe("Ops (OPS)");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("handles skipped blocks, HR boundaries, H1/H3 eyebrows, empty headings, and speaker notes", () => {
    const html = `
      <p>   </p>
      <div data-toc>TOC</div>
      <div class="wikihub-toc">TOC 2</div>
      <h1>Main Pillar</h1>
      <h3>Sub Pillar</h3>
      <p>Sub pillar content</p>
      <h2>   </h2>
      <p>Untitled heading falls back to page title</p>
      <hr />
      <hr />
      <h2>Notes Only</h2>
      <div data-callout data-type="note"><p>Only note stays visible</p></div>
      <h2>Mixed Notes</h2>
      <details><summary>Speaker Tip</summary> <p>Elaborate on SLA</p></details>
      <details></details>
      <div data-toggle>Toggle note cue</div>
      <div data-callout data-type="panel"><p>Panel cue</p></div>
      <div data-callout data-type="note"></div>
      <div data-callout data-type="warning"><p>Visible warning callout</p></div>
      <p>Body paragraph kept</p>
    `;

    const slides = buildSlidesFromPage({
      title: "Page Title",
      content: html,
      spaceName: "Docs",
      spaceKey: "DOC",
      granularity: "detailed",
    });

    const sub = slides.find((s) => s.title === "Sub Pillar");
    expect(sub?.eyebrow).toBe("Main Pillar");

    const fallbackTitle = slides.find((s) =>
      s.bodyHtml.includes("Untitled heading falls back"),
    );
    expect(fallbackTitle?.title).toBe("Page Title");

    const notesOnly = slides.find((s) => s.title === "Notes Only");
    expect(notesOnly?.speakerNotes).toEqual(["Only note stays visible"]);
    expect(notesOnly?.bodyHtml).toContain("Only note stays visible");

    const mixed = slides.find((s) => s.title === "Mixed Notes");
    expect(mixed?.speakerNotes).toEqual([
      "Speaker Tip Elaborate on SLA",
      "Toggle note cue",
      "Panel cue",
    ]);
    expect(mixed?.bodyHtml).toContain("Visible warning callout");
    expect(mixed?.bodyHtml).toContain("Body paragraph kept");
  });

  it("extracts mermaid, code, image, and table visuals across wrappers, headers, styles, and edge cases", () => {
    const html = `
      <h2>Nested Diagram</h2>
      <div class="diagram-wrap"><div data-diagram-block>sequenceDiagram\nA->>B: Hi</div></div>

      <h2>Empty Diagram Fallback</h2>
      <div data-diagram-block data-code="   "></div>

      <h2>Mermaid Fence</h2>
      <pre><code class="language-mermaid">graph LR; X-->Y;</code></pre>

      <h2>Empty Mermaid Fence</h2>
      <pre><code class="language-mermaid">   </code></pre>

      <h2>Typed Code</h2>
      <pre><code class="language-typescript">const ok = true;</code></pre>

      <h2>Attr Language Code</h2>
      <pre data-language="python"><code>print("ok")</code></pre>

      <h2>Plain Code</h2>
      <pre>raw text</pre>

      <h2>Direct Image</h2>
      <img src="/direct.png" alt="Direct" />

      <h2>Direct Image No Src</h2>
      <img alt="Broken" />

      <h2>Captioned Paragraph Image</h2>
      <p><img src="/cap.png" /> Fig 1</p>

      <h2>Paragraph Image No Src</h2>
      <p><img alt="NoSrc" /> Caption</p>

      <h2>Wrapped Empty Table</h2>
      <div class="tableWrapper"><p>No table inside</p></div>

      <h2>Spacer Only Table</h2>
      <table><tbody><tr><td>   </td></tr></tbody></table>

      <h2>Headerless Th Table & Inline Styles</h2>
      <div class="tableWrapper">
        <table style="text-align: center; badprop; ;; background: red;">
          <tr><th>Col A</th><th>Col B</th></tr>
          <tr><td style="font-weight: bold; color: blue;">Val 1</td><td><img src="/cell.png" /></td></tr>
        </table>
      </div>

      <h2>Single Row & Td-Only Tables</h2>
      <table><tr><th>Only One Row</th></tr></table>
      <table><tr><td>Data 1</td></tr><tr><td>Data 2</td></tr></table>

      <h2>Rowspan & Nested Table</h2>
      <table>
        <tbody>
          <tr><td rowspan="2">Span</td><td>A</td></tr>
          <tr><td><table><tr><td></td></tr><tr><td>Nested</td></tr></table></td></tr>
        </tbody>
      </table>
    `;

    const slides = buildSlidesFromPage({
      title: "Visuals",
      content: html,
      spaceName: "Eng",
      spaceKey: "ENG",
      granularity: "standard",
    });

    const nestedDiag = slides.find((s) => s.title === "Nested Diagram");
    expect(nestedDiag?.visuals[0]?.kind).toBe("mermaid");
    expect(nestedDiag?.visuals[0]?.mermaidCode).toContain("sequenceDiagram");

    const mermaidFence = slides.find((s) => s.title === "Mermaid Fence");
    expect(mermaidFence?.visuals[0]?.kind).toBe("mermaid");
    expect(mermaidFence?.layout).toBe("visual");

    const emptyMermaid = slides.find((s) => s.title === "Empty Mermaid Fence");
    expect(emptyMermaid?.visuals[0]?.kind).toBe("code");

    const typedCode = slides.find((s) => s.title === "Typed Code");
    expect(typedCode?.visuals[0]?.codeLanguage).toBe("typescript");
    expect(typedCode?.layout).toBe("visual");

    const attrCode = slides.find((s) => s.title === "Attr Language Code");
    expect(attrCode?.visuals[0]?.codeLanguage).toBe("python");

    const plainCode = slides.find((s) => s.title === "Plain Code");
    expect(plainCode?.visuals[0]?.codeLanguage).toBeUndefined();

    const directImg = slides.find((s) => s.title === "Direct Image");
    expect(directImg?.visuals[0]?.imageSrc).toBe("/direct.png");
    expect(directImg?.layout).toBe("visual");

    const capImg = slides.find((s) => s.title === "Captioned Paragraph Image");
    expect(capImg?.visuals[0]?.caption).toBe("Fig 1");

    const styledTable = slides.find((s) => s.title === "Headerless Th Table & Inline Styles");
    expect(styledTable?.visuals[0]?.html).toContain("<thead>");
    expect(styledTable?.visuals[0]?.html).toContain("text-align: center");
    expect(styledTable?.visuals[0]?.html).toContain("font-weight: bold");
    expect(styledTable?.visuals[0]?.html).not.toContain("background: red");

    const rowspanSlide = slides.find((s) => s.title === "Rowspan & Nested Table");
    expect(rowspanSlide?.visuals[0]?.html).toContain("Nested");
  });

  it("handles list splitting edge cases, visual chunking, text chunking, and density levels", () => {
    const tenWrappedLis = Array.from({ length: 10 }, (_, i) => `<li>Wrapped item ${i + 1}</li>`).join("");
    const longSingleLine = "A".repeat(480);

    const html = `
      <h2>Empty & Wrapped Lists</h2>
      <ul></ul>
      <ul><div>${tenWrappedLis}</div></ul>
      <ul><li>Lead <strong>inline span</strong> item</li></ul>

      <h2>Visual Chunking & Overflow</h2>
      <p>${"X".repeat(340)}</p>
      <pre><code>first code</code></pre>
      <pre><code>second code</code></pre>
      <img src="/i1.png" alt="1" />
      <img src="/i2.png" alt="2" />
      <img src="/i3.png" alt="3" />

      <h2>Code Followed By Long Text</h2>
      <pre><code>const x = 1;</code></pre>
      <p>Short 1</p>
      <p>Short 2</p>
      <p>Short 3</p>
      <p>${"Y".repeat(350)}</p>

      <h2>High Density Section</h2>
      <p>${longSingleLine}</p>

      <h2>Medium Density Section</h2>
      <p>${"M".repeat(220)}</p>
      <blockquote>Quote bullet</blockquote>
      <h4>H4 bullet</h4>
    `;

    const slides = buildSlidesFromPage({
      title: "Chunking",
      content: html,
      spaceName: "Eng",
      spaceKey: "ENG",
      granularity: "standard",
    });

    const highSlide = slides.find((s) => s.title === "High Density Section");
    expect(highSlide?.density).toBe("high");

    const medSlide = slides.find((s) => s.title === "Medium Density Section");
    expect(medSlide?.density).toBe("medium");
    expect(medSlide?.bullets.length).toBeGreaterThanOrEqual(3);

    const visualChunkSlides = slides.filter((s) => s.title === "Visual Chunking & Overflow");
    expect(visualChunkSlides.length).toBeGreaterThanOrEqual(3);

    const codeTextSlides = slides.filter((s) => s.title === "Code Followed By Long Text");
    expect(codeTextSlides.length).toBeGreaterThanOrEqual(2);
  });

  it("buildSlidesFromAiDeck handles empty spaceKey, empty bullets, callout, and section layout", () => {
    const slides = buildSlidesFromAiDeck(
      [
        {
          title: "Section Divider",
          bullets: [],
          layout: "section",
        },
        {
          title: "Callout Slide",
          subtitle: "Sub",
          bullets: ["Item with `code` and _italic_"],
          callout: "Key **callout** message",
          layout: "highlight",
        },
      ],
      {
        title: "AI Deck",
        spaceName: "Product",
        spaceKey: "",
        updatedAtFormatted: "Dec 10, 2026",
      },
    );

    expect(slides[0]?.eyebrow).toBe("Product");
    expect(slides[0]?.callout).toBe("Dec 10, 2026");
    expect(slides[1]?.layout).toBe("section");
    expect(slides[1]?.bodyHtml).toBe("");
    expect(slides[2]?.bodyHtml).toContain("data-callout");
    expect(slides[2]?.bodyHtml).toContain("<strong>callout</strong>");
    expect(slides[2]?.bullets[0]).toContain("<code>code</code>");
    expect(slides[2]?.bullets[0]).toContain("<em>italic</em>");
  });
});
