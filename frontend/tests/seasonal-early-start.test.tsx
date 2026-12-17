import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SeasonalThemeSettingsPanel } from "@/components/admin/seasonal-theme-settings";
import { UpcomingHolidaysCard } from "@/components/home/upcoming-holidays-card";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  ActiveSeasonalTheme,
  SeasonalCalendarEntry,
  SeasonalEventItem,
  SeasonalThemeSettings,
  UpcomingSeasonalReminder,
} from "@/types/api";

const AUTO_NONE: ActiveSeasonalTheme = {
  preset: "none",
  event_id: null,
  event_name_en: null,
  event_name_vi: null,
  source: "auto",
};

const themeState = vi.hoisted(() => ({
  seasonalTheme: null as unknown as ActiveSeasonalTheme,
  setSeasonalTheme: vi.fn(),
}));

vi.mock("@/components/theme-color-provider", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/components/theme-color-provider")>();
  return {
    ...mod,
    useThemeSettings: () => ({
      ...mod.useThemeSettings(),
      seasonalTheme: themeState.seasonalTheme,
      setSeasonalTheme: themeState.setSeasonalTheme,
    }),
  };
});

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const CHRISTMAS_EARLY: ActiveSeasonalTheme = {
  preset: "christmas",
  event_id: "christmas",
  event_name_en: "Christmas",
  event_name_vi: "Giáng sinh",
  source: "auto",
  started_early: true,
};

function reminder(overrides: Partial<UpcomingSeasonalReminder> = {}): UpcomingSeasonalReminder {
  return {
    event_id: "christmas",
    occurrence_key: "christmas:2026",
    name_en: "Christmas",
    name_vi: "Giáng sinh",
    preset: "christmas",
    event_date: "2026-12-25",
    starts_on: "2026-12-20",
    ends_on: "2026-12-26",
    days_until: 3,
    auto_activate: true,
    ...overrides,
  };
}

function christmasEvent(): SeasonalEventItem {
  return {
    id: "christmas",
    builtin: true,
    name_en: "Christmas",
    name_vi: "Giáng sinh",
    preset: "christmas",
    calendar_type: "solar",
    event_month: 12,
    event_day: 25,
    start_month: 12,
    start_day: 20,
    end_month: 12,
    end_day: 26,
    is_public_holiday: false,
    holiday_days: 0,
    holiday_note_en: null,
    holiday_note_vi: null,
    weekday: 0,
    week_of_month: 1,
    window_before: 2,
    window_after: 1,
    enabled: true,
    auto_activate: true,
    show_on_home_calendar: true,
  };
}

function settings(overrides: Partial<SeasonalThemeSettings> = {}): SeasonalThemeSettings {
  return {
    mode: "auto",
    manual_preset: "none",
    reminder_enabled: false,
    reminder_days_before: 7,
    reminder_send_email: false,
    events: [christmasEvent()],
    notified_occurrences: {},
    ...overrides,
  };
}

function renderPanel(value: SeasonalThemeSettings, onCommit = vi.fn()) {
  render(
    <LocaleProvider initialLocale="en">
      <SeasonalThemeSettingsPanel
        value={value}
        onChange={vi.fn()}
        onCommit={onCommit}
        onResetDefaults={vi.fn()}
        pending={false}
      />
    </LocaleProvider>,
  );
  return onCommit;
}

beforeEach(() => {
  vi.clearAllMocks();
  themeState.seasonalTheme = AUTO_NONE;
});

describe("seasonal early start", () => {
  it("lists upcoming holidays in the admin panel even with reminders off and starts one early", async () => {
    vi.mocked(api.get).mockResolvedValue([reminder()]);
    vi.mocked(api.post).mockResolvedValueOnce(CHRISTMAS_EARLY);
    vi.mocked(api.delete).mockResolvedValueOnce(AUTO_NONE);
    const user = userEvent.setup();
    renderPanel(settings());

    const section = await screen.findByRole("region", { name: "Coming up" });
    expect(api.get).toHaveBeenCalledWith("/api/v1/settings/seasonal-reminders?all=true");
    expect(await within(section).findByText("Christmas")).toBeInTheDocument();
    expect(within(section).getByText("In 3d")).toBeInTheDocument();

    await user.click(within(section).getByRole("button", { name: "Start early" }));
    expect(api.post).toHaveBeenCalledWith("/api/v1/settings/seasonal-theme/early-start", {
      event_id: "christmas",
    });
    expect(themeState.setSeasonalTheme).toHaveBeenCalledWith(CHRISTMAS_EARLY);
    expect(toast.success).toHaveBeenCalled();
    expect(within(section).getByText("Showing early")).toBeInTheDocument();

    await user.click(within(section).getByRole("button", { name: "Cancel" }));
    expect(api.delete).toHaveBeenCalledWith(
      "/api/v1/settings/seasonal-theme/early-start/christmas",
    );
    expect(themeState.setSeasonalTheme).toHaveBeenLastCalledWith(AUTO_NONE);
    expect(within(section).getByRole("button", { name: "Start early" })).toBeInTheDocument();
  });

  it("marks the live theme as started early in the Now showing strip", async () => {
    themeState.seasonalTheme = CHRISTMAS_EARLY;
    vi.mocked(api.get).mockResolvedValue([reminder({ started_early: true })]);
    renderPanel(settings());

    const section = await screen.findByRole("region", { name: "Coming up" });
    await within(section).findByRole("button", { name: "Cancel" });
    // Badge in the strip plus the one on the list row.
    expect(screen.getAllByText("Showing early")).toHaveLength(2);
  });

  it("offers Activate now outside automatic mode, switching to manual mode", async () => {
    vi.mocked(api.get).mockResolvedValue([reminder()]);
    const user = userEvent.setup();
    const value = settings({ mode: "manual" });
    const onCommit = renderPanel(value);

    const section = await screen.findByRole("region", { name: "Coming up" });
    await user.click(await within(section).findByRole("button", { name: "Activate now" }));
    expect(onCommit).toHaveBeenCalledWith({
      ...value,
      mode: "manual",
      manual_preset: "christmas",
    });
    expect(api.post).not.toHaveBeenCalled();
  });

  it("shows an empty state when nothing starts soon", async () => {
    vi.mocked(api.get).mockResolvedValueOnce([]);
    renderPanel(settings());
    expect(
      await screen.findByText("No holidays start in the next 7 days."),
    ).toBeInTheDocument();
  });

  it("starts early from the Home calendar in automatic mode", async () => {
    vi.mocked(api.get).mockResolvedValue([reminder()]);
    vi.mocked(api.post).mockRejectedValueOnce(new Error("nope"));
    vi.mocked(api.post).mockResolvedValueOnce(CHRISTMAS_EARLY);
    const user = userEvent.setup();
    const entry: SeasonalCalendarEntry = {
      event_id: "christmas",
      name_en: "Christmas",
      name_vi: "Giáng sinh",
      preset: "christmas",
      calendar_type: "solar",
      event_date: "2026-12-25",
      starts_on: "2026-12-20",
      ends_on: "2026-12-26",
      days_until: 8,
      is_today: false,
      is_active: false,
      is_public_holiday: false,
      holiday_days: 0,
      holiday_note_en: null,
      holiday_note_vi: null,
      lunar_label: null,
    };
    render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={[entry]} isAdmin />
      </LocaleProvider>,
    );

    const status = await screen.findByRole("status");
    await user.click(within(status).getByRole("button", { name: "Start early" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not start the seasonal effect early."),
    );

    await user.click(within(status).getByRole("button", { name: "Start early" }));
    expect(api.post).toHaveBeenLastCalledWith("/api/v1/settings/seasonal-theme/early-start", {
      event_id: "christmas",
    });
    expect(themeState.setSeasonalTheme).toHaveBeenCalledWith(CHRISTMAS_EARLY);
    expect(within(status).getByText("Christmas: showing early")).toBeInTheDocument();
    expect(within(status).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });
});
