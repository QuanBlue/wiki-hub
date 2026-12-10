import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UpcomingHolidaysCard } from "@/components/home/upcoming-holidays-card";
import { api } from "@/lib/api-client";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  ActiveSeasonalTheme,
  SeasonalCalendarEntry,
  SeasonalEffectPresetId,
  UpcomingSeasonalReminder,
} from "@/types/api";
import { toast } from "sonner";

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
  setSeasonalTheme: vi.fn((next: ActiveSeasonalTheme) => {
    themeState.seasonalTheme = next;
  }),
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
      setSeasonalTheme: themeState.setSeasonalTheme,
    }),
  };
});

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function isoOf(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(d: Date, delta: number) {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
  return out;
}

/** Find a non-today day in `year`/`month` matching a column/row predicate so tooltip alignment branches stay date-independent. */
function findDayInMonth(
  year: number,
  month: number,
  excludeDay: number,
  pred: (col: number, row: number) => boolean,
): number {
  const firstBlank = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= days; day++) {
    if (day === excludeDay) continue;
    const idx = firstBlank + day - 1;
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    if (pred(col, row)) return day;
  }
  return excludeDay === 15 ? 16 : 15;
}

function makeEntry(overrides: Partial<SeasonalCalendarEntry> = {}): SeasonalCalendarEntry {
  const today = new Date();
  const iso = isoOf(today);
  return {
    event_id: "christmas",
    name_en: "Christmas",
    name_vi: "Giáng sinh",
    preset: "christmas",
    calendar_type: "solar",
    lunar_label: null,
    event_date: iso,
    starts_on: iso,
    ends_on: iso,
    days_until: 5,
    is_active: false,
    is_today: false,
    is_public_holiday: false,
    holiday_days: 0,
    holiday_note_en: null,
    holiday_note_vi: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  themeState.seasonalTheme = {
    preset: "none",
    event_id: null,
    event_name_en: null,
    event_name_vi: null,
    source: "off",
  };
  themeState.previewSeasonalPreset = null;
  themeState.effectiveSeasonalPreset = "none";
  themeState.setSeasonalTheme.mockImplementation((next: ActiveSeasonalTheme) => {
    themeState.seasonalTheme = next;
  });
  vi.mocked(api.get).mockResolvedValue([]);
  vi.mocked(api.post).mockResolvedValue({} as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("UpcomingHolidaysCard", () => {
  it("returns null when entries are empty", () => {
    const { container } = render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={[]} />
      </LocaleProvider>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("handles calendar navigation, hover alignment/timers, modal details, empty days, and solar recurrence in EN and VI", async () => {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const dToday = today.getDate();

    const col0Row0Day = findDayInMonth(y, m, dToday, (c, r) => c <= 1 && r <= 1);
    const col6Row2Day = findDayInMonth(y, m, dToday, (c, r) => c >= 5 && r >= 2);
    const col3Row2Day = findDayInMonth(y, m, dToday, (c, r) => c >= 2 && c <= 4 && r >= 2);

    const todayIso = isoOf(today);
    const col0Iso = `${y}-${pad2(m + 1)}-${pad2(col0Row0Day)}`;
    const col6Iso = `${y}-${pad2(m + 1)}-${pad2(col6Row2Day)}`;
    const col3Iso = `${y}-${pad2(m + 1)}-${pad2(col3Row2Day)}`;

    const entries: SeasonalCalendarEntry[] = [
      // Today is an active observance with curated HOLIDAY_DETAILS ("christmas")
      makeEntry({
        event_id: "christmas",
        name_en: "Christmas Today",
        name_vi: "Giáng sinh Hôm nay",
        preset: "christmas",
        event_date: todayIso,
        starts_on: todayIso,
        ends_on: todayIso,
        is_today: true,
        is_active: true,
        days_until: 0,
      }),
      // Top-left cell: active observance without HOLIDAY_DETAILS + with lunar label
      makeEntry({
        event_id: "custom_active",
        name_en: "Active Custom",
        name_vi: "Sự kiện Đang bật",
        preset: "none",
        calendar_type: "lunar",
        lunar_label: "15/08 ÂL",
        event_date: col0Iso,
        starts_on: col0Iso,
        ends_on: col0Iso,
        is_today: false,
        is_active: true,
        days_until: 2,
      }),
      // Bottom-right cell: future public holiday with note & days_off
      makeEntry({
        event_id: "national_day",
        name_en: "National Holiday",
        name_vi: "Quốc khánh",
        preset: "national_red_gold",
        calendar_type: "solar",
        event_date: col6Iso,
        starts_on: col6Iso,
        ends_on: col6Iso,
        is_today: false,
        is_active: false,
        is_public_holiday: true,
        holiday_days: 2,
        holiday_note_en: "2 days off work",
        holiday_note_vi: "Nghỉ 2 ngày",
        days_until: 4,
      }),
      // Middle cell: custom public holiday without note & without HOLIDAY_DETAILS
      makeEntry({
        event_id: "custom_public_no_note",
        name_en: "Special Break",
        name_vi: "Nghỉ đặc biệt",
        preset: "lunar_new_year",
        calendar_type: "solar",
        event_date: col3Iso,
        starts_on: col3Iso,
        ends_on: col3Iso,
        is_today: false,
        is_active: false,
        is_public_holiday: true,
        holiday_days: 1,
        days_until: 6,
      }),
    ];

    const { unmount: unmountEn } = render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={entries} isAdmin={false} />
      </LocaleProvider>,
    );

    // Mini-calendar hover & focus tooltip alignment checks (use fake timers for 140ms close timer).
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const leftEventBtn = screen.getByRole("button", { name: new RegExp(`^${col0Row0Day}:`) });
    const leftWrapper = leftEventBtn.parentElement!;

    fireEvent.focus(leftEventBtn);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    // Mouse leave starts close timer; mouse enter on tooltip cancels it.
    fireEvent.mouseLeave(leftWrapper);
    const tooltip = screen.getByRole("tooltip");
    fireEvent.mouseEnter(tooltip);
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    // Trigger scheduleCloseHover twice on mouse leave to cover timer clear, then let it close.
    fireEvent.mouseLeave(tooltip);
    fireEvent.mouseLeave(leftWrapper);
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();

    // Hover bottom-right cell and middle cell for alignment branches, then click View details.
    const midBtn = screen.getByRole("button", { name: new RegExp(`^${col3Row2Day}:`) });
    fireEvent.mouseEnter(midBtn.parentElement!);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.mouseLeave(midBtn.parentElement!);
    await act(async () => {
      vi.advanceTimersByTime(160);
    });

    const rightBtn = screen.getByRole("button", { name: new RegExp(`^${col6Row2Day}:`) });
    fireEvent.mouseEnter(rightBtn.parentElement!);
    const rightTooltip = screen.getByRole("tooltip");
    expect(within(rightTooltip).getByText("2 day(s) off")).toBeInTheDocument();
    fireEvent.click(within(rightTooltip).getByRole("button", { name: /view details/i }));

    vi.useRealTimers();

    // Detail Modal is now open on col6Iso (National Holiday).
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("2 days off work")).toBeInTheDocument();

    // Modal month navigation + Today jump button.
    fireEvent.click(within(dialog).getByRole("button", { name: "Next month" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Previous month" }));

    // Select an empty day in modal (find a day with no event).
    const allDays = new Date(y, m + 1, 0).getDate();
    const emptyDay = Array.from({ length: allDays }, (_, i) => i + 1).find(
      (d) => ![dToday, col0Row0Day, col3Row2Day, col6Row2Day].includes(d),
    )!;
    fireEvent.click(within(dialog).getByRole("button", { name: String(emptyDay) }));
    expect(within(dialog).getByText("No holiday on this date.")).toBeInTheDocument();

    // Click quick-jump button in empty-day panel -> jumps to Christmas Today (with HOLIDAY_DETAILS).
    fireEvent.click(within(dialog).getByRole("button", { name: /Christmas Today/i }));
    expect(within(dialog).getByRole("heading", { name: "Christmas Today" })).toBeInTheDocument();

    // Click summary card for Next event (Active Custom -> has lunar_label, no HOLIDAY_DETAILS, preset "none")
    fireEvent.click(within(dialog).getByRole("button", { name: /Next event/i }));
    expect(within(dialog).getByText("15/08 ÂL")).toBeInTheDocument();

    // Click summary card for Next public holiday (National Holiday)
    fireEvent.click(within(dialog).getByRole("button", { name: /Next public holiday/i }));
    expect(within(dialog).getByRole("heading", { name: "National Holiday" })).toBeInTheDocument();

    // Jump back to Today via Today button (currently on col6Iso != todayIso)
    const jumpToday = within(dialog).getByRole("button", { name: "Today" });
    fireEvent.click(jumpToday);
    expect(within(dialog).getByRole("heading", { name: "Christmas Today" })).toBeInTheDocument();

    // Close modal and shift home mini-calendar across months & years (solar recurrence lookup!).
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    // Shift forward 12 months so exact YYYY-MM-DD misses but solar MM-DD matches!
    for (let i = 0; i < 12; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    }
    expect(
      screen.getByRole("button", { name: new RegExp(`^${col6Row2Day}:`) }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    unmountEn();

    // Also open modal on col3Iso (public holiday without note) via nextUpcoming strip & Vietnamese locale.
    const viEntries: SeasonalCalendarEntry[] = [
      makeEntry({
        event_id: "custom_public_no_note",
        name_en: "Special Break",
        name_vi: "Nghỉ đặc biệt",
        preset: "lunar_new_year",
        calendar_type: "solar",
        event_date: col3Iso,
        starts_on: col3Iso,
        ends_on: col3Iso,
        is_today: false,
        is_active: false,
        is_public_holiday: true,
        holiday_days: 1,
        days_until: 3,
      }),
    ];
    const { unmount } = render(
      <LocaleProvider initialLocale="vi">
        <UpcomingHolidaysCard entries={viEntries} />
      </LocaleProvider>,
    );
    // Hover & click a mini-calendar day directly in Vietnamese to cover vi tooltip & onClick on day button.
    const viBtn = screen.getByRole("button", { name: new RegExp(`^${col3Row2Day}:`) });
    fireEvent.mouseEnter(viBtn.parentElement!);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.click(viBtn);
    const viDialog = await screen.findByRole("dialog");
    expect(within(viDialog).getByText("Nghỉ 1 ngày")).toBeInTheDocument();
    // Same event is both nextFutureEvent & nextPublicHoliday -> only 1 summary card rendered.
    expect(within(viDialog).queryByText(/Kỳ nghỉ lễ kế tiếp/i)).toBeNull();
    unmount();
  });

  it("handles admin reminders, activation success/failure, non-array responses, and past public holidays", async () => {
    const today = new Date();
    const tomorrow = addDays(today, 1);
    const tomorrowIso = isoOf(tomorrow);
    const todayIso = isoOf(today);

    const reminders: UpcomingSeasonalReminder[] = [
      {
        event_id: "tet",
        occurrence_key: "tet-2027",
        name_en: "Lunar New Year",
        name_vi: "Tết Nguyên Đán",
        preset: "lunar_new_year",
        event_date: tomorrowIso,
        starts_on: tomorrowIso,
        ends_on: tomorrowIso,
        days_until: 1,
        auto_activate: false,
      },
    ];

    vi.mocked(api.get).mockResolvedValueOnce(reminders);
    const entries: SeasonalCalendarEntry[] = [
      makeEntry({
        event_id: "tet",
        name_en: "Lunar New Year",
        name_vi: "Tết Nguyên Đán",
        preset: "lunar_new_year",
        event_date: tomorrowIso,
        starts_on: tomorrowIso,
        ends_on: tomorrowIso,
        is_today: false,
        days_until: 1,
      }),
      // Today public holiday (days_until: 0) with lunar_label=null and no HOLIDAY_DETAILS
      makeEntry({
        event_id: "past_or_today_pub",
        name_en: "Today Public",
        name_vi: "Nghỉ hôm nay",
        preset: "national_red_gold",
        event_date: todayIso,
        starts_on: todayIso,
        ends_on: todayIso,
        is_today: true,
        is_public_holiday: true,
        holiday_days: 0,
        days_until: 0,
      }),
    ];

    const user = userEvent.setup();
    const { unmount: unmountAdmin } = render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={entries} isAdmin />
      </LocaleProvider>,
    );

    // Admin reminder banner appears in mini-calendar (manual mode).
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Lunar New Year: starts");
    expect(screen.getByRole("link", { name: "Manage effects" })).toHaveAttribute(
      "href",
      "/admin/settings?tab=seasonal",
    );

    // First click fails -> error toast.
    vi.mocked(api.post).mockRejectedValueOnce(new Error("fail"));
    await user.click(within(status).getByRole("button", { name: "Activate now" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    // Open modal to view reminder inside modal & click Manage effects link (closes modal).
    await user.click(screen.getByRole("button", { name: "Year" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Starts on/i)).toBeInTheDocument();

    // Activate succeeds from inside modal -> success toast + updates seasonalTheme.
    vi.mocked(api.post).mockResolvedValueOnce({} as never);
    await user.click(within(dialog).getByRole("button", { name: "Activate now" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(themeState.setSeasonalTheme).toHaveBeenCalled();

    // Click Manage effects link -> closes modal.
    await user.click(within(dialog).getByRole("link", { name: "Manage effects" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmountAdmin();

    // Test auto_activate=true in Vietnamese + non-array API response + unmount before resolve.
    vi.mocked(api.get).mockResolvedValueOnce({ unexpected: true } as never);
    const { unmount: unmount1 } = render(
      <LocaleProvider initialLocale="vi">
        <UpcomingHolidaysCard entries={entries} isAdmin />
      </LocaleProvider>,
    );
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    unmount1();

    vi.mocked(api.get).mockResolvedValueOnce([
      { ...reminders[0], event_id: "lunar_new_year", auto_activate: true, preset: "teachers_day" },
    ]);
    const { unmount: unmountVi } = render(
      <LocaleProvider initialLocale="vi">
        <UpcomingHolidaysCard
          entries={[
            { ...entries[0], event_id: "lunar_new_year", preset: "teachers_day" },
          ]}
          isAdmin
        />
      </LocaleProvider>,
    );
    const viStatus = await screen.findByRole("status");
    expect(viStatus).toHaveTextContent(/tự bật hiệu ứng/i);
    fireEvent.click(screen.getByRole("button", { name: "Cả năm" }));
    const viDialog = await screen.findByRole("dialog");
    expect(within(viDialog).getByText(/tự động kích hoạt vào/i)).toBeInTheDocument();
    vi.mocked(api.post).mockResolvedValueOnce({} as never);
    await user.click(within(viDialog).getByRole("button", { name: "Bật ngay" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    unmountVi();

    // Pending promise rejected & unmounted cleanly
    let rejectPending!: (err: Error) => void;
    vi.mocked(api.get).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectPending = reject;
        }),
    );
    const { unmount: unmountPending } = render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={entries} isAdmin />
      </LocaleProvider>,
    );
    unmountPending();
    rejectPending(new Error("aborted"));

    // All entries today & non-public -> covers nextFutureEvent fallback & nextPublicHoliday=null.
    const { unmount: unmountToday } = render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard
          entries={[
            makeEntry({
              event_id: "unknown_today",
              name_en: "Today Only",
              is_today: true,
              days_until: 0,
              is_public_holiday: false,
            }),
          ]}
        />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    unmountToday();

    // Defensive null nextUpcoming/nextFutureEvent fallback (lines 325, 506, 712).
    const sparseEntries = Object.assign([] as SeasonalCalendarEntry[], {
      length: 1,
      *[Symbol.iterator]() {},
      find: () => undefined,
      slice: () => [],
    });
    render(
      <LocaleProvider initialLocale="en">
        <UpcomingHolidaysCard entries={sparseEntries} />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Year" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
