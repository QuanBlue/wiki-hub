import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SeasonalThemeSettingsPanel } from "@/components/admin/seasonal-theme-settings";
import { LocaleProvider } from "@/lib/i18n/context";
import type {
  ActiveSeasonalTheme,
  SeasonalEffectPresetId,
  SeasonalEventItem,
  SeasonalThemeSettings,
} from "@/types/api";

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

function makeEvent(overrides: Partial<SeasonalEventItem> = {}): SeasonalEventItem {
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
    ...overrides,
  };
}

function makeSettings(overrides: Partial<SeasonalThemeSettings> = {}): SeasonalThemeSettings {
  return {
    mode: "auto",
    manual_preset: "christmas",
    reminder_enabled: true,
    reminder_days_before: 7,
    reminder_send_email: false,
    events: [
      makeEvent(),
      makeEvent({
        id: "hung_kings",
        name_en: "Hung Kings' Commemoration",
        name_vi: "Giỗ Tổ Hùng Vương",
        preset: "heritage_gold",
        calendar_type: "lunar",
        event_month: 3,
        event_day: 10,
        start_month: 3,
        start_day: 10,
        end_month: 3,
        end_day: 10,
        is_public_holiday: true,
        holiday_days: 1,
      }),
      makeEvent({
        id: "easter",
        name_en: "Easter",
        name_vi: "Phục sinh",
        preset: "easter",
        calendar_type: "easter",
        window_before: 3,
        window_after: 2,
        enabled: false,
      }),
      makeEvent({
        id: "custom_thanks",
        builtin: false,
        name_en: "Thanksgiving",
        name_vi: "Lễ Tạ ơn",
        preset: "autumn_harvest",
        calendar_type: "weekday",
        event_month: 11,
        weekday: 3,
        week_of_month: 4,
        window_before: 2,
        window_after: 1,
      }),
    ],
    notified_occurrences: {},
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
});

describe("SeasonalThemeSettingsPanel", () => {
  it("handles mode switching, calendar collapse, and reset confirmation", async () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "auto" })}
          onChange={onChange}
          onCommit={onCommit}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    const callsBefore = onCommit.mock.calls.length;
    fireEvent.click(screen.getByRole("radio", { name: "Automatic schedule" }));
    expect(onCommit.mock.calls.length).toBe(callsBefore);
    fireEvent.click(screen.getByRole("radio", { name: "Manual override" }));
    expect(onCommit).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "manual" }));

    fireEvent.click(screen.getByRole("button", { name: /Holiday & event calendar/i }));

    fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onResetDefaults).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset defaults" }));
    expect(onResetDefaults).toHaveBeenCalledTimes(1);
  });

  it("handles manual preset selection, pending state, and onChange fallback", () => {
    const onChange = vi.fn();
    const onResetDefaults = vi.fn();

    themeState.seasonalTheme = {
      preset: "christmas",
      event_id: null,
      event_name_en: null,
      event_name_vi: null,
      source: "manual",
    };

    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({
            mode: "manual",
            manual_preset: "christmas",
            reminder_enabled: false,
          })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={true}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText("Saving…")).toBeInTheDocument();

    rerender(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({
            mode: "manual",
            manual_preset: "christmas",
            reminder_enabled: false,
          })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Christmas/i, pressed: true }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Halloween/i, pressed: false }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ manual_preset: "halloween" }));
  });

  it("handles preview modal from Now showing banner in auto mode", async () => {
    const onChange = vi.fn();
    const onResetDefaults = vi.fn();

    themeState.seasonalTheme = {
      preset: "christmas",
      event_id: "christmas",
      event_name_en: "Christmas Eve",
      event_name_vi: "Đêm Giáng sinh",
      source: "auto",
    };

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "auto", events: [makeEvent()] })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("Christmas Eve")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("seasonal-preview-frame")).toBeInTheDocument();
    fireEvent.click(within(dialog).getAllByRole("button", { name: "Close" })[1]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("handles preview modal selection and Escape dismissal in manual mode", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({
            mode: "manual",
            manual_preset: "christmas",
            events: [makeEvent()],
          })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Preview: Halloween" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Select" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ manual_preset: "halloween" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Preview: Christmas" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("handles event table filtering, toggles, deletion, and reminders", () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "auto" })}
          onChange={onChange}
          onCommit={onCommit}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    const searchInput = screen.getByPlaceholderText("Search holidays…");
    fireEvent.change(searchInput, { target: { value: "zzzz-no-match" } });
    expect(screen.getByText("No holiday matches this filter.")).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "" } });

    const filterGroup = screen.getByRole("radiogroup", { name: "On" });
    fireEvent.click(within(filterGroup).getByRole("radio", { name: "On" }));
    fireEvent.click(within(filterGroup).getByRole("radio", { name: "Off" }));
    fireEvent.click(within(filterGroup).getByRole("radio", { name: "Custom" }));
    fireEvent.click(within(filterGroup).getByRole("radio", { name: "All" }));

    fireEvent.click(screen.getByRole("switch", { name: "Auto: Christmas" }));
    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: expect.arrayContaining([
          expect.objectContaining({ id: "christmas", auto_activate: false }),
        ]),
      }),
    );
    fireEvent.click(screen.getByRole("switch", { name: "Home: Christmas" }));
    fireEvent.click(screen.getByRole("switch", { name: "On: Christmas" }));

    fireEvent.click(screen.getByRole("button", { name: "Delete custom event" }));
    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: expect.not.arrayContaining([expect.objectContaining({ id: "custom_thanks" })]),
      }),
    );

    const reminderDaysInput = screen.getByLabelText("Remind days before");
    fireEvent.change(reminderDaysInput, { target: { value: "45" } });
    fireEvent.keyDown(reminderDaysInput, { key: "Enter" });
    fireEvent.blur(reminderDaysInput);
    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({ reminder_days_before: 30 }),
    );
    fireEvent.change(reminderDaysInput, { target: { value: "0" } });
    fireEvent.blur(reminderDaysInput);

    fireEvent.click(screen.getByRole("switch", { name: /Also send reminder emails/i }));
    fireEvent.click(screen.getByRole("switch", { name: /Remind administrators before/i }));
  });

  it("handles editing weekday and easter events", async () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({
            mode: "auto",
            events: [
              ...makeSettings().events,
              makeEvent({
                id: "en_last",
                name_en: "Last Friday",
                calendar_type: "weekday",
                weekday: 4,
                week_of_month: -1,
              }),
            ],
          })}
          onChange={onChange}
          onCommit={onCommit}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText(/Friday last/i)).toBeInTheDocument();

    const editButtons = screen.getAllByRole("button", { name: "Edit event" });
    fireEvent.click(editButtons[3]);
    let dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Days active before"), { target: { value: "4" } });
    fireEvent.change(within(dialog).getByLabelText("Days active after"), { target: { value: "3" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: expect.arrayContaining([
          expect.objectContaining({ id: "custom_thanks", window_before: 4, window_after: 3 }),
        ]),
      }),
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Edit event" })[2]);
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("saves an event whose dates are blank as the first of January, one day off", async () => {
    const onCommit = vi.fn();
    const zero = {
      event_month: 0, event_day: 0, start_month: 0, start_day: 0, end_month: 0, end_day: 0,
      holiday_days: 0,
    };
    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ events: [makeEvent({ ...zero, is_public_holiday: true })] })}
          onChange={vi.fn()}
          onCommit={onCommit}
          onResetDefaults={vi.fn()}
          pending={false}
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit event" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: [
          expect.objectContaining({
            event_month: 1, event_day: 1, start_month: 1, start_day: 1, end_month: 1, end_day: 1,
            holiday_days: 1,
          }),
        ],
      }),
    );
  });

  it("handles adding a custom lunar event with public holiday options", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "auto", events: [makeEvent()] })}
          onChange={onChange}
          onCommit={onCommit}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add custom event" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name (Vietnamese)"), {
      target: { value: "Ngày Kỷ niệm" },
    });

    const selectTriggers = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]'),
    );
    await user.click(selectTriggers[0]);
    await user.click(await screen.findByRole("menuitemradio", { name: /Vietnamese Lunar/i }));

    const spinbuttons = within(dialog).getAllByRole("spinbutton");
    fireEvent.change(spinbuttons[0], { target: { value: "15" } });
    fireEvent.change(spinbuttons[1], { target: { value: "8" } });
    fireEvent.change(spinbuttons[2], { target: { value: "14" } });
    fireEvent.change(spinbuttons[3], { target: { value: "8" } });
    fireEvent.change(spinbuttons[4], { target: { value: "16" } });
    fireEvent.change(spinbuttons[5], { target: { value: "8" } });

    const pubCheckbox = within(dialog).getByRole("checkbox");
    fireEvent.click(pubCheckbox);
    fireEvent.change(within(dialog).getByLabelText("Days off"), { target: { value: "3" } });
    fireEvent.click(pubCheckbox);
    fireEvent.click(pubCheckbox);
    fireEvent.change(within(dialog).getByLabelText("Days off"), { target: { value: "0" } });

    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: expect.arrayContaining([
          expect.objectContaining({
            name_vi: "Ngày Kỷ niệm",
            name_en: "Ngày Kỷ niệm",
            calendar_type: "lunar",
          }),
        ]),
      }),
    );
  });

  it("handles adding a custom event with preset selection and fallback numeric inputs", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "auto", events: [makeEvent()] })}
          onChange={onChange}
          onCommit={onCommit}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add custom event" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name (English)"), {
      target: { value: "Company Picnic" },
    });

    const selectTriggers = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]'),
    );
    await user.click(selectTriggers[1]);
    await user.click(await screen.findByRole("menuitemradio", { name: "Halloween" }));

    within(dialog).getAllByRole("spinbutton").forEach((n) => fireEvent.change(n, { target: { value: "0" } }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(onCommit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: expect.arrayContaining([
          expect.objectContaining({
            name_vi: "Company Picnic",
            name_en: "Company Picnic",
            preset: "halloween",
          }),
        ]),
      }),
    );
  });

  it("closes Add Event dialog via close button", async () => {
    const onChange = vi.fn();
    const onResetDefaults = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "auto", events: [makeEvent()] })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add custom event" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders Vietnamese labels, computed ranges, unknown preset/weekday fallbacks, and unknown mode fallback", async () => {
    const onChange = vi.fn();
    const onResetDefaults = vi.fn();

    themeState.seasonalTheme = {
      preset: "none",
      event_id: null,
      event_name_en: null,
      event_name_vi: null,
      source: "off",
    };

    const { rerender } = render(
      <LocaleProvider initialLocale="vi">
        <SeasonalThemeSettingsPanel
          value={makeSettings({
            mode: "auto",
            events: [
              makeEvent({
                id: "vi_last",
                calendar_type: "weekday",
                weekday: 99,
                week_of_month: -1,
                preset: "none",
              }),
              makeEvent({
                id: "vi_easter",
                calendar_type: "easter",
                preset: "easter",
              }),
              makeEvent({
                id: "vi_lunar",
                calendar_type: "lunar",
                preset: "heritage_gold",
              }),
            ],
          })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("Chưa bật hiệu ứng")).toBeInTheDocument();
    expect(screen.getByText("Chủ nhật Phục sinh")).toBeInTheDocument();
    expect(screen.getByText(/cuối cùng/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Xem thử: Giáng sinh/i }));
    const viPreviewDialog = await screen.findByRole("dialog");
    fireEvent.click(within(viPreviewDialog).getAllByRole("button", { name: "Close" })[0]);

    themeState.seasonalTheme = {
      preset: "christmas",
      event_id: "christmas",
      event_name_en: null,
      event_name_vi: null,
      source: "manual",
    };
    rerender(
      <LocaleProvider initialLocale="vi">
        <SeasonalThemeSettingsPanel
          value={makeSettings({ mode: "unknown" as never })}
          onChange={onChange}
          onResetDefaults={onResetDefaults}
          pending={false}
        />
      </LocaleProvider>,
    );
    expect(screen.getAllByText("Giáng sinh").length).toBeGreaterThanOrEqual(2);
  });
});
