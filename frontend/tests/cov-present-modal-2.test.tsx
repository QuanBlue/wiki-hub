import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PagePresentationModal } from "@/components/pages/page-presentation-modal";
import { resetAiStatus } from "@/lib/ai-summary";
import { ApiError, api } from "@/lib/api-client";

const sampleHtml = `
  <p>Lead subtitle</p>
  <h2>01. Services Overview</h2>
  <p>Core API &amp; storage overview</p>
  <ul><li>FastAPI gateway</li><li>PostgreSQL 16</li></ul>
  <h3>1.1 Sub-section</h3>
  <p>Sub details</p>
  <table><thead><tr><th>Col</th></tr></thead><tbody><tr><td>Val</td></tr></tbody></table>
  <pre><code class="language-ts">const ok = true;</code></pre>
  <hr />
  <h2>02. Deployment</h2>
  <p>Docker stack</p>
`;

describe("PagePresentationModal — Inline Edit Mode, Save/Discard & AI Deck (part 2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAiStatus();
    vi.spyOn(api, "get").mockResolvedValue({ enabled: true, can_configure: true });
    vi.spyOn(api, "post").mockResolvedValue({
      slides: [
        {
          title: "Executive Summary",
          subtitle: "Q4 Rollout",
          bullets: ["Zero downtime", "**Argon2id** auth"],
          callout: "Key takeaway",
          speaker_notes: "Highlight security.",
          layout: "bullets",
        },
        {
          title: "Roadmap Section",
          subtitle: "Phase 2 Subtitle",
          bullets: [],
          layout: "section",
        },
      ],
      cached: false,
      too_short: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    document.getElementById("wikihub-frontend-slides-font")?.remove();
  });

  it("restores saved slideEdits & granularity from localStorage and ignores corrupt JSON", () => {
    // 1. Corrupt JSON in deckStorageKey is caught cleanly
    window.localStorage.setItem("wikihub.present.deck:ENG:arch", "{bad-json");
    const { unmount } = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Arch"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="arch"
      />,
    );
    expect(screen.getByRole("heading", { name: "Arch" })).toBeInTheDocument();
    unmount();

    // 2. Saved slideEdits (including partial visualsHtml match) & detailed granularity
    window.localStorage.setItem(
      "wikihub.present.deck:ENG:arch",
      JSON.stringify({
        granularity: "detailed",
        slideEdits: {
          "slide-0": { title: "Custom Cover", subtitle: "Custom Sub" },
          "slide-3": {
            title: "Edited Table Slide",
            visualsHtml: { "vis-table-0": "<table><tbody><tr><td>Replaced</td></tr></tbody></table>" },
          },
        },
      }),
    );

    const view2 = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Arch"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="arch"
      />,
    );
    expect(screen.getByRole("heading", { name: "Custom Cover" })).toBeInTheDocument();
    expect(screen.getByText("Custom Sub")).toBeInTheDocument();

    // Also test divider granularity restored from localStorage
    view2.unmount();
    window.localStorage.setItem(
      "wikihub.present.deck:ENG:arch",
      JSON.stringify({ granularity: "divider" }),
    );
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Arch"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="arch"
      />,
    );
    fireEvent.keyDown(window, { key: "e" });
    expect(screen.getByText(/Only starts a new slide where a horizontal divider/)).toBeInTheDocument();
  });

  it("supports clean exit, inline edits on title/body/table/code, reset slide, discard & save flows", async () => {
    const htmlWithTableAndCode = `
      <h2>Slide One</h2>
      <p>Editable paragraph</p>
      <table><thead><tr><th>Item</th></tr></thead><tbody><tr><td>Row</td></tr></tbody></table>
      <h2>Slide Two</h2>
      <pre><code class="language-js">console.log(1);</code></pre>
    `;

    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Edit Deck"
        content={htmlWithTableAndCode}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="edit-deck"
      />,
    );

    // Toggle Edit mode ON and cleanly OFF with sidebar Close button (no changes -> exits cleanly)
    fireEvent.click(screen.getByRole("button", { name: /Edit/ }));
    expect(screen.getByText("Edit Presentation")).toBeInTheDocument();
    const sidebarClose = screen.getByText("Edit Presentation").closest("aside")!.querySelector("button")!;
    fireEvent.click(sidebarClose);
    expect(screen.queryByText("Edit Presentation")).not.toBeInTheDocument();

    // Navigate to Slide One, enter Edit mode, and test Escape inside input vs contentEditable
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    // Typing Escape in an input while NOT in edit mode is ignored
    const tempInput = document.createElement("input");
    document.body.appendChild(tempInput);
    fireEvent.keyDown(tempInput, { key: "Escape" });
    expect(screen.queryByText("Exit presentation?")).not.toBeInTheDocument();

    // Enter Edit mode via shortcut E
    fireEvent.keyDown(window, { key: "e" });
    expect(screen.getByText("Edit Presentation")).toBeInTheDocument();

    // Escape inside input while IN edit mode calls requestExitEditMode (exits cleanly since clean)
    fireEvent.keyDown(tempInput, { key: "Escape" });
    expect(screen.queryByText("Edit Presentation")).not.toBeInTheDocument();
    tempInput.remove();

    // Re-enter Edit mode and edit title, body, and table inline
    fireEvent.keyDown(window, { key: "e" });

    const editableTitle = screen.getByRole("heading", { name: "Slide One" });
    // Empty title blur is ignored
    editableTitle.textContent = "   ";
    fireEvent.blur(editableTitle);
    // Valid title blur updates slideEdits
    editableTitle.textContent = "Updated Slide One";
    fireEvent.blur(editableTitle);
    expect(screen.getByRole("heading", { name: "Updated Slide One" })).toBeInTheDocument();

    // Edit body paragraph via onBlur + onInput on stage
    const stageEl = editableTitle.closest("[style*='1920px']") as HTMLElement;
    fireEvent.input(stageEl);
    const bodyEditable = screen.getByText("Editable paragraph").closest("[contenteditable='true']") as HTMLElement;
    bodyEditable.innerHTML = "<p>Changed paragraph</p>";
    fireEvent.blur(bodyEditable);

    // Edit table block via onBlurHtml
    const tableEditable = stageEl.querySelector(".wh-fs-table-host") as HTMLElement;
    tableEditable.innerHTML = "<table><tbody><tr><td>Updated Row</td></tr></tbody></table>";
    fireEvent.blur(tableEditable);

    // Navigate to Slide Two and edit code block via onBlurHtml
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const codeEditable = stageEl.querySelector("[class*='font-mono'][contenteditable='true']") as HTMLElement;
    codeEditable.innerHTML = "<pre><code>console.log(2);</code></pre>";
    fireEvent.blur(codeEditable);

    // Reset current slide button in sidebar
    fireEvent.click(screen.getByRole("button", { name: "Reset this slide" }));

    // Go back to Slide One (still has edits), focus an active contentEditable so requestExitEditMode blurs it -> opens unsaved modal
    fireEvent.click(screen.getByRole("button", { name: "Prev" }));
    const activeEditable = screen.getByRole("heading", { name: "Updated Slide One" });
    Object.defineProperty(activeEditable, "isContentEditable", { configurable: true, get: () => true });
    activeEditable.focus();
    fireEvent.keyDown(window, { key: "e" });
    expect(screen.getByText("Save changes before leaving Edit mode?")).toBeInTheDocument();

    // Backdrop click closes unsaved prompt
    const unsavedDialog = screen.getByRole("alertdialog");
    fireEvent.click(unsavedDialog);
    expect(screen.queryByText("Save changes before leaving Edit mode?")).not.toBeInTheDocument();

    // Trigger again and click "Keep editing"
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Save changes before leaving Edit mode?")).not.toBeInTheDocument();

    // Trigger again and test Discard (including JSON.parse catch defensive path)
    fireEvent.keyDown(window, { key: "e" });
    const parseSpy = vi.spyOn(JSON, "parse").mockImplementationOnce(() => {
      throw new Error("corrupt snapshot");
    });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    parseSpy.mockRestore();
    expect(screen.queryByText("Edit Presentation")).not.toBeInTheDocument();

    // Re-enter edit mode, change structure & make active contentEditable focused, then Save via prompt with fake timers
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "More slides" }));
    expect(screen.getByText(/Also splits at sub-headings/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Manual breaks" }));
    expect(screen.getByText(/Only starts a new slide/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "By section" }));

    // Focus an editable element so handleSaveEdits calls activeEl.blur()
    const titleToFocus = screen.getByRole("heading", { level: 1 }) || stageEl.querySelector("[contenteditable='true']")!;
    Object.defineProperty(titleToFocus, "isContentEditable", { configurable: true, get: () => true });
    titleToFocus.focus();
    // Simulate localStorage.setItem throwing during save
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota full");
    });

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await act(async () => {
      vi.advanceTimersByTime(10);
    });
    expect(screen.getByText("Saved")).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.queryByText("Edit Presentation")).not.toBeInTheDocument();
    setItemSpy.mockRestore();
  });

  it("handles AI Executive Deck loading, disabled, 503 reset, generic error, success, language switch & regenerate", async () => {
    let resolveDeck!: (val: unknown) => void;
    const postSpy = vi.spyOn(api, "post").mockImplementation(
      () => new Promise((res) => { resolveDeck = res; }),
    );

    // 1. Test allowAiDeck=false hides AI Summary button
    const first = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="No AI"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug={null}
        allowAiDeck={false}
      />,
    );
    fireEvent.keyDown(window, { key: "e" });
    expect(screen.queryByRole("button", { name: "AI Summary" })).not.toBeInTheDocument();
    first.unmount();

    // 2. Test aiStatus enabled=false -> AiNotSetUp & "Use standard slides"
    resetAiStatus();
    vi.spyOn(api, "get").mockResolvedValueOnce({ enabled: false, can_configure: true });
    const second = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Disabled AI"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="disabled-ai"
      />,
    );
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "AI Summary" }));
    expect(await screen.findByText(/Use standard slides/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use standard slides" }));
    second.unmount();

    // 3. Test AI enabled -> pending -> 503 error resets AI status
    resetAiStatus();
    vi.spyOn(api, "get").mockResolvedValue({ enabled: true, can_configure: true });
    postSpy.mockRejectedValueOnce(new ApiError(503, "ai_disabled", "AI is not enabled on this server"));
    const third = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="AI 503"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="ai-503"
      />,
    );
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "AI Summary" }));
    expect(await screen.findByRole("button", { name: "Use standard slides" })).toBeInTheDocument();
    third.unmount();

    // 4. Test AI generic error (non-Error rejection) + Retry + Pending spinner + Success
    resetAiStatus();
    postSpy.mockRejectedValueOnce("raw failure");
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="AI Flow"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="ai-flow"
      />,
    );
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "AI Summary" }));

    expect(await screen.findByText("Could not generate AI slides. Please try again.")).toBeInTheDocument();

    // Retry while pending -> shows loading state -> resolve with slides (including section with subtitle)
    postSpy.mockImplementationOnce(() => new Promise((res) => { resolveDeck = res; }));
    fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
    expect(screen.getByText("Condensing page into executive slides…")).toBeInTheDocument();

    await act(async () => {
      resolveDeck({
        slides: [
          {
            title: "Executive Overview",
            subtitle: "AI Subtitle",
            bullets: ["Point 1", "Point 2"],
            speaker_notes: "Say hi.",
            layout: "bullets",
          },
          {
            title: "Section Slide",
            subtitle: "Section Subtext",
            bullets: [],
            layout: "section",
          },
        ],
        cached: false,
        too_short: false,
      });
    });

    // Cover slide shows AI Summary badge
    expect(screen.getAllByText("AI Summary").length).toBeGreaterThanOrEqual(2);

    // Switch language: clicking active "Page language" is no-op, clicking "VI" & "EN" calls post, clicking Regenerate calls post
    postSpy.mockResolvedValue({
      slides: [
        {
          title: "VI Overview",
          subtitle: "VI Sub",
          bullets: ["VI Point"],
          layout: "bullets",
        },
        {
          title: "Section Slide",
          subtitle: "Section Subtext",
          bullets: [],
          layout: "section",
        },
      ],
      cached: false,
      too_short: false,
    });
    const prevCalls = postSpy.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Page language" }));
    expect(postSpy.mock.calls.length).toBe(prevCalls);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "VI" }));
    });
    expect(postSpy.mock.calls.length).toBe(prevCalls + 1);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Regenerate AI slides" }));
    });
    expect(postSpy.mock.calls.length).toBe(prevCalls + 2);

    // Navigate to AI Section slide with subtitle
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Section Subtext")).toBeInTheDocument();

    // Save edits while granularity === "ai" (saves "standard" fallback to localStorage)
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    const stored = JSON.parse(window.localStorage.getItem("wikihub.present.deck:ENG:ai-flow") || "{}");
    expect(stored.granularity).toBe("standard");
  });

  it("goes back to the page's own slides after AI slides fail", async () => {
    vi.spyOn(api, "post").mockRejectedValue(new Error("Model timed out"));
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="AI fallback"
        content={sampleHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="ai-fallback"
      />,
    );
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.click(screen.getByRole("button", { name: "AI Summary" }));
    expect(await screen.findByText("Model timed out")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use standard slides" }));
    expect(screen.queryByText("Model timed out")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "AI fallback" })).toBeInTheDocument();
  });
});
