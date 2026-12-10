import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  HOLIDAY_DETAILS,
  HolidayThumbnail,
} from "@/components/seasonal/holiday-details";
import { SeasonalAmbientLayer } from "@/components/seasonal/seasonal-ambient-layer";
import { BANDS } from "@/components/seasonal/seasonal-bands";
import { EdgeGlints, SidebarFoot, TopBarBand } from "@/components/seasonal/seasonal-edges";
import {
  GreetingDoodle,
  greetingStops,
} from "@/components/seasonal/seasonal-greeting-doodle";
import {
  SeasonalLoginAtmosphere,
  SeasonalLoginCardEdge,
  SeasonalLoginGreeting,
  SeasonalLoginWatermark,
  SeasonalShowcaseFoot,
} from "@/components/seasonal/seasonal-login-decor";
import {
  BalloonG,
  BatG,
  BatShape,
  BlossomG,
  BudG,
  BulbG,
  CandleG,
  CloudG,
  CloverG,
  CobwebG,
  CoinKnotG,
  ConfettiShape,
  DaisyG,
  DeadBranchG,
  DongSonG,
  EggG,
  FacetStarG,
  FloatingLanternShape,
  HeartG,
  HeartShape,
  HollyG,
  LanternG,
  LeafShape,
  LotusG,
  LotusLeafG,
  MapleLeafG,
  MapleShape,
  MeanderPattern,
  MoonG,
  MoteShape,
  MotifDefs,
  PetalShape,
  PointedPetalShape,
  PrismG,
  PumpkinG,
  RabbitG,
  RaysG,
  RoseG,
  SmallStarShape,
  SnowflakeG,
  SnowflakeShape,
  SparkleG,
  SparkleShape,
  SpiderG,
  StarLanternG,
  StarburstG,
  WheatG,
} from "@/components/seasonal/seasonal-motifs";
import { PatternLayer, ScatterPatternLayer } from "@/components/seasonal/seasonal-patterns";
import {
  SEASONAL_PRESETS,
  getSeasonalEventGreeting,
  getSeasonalGreeting,
  getSeasonalPresetMeta,
} from "@/components/seasonal/seasonal-presets";
import {
  SidebarFootScene,
  TopBarScene,
  edgeGradient,
} from "@/components/seasonal/seasonal-scenes";
import { RAIL } from "@/components/seasonal/seasonal-sidebar-overlay";
import {
  Branch,
  TEACHERS_BAND,
  TEACHERS_FOOT,
  TEACHERS_NAV_ACCENT,
  TEACHERS_PATTERN,
  TeachersCap,
  TeachersThumb,
} from "@/components/seasonal/seasonal-teachers";
import { ThumbScene } from "@/components/seasonal/seasonal-thumb-scenes";
import { LocaleProvider } from "@/lib/i18n/context";
import type { ActiveSeasonalTheme, SeasonalEffectPresetId } from "@/types/api";

const themeState = vi.hoisted(() => ({
  seasonalTheme: {
    preset: "none",
    event_id: null,
    event_name_en: null,
    event_name_vi: null,
    source: "off",
  } as ActiveSeasonalTheme,
  previewSeasonalPreset: null as SeasonalEffectPresetId | null,
  effectiveSeasonalPreset: "none" as SeasonalEffectPresetId,
}));

vi.mock("@/components/theme-color-provider", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/components/theme-color-provider")>();
  return {
    ...mod,
    useThemeSettings: () => ({
      ...mod.useThemeSettings(),
      seasonalTheme: themeState.seasonalTheme,
      previewSeasonalPreset: themeState.previewSeasonalPreset,
      effectiveSeasonalPreset: themeState.effectiveSeasonalPreset,
    }),
  };
});

const ALL_ACTIVE_PRESETS: Exclude<SeasonalEffectPresetId, "none">[] = SEASONAL_PRESETS.map(
  (p) => p.id as Exclude<SeasonalEffectPresetId, "none">,
);

beforeEach(() => {
  themeState.seasonalTheme = {
    preset: "none",
    event_id: null,
    event_name_en: null,
    event_name_vi: null,
    source: "off",
  };
  themeState.previewSeasonalPreset = null;
  themeState.effectiveSeasonalPreset = "none";
});

describe("seasonal-presets helpers", () => {
  it("resolves metadata, event greetings, and full greetings across en/vi and fallbacks", () => {
    for (const preset of SEASONAL_PRESETS) {
      expect(getSeasonalPresetMeta(preset.id)?.id).toBe(preset.id);
    }
    expect(getSeasonalPresetMeta("none")).toBeUndefined();

    expect(getSeasonalEventGreeting("christmas", "en")).toBe("Merry Christmas!");
    expect(getSeasonalEventGreeting("christmas", "vi")).toBe("Giáng sinh an lành!");
    expect(getSeasonalEventGreeting("nonexistent", "en")).toBeNull();
    expect(getSeasonalEventGreeting(null, "vi")).toBeNull();

    expect(
      getSeasonalGreeting({
        eventId: null,
        preset: "none",
        eventNameEn: "Ignored",
        eventNameVi: "Bỏ qua",
        locale: "en",
      }),
    ).toBe("");

    // Known eventId wins in both locales.
    expect(
      getSeasonalGreeting({
        eventId: "womens_day",
        preset: "floral_pink",
        eventNameEn: "Custom",
        eventNameVi: "Tuỳ chỉnh",
        locale: "vi",
      }),
    ).toContain("8/3");
    expect(
      getSeasonalGreeting({
        eventId: "womens_day",
        preset: "floral_pink",
        eventNameEn: "Custom",
        eventNameVi: "Tuỳ chỉnh",
        locale: "en",
      }),
    ).toContain("Women's Day");

    // Unknown eventId falls back to custom event names (with single-language fallback).
    expect(
      getSeasonalGreeting({
        eventId: "custom_1",
        preset: "kids_party",
        eventNameEn: "Company Day",
        eventNameVi: "Ngày Công ty",
        locale: "vi",
      }),
    ).toBe("Ngày Công ty");
    expect(
      getSeasonalGreeting({
        eventId: "custom_1",
        preset: "kids_party",
        eventNameEn: "Company Day",
        eventNameVi: null,
        locale: "vi",
      }),
    ).toBe("Company Day");
    expect(
      getSeasonalGreeting({
        eventId: "custom_1",
        preset: "kids_party",
        eventNameEn: "Company Day",
        eventNameVi: "Ngày Công ty",
        locale: "en",
      }),
    ).toBe("Company Day");
    expect(
      getSeasonalGreeting({
        eventId: "custom_1",
        preset: "kids_party",
        eventNameEn: null,
        eventNameVi: "Chỉ tiếng Việt",
        locale: "en",
      }),
    ).toBe("Chỉ tiếng Việt");

    // No eventId or custom names falls back to PRESET_GREETINGS.
    for (const preset of ALL_ACTIVE_PRESETS) {
      expect(
        getSeasonalGreeting({
          eventId: null,
          preset,
          eventNameEn: null,
          eventNameVi: null,
          locale: "vi",
        }),
      ).not.toBe("");
      expect(
        getSeasonalGreeting({
          eventId: null,
          preset,
          eventNameEn: null,
          eventNameVi: null,
          locale: "en",
        }),
      ).not.toBe("");
    }
  });
});

describe("seasonal-motifs & seasonal-teachers & seasonal-bands", () => {
  it("renders every motif, variant prop, and ambient particle shape", () => {
    const { container } = render(
      <div>
        <svg viewBox="0 0 400 400">
          <MotifDefs u="m1" />
          <MeanderPattern id="m1-meander" />
          <BlossomG u="m1" kind="peach" x={10} y={10} />
          <BlossomG u="m1" kind="apricot" x={30} y={10} />
          <BudG u="m1" kind="peach" x={50} y={10} />
          <BudG u="m1" kind="apricot" x={70} y={10} />
          <RoseG u="m1" tint={0} />
          <RoseG u="m1" tint={1} />
          <RoseG u="m1" tint={2} />
          <LotusG u="m1" />
          <LotusG u="m1" bronze />
          <LotusLeafG u="m1" />
          <LanternG u="m1" />
          <LanternG u="m1" orange glow={false} />
          <StarLanternG u="m1" />
          <CoinKnotG u="m1" />
          <FacetStarG u="m1" />
          <RaysG />
          <SnowflakeG />
          <HollyG u="m1" />
          <BulbG x={10} y={20} color="#ef4444" />
          <StarburstG />
          <SparkleG />
          <DongSonG u="m1" />
          <CandleG u="m1" />
          <MoonG u="m1" />
          <MoonG u="m1" violet r={20} />
          <CloudG u="m1" />
          <RabbitG u="m1" />
          <PumpkinG u="m1" />
          <CobwebG />
          <CobwebG size={40} flip o={0.5} />
          <SpiderG cls="spider-anim" />
          <BatG />
          <DeadBranchG />
          <PrismG u="m1" />
          <PrismG u="m1" compass={false} />
          <HeartG u="m1" />
          <HeartG u="m1" fill="#fb7185" />
          <CloverG u="m1" />
          <CloverG u="m1" stem={false} />
          <EggG tone={0} />
          <EggG tone={1} />
          <EggG tone={2} />
          <EggG tone={3} />
          <DaisyG />
          <BalloonG />
          <MapleLeafG />
          <WheatG />
          <Branch from={[0, 20]} ctrl={[20, 0]} to={[40, 20]} />
          <TeachersCap />
          <TeachersThumb u="m1" />
          {TEACHERS_BAND.draw()}
          {TEACHERS_PATTERN.draw()}
          {TEACHERS_FOOT.draw()}
        </svg>
        <PetalShape fill="#f472a0" edge="#be185d" size={16} />
        <PointedPetalShape fill="#f6a8cc" edge="#c2417f" size={16} />
        <SnowflakeShape size={18} />
        <SparkleShape size={12} color="#fde047" />
        <ConfettiShape size={12} color="#ef4444" />
        <SmallStarShape size={14} fill="#f5b50a" />
        <MoteShape size={8} color="#38bdf8" />
        <MoteShape size={12} color="#22d3ee" ring />
        <FloatingLanternShape size={16} />
        <BatShape size={20} />
        <HeartShape size={16} fill="#e11d48" />
        <LeafShape size={14} fill="#4ade80" />
        <MapleShape size={18} fill="#dc3c14" />
      </div>,
    );

    expect(TEACHERS_NAV_ACCENT).toContain("<path");
    expect(container.querySelectorAll("svg").length).toBeGreaterThan(10);
  });

  it("renders every band configuration in BANDS", () => {
    const { container } = render(
      <svg>
        <MotifDefs u="b1" />
        {Object.entries(BANDS).map(([id, band]) => (
          <g key={id} data-band={id}>
            {band?.draw("b1")}
          </g>
        ))}
      </svg>,
    );
    expect(container.querySelectorAll("[data-band]").length).toBe(Object.keys(BANDS).length);
  });
});

describe("seasonal-edges, seasonal-patterns, seasonal-scenes, seasonal-thumb-scenes, holiday-details", () => {
  it.each(ALL_ACTIVE_PRESETS)(
    "renders TopBarBand, SidebarFoot, TopBarScene, SidebarFootScene, ThumbScene, PatternLayer, ScatterPatternLayer, and HolidayThumbnail for %s",
    (preset) => {
      const { container } = render(
        <div className="relative">
          <TopBarBand preset={preset} u={`u-${preset}`} />
          <SidebarFoot preset={preset} u={`f-${preset}`} collapsed={false} />
          <SidebarFoot preset={preset} u={`fc-${preset}`} collapsed />
          <EdgeGlints count={4} bottom={6} />
          <TopBarScene preset={preset} />
          <SidebarFootScene preset={preset} collapsed={false} />
          <SidebarFootScene preset={preset} collapsed />
          <PatternLayer preset={preset} stroke="#0ea5e9" drift="x" />
          <PatternLayer preset={preset} stroke="#0ea5e9" drift="y" />
          <PatternLayer preset={preset} stroke="#0ea5e9" drift="none" />
          <ScatterPatternLayer preset={preset} stroke="#0ea5e9" drift="x" />
          <ScatterPatternLayer preset={preset} stroke="#0ea5e9" drift="none" />
          <ThumbScene preset={preset} />
          <HolidayThumbnail preset={preset} label={`Thumb ${preset}`} />
        </div>,
      );
      expect(container.querySelectorAll("svg").length).toBeGreaterThan(0);
      expect(screen.getByRole("img", { name: `Thumb ${preset}` })).toBeInTheDocument();
    },
  );

  it("handles none/unknown presets and gradient/doodle edge fallbacks", () => {
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <TopBarBand preset="none" u="u-none" />
        <SidebarFoot preset="none" u="f-none" collapsed={false} />
        <TopBarScene preset="none" />
        <SidebarFootScene preset="none" />
        <PatternLayer preset="none" stroke="#000" />
        <ScatterPatternLayer preset="none" stroke="#000" />
        <ThumbScene preset="none" />
        <HolidayThumbnail preset="none" label="Fallback Thumb" />
        <GreetingDoodle preset="none" side="lead" />
        <GreetingDoodle preset="memorial_candle" side="trail" />
      </LocaleProvider>,
    );

    expect(screen.getByRole("img", { name: "Fallback Thumb" })).toBeInTheDocument();
    expect(container.querySelector("[data-greeting-doodle]")).toBeNull();
    expect(edgeGradient("christmas", "90deg")).toContain("linear-gradient(90deg");
    expect(edgeGradient("teachers_day", "180deg")).toContain("#22d3ee");

    expect(greetingStops("none")).toEqual([]);
    expect(greetingStops("christmas").length).toBeGreaterThan(0);
    // teachers_day is absent from EDGE_STOPS and falls back to RAIL[preset].edge
    expect(greetingStops("teachers_day")).toEqual([
      RAIL.teachers_day.edge[0],
      RAIL.teachers_day.edge[1],
      RAIL.teachers_day.edge[0],
    ]);
    expect(greetingStops("unknown_preset" as SeasonalEffectPresetId)).toEqual([]);
    expect(Object.keys(HOLIDAY_DETAILS).length).toBeGreaterThan(15);
  });
});

describe("seasonal-ambient-layer", () => {
  it.each(ALL_ACTIVE_PRESETS)("renders ambient particles (or solemn null) for %s", (preset) => {
    const { container } = render(<SeasonalAmbientLayer preset={preset} contained />);
    if (preset === "memorial_candle") {
      expect(container).toBeEmptyDOMElement();
    } else {
      expect(container.firstChild).toHaveClass("absolute");
    }
  });

  it("reads preset from context when omitted, supports uncontained mode, and skips invalid/none presets", () => {
    const { container, rerender } = render(<SeasonalAmbientLayer />);
    expect(container).toBeEmptyDOMElement();

    themeState.effectiveSeasonalPreset = "christmas";
    rerender(<SeasonalAmbientLayer />);
    expect(container.firstChild).toHaveClass("fixed");

    rerender(<SeasonalAmbientLayer preset={"unknown" as SeasonalEffectPresetId} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("seasonal-login-decor", () => {
  it("renders login decor from context in uncontained mode and handles missing RAIL tint gracefully", () => {
    themeState.effectiveSeasonalPreset = "christmas";
    themeState.seasonalTheme = {
      preset: "christmas",
      event_id: "christmas",
      event_name_en: "Christmas",
      event_name_vi: "Giáng sinh",
      source: "manual",
    };

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <SeasonalLoginAtmosphere />
        <SeasonalLoginCardEdge />
        <SeasonalShowcaseFoot />
        <SeasonalLoginGreeting />
        <SeasonalLoginWatermark />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("seasonal-login-wash")).toHaveClass("fixed");
    expect(screen.getByTestId("seasonal-login-edge")).toBeInTheDocument();
    expect(screen.getByTestId("seasonal-login-foot")).toBeInTheDocument();
    expect(screen.getByTestId("seasonal-login-greeting")).toHaveTextContent("Merry Christmas!");
    expect(screen.getByTestId("seasonal-login-watermark")).toBeInTheDocument();
    expect(container.querySelector(".fixed.z-\\[5\\]")).not.toBeNull();

    // Cover fallback when RAIL[preset].tint is empty.
    const originalTint = RAIL.christmas.tint;
    RAIL.christmas.tint = "";
    try {
      const { container: noTintContainer } = render(
        <LocaleProvider initialLocale="en">
          <SeasonalLoginAtmosphere preset="christmas" contained />
          <SeasonalLoginGreeting preset="christmas" />
        </LocaleProvider>,
      );
      expect(noTintContainer.querySelector('[data-testid="seasonal-login-wash"]')).toBeNull();
      const greeting = noTintContainer.querySelector('[data-testid="seasonal-login-greeting"]')!;
      expect(greeting.querySelector("span")?.getAttribute("style")).toContain("var(--primary)");
    } finally {
      RAIL.christmas.tint = originalTint;
    }
  });
});
