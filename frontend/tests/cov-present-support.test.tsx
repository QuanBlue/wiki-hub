import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PresenterViewHeader,
  PresenterViewRightPanel,
} from "@/components/pages/presenter-dual-view";
import {
  SAMPLE_PREVIEW_SLIDE_COUNT,
  SAMPLE_PREVIEW_TABS,
  ThemeSampleSlideContent,
} from "@/components/pages/theme-sample-slides";
import {
  FRONTEND_SLIDE_THEMES,
  getSlideThemeById,
} from "@/lib/frontend-slides-themes";
import type { PresentationSlide } from "@/lib/page-presentation";

function makeSlide(overrides: Partial<PresentationSlide> = {}): PresentationSlide {
  return {
    id: "slide-1",
    index: 1,
    title: "Architecture Overview",
    eyebrow: "Engineering (ENG)",
    layout: "standard",
    bodyHtml: "<p>Core components</p>",
    bullets: ["<b>FastAPI</b> gateway", "PostgreSQL storage", "Redis cache", "MinIO object store"],
    visuals: [],
    speakerNotes: ["Mention multi-region failover SLA."],
    density: "medium",
    ...overrides,
  };
}

describe("ThemeSampleSlideContent", () => {
  it("exports all 7 preview tabs matching SAMPLE_PREVIEW_SLIDE_COUNT", () => {
    expect(SAMPLE_PREVIEW_SLIDE_COUNT).toBe(7);
    expect(SAMPLE_PREVIEW_TABS.map((t) => t.idx)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("renders all 7 sample slides in both English and Vietnamese locales", () => {
    const defaultTheme = getSlideThemeById("electric-studio");

    for (const tab of SAMPLE_PREVIEW_TABS) {
      const enView = render(
        <ThemeSampleSlideContent
          theme={defaultTheme}
          slideIndex={tab.idx}
          locale="en"
        />,
      );
      expect(enView.container.textContent).toContain(`0${tab.idx + 1} / 07`);
      enView.unmount();

      const viView = render(
        <ThemeSampleSlideContent
          theme={defaultTheme}
          slideIndex={tab.idx}
          locale="vi"
        />,
      );
      expect(viView.container.textContent).toContain(`0${tab.idx + 1} / 07`);
      viView.unmount();
    }
  });

  it("renders theme-specific styling across all 12 curated presets on cover slide", () => {
    for (const theme of FRONTEND_SLIDE_THEMES) {
      const { container, unmount } = render(
        <ThemeSampleSlideContent theme={theme} slideIndex={0} locale="en" />,
      );
      if (theme.id === "bold-signal") {
        expect(container.querySelector(".shadow-xl")).not.toBeNull();
      }
      if (theme.id === "terminal-green") {
        expect(container.textContent).toContain(">_ Platform Architecture Strategy 2026");
      } else {
        expect(container.textContent).toContain("Platform Architecture Strategy 2026");
      }
      unmount();
    }
  });

  it("renders cover slide special branches in Vietnamese for bold-signal and terminal-green", () => {
    const boldView = render(
      <ThemeSampleSlideContent
        theme={getSlideThemeById("bold-signal")}
        slideIndex={0}
        locale="vi"
      />,
    );
    expect(boldView.container.textContent).toContain("Chiến lược Kiến trúc Nền tảng 2026");
    expect(boldView.container.textContent).toContain("#KiếnTrúc");
    boldView.unmount();

    const termView = render(
      <ThemeSampleSlideContent
        theme={getSlideThemeById("terminal-green")}
        slideIndex={0}
        locale="vi"
      />,
    );
    expect(termView.container.textContent).toContain(">_ Chiến lược Kiến trúc Nền tảng 2026");
    termView.unmount();
  });

  it("renders expected content for agenda, highlights, diagram, comparison, table/code, and timeline slides", () => {
    const theme = getSlideThemeById("notebook-tabs");

    const agenda = render(
      <ThemeSampleSlideContent theme={theme} slideIndex={1} locale="en" />,
    );
    expect(agenda.getByText("Agenda & Discussion Flow")).toBeInTheDocument();
    expect(agenda.getByText("Hybrid Search Architecture")).toBeInTheDocument();
    agenda.unmount();

    const highlights = render(
      <ThemeSampleSlideContent theme={theme} slideIndex={2} locale="vi" />,
    );
    expect(highlights.getByText("Mục tiêu Cốt lõi & Chỉ số Đạt được")).toBeInTheDocument();
    expect(highlights.getByText("99.95%")).toBeInTheDocument();
    highlights.unmount();

    const diagram = render(
      <ThemeSampleSlideContent theme={theme} slideIndex={3} locale="en" />,
    );
    expect(diagram.getByText("Data Pipeline & Semantic Search Flow")).toBeInTheDocument();
    expect(diagram.getByText("Postgres + pgvector")).toBeInTheDocument();
    diagram.unmount();

    const compare = render(
      <ThemeSampleSlideContent theme={theme} slideIndex={4} locale="vi" />,
    );
    expect(compare.getByText("Trước đây")).toBeInTheDocument();
    expect(compare.getByText("Với WikiHub")).toBeInTheDocument();
    compare.unmount();

    const tableCode = render(
      <ThemeSampleSlideContent theme={theme} slideIndex={5} locale="en" />,
    );
    expect(tableCode.getByText("Delivery Matrix & Quick Deploy")).toBeInTheDocument();
    expect(tableCode.getByText("Confluence Space Migration")).toBeInTheDocument();
    tableCode.unmount();

    const timeline = render(
      <ThemeSampleSlideContent theme={theme} slideIndex={6} locale="vi" />,
    );
    expect(timeline.getByText("Các Cột mốc 2026 & Bước Tiếp theo")).toBeInTheDocument();
    expect(timeline.getByText("Q&A • Cảm ơn")).toBeInTheDocument();
    timeline.unmount();
  });
});

describe("PresenterViewHeader", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("displays elapsed timer, updates wall clock on interval, and handles timer and action buttons", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 26, 9, 15, 0));

    const onToggleTimer = vi.fn();
    const onResetTimer = vi.fn();
    const onReopenAudienceWindow = vi.fn();
    const onEndSlideShow = vi.fn();

    const { rerender, unmount } = render(
      <PresenterViewHeader
        title="Platform Deck"
        timerSeconds={125}
        timerRunning={true}
        onToggleTimer={onToggleTimer}
        onResetTimer={onResetTimer}
        audienceConnected={false}
        onReopenAudienceWindow={onReopenAudienceWindow}
        onEndSlideShow={onEndSlideShow}
      />,
    );

    expect(screen.getByText("Presenter View")).toBeInTheDocument();
    expect(screen.getByText("— Platform Deck")).toBeInTheDocument();
    expect(screen.getByText("02:05")).toBeInTheDocument();
    expect(screen.getByText("Audience Screen")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(15_000);
    });

    fireEvent.click(screen.getByTitle("Pause pacing timer"));
    expect(onToggleTimer).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTitle("Reset timer"));
    expect(onResetTimer).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTitle(/Drag the Audience window/));
    expect(onReopenAudienceWindow).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /End Slide Show/i }));
    expect(onEndSlideShow).toHaveBeenCalledTimes(1);

    rerender(
      <PresenterViewHeader
        title="Platform Deck"
        timerSeconds={0}
        timerRunning={false}
        onToggleTimer={onToggleTimer}
        onResetTimer={onResetTimer}
        audienceConnected={true}
        onReopenAudienceWindow={onReopenAudienceWindow}
        onEndSlideShow={onEndSlideShow}
      />,
    );

    expect(screen.getByText("00:00")).toBeInTheDocument();
    expect(screen.getByTitle("Resume pacing timer")).toBeInTheDocument();
    expect(screen.getByText("Audience screen synced")).toBeInTheDocument();

    unmount();
  });
});

describe("PresenterViewRightPanel", () => {
  it("renders next slide bullets, strips HTML tags, handles goNext click, and clamps speaker note font size", () => {
    const theme = getSlideThemeById("swiss-modern");
    const onGoNext = vi.fn();
    const currentSlide = makeSlide({
      speakerNotes: ["First cue", "Second cue"],
    });
    const nextSlide = makeSlide({
      id: "slide-2",
      index: 2,
      title: "Deployment Plan",
      eyebrow: "",
      layout: "split",
      bullets: [
        "<strong>Docker</strong> Compose",
        "Zero <em>downtime</em>",
        "Health checks",
        "Fourth bullet omitted",
      ],
    });

    render(
      <PresenterViewRightPanel
        title="Q4 Rollout"
        currentIndex={0}
        totalSlides={3}
        currentSlide={currentSlide}
        nextSlide={nextSlide}
        theme={theme}
        onGoNext={onGoNext}
        notesEditor={<div data-testid="notes-editor">Editor</div>}
      />,
    );

    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(screen.getByText("split")).toBeInTheDocument();
    expect(screen.getByText("Deployment Plan")).toBeInTheDocument();
    expect(screen.getByText("Docker Compose")).toBeInTheDocument();
    expect(screen.getByText("Zero downtime")).toBeInTheDocument();
    expect(screen.getByText("Health checks")).toBeInTheDocument();
    expect(screen.queryByText("Fourth bullet omitted")).not.toBeInTheDocument();

    expect(screen.getByText("First cue")).toBeInTheDocument();
    expect(screen.getByText("Second cue")).toBeInTheDocument();
    expect(screen.getByTestId("notes-editor")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Deployment Plan/i }));
    expect(onGoNext).toHaveBeenCalledTimes(1);

    const smallerBtn = screen.getByRole("button", { name: "Decrease note font size" });
    const largerBtn = screen.getByRole("button", { name: "Increase note font size" });

    expect(screen.getByText("14px")).toBeInTheDocument();
    fireEvent.click(smallerBtn);
    expect(screen.getByText("12px")).toBeInTheDocument();
    fireEvent.click(smallerBtn);
    expect(screen.getByText("11px")).toBeInTheDocument();
    fireEvent.click(smallerBtn);
    expect(screen.getByText("11px")).toBeInTheDocument();

    for (let i = 0; i < 10; i++) {
      fireEvent.click(largerBtn);
    }
    expect(screen.getByText("26px")).toBeInTheDocument();
  });

  it("renders next slide subtitle fallback, no-subtitle next slide, and end-of-deck without speaker notes", () => {
    const theme = getSlideThemeById("paper-ink");
    const emptyNotesSlide = makeSlide({ speakerNotes: [] });

    const { rerender } = render(
      <PresenterViewRightPanel
        title="Q4 Rollout"
        currentIndex={1}
        totalSlides={3}
        currentSlide={emptyNotesSlide}
        nextSlide={makeSlide({
          id: "slide-3",
          title: "Closing",
          eyebrow: "Summary",
          bullets: [],
          subtitle: "Key takeaways for leadership",
        })}
        theme={theme}
        onGoNext={vi.fn()}
        notesEditor={<textarea aria-label="Custom notes" />}
      />,
    );

    expect(screen.getByText("Summary")).toBeInTheDocument();
    expect(screen.getByText("Key takeaways for leadership")).toBeInTheDocument();
    expect(screen.getByLabelText("Custom notes")).toBeInTheDocument();

    rerender(
      <PresenterViewRightPanel
        title="Q4 Rollout"
        currentIndex={1}
        totalSlides={3}
        currentSlide={emptyNotesSlide}
        nextSlide={makeSlide({
          id: "slide-3",
          title: "Blank Next",
          bullets: [],
          subtitle: undefined,
        })}
        theme={theme}
        onGoNext={vi.fn()}
        notesEditor={<textarea aria-label="Custom notes" />}
      />,
    );
    expect(screen.getByText("Blank Next")).toBeInTheDocument();

    rerender(
      <PresenterViewRightPanel
        title="Q4 Rollout"
        currentIndex={2}
        totalSlides={3}
        currentSlide={emptyNotesSlide}
        nextSlide={null}
        theme={theme}
        onGoNext={vi.fn()}
        notesEditor={<textarea aria-label="Custom notes" />}
      />,
    );
    expect(screen.getByText("End of presentation")).toBeInTheDocument();
  });
});
