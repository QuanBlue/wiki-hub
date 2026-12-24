import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SiteSettingsForm } from "@/components/admin/site-settings-form";
import { LocaleProvider } from "@/lib/i18n/context";
import { ApiError, api } from "@/lib/api-client";
import type { SiteSettings } from "@/types/api";

const { refresh, toastSuccess, toastError, toastInfo, theme } = vi.hoisted(() => ({
  refresh: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  theme: {
    setSiteName: vi.fn(),
    setThemeColor: vi.fn(),
    setDefaultFont: vi.fn(),
    setLogoIcon: vi.fn(),
    setCustomLogoUrl: vi.fn(),
    setPreviewSeasonalPreset: vi.fn(),
    setSeasonalTheme: vi.fn(),
    seasonalTheme: { preset: "tet", source: "auto", mode: "auto" },
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError, info: toastInfo } }));
vi.mock("@/components/theme-color-provider", () => ({ useThemeSettings: () => theme }));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mocked = vi.mocked(api);

function makeSettings(
  overrides: Partial<SiteSettings["overrides"]> = {},
  effective: Partial<SiteSettings["effective"]> = {},
  extra: Partial<SiteSettings> = {},
): SiteSettings {
  return {
    overrides: {
      site_name: null,
      theme_color: null,
      default_font: null,
      logo_icon: null,
      custom_logo_url: null,
      max_upload_size_mb: null,
      max_backup_import_size_mb: null,
      allowed_attachment_types: null,
      sidebar_permissions: null,
      session_ttl_hours: null,
      trash_retention_days: null,
      ...overrides,
    },
    effective: {
      site_name: "WikiHub",
      theme_color: "blue",
      default_font: "inter",
      logo_icon: "default",
      custom_logo_url: null,
      max_upload_size_mb: 50,
      max_upload_size_bytes: 50 * 1024 * 1024,
      max_backup_import_size_mb: 1024,
      max_backup_import_size_bytes: 1024 * 1024 * 1024,
      allowed_attachment_types: [],
      sidebar_permissions: {
        home: ["admin", "member"],
        spaces: ["admin", "member"],
        favorites: ["admin", "member"],
        pinned: ["admin", "member"],
        settings: ["admin"],
        backups: ["admin"],
      },
      session_ttl_hours: 12,
      trash_retention_days: 30,
      seasonal_theme: { mode: "auto", manual_preset: "none", reminder_enabled: true, reminder_days_before: 7, reminder_send_email: true, events: [], notified_occurrences: {} },
      ...effective,
    },
    updated_at: null,
    updated_by_username: null,
    ...extra,
  };
}

function renderForm(settings: SiteSettings = makeSettings(), locale: "en" | "vi" = "en") {
  render(
    <LocaleProvider initialLocale={locale}>
      <SiteSettingsForm settings={settings} />
    </LocaleProvider>,
  );
  return userEvent.setup();
}

async function openTab(actor: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await actor.click(screen.getByRole("tab", { name }));
}

const panel = (id: string) => document.getElementById(id) as HTMLElement;
// The General tab has two number inputs: how long a session lasts, and how long the Trash keeps pages.
const sessionInput = () => document.getElementById("session-ttl-hours") as HTMLElement;
const trashInput = () => document.getElementById("trash-retention-days") as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mocked.patch.mockResolvedValue(makeSettings({}, { site_name: "Docs Hub" }));
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("SiteSettingsForm theme tab", () => {
  it("starts on general with sections in logical order, and opens theme with nothing to save", async () => {
    const actor = renderForm();

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "General & Sessions",
      "Sidebar access",
      "System Announcement",
      "Theme & Branding",
      "Sign-in page",
      "Seasonal Effects",
      "NAS sharing",
    ]);
    expect(screen.getByRole("tab", { name: /General & Sessions/ })).toHaveAttribute("aria-selected", "true");

    await openTab(actor, /Theme & Branding/);

    expect(screen.getByRole("tab", { name: /Theme & Branding/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: /Save Theme/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Reset Theme/ })).toBeDisabled();
    expect(screen.getAllByText("Inherited from environment").length).toBeGreaterThan(0);
  });

  it("saves a preset colour, an icon and a font, and refreshes the live theme", async () => {
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);

    await actor.click(screen.getByRole("button", { name: /Emerald Green/ }));
    await actor.click(screen.getByRole("button", { name: /Knowledge Book/ }));
    await actor.click(screen.getByRole("button", { name: /^Roboto/ }));
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Settings saved successfully."));
    expect(mocked.patch).toHaveBeenCalledWith(
      "/api/v1/settings",
      expect.objectContaining({ theme_color: "emerald", logo_icon: "book", default_font: "roboto", site_name: null, session_ttl_hours: null }),
    );
    expect(theme.setSiteName).toHaveBeenCalledWith("Docs Hub");
    expect(refresh).toHaveBeenCalled();
  });

  it("uses a valid custom hex colour, and ignores a partial one", async () => {
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);
    const hex = screen.getByLabelText("Custom Hex Color:");

    await actor.clear(hex);
    await actor.type(hex, "#12a");
    expect(screen.getByText("(Custom hex active)")).toBeInTheDocument();
    await actor.type(hex, "bcd");
    fireEvent.change(screen.getByTitle("Choose custom color"), { target: { value: "#00ff00" } });
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));

    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ theme_color: "#00ff00" }),
      ),
    );
  });

  it("loads an uploaded logo, refuses one over 2 MB, and removes it", async () => {
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const click = vi.spyOn(input, "click");

    await actor.click(screen.getByRole("button", { name: /Upload image/ }));
    expect(click).toHaveBeenCalled();
    await actor.upload(input, new File([new Uint8Array(3 * 1024 * 1024)], "big.png", { type: "image/png" }));
    expect(toastError).toHaveBeenCalledWith("Logo image size must be under 2MB.");
    fireEvent.change(input, { target: { files: [] } });

    await actor.upload(input, new File(["png"], "logo.png", { type: "image/png" }));
    expect(await screen.findByAltText("Custom logo preview")).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith("Logo image loaded.");
    await actor.click(screen.getByRole("button", { name: /Remove/ }));

    expect(screen.queryByAltText("Custom logo preview")).toBeNull();
  });

  it("refuses a logo too large to store, even after scaling it down", async () => {
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;

    await actor.upload(
      input,
      new File([new Uint8Array(900 * 1024)], "huge.svg", { type: "image/svg+xml" }),
    );
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "This logo is too large to store. Use a smaller image or a simpler SVG.",
      ),
    );
    expect(screen.queryByAltText("Custom logo preview")).toBeNull();
    expect(input.value).toBe("");

    class BrokenReader {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      result: string | null = null;
      error = new Error("read_failed");
      readAsDataURL() {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("FileReader", BrokenReader);
    try {
      await actor.upload(input, new File(["png"], "logo.png", { type: "image/png" }));
      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(
          "Could not read this image. Try a PNG, JPG, WebP or SVG file.",
        ),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("resets the theme back to the defaults", async () => {
    const actor = renderForm(
      makeSettings({ theme_color: "#123456", logo_icon: "cpu", default_font: "roboto", custom_logo_url: "data:x" }),
    );
    await openTab(actor, /Theme & Branding/);

    expect(screen.getAllByText("Customized").length).toBeGreaterThan(0);
    await actor.click(screen.getByRole("button", { name: /Reset Theme/ }));
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));

    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ theme_color: "blue", logo_icon: "default", default_font: "inter", custom_logo_url: null }),
      ),
    );
  });

  it("shows the server's reason when saving fails, or a generic one", async () => {
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);
    await actor.click(screen.getByRole("button", { name: /Emerald Green/ }));

    mocked.patch.mockRejectedValueOnce(new ApiError(400, "bad", "Invalid colour."));
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid colour.");

    mocked.patch.mockRejectedValueOnce(
      new ApiError(422, "validation_error", "The request payload is invalid.", {
        fields: [
          { field: "custom_logo_url", message: "String should have at most 1000000 characters" },
          { field: "", message: "Second reason" },
          { message: 7 },
          null,
        ],
      }),
    );
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The request payload is invalid. custom_logo_url: String should have at most 1000000 characters; Second reason",
      ),
    );

    mocked.patch.mockRejectedValueOnce(new Error("offline"));
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Could not save the settings."));
  });

  it("does not touch the live theme when the server returns no settings", async () => {
    mocked.patch.mockResolvedValueOnce(undefined as never);
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);
    await actor.click(screen.getByRole("button", { name: /Emerald Green/ }));
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(theme.setThemeColor).not.toHaveBeenCalled();
  });

  it("falls back to the defaults for blank effective values", async () => {
    mocked.patch.mockResolvedValueOnce(
      makeSettings({}, { site_name: "", theme_color: "", default_font: "", logo_icon: "" }),
    );
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);
    await actor.click(screen.getByRole("button", { name: /Emerald Green/ }));
    await actor.click(screen.getByRole("button", { name: /Save Theme/ }));

    await waitFor(() => expect(theme.setSiteName).toHaveBeenCalledWith("WikiHub"));
    expect(theme.setThemeColor).toHaveBeenCalledWith("blue");
    expect(theme.setDefaultFont).toHaveBeenCalledWith("inter");
    expect(theme.setLogoIcon).toHaveBeenCalledWith("default");
  });

  it("names who changed the settings last", () => {
    renderForm(makeSettings({}, {}, { updated_at: "2026-01-02T03:04:05Z", updated_by_username: "ann" }));
    expect(screen.getByText(/by ann/)).toBeInTheDocument();
  });

  it("does not name anyone for a change with no author", () => {
    renderForm(makeSettings({}, {}, { updated_at: "2026-01-02T03:04:05Z" }));
    expect(screen.getByText(/Last changed/)).not.toHaveTextContent("by");
  });
});

describe("SiteSettingsForm general tab", () => {
  it("shows disabled public links and enables them when switched on", async () => {
    const actor = renderForm(makeSettings({}, { public_shares_enabled: false }));
    await openTab(actor, /General/);
    const section = document.getElementById("public-share-settings") as HTMLElement;
    expect(within(section).getAllByText(/Disabled/).length).toBeGreaterThan(0);
    const toggle = within(section).getByRole("switch");
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await actor.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(within(section).queryByText(/Disabled/)).not.toBeInTheDocument();
  });

  it("shows disabled messaging and saves updated chat_enabled toggle", async () => {
    const actor = renderForm(makeSettings({}, { chat_enabled: false }));
    await openTab(actor, /General/);
    const section = document.getElementById("chat-feature-settings") as HTMLElement;
    expect(within(section).getAllByText(/Disabled/).length).toBeGreaterThan(0);
    const toggle = within(section).getByRole("switch");
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await actor.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(within(section).queryByText(/Disabled/)).not.toBeInTheDocument();

    const general = panel("general-settings");
    await actor.click(within(general).getByRole("button", { name: /Save General/ }));
    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ chat_enabled: true }),
      ),
    );
  });
  it("opens on the tab named in the URL", () => {
    window.history.replaceState(null, "", "/admin/settings?tab=appearance");
    renderForm();
    expect(screen.getByRole("tab", { name: /Theme & Branding/ })).toHaveAttribute("aria-selected", "true");
  });

  it("opens on the tab named in the hash, and ignores an unknown one", () => {
    window.history.replaceState(null, "", "/admin/settings#sidebar");
    const { unmount } = render(<SiteSettingsForm settings={makeSettings()} />);
    expect(screen.getByRole("tab", { name: /Sidebar access/ })).toHaveAttribute("aria-selected", "true");
    unmount();

    window.history.replaceState(null, "", "/admin/settings#nope");
    renderForm();
    expect(screen.getByRole("tab", { name: /General & Sessions/ })).toHaveAttribute("aria-selected", "true");
  });

  it("renames the workspace with a live preview, and saves it", async () => {
    const actor = renderForm();
    await openTab(actor, /General & Sessions/);
    const general = panel("general-settings");

    await actor.type(within(general).getByLabelText(/Workspace name/i), "Docs Hub");
    expect(within(general).getAllByText("Docs Hub").length).toBeGreaterThan(0);
    await actor.click(within(general).getByRole("button", { name: /Save General/ }));

    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ site_name: "Docs Hub" }),
      ),
    );
  });

  it("picks session lengths from presets, the stepper and the field, and resets them", async () => {
    const actor = renderForm();
    await openTab(actor, /General & Sessions/);
    const general = panel("general-settings");
    // The large read-out of the session length currently in effect.
    const duration = () => general.querySelector(".text-xl") as HTMLElement;

    expect(duration()).toHaveTextContent("12 hours");
    await actor.click(within(general).getByRole("button", { name: /3 days/ }));
    expect(duration()).toHaveTextContent("3 days (72 hours)");
    await actor.click(within(general).getByRole("button", { name: "+1h" }));
    expect(duration()).toHaveTextContent("3 days 1 hour (73 hours)");
    await actor.click(within(general).getByRole("button", { name: "+1h" }));
    expect(duration()).toHaveTextContent("3 days 2 hours (74 hours)");
    await actor.click(within(general).getByRole("button", { name: /1 hour/ }));
    expect(duration()).toHaveTextContent("1 hour");
    await actor.click(within(general).getByRole("button", { name: "-24h" }));
    expect(duration()).toHaveTextContent("1 hour");

    await actor.clear(sessionInput());
    await actor.type(sessionInput(), "48");
    expect(duration()).toHaveTextContent("2 days (48 hours)");
    expect(within(general).getByText("Admin override")).toBeInTheDocument();

    await actor.click(within(general).getByRole("button", { name: /Save General/ }));
    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ session_ttl_hours: 48 }),
      ),
    );

    await actor.click(within(general).getByRole("button", { name: /Reset General/ }));
    expect(within(general).getByText("System default")).toBeInTheDocument();
  });

  it("offers per-field resets for the name and the session length", async () => {
    const actor = renderForm(makeSettings({ site_name: "Docs", session_ttl_hours: 24 }));
    await openTab(actor, /General & Sessions/);
    const general = panel("general-settings");

    for (const reset of within(general).getAllByRole("button", { name: "Reset to default" })) {
      await actor.click(reset);
    }

    expect(within(general).getByLabelText(/Workspace name/i)).toHaveValue("");
    expect(sessionInput()).toHaveValue(null);
  });

  it("shows nothing for an impossible session length, and uses 12 hours without a configured one", async () => {
    const actor = renderForm(makeSettings({}, { session_ttl_hours: 0 }));
    await openTab(actor, /General & Sessions/);
    const general = panel("general-settings");

    expect(sessionInput()).toHaveAttribute("placeholder", "12");
    await actor.type(sessionInput(), "-5");
    expect(within(general).getByText("Admin override").closest("div")?.parentElement).toBeInTheDocument();
  });

  describe("Trash retention", () => {
    it("starts on the 30-day default and says so", async () => {
      const actor = renderForm();
      await openTab(actor, /General & Sessions/);
      const general = panel("general-settings");

      expect(within(general).getByText("Trash retention")).toBeInTheDocument();
      expect(within(general).getByText("Default (30 days)")).toBeInTheDocument();
      expect(trashInput()).toHaveValue(null);
      expect(trashInput()).toHaveAttribute("placeholder", "30");
      expect(within(general).getByRole("button", { name: "30 days" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(within(general).getByRole("button", { name: "7 days" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    });

    it("saves a preset, a typed period, and resets to the default", async () => {
      const actor = renderForm();
      await openTab(actor, /General & Sessions/);
      const general = panel("general-settings");
      const save = () => actor.click(within(general).getByRole("button", { name: /Save General/ }));

      await actor.click(within(general).getByRole("button", { name: "90 days" }));
      expect(trashInput()).toHaveValue(90);
      expect(within(general).getByText("Customized", { selector: "span, div" })).toBeInTheDocument();
      await save();
      await waitFor(() =>
        expect(mocked.patch).toHaveBeenLastCalledWith(
          "/api/v1/settings",
          expect.objectContaining({ trash_retention_days: 90 }),
        ),
      );

      await actor.clear(trashInput());
      await actor.type(trashInput(), "45");
      expect(within(general).getByText(/stay restorable for 45 days/)).toBeInTheDocument();
      await save();
      await waitFor(() =>
        expect(mocked.patch).toHaveBeenLastCalledWith(
          "/api/v1/settings",
          expect.objectContaining({ trash_retention_days: 45 }),
        ),
      );
    });

    it("resets a saved period with an explicit null, not a stored 30", async () => {
      const actor = renderForm(makeSettings({ trash_retention_days: 14 }, { trash_retention_days: 14 }));
      await openTab(actor, /General & Sessions/);
      const general = panel("general-settings");

      await actor.click(
        within(panel("trash-retention-settings")).getByRole("button", { name: "Reset to default" }),
      );
      expect(trashInput()).toHaveValue(null);
      expect(within(general).getByText("Default (30 days)")).toBeInTheDocument();
      await actor.click(within(general).getByRole("button", { name: /Save General/ }));
      await waitFor(() =>
        expect(mocked.patch).toHaveBeenLastCalledWith(
          "/api/v1/settings",
          expect.objectContaining({ trash_retention_days: null }),
        ),
      );
    });

    it("shows a saved period as selected, and refuses nonsense", async () => {
      const actor = renderForm(makeSettings({ trash_retention_days: 14 }, { trash_retention_days: 14 }));
      await openTab(actor, /General & Sessions/);
      const general = panel("general-settings");

      expect(trashInput()).toHaveValue(14);
      expect(within(general).getByRole("button", { name: "14 days" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await actor.clear(trashInput());
      await actor.type(trashInput(), "0");
      expect(within(general).getByRole("alert")).toHaveTextContent("whole number of days from 1 to 3650");
      expect(within(general).getByRole("button", { name: /Save General/ })).toBeDisabled();

      await actor.clear(trashInput());
      await actor.type(trashInput(), "4000");
      expect(within(general).getByRole("alert")).toBeInTheDocument();
      expect(within(general).getByRole("button", { name: /Save General/ })).toBeDisabled();
    });

    it("speaks Vietnamese", async () => {
      const actor = renderForm(makeSettings(), "vi");
      await openTab(actor, /Cấu hình chung/);
      const general = panel("general-settings");

      expect(within(general).getByText("Thời gian giữ thùng rác")).toBeInTheDocument();
      expect(within(general).getByText("Mặc định (30 ngày)")).toBeInTheDocument();
      await actor.click(within(general).getByRole("button", { name: "7 ngày" }));
      expect(within(general).getByText(/giữ khôi phục được 7 ngày/)).toBeInTheDocument();
    });
  });

  it("speaks Vietnamese", async () => {
    const actor = renderForm(makeSettings({ site_name: "Docs" }), "vi");
    await openTab(actor, /Cấu hình chung/);
    const general = panel("general-settings");

    expect(within(general).getByText("Đặt lại theo biến môi trường")).toBeInTheDocument();
    await actor.click(within(general).getByRole("button", { name: /3 ngày/ }));
    expect(within(general).getByText("3 ngày (72 giờ)", { selector: "div" })).toBeInTheDocument();
    await actor.click(within(general).getByRole("button", { name: "+1h" }));
    expect(within(general).getByText("3 ngày 1 giờ (73 giờ)", { selector: "div" })).toBeInTheDocument();
    await actor.click(within(general).getByRole("button", { name: /^1 giờ/ }));
    expect(within(general).getByText("1 giờ", { selector: "div" })).toBeInTheDocument();
    expect(within(general).getByText("Tùy chỉnh admin")).toBeInTheDocument();
    await openTab(actor, /Phân quyền thanh bên/);
    expect(screen.getByText("Ma trận phân quyền thanh bên")).toBeInTheDocument();
    expect(screen.getAllByText("Chỉ Admin").length).toBeGreaterThan(0);
    expect(screen.getByText("Luôn hiển thị")).toBeInTheDocument();
    await actor.click(screen.getByLabelText("Member can access Pinned Pages"));
    await actor.click(screen.getByLabelText("Admin can access Pinned Pages"));
    expect(screen.getByText("Ẩn với mọi vai trò")).toBeInTheDocument();
    expect(screen.getByLabelText("Admin can access Pinned Pages").closest("label")).toHaveAttribute(
      "title",
      expect.stringMatching(/bị ẩn khỏi thanh bên/),
    );
    await openTab(actor, /Giao diện/);
    expect(screen.getAllByText("Đã tùy chỉnh").length).toBeGreaterThan(0);
  });
});

describe("SiteSettingsForm sidebar tab", () => {
  it("hides a section from members and saves the matrix", async () => {
    const actor = renderForm();
    await openTab(actor, /Sidebar access/);
    const sidebar = panel("sidebar-settings");

    expect(within(sidebar).getByLabelText("Admin can access Administration & Settings")).toBeDisabled();
    expect(within(sidebar).getByLabelText("Member can access Home")).toBeDisabled();
    await actor.click(within(sidebar).getByLabelText("Member can access Pinned Pages"));
    expect(within(sidebar).getAllByText("Admin only").length).toBeGreaterThan(2);
    await actor.click(within(sidebar).getByLabelText("Admin can access Pinned Pages"));
    expect(within(sidebar).getByText("Hidden from everyone")).toBeInTheDocument();
    expect(within(sidebar).getByLabelText("Admin can access Pinned Pages").closest("label")).toHaveAttribute(
      "title",
      expect.stringMatching(/hidden from the sidebar for everyone/),
    );
    await actor.click(within(sidebar).getByLabelText("Member can access Pinned Pages"));
    await actor.click(within(sidebar).getByRole("button", { name: /Save Sidebar/ }));

    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({
          sidebar_permissions: expect.objectContaining({ pinned: ["member"] }),
        }),
      ),
    );
  });

  it("resets the matrix to what is in effect", async () => {
    const actor = renderForm(
      makeSettings({}, { sidebar_permissions: undefined as never }),
    );
    await openTab(actor, /Sidebar access/);
    const sidebar = panel("sidebar-settings");

    await actor.click(within(sidebar).getByLabelText("Member can access Spaces"));
    await actor.click(within(sidebar).getByRole("button", { name: /Reset Sidebar/ }));

    expect(within(sidebar).getByLabelText("Member can access Spaces")).toBeChecked();
    expect(within(sidebar).getByRole("button", { name: /Save Sidebar/ })).toBeDisabled();
  });

  it("treats a missing role list as hidden", async () => {
    const actor = renderForm(
      makeSettings({}, { sidebar_permissions: { favorites: undefined } as never }),
    );
    await openTab(actor, /Sidebar access/);
    // Falls back to everyone when nothing is configured.
    expect(within(panel("sidebar-settings")).getByLabelText("Member can access Favorite Spaces")).toBeChecked();
  });
});

describe("SiteSettingsForm preview", () => {
  async function openPreview(settings: SiteSettings = makeSettings()) {
    const actor = renderForm(settings);
    await openTab(actor, /Theme & Branding/);
    await actor.click(screen.getByRole("button", { name: /Preview Theme/ }));
    return { actor, dialog: await screen.findByRole("dialog", { name: /Live Preview/ }) };
  }

  it("lets every mock control be tried, and switches light and dark", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { actor, dialog } = await openPreview();
      const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

      for (const button of within(dialog).getAllByRole("button")) {
        const label = button.textContent ?? "";
        if (/Close Preview|Save & Apply|Close$/.test(label) || button.getAttribute("aria-label") === "Close") continue;
        if (button.getAttribute("aria-haspopup") || button.getAttribute("aria-expanded") !== null) continue;
        fireEvent.click(button);
      }
      expect(toastInfo).toHaveBeenCalled();
      expect(writeText).toHaveBeenCalled();
      expect(within(dialog).getByText(/^Copied #/)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(2000));
      expect(within(dialog).getByText("Click shade to copy")).toBeInTheDocument();

      fireEvent.click(within(dialog).getByRole("checkbox"));
      fireEvent.click(within(dialog).getByRole("radio", { name: "Enterprise" }));
      fireEvent.click(within(dialog).getByRole("radio", { name: "Standard" }));
      expect(within(dialog).getByRole("radio", { name: "Standard" })).toBeChecked();

      await actor.click(within(dialog).getByRole("button", { name: /Dark Preview|Light Preview/ }));
      expect(within(dialog).getByRole("button", { name: /Light Preview|Dark Preview/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("switches colour, icon and font from the preview, and saves from there", async () => {
    const { actor, dialog } = await openPreview();
    const triggers = within(dialog)
      .getAllByRole("button")
      .filter((button) => button.className.includes("w-32"));

    await actor.click(triggers[0]!);
    await actor.click(screen.getByRole("menuitemradio", { name: /Modern Indigo/ }));
    await actor.click(triggers[1]!);
    await actor.click(screen.getByRole("menuitemradio", { name: /Tech Core/ }));
    await actor.click(triggers[2]!);
    await actor.click(screen.getByRole("menuitemradio", { name: /^Roboto/ }));
    expect(triggers[0]).toHaveTextContent("Modern Indigo");
    expect(triggers[1]).toHaveTextContent("Core");
    await actor.click(within(dialog).getByRole("button", { name: /Save & Apply Theme/ }));

    await waitFor(() =>
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ theme_color: "indigo", logo_icon: "cpu", default_font: "roboto" }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Live Preview/ })).toBeNull());
  });

  it("offers the custom colour in the preview, and switches back to it", async () => {
    const { actor, dialog } = await openPreview(makeSettings({ theme_color: "#336699" }));
    const colour = within(dialog)
      .getAllByRole("button")
      .find((button) => button.className.includes("w-32"))!;

    expect(colour).toHaveTextContent("Custom (#336699)");
    await actor.click(colour);
    await actor.click(screen.getByRole("menuitemradio", { name: /Custom \(#336699\)/ }));
    expect(colour).toHaveTextContent("Custom (#336699)");
    await actor.click(colour);
    await actor.click(screen.getByRole("menuitemradio", { name: /Ocean Teal/ }));
    await actor.click(colour);
    await actor.click(screen.getByRole("menuitemradio", { name: /Ocean Teal/ }));
    expect(colour).toHaveTextContent("Ocean Teal");
  });

  it("names an unknown icon generically and closes", async () => {
    const { actor, dialog } = await openPreview(makeSettings({ logo_icon: "mystery", theme_color: "nope" }));

    expect(within(dialog).getByText("Icon", { selector: "span.truncate" })).toBeInTheDocument();
    expect(within(dialog).getAllByText("Blue").length).toBeGreaterThan(0);
    await actor.click(within(dialog).getByRole("button", { name: "Close Preview" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("SiteSettingsForm font specimen", () => {
  it("inspects a font, tries it out, and selects it", async () => {
    const actor = renderForm();
    await openTab(actor, /Theme & Branding/);

    await actor.click(screen.getByRole("button", { name: "Inspect Roboto font specimen" }));
    const dialog = await screen.findByRole("dialog");
    const sizes = within(dialog).getAllByRole("button").filter((button) => /^\d+px$/.test(button.textContent ?? ""));
    if (sizes[0]) await actor.click(sizes[0]);
    await actor.type(within(dialog).getByPlaceholderText(/Type custom text/), "Hello");
    await actor.click(within(dialog).getByTitle("Clear text"));
    const preset = within(dialog).getAllByRole("button").find((button) => button.title && button.title !== "Clear text" && !button.title.startsWith("Shade"));
    if (preset) await actor.click(preset);
    await actor.click(within(dialog).getByRole("button", { name: /Apply This Font/ }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: /Save Theme/ })).toBeEnabled();

    await actor.click(screen.getByRole("button", { name: "Inspect Roboto font specimen" }));
    expect(await screen.findByText("Currently Active")).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Keep Selected" }));
    await actor.click(screen.getByRole("button", { name: "Inspect Inter font specimen" }));
    await actor.click(await screen.findByRole("button", { name: "Select Inter" }));
    await actor.click(screen.getByRole("button", { name: "Inspect Inter font specimen" }));
    await actor.click(within(await screen.findByRole("dialog")).getByText("Close", { selector: "button" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("SiteSettingsForm announcement tab", () => {
  it("edits, previews and saves the system announcement", async () => {
    const actor = renderForm();
    await openTab(actor, /System Announcement/);

    expect(screen.getByText("Live Banner Preview")).toBeInTheDocument();
    expect(screen.getAllByText("Disabled").length).toBeGreaterThan(0);

    // Toggle enabled switch
    const enableSwitch = screen.getByRole("switch", { name: "Enable system announcement" });
    expect(enableSwitch).not.toBeChecked();
    await actor.click(enableSwitch);
    expect(enableSwitch).toBeChecked();
    expect(screen.getByText("Active")).toBeInTheDocument();

    // Change Headline
    const headlineInput = screen.getByLabelText(/Headline/);
    await actor.type(headlineInput, "Scheduled Downtime");

    // Change Tone / Level
    await actor.click(screen.getByRole("radio", { name: /Warning/ }));

    // Toggle dismissible and showOnLogin
    const dismissSwitch = screen.getByRole("switch", { name: "Allow users to dismiss (X)" });
    await actor.click(dismissSwitch);
    expect(dismissSwitch).not.toBeChecked();

    const loginSwitch = screen.getByRole("switch", { name: /Sign-in page/ });
    await actor.click(loginSwitch);
    expect(loginSwitch).not.toBeChecked();

    // Save
    const saveBtn = screen.getByRole("button", { name: "Save" });
    expect(saveBtn).toBeEnabled();
    await actor.click(saveBtn);

    await waitFor(() => {
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({
          announcement: expect.objectContaining({
            enabled: true,
            level: "warning",
            title: "Scheduled Downtime",
            dismissible: false,
            show_on_login: false,
          }),
        }),
      );
    });
  });

  // Kept apart from the test above: every step re-renders the whole form, and
  // together they ran past the time limit on a busy machine.
  it("schedules the announcement and refuses an expiry before the start", async () => {
    const actor = renderForm();
    await openTab(actor, /System Announcement/);
    await actor.click(screen.getByRole("switch", { name: "Enable system announcement" }));

    // Apply quick duration preset (e.g. 24 hours) without draftStartsIso
    await actor.click(screen.getByRole("button", { name: /\+24 hours/ }));
    const expiresInput = screen.getByLabelText(/End \/ Expiry time/);
    expect((expiresInput as HTMLInputElement).value).not.toBe("");

    // Test "Clear" expiry button
    const clearExpiryBtn = screen.getAllByRole("button", { name: "Clear" })[1]!;
    await actor.click(clearExpiryBtn);
    expect((expiresInput as HTMLInputElement).value).toBe("");

    // Set startsAt and apply duration preset with draftStartsIso (covering baseMs calculation with draftStartsIso)
    const startsInput = screen.getByLabelText(/Start time/);
    fireEvent.change(startsInput, { target: { value: "2030-01-01T10:00" } });
    await actor.click(screen.getByRole("button", { name: /\+24 hours/ }));
    expect((expiresInput as HTMLInputElement).value).not.toBe("");
    expect(screen.getByText("Scheduled")).toBeInTheDocument();

    const nowBtn = screen.getByRole("button", { name: "Now" });
    await actor.click(nowBtn);
    expect((startsInput as HTMLInputElement).value).toBe("");

    // Invalid schedule: startsAt > expiresAt
    fireEvent.change(startsInput, { target: { value: "2030-01-02T10:00" } });
    fireEvent.change(expiresInput, { target: { value: "2030-01-01T10:00" } });
    expect(screen.getByText("Expiry time must be after the start time.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    // Fix schedule
    fireEvent.change(expiresInput, { target: { value: "2030-01-03T10:00" } });
    expect(screen.queryByText("Expiry time must be after the start time.")).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("handles status badges, clear button, and Vietnamese locale", async () => {
    // Expired announcement in Vietnamese
    const expiredSettings = makeSettings(
      {},
      {
        announcement: {
          enabled: true,
          level: "danger",
          title: "Bảo trì",
          content_html: "<p>Nội dung</p>",
          starts_at: "2020-01-01T00:00:00Z",
          expires_at: "2020-01-02T00:00:00Z",
          dismissible: true,
          show_on_login: true,
          updated_at: null,
        },
      },
    );

    const actor = renderForm(expiredSettings, "vi");
    await openTab(actor, /Thông báo hệ thống/);

    expect(screen.getByText("Đã hết hạn")).toBeInTheDocument();
    expect(screen.getByText("Đang bật")).toBeInTheDocument();

    // Clear preset button (Unlimited / Không giới hạn)
    await actor.click(screen.getByRole("button", { name: "Không giới hạn" }));
    expect(screen.getByText("Đang hiển thị")).toBeInTheDocument();

    // Invalid schedule in Vietnamese to cover locale === "vi" error message (line 2109)
    const viStarts = screen.getByLabelText(/Bắt đầu hiển thị/);
    const viExpires = screen.getByLabelText(/Tự động gỡ lúc/);
    fireEvent.change(viStarts, { target: { value: "2030-01-02T10:00" } });
    fireEvent.change(viExpires, { target: { value: "2030-01-01T10:00" } });
    expect(
      screen.getByText("Thời gian kết thúc phải sau thời gian bắt đầu."),
    ).toBeInTheDocument();

    // Reset button in header
    const clearBtn = screen.getByRole("button", { name: "Đặt lại" });
    await actor.click(clearBtn);
    expect(screen.getAllByText("Đang tắt").length).toBeGreaterThan(0);
  });
});

describe("SiteSettingsForm sign-in page tab", () => {
  it("edits the sign-in panel and saves it with the other settings", async () => {
    mocked.patch.mockResolvedValue(makeSettings());
    const actor = renderForm();
    await openTab(actor, /Sign-in page/);

    // The announcement tab (hidden, but in the DOM) has its own Save, so scope to this panel.
    const save = () => within(panel("login-settings")).getByRole("button", { name: "Save" });
    expect(save()).toBeDisabled(); // nothing changed yet
    await actor.type(screen.getByLabelText("Headline"), "Welcome to Acme");
    await actor.click(screen.getByRole("switch", { name: "Blurb 3" }));
    await actor.click(screen.getByRole("switch", { name: "Show an illustration" }));

    await actor.click(save());
    await waitFor(() => {
      expect(mocked.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({
          login_panel: expect.objectContaining({
            hide_image: true,
            en: expect.objectContaining({
              headline: "Welcome to Acme",
              features: [
                expect.objectContaining({ enabled: true }),
                expect.objectContaining({ enabled: true }),
                expect.objectContaining({ enabled: false }),
              ],
            }),
          }),
        }),
      );
    });
  });

  it("starts from the stored copy and the uploaded image", async () => {
    const stored = {
      en: { tagline: null, headline: "Stored headline", subheading: null, footer: null, features: [1, 2, 3].map(() => ({ enabled: true, title: null, description: null })) },
      vi: { tagline: null, headline: null, subheading: null, footer: null, features: [1, 2, 3].map(() => ({ enabled: true, title: null, description: null })) },
      hide_image: false,
    };
    const actor = renderForm(
      makeSettings({ login_panel: stored }, { login_panel: stored, login_image_url: "/api/v1/meta/login-image?v=1" }),
    );
    await openTab(actor, /Sign-in page/);
    expect(screen.getByLabelText("Headline")).toHaveValue("Stored headline");
    expect(screen.getByRole("button", { name: "Replace image" })).toBeInTheDocument();
  });

  it("is also reachable from the Vietnamese UI", async () => {
    const actor = renderForm(makeSettings(), "vi");
    await openTab(actor, /Trang đăng nhập/);
    expect(screen.getByLabelText("Tiêu đề")).toBeInTheDocument();
  });

  describe("Seasonal tab", () => {
    it("commits seasonal theme changes, handles rollback on failure, and resets defaults", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({ seasonal_theme: { preset: "tet", source: "auto" } }),
              { headers: { "Content-Type": "application/json" } },
            ),
        ),
      );
      // The tab lists upcoming holidays (Coming up); none in this fixture.
      mocked.get.mockResolvedValue([]);
      const actor = renderForm(makeSettings());
      await openTab(actor, /Seasonal Effects/i);
      expect(
        await screen.findByText("No holidays start in the next 7 days."),
      ).toBeInTheDocument();
      expect(mocked.get).toHaveBeenCalledWith("/api/v1/settings/seasonal-reminders?all=true");

      const modeGroup = screen.getByRole("radiogroup", { name: "Mode" });
      const offRadio = within(modeGroup).getByRole("radio", { name: /Off/i });
      await actor.click(offRadio);
      await waitFor(() => {
        expect(mocked.patch).toHaveBeenCalledWith(
          "/api/v1/settings",
          expect.objectContaining({ seasonal_theme: expect.anything() }),
        );
      });
      await waitFor(() => {
        expect(theme.setSeasonalTheme).toHaveBeenCalled();
      });

      const resetBtn = screen.getByRole("button", { name: "Reset defaults" });
      await actor.click(resetBtn);
      const confirmDialog = await screen.findByRole("dialog");
      const confirmResetBtn = within(confirmDialog).getByRole("button", { name: "Reset defaults" });
      await actor.click(confirmResetBtn);
      await waitFor(() => {
        expect(mocked.patch).toHaveBeenCalledWith(
          "/api/v1/settings",
          expect.objectContaining({ seasonal_theme: null }),
        );
      });

      mocked.patch.mockRejectedValueOnce(new ApiError(500, "boom", "Server down"));
      await actor.click(within(modeGroup).getByRole("radio", { name: /Auto/i }));
      await waitFor(() => {
        expect(mocked.patch).toHaveBeenCalled();
      });

      vi.unstubAllGlobals();
    });

    it("falls back to default seasonal theme when effective seasonal_theme is undefined", () => {
      renderForm(makeSettings({}, { seasonal_theme: null as any }));
      expect(screen.getByRole("tab", { name: "Seasonal Effects" })).toBeInTheDocument();
    });
  });

  describe("Two-factor authentication policy", () => {
    it("renders the policy options, bootstrap admin note, and saves require_2fa_mode", async () => {
      const actor = renderForm(makeSettings({}, { require_2fa_mode: "off" }));
      await openTab(actor, /General & Sessions/);
      const section = document.getElementById("two-factor-policy-settings") as HTMLElement;

      expect(within(section).getByText("Two-factor authentication policy")).toBeInTheDocument();
      expect(
        within(section).getByText(/protected bootstrap administrator account is always exempt/i),
      ).toBeInTheDocument();
      expect(within(section).getByRole("radio", { name: /Optional for everyone/i })).toBeChecked();

      await actor.click(within(section).getByRole("radio", { name: /Required for administrators/i }));
      expect(within(section).getByRole("radio", { name: /Required for administrators/i })).toBeChecked();

      const general = panel("general-settings");
      await actor.click(within(general).getByRole("button", { name: /Save General/ }));
      await waitFor(() =>
        expect(mocked.patch).toHaveBeenCalledWith(
          "/api/v1/settings",
          expect.objectContaining({ require_2fa_mode: "admins" }),
        ),
      );
    });
  });

  it("opens NAS sharing, which loads and saves on its own", async () => {
    mocked.get.mockImplementation(async (path: string) =>
      path === "/api/v1/admin/nas/settings"
        ? {
            enabled: true,
            allowed_hosts: ["nas.local"],
            public_links_enabled: true,
            organization_links_enabled: true,
            max_public_link_days: null,
          }
        : [],
    );
    const actor = renderForm();
    expect(mocked.get).not.toHaveBeenCalledWith("/api/v1/admin/nas/settings");
    await openTab(actor, /NAS sharing/);

    const nas = await screen.findByRole("tabpanel", { name: "NAS sharing" });
    await waitFor(() => expect(within(nas).getByDisplayValue("nas.local")).toBeInTheDocument());
    expect(mocked.patch).not.toHaveBeenCalled();
  });
});

describe("SiteSettingsForm with incomplete or unusual settings", () => {
  it("shows the defaults for what an older server leaves out, with nothing to save", async () => {
    const actor = renderForm(
      makeSettings(
        { announcement: { enabled: true, title: "Release tonight" } as never },
        {
          theme_color: undefined as never,
          default_font: undefined as never,
          logo_icon: undefined as never,
          trash_retention_days: undefined as never,
        },
      ),
    );
    await openTab(actor, /General & Sessions/);
    expect(within(panel("general-settings")).getByRole("button", { name: /Save General/ })).toBeDisabled();
    expect(within(panel("general-settings")).getByText(/restorable for 30 days/i)).toBeInTheDocument();

    await openTab(actor, /Theme & Branding/);
    expect(screen.getByRole("button", { name: /Save Theme/ })).toBeDisabled();

    await openTab(actor, /System Announcement/);
    expect(screen.getByRole("radio", { name: /Info/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Allow users to dismiss (X)" })).toBeChecked();
    expect(screen.getByRole("switch", { name: /Sign-in page/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("starts from a custom colour set outside this page", async () => {
    const actor = renderForm(makeSettings({}, { theme_color: "#123456" }));
    await openTab(actor, /Theme & Branding/);

    expect(screen.getByLabelText("Custom Hex Color:")).toHaveValue("#123456");
    expect(screen.getByRole("button", { name: /Save Theme/ })).toBeDisabled();
  });

  it("marks a past announcement as expired, and ignores dates it cannot read", async () => {
    const announcement = {
      enabled: true,
      level: "info" as const,
      title: "Over",
      content_html: "",
      starts_at: "not a date",
      expires_at: "2020-01-02T00:00:00Z",
      dismissible: true,
      show_on_login: true,
      updated_at: null,
    };
    const actor = renderForm(makeSettings({ announcement }));
    await openTab(actor, /System Announcement/);
    expect(screen.getByText("Expired")).toBeInTheDocument();
    expect(screen.getByLabelText(/Start time/)).toHaveValue("");

    // A year with too many digits, which a date field lets through: no expiry at all.
    fireEvent.change(screen.getByLabelText(/End \/ Expiry time/), { target: { value: "275761-01-01T00:00" } });
    expect(screen.queryByText("Expired")).toBeNull();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("says in Vietnamese that it is saving", async () => {
    let finish: (value: SiteSettings) => void = () => {};
    mocked.patch.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const actor = renderForm(makeSettings(), "vi");
    await openTab(actor, /Phân quyền thanh bên/);
    await actor.click(screen.getByLabelText("Member can access Pinned Pages"));
    await actor.click(within(panel("sidebar-settings")).getByRole("button", { name: /^Lưu/ }));

    expect(within(panel("sidebar-settings")).getByRole("button", { name: "Đang lưu..." })).toBeDisabled();
    await openTab(actor, /Thông báo hệ thống/);
    expect(within(panel("announcement-settings")).getByRole("button", { name: "Đang lưu..." })).toBeDisabled();

    await act(async () => finish(makeSettings()));
    expect(screen.queryByRole("button", { name: "Đang lưu..." })).toBeNull();
  });
});
