import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { navAccentImage } from "@/components/seasonal/seasonal-nav-accent";
import { SeasonalSidebarOverlay } from "@/components/seasonal/seasonal-sidebar-overlay";
import {
  SeasonalTopBarGreeting,
  SeasonalTopBarOverlay,
} from "@/components/seasonal/seasonal-topbar-overlay";
import { LocaleProvider } from "@/lib/i18n/context";
import type { SeasonalEffectPresetId } from "@/types/api";

const PRESETS: Exclude<SeasonalEffectPresetId, "none">[] = [
  "christmas", "lunar_new_year", "new_year", "national_red_gold", "heritage_gold", "lotus_gold",
  "floral_pink", "mid_autumn", "halloween", "blue_neon", "memorial_candle", "valentine",
  "spring_green", "easter", "kids_party", "teachers_day", "autumn_harvest",
];

describe("holiday chrome", () => {
  it("keeps the sidebar plain: only the selected-row style, no watermark or scenery", () => {
    const { container } = render(
      <nav className="relative">
        <SeasonalSidebarOverlay preset="lunar_new_year" />
      </nav>,
    );
    const rail = container.querySelector("[data-wh-rail]")!;
    expect(rail.querySelector("style")?.textContent).toContain('[aria-current="page"]');
    expect(rail.querySelector("svg")).toBeNull();
  });

  it("puts the sunken watermark on the top bar", () => {
    const { container } = render(<SeasonalTopBarOverlay preset="lunar_new_year" />, {
      wrapper: LocaleProvider,
    });
    expect(container.querySelector("[data-topbar-watermark] [data-scatter-pattern] pattern")).not.toBeNull();
  });

  it.each(PRESETS)("dresses the %s greeting with doodles", (preset) => {
    const { container } = render(<SeasonalTopBarGreeting preset={preset} alwaysVisible />, {
      wrapper: LocaleProvider,
    });
    const greeting = container.querySelector("[data-seasonal-greeting]")!;
    expect(greeting.textContent).not.toBe("");
    const doodles = greeting.querySelectorAll("[data-greeting-doodle]");
    expect(doodles.length).toBe(preset === "memorial_candle" ? 1 : 2);
  });

  it("keeps the remembrance doodle still", () => {
    const { container } = render(
      <SeasonalTopBarGreeting preset="memorial_candle" alwaysVisible />,
      { wrapper: LocaleProvider },
    );
    const g = container.querySelector("[data-greeting-doodle] > g")!;
    expect(g.getAttribute("class") ?? "").not.toMatch(/wh-seasonal-(bob|leaf|pulse|spin)/);
  });

  it("hides the greeting on narrow screens unless told to keep it", () => {
    const { container, rerender } = render(<SeasonalTopBarGreeting preset="christmas" />, {
      wrapper: LocaleProvider,
    });
    const greeting = () => container.querySelector("[data-seasonal-greeting]");
    expect(greeting()).toHaveClass("hidden", "lg:inline-flex");
    rerender(<SeasonalTopBarGreeting preset="christmas" alwaysVisible />);
    expect(greeting()).toHaveClass("inline-flex");
    expect(greeting()).not.toHaveClass("hidden");
  });

  it("keeps the remembrance watermark still, and lets the others drift", () => {
    const { container, rerender } = render(<SeasonalTopBarOverlay preset="christmas" />, {
      wrapper: LocaleProvider,
    });
    const drifting = () =>
      container.querySelector('[data-topbar-watermark] [class*="wh-seasonal-tile-drift"]');
    expect(drifting()).not.toBeNull();
    rerender(<SeasonalTopBarOverlay preset="memorial_candle" />);
    expect(container.querySelector("[data-topbar-watermark] pattern")).not.toBeNull();
    expect(drifting()).toBeNull();
  });

  it("leaves the chrome plain for a decoration from a newer server", () => {
    const unknown = "from_a_newer_server" as SeasonalEffectPresetId;
    const { container } = render(
      <>
        <SeasonalTopBarOverlay preset={unknown} />
        <SeasonalSidebarOverlay preset={unknown} />
      </>,
      { wrapper: LocaleProvider },
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("draws the small accent on the selected row only while the sidebar has room for it", () => {
    const { container, rerender } = render(<SeasonalSidebarOverlay preset="christmas" />);
    const style = () => container.querySelector("[data-wh-rail] style")!.textContent;
    expect(style()).toContain("data:image/svg+xml");
    rerender(<SeasonalSidebarOverlay preset="christmas" collapsed />);
    expect(style()).not.toContain("data:image/svg+xml");
    expect(style()).toContain('[aria-current="page"]');
  });

  it("has no accent for a preset without one", () => {
    expect(navAccentImage("christmas")).toMatch(/^url\("data:image\/svg/);
    expect(navAccentImage("none")).toBeNull();
  });
});
