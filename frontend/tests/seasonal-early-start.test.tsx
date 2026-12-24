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

function christmasEntry(): SeasonalCalendarEntry {
  return {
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
    render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={[christmasEntry()]} isAdmin />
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

  it("starts only the holiday asked for, leaving the next one on schedule", async () => {
    const tet = {
      event_id: "tet",
      name_en: "Lunar New Year",
      name_vi: "Tết Nguyên Đán",
      preset: "lunar_new_year" as const,
    };
    vi.mocked(api.get).mockResolvedValue([
      reminder(),
      reminder({ ...tet, occurrence_key: "tet:2027", days_until: 6 }),
    ]);
    vi.mocked(api.post).mockResolvedValueOnce(CHRISTMAS_EARLY);
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={[christmasEntry(), { ...christmasEntry(), ...tet }]} isAdmin />
      </LocaleProvider>,
    );
    const status = await screen.findByRole("status");
    await user.click(within(status).getByRole("button", { name: "Start early" }));
    expect(await within(status).findByText("Christmas: showing early")).toBeInTheDocument();

    // Both fall on the same day here, so the details of that day show one beside the other.
    await user.click(screen.getByRole("button", { name: /^Next:/ }));
    const dialog = await screen.findByRole("dialog");
    const details = (name: string) =>
      within(within(dialog).getByRole("heading", { name }).closest("div.rounded-lg") as HTMLElement);
    expect(details("Lunar New Year").getByRole("button", { name: "Start early" })).toBeInTheDocument();
    expect(details("Lunar New Year").queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(details("Christmas").getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(details("Christmas").queryByRole("button", { name: "Start early" })).toBeNull();
  });

  it("leaves the list as it was when starting or cancelling early fails in the admin panel", async () => {
    vi.mocked(api.get).mockResolvedValue([
      reminder(),
      reminder({
        event_id: "tet",
        occurrence_key: "tet:2027",
        name_en: "Lunar New Year",
        preset: "lunar_new_year",
        started_early: true,
      }),
    ]);
    vi.mocked(api.post).mockRejectedValueOnce(new Error("nope"));
    vi.mocked(api.delete).mockRejectedValueOnce(new Error("nope"));
    const user = userEvent.setup();
    renderPanel(settings());
    const section = await screen.findByRole("region", { name: "Coming up" });

    await user.click(await within(section).findByRole("button", { name: "Start early" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenLastCalledWith("Could not start the seasonal effect early."),
    );
    await waitFor(() =>
      expect(within(section).getByRole("button", { name: "Cancel" })).toBeEnabled(),
    );
    await user.click(within(section).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenLastCalledWith("Could not cancel the early start."),
    );

    expect(within(section).getByRole("button", { name: "Start early" })).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(themeState.setSeasonalTheme).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("offers no early start for the holiday already showing, and says which need switching on", async () => {
    themeState.seasonalTheme = { ...CHRISTMAS_EARLY, started_early: false };
    vi.mocked(api.get).mockResolvedValue([reminder({ auto_activate: false })]);
    renderPanel(settings());

    const section = await screen.findByRole("region", { name: "Coming up" });
    expect(await within(section).findByText(/Does not turn on by itself/)).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "Start early" })).toBeNull();
    expect(within(section).queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it.each([
    ["en", "Cancel", "Christmas: showing early", /^Christmas is back on schedule \(12\/20\)\.$/],
    ["vi", "Hủy", "Giáng sinh", /^Giáng sinh đã quay về lịch \(20[-/]12\)\.$/],
  ] as const)(
    "cancels an early start from the Home calendar and its details (%s)",
    async (locale, cancel, showing, toastText) => {
      vi.mocked(api.get).mockResolvedValue([reminder({ started_early: true })]);
      vi.mocked(api.delete).mockRejectedValueOnce(new Error("nope"));
      vi.mocked(api.delete).mockResolvedValueOnce(AUTO_NONE);
      const user = userEvent.setup();
      render(
        <LocaleProvider initialLocale={locale}>
          <UpcomingHolidaysCard entries={[christmasEntry()]} isAdmin />
        </LocaleProvider>,
      );
      const status = await screen.findByRole("status");
      expect(status).toHaveTextContent(showing);

      // From the card: the server refuses, so the holiday keeps showing early.
      await user.click(within(status).getByRole("button", { name: cancel }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
      expect(themeState.setSeasonalTheme).not.toHaveBeenCalled();
      expect(status).toHaveTextContent(showing);

      // From the holiday's details: back on schedule, and it can be started early again.
      const inCard = screen
        .getAllByRole("button")
        .find((button) => !status.contains(button) && /Christmas|Giáng sinh/.test(button.textContent!))!;
      await user.click(inCard);
      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent(locale === "en" ? "it turns on 12/20" : /vào ngày 20[-/]12/);
      await user.click(within(dialog).getByRole("button", { name: cancel }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(toastText)));
      expect(api.delete).toHaveBeenLastCalledWith(
        "/api/v1/settings/seasonal-theme/early-start/christmas",
      );
      expect(themeState.setSeasonalTheme).toHaveBeenCalledWith(AUTO_NONE);
      expect(within(dialog).queryByRole("button", { name: cancel })).toBeNull();
    },
  );

  it("lists what is coming in Vietnamese, also for a decoration it does not know", async () => {
    vi.mocked(api.get).mockResolvedValue([
      reminder(),
      reminder({
        event_id: "future",
        occurrence_key: "future:2027",
        name_vi: "Lễ mới",
        preset: "from_a_newer_server" as never,
        starts_on: "2027-03-01",
        ends_on: "2027-03-02",
      }),
    ]);
    render(
      <LocaleProvider initialLocale="vi">
        <SeasonalThemeSettingsPanel
          value={settings()}
          onChange={vi.fn()}
          onResetDefaults={vi.fn()}
          pending={false}
        />
      </LocaleProvider>,
    );

    const known = (await screen.findByText("Giáng sinh", { selector: "li span" })).closest("li")!;
    // Day before month, as dates are written in Vietnamese.
    expect(known).toHaveTextContent(/20[/-]12/);
    expect(known.querySelector("span[aria-hidden]")).toHaveAttribute("style");
    const unknown = screen.getByText("Lễ mới").closest("li")!;
    expect(unknown).toHaveTextContent(/01[/-]03/);
    expect(unknown.querySelector("span[aria-hidden]")).not.toHaveAttribute("style");
  });

  it("edits a computed holiday in Vietnamese, reading an emptied day count as none", async () => {
    vi.mocked(api.get).mockResolvedValue([]);
    const onCommit = vi.fn();
    render(
      <LocaleProvider initialLocale="vi">
        <SeasonalThemeSettingsPanel
          value={settings({ events: [{ ...christmasEvent(), id: "easter", calendar_type: "easter", preset: "easter" }] })}
          onChange={vi.fn()}
          onCommit={onCommit}
          onResetDefaults={vi.fn()}
          pending={false}
        />
      </LocaleProvider>,
    );
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await user.click(screen.getByRole("button", { name: "Chỉnh sửa sự kiện" }));
    const dialog = await screen.findByRole("dialog");
    const [before, after] = within(dialog).getAllByRole("spinbutton");
    await user.clear(before!);
    await user.clear(after!);
    await user.click([...dialog.querySelectorAll('button[aria-haspopup="menu"]')].at(-1)!);
    await user.click(await screen.findByRole("menuitemradio", { name: "Giáng sinh" }));
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: [expect.objectContaining({ window_before: 0, window_after: 0, preset: "christmas" })],
      }),
    );
  });
});
