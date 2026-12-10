import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PagePresentationModal } from "@/components/pages/page-presentation-modal";
import { resetAiStatus } from "@/lib/ai-summary";
import { api } from "@/lib/api-client";

const navHtml = `
  <p>Intro lead</p>
  <h2>Section Alpha</h2>
  <ul>
    <li>First bullet</li>
    <li>Second bullet</li>
    <li>Third bullet</li>
  </ul>
  <div data-callout data-type="note"><p>Auto extracted note 1</p></div>
  <h2>Section Beta Empty</h2>
  <h2>Section Gamma</h2>
  <p>Gamma body</p>
  <h2>Section Delta</h2>
  <p>Delta body</p>
  <h2>Section Epsilon</h2>
  <p>Epsilon body</p>
  <h2>Section Zeta</h2>
  <ul><li>Zeta 1</li><li>Zeta 2</li></ul>
`;

describe("PagePresentationModal — Navigation, Step Reveal, Overview, Notes Rich Editor & Escape Cascade (part 3)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAiStatus();
    vi.spyOn(api, "get").mockResolvedValue({ enabled: false, can_configure: false });
    vi.spyOn(api, "post").mockResolvedValue({ slides: [], cached: false, too_short: false });
  });

  afterEach(() => {
    vi.useRealTimers();
    document.getElementById("wikihub-frontend-slides-font")?.remove();
  });

  it("supports Step Bullet Reveal, keyboard navigation, stage click & wheel navigation", () => {
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Nav Deck"
        content={navHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="nav"
        labels={["cover-tag-1", "cover-tag-2"]}
      />,
    );

    // Enable Step Reveal via keyboard shortcut B (or dock button)
    fireEvent.keyDown(window, { key: "b" });
    expect(screen.getByRole("button", { name: /Step Reveal/ })).toHaveAttribute("aria-pressed", "true");

    // Open stageContextMenu on Cover slide (safeIndex===0, 2 label bullets, bulletReveal===true, revealedCount<=1 -> line 5256)
    const stageViewport = screen.getByRole("dialog").querySelector(".transition-colors.duration-300") as HTMLElement;
    fireEvent.contextMenu(stageViewport, { clientX: 60, clientY: 60 });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menu").parentElement!);

    // Step forward via stage click (cover -> Section Alpha)
    fireEvent.click(stageViewport, { button: 0 });
    expect(screen.getByText("Point 1 / 3")).toBeInTheDocument();

    // Clicking a button or link or non-left button inside viewport does NOT step forward
    fireEvent.click(stageViewport, { button: 2 });
    expect(screen.getByText("Point 1 / 3")).toBeInTheDocument();
    const dotBtn = screen.getByRole("button", { name: "Slide 2" });
    fireEvent.click(dotBtn);
    expect(screen.getByText("Point 1 / 3")).toBeInTheDocument();

    // Keyboard step forward through bullets -> then next slide (Section Beta Empty with 0 bullets)
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Point 2 / 3")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "PageDown" });
    expect(screen.getByText("Point 3 / 3")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: " " }); // moves to slide 2 (Section Beta Empty, 0 bullets -> revealedCount=999)
    expect(screen.getByRole("heading", { name: "Section Beta Empty" })).toBeInTheDocument();

    // Keyboard backward & Home/End
    fireEvent.keyDown(window, { key: "ArrowLeft" }); // back to Section Alpha
    expect(screen.getByText("Point 1 / 3")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "PageDown" }); // reveal bullet 2
    expect(screen.getByText("Point 2 / 3")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "PageUp" }); // back to bullet 1
    expect(screen.getByText("Point 1 / 3")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: " ", shiftKey: true }); // back to cover
    expect(screen.getByText("1 / 7")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByText("7 / 7")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Home" });
    expect(screen.getByText("1 / 7")).toBeInTheDocument();

    // Wheel navigation on viewportBoxRef
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(1000);
    fireEvent.wheel(stageViewport, { deltaY: 20 }); // sub-threshold -> steps === 0
    nowSpy.mockReturnValue(1050);
    fireEvent.wheel(stageViewport, { deltaY: 90 }); // steps === 1 with bulletReveal -> stepForward -> slide 2
    expect(screen.getByText("2 / 7")).toBeInTheDocument();
    nowSpy.mockReturnValue(1100);
    fireEvent.wheel(stageViewport, { deltaY: -90 }); // steps === -1 with bulletReveal -> stepBackward -> slide 1
    expect(screen.getByText("1 / 7")).toBeInTheDocument();

    // >200ms time gap resets acc + horizontal deltaX multi-step
    nowSpy.mockReturnValue(1500);
    fireEvent.wheel(stageViewport, { deltaX: 250, deltaY: 10 }); // steps === 3 (without stepReveal single step)
    expect(screen.getByText("4 / 7")).toBeInTheDocument();

    // Wheel is ignored while Overview or Edit mode is open
    fireEvent.keyDown(window, { key: "g" });
    nowSpy.mockReturnValue(1550);
    fireEvent.wheel(stageViewport, { deltaY: 200 });
    expect(screen.getByText("4 / 7")).toBeInTheDocument();
    nowSpy.mockRestore();

    // Close Overview via Close button, reopen via bottom dock button, click a slide card to jump
    fireEvent.click(screen.getByRole("button", { name: /Close/ }));
    fireEvent.click(screen.getByRole("button", { name: /Overview/ }));
    expect(screen.getByText("All Slides (7)")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Has speaker notes").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("3 points")).toBeInTheDocument();
    const overviewGrid = screen.getByText("All Slides (7)").closest(".z-20") as HTMLElement;
    fireEvent.click(within(overviewGrid).getByText("Section Gamma").closest("button")!);
    expect(screen.getByText("4 / 7")).toBeInTheDocument();

    // Jump to last slide (Section Zeta with 2 bullets) while bulletReveal is active so Next disabled checks revealedCount >= bullets.length (line 5274)
    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByText("Point 1 / 2")).toBeInTheDocument();
    fireEvent.contextMenu(stageViewport, { clientX: 60, clientY: 60 });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menu").parentElement!);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Point 2 / 2")).toBeInTheDocument();
    fireEvent.contextMenu(stageViewport, { clientX: 60, clientY: 60 });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menu").parentElement!);

    // Toggle Step Reveal via bottom dock button off
    fireEvent.click(screen.getByRole("button", { name: /Step Reveal/ }));
    expect(screen.getByRole("button", { name: /Step Reveal/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("handles Speaker Notes Drawer, Pacing Timer, localStorage persistence, and Rich Editor formatting & markdown lists", async () => {
    // 1. Corrupt notesStorageKey JSON is caught on open
    window.localStorage.setItem("wikihub.present.notes:ENG:notes-deck", "{corrupt");

    vi.useFakeTimers();
    const { unmount } = render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Notes Deck"
        content={navHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="notes-deck"
      />,
    );

    // Open Notes drawer via timer badge click (line 5828)
    fireEvent.click(screen.getByTitle("Click to toggle speaker notes & timer (N)"));
    expect(screen.getByText("Speaker Notes")).toBeInTheDocument();

    // Pacing timer ticks, pauses, resumes, resets
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getAllByText("00:03").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTitle("Pause pacing timer"));
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getAllByText("00:03").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTitle("Resume pacing timer"));
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getAllByText("00:04").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTitle("Reset timer"));
    expect(screen.getAllByText("00:00").length).toBeGreaterThanOrEqual(1);
    vi.useRealTimers();

    // Click "Up Next" card to jump to slide 2 (Section Alpha, has auto-extracted notes)
    fireEvent.click(screen.getByText("Slide 2").closest("button")!);
    expect(screen.getByText("Auto extracted note 1")).toBeInTheDocument();

    // Jump to last slide -> shows "End of presentation" and "No auto-extracted notes..." hint
    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByText("End of presentation")).toBeInTheDocument();
    expect(screen.getByText(/No auto-extracted notes on this slide yet/)).toBeInTheDocument();

    // SpeakerNotesRichEditor: test all formatting buttons with execCommand succeeding, empty text, and throwing
    const textbox = screen.getByRole("textbox");
    const origExec = (document as unknown as { execCommand?: (cmd: string, showUI?: boolean) => boolean }).execCommand;
    const execMock = vi.fn((cmd: string) => {
      if (cmd === "bold") {
        textbox.innerHTML = "<b>Hello</b>";
      } else if (cmd === "italic") {
        textbox.innerHTML = "";
      }
      return true;
    });
    (document as unknown as { execCommand: (cmd: string, showUI?: boolean) => boolean }).execCommand = execMock;

    fireEvent.mouseDown(screen.getByLabelText("Bold (Ctrl+B)"));
    expect(screen.getByText("Saved automatically")).toBeInTheDocument();

    // Empty text deletes custom note
    fireEvent.mouseDown(screen.getByLabelText("Italic (Ctrl+I)"));
    expect(screen.queryByText("Saved automatically")).not.toBeInTheDocument();

    // Remaining toolbar buttons + throwing execCommand catch block
    execMock.mockImplementationOnce(() => {
      throw new Error("execCommand unsupported");
    });
    fireEvent.mouseDown(screen.getByLabelText("Underline (Ctrl+U)"));
    fireEvent.mouseDown(screen.getByLabelText("Strikethrough"));
    fireEvent.mouseDown(screen.getByLabelText("Bullet list"));
    fireEvent.mouseDown(screen.getByLabelText("Numbered list"));

    // onInput with text, empty text, and localStorage.setItem throwing
    textbox.innerHTML = "<p>Manual note</p>";
    fireEvent.input(textbox);
    expect(screen.getByText("Saved automatically")).toBeInTheDocument();

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    textbox.innerHTML = "";
    fireEvent.input(textbox);
    setItemSpy.mockRestore();

    // onKeyDown markdown list auto-conversion guards & paths
    // 1) Non-space key & modifier key
    fireEvent.keyDown(textbox, { key: "a" });
    fireEvent.keyDown(textbox, { key: " ", ctrlKey: true });

    // 2) No selection / rangeCount === 0
    const getSelSpy = vi.spyOn(window, "getSelection").mockReturnValue(null);
    fireEvent.keyDown(textbox, { key: " " });
    getSelSpy.mockRestore();

    // 3) Non-text node (element node)
    const sel = window.getSelection()!;
    textbox.innerHTML = "<span>text</span>";
    let r = document.createRange();
    r.setStart(textbox, 0);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    fireEvent.keyDown(textbox, { key: " " });

    // 4) Inside <li> -> early return
    textbox.innerHTML = "<ul><li>-</li></ul>";
    const liText = textbox.querySelector("li")!.firstChild!;
    r = document.createRange();
    r.setStart(liText, 1);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    fireEvent.keyDown(textbox, { key: " " });

    // 5) Non-matching textBefore ("abc") -> early return
    textbox.innerHTML = "abc";
    r = document.createRange();
    r.setStart(textbox.firstChild!, 3);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    fireEvent.keyDown(textbox, { key: " " });

    // 6) Valid "- " bullet shortcut (execCommand succeeds -> non-empty remaining text)
    textbox.innerHTML = "-hello";
    r = document.createRange();
    r.setStart(textbox.firstChild!, 1);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    execMock.mockImplementationOnce(() => {
      textbox.innerHTML = "<ul><li>hello</li></ul>";
      return true;
    });
    fireEvent.keyDown(textbox, { key: " " });
    expect(execMock).toHaveBeenCalledWith("insertUnorderedList", false);

    // 7) Valid "1. " ordered list shortcut (execCommand throws -> empty text)
    textbox.innerHTML = "1.";
    r = document.createRange();
    r.setStart(textbox.firstChild!, 2);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    execMock.mockImplementationOnce(() => {
      throw new Error("execCommand failed");
    });
    fireEvent.keyDown(textbox, { key: " " });
    expect(execMock).toHaveBeenCalledWith("insertOrderedList", false);

    if (origExec) {
      (document as unknown as { execCommand: (cmd: string, showUI?: boolean) => boolean }).execCommand = origExec;
    }

    // Close Notes via drawer X button and reopen via N shortcut
    const notesAside = screen.getByText("Speaker Notes").closest("aside")!;
    fireEvent.click(notesAside.querySelector('button[title="Close"]')!);
    expect(screen.queryByText("Speaker Notes")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "n" });
    expect(screen.getByText("Speaker Notes")).toBeInTheDocument();

    unmount();

    // Restore valid saved notes from localStorage on fresh mount
    window.localStorage.setItem(
      "wikihub.present.notes:ENG:notes-deck",
      JSON.stringify({ "slide-0": "<p>Restored Note</p>" }),
    );
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={vi.fn()}
        title="Notes Deck"
        content={navHtml}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="notes-deck"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Notes/ }));
    expect(screen.getByText("Saved automatically")).toBeInTheDocument();
  });

  it("executes the full Escape priority cascade and Exit confirmation modal", () => {
    const onOpenChange = vi.fn();
    render(
      <PagePresentationModal
        open={true}
        onOpenChange={onOpenChange}
        title="Esc Cascade"
        content={`<h2>Chart</h2><img src="https://example.com/a.png" alt="A" />`}
        spaceName="Engineering"
        spaceKey="ENG"
        pageSlug="esc"
      />,
    );

    // 1. Laser active -> Esc turns off laser
    fireEvent.keyDown(window, { key: "l" });
    expect(screen.getByRole("button", { name: /Laser/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: /Laser/ })).toHaveAttribute("aria-pressed", "false");

    // 2. Pen active -> Esc turns off pen; Eraser active -> Esc turns off eraser first
    fireEvent.keyDown(window, { key: "d" });
    fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
    fireEvent.keyDown(window, { key: "Escape" }); // turns off eraser
    expect(screen.getByRole("button", { name: "Eraser" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.keyDown(window, { key: "Escape" }); // turns off pen
    expect(screen.getByRole("button", { name: /Draw/ })).toHaveAttribute("aria-pressed", "false");

    // 3. Edit mode + Unsaved prompt + PreviewTheme + ThemeGallery + ContextMenu + Overview + Export + SlideShow + Spotlight
    // Open Export menu -> Esc closes
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    expect(screen.getByRole("menuitem", { name: "Export HTML (.html)" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menuitem", { name: "Export HTML (.html)" })).not.toBeInTheDocument();

    // Open SlideShow menu -> Esc closes
    fireEvent.click(screen.getByRole("button", { name: /Slide Show/ }));
    expect(screen.getByRole("menuitem", { name: /Fullscreen/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menuitem", { name: /Fullscreen/ })).not.toBeInTheDocument();

    // Open Overview -> Esc closes
    fireEvent.keyDown(window, { key: "g" });
    expect(screen.getByText(/All Slides/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText(/All Slides/)).not.toBeInTheDocument();

    // Open Context Menu -> Esc closes
    const stageViewport = screen.getByRole("dialog").querySelector(".transition-colors.duration-300") as HTMLElement;
    fireEvent.contextMenu(stageViewport);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // Open Spotlight on slide 2 -> Esc closes
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.click(screen.getByTitle("Click to spotlight zoom"));
    expect(screen.getByTitle("Zoom in (+)")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTitle("Zoom in (+)")).not.toBeInTheDocument();

    // Open Edit mode -> T opens ThemeGallery -> Preview -> Esc closes Preview -> Esc closes Gallery -> dirty Esc opens UnsavedPrompt -> Esc closes UnsavedPrompt
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.keyDown(window, { key: "t" });
    fireEvent.click(screen.getByLabelText("Preview Bold Signal"));
    expect(screen.getByText(/Sample Preview/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" }); // closes previewThemeId
    expect(screen.queryByText(/Sample Preview/)).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" }); // closes themeGalleryOpen
    expect(screen.queryByText("All (12)")).not.toBeInTheDocument();

    // Change motion so edit mode is dirty, then press Esc -> opens unsavedEditPromptOpen -> Esc closes prompt -> Discard exits edit
    fireEvent.click(screen.getByRole("button", { name: "Minimal Fade" }));
    fireEvent.keyDown(window, { key: "Escape" }); // opens unsavedEditPromptOpen
    expect(screen.getByText("Save changes before leaving Edit mode?")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" }); // closes unsavedEditPromptOpen
    expect(screen.queryByText("Save changes before leaving Edit mode?")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    // Plain Escape opens exitConfirmOpen -> Escape closes it; Header Exit button opens it -> backdrop/Stay closes -> Enter confirms exit
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByText("Exit presentation?")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText("Exit presentation?")).not.toBeInTheDocument();

    // Backdrop click on exit confirm
    fireEvent.click(screen.getByLabelText("Exit presentation mode (Esc)"));
    fireEvent.click(screen.getByRole("alertdialog"));
    expect(screen.queryByText("Exit presentation?")).not.toBeInTheDocument();

    // Continue presenting button
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Continue presenting" }));
    expect(screen.queryByText("Exit presentation?")).not.toBeInTheDocument();

    // Enter key inside exitConfirmOpen exits
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // Exit button inside exitConfirmOpen exits
    onOpenChange.mockClear();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Exit" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
