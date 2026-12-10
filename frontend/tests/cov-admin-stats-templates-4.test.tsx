import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import AdminAuditLogsPage from "@/app/admin/audit-logs/page";
import { AddAdminDialog } from "@/components/admin/add-admin-dialog";
import { CreateUserDialog } from "@/components/admin/create-user-dialog";
import { LoginPanelSettings } from "@/components/admin/login-panel-settings";
import { SiteSettingsForm } from "@/components/admin/site-settings-form";
import { UserRowActions } from "@/components/admin/user-row-actions";
import { MailSummaryProvider } from "@/components/layout/mail-summary-provider";
import { LocaleProvider } from "@/lib/i18n/context";
import {
  getStatsOverview,
  getStatsTopContributors,
} from "@/lib/admin";
import { api } from "@/lib/api-client";
import { getCurrentUser } from "@/lib/auth";
import { serverGet } from "@/lib/server-api";
import type {
  AuditLogEntry,
  LoginPanel,
  MailSummary,
  Page,
  SiteSettings,
  StatsOverview,
  StatsTopContributors,
  User,
} from "@/types/api";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
    push: vi.fn(),
    replace: vi.fn(),
  }),
  usePathname: () => "/admin/audit-logs",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/server-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server-api")>();
  return {
    ...actual,
    serverGet: vi.fn(),
  };
});

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    },
  };
});

vi.mock("@/components/theme-color-provider", () => ({
  useThemeSettings: () => ({
    siteName: "WikiHub",
    themeColor: "blue",
    defaultFont: "inter",
    logoIcon: "default",
    customLogoUrl: null,
    seasonalTheme: {
      preset: "none",
      event_id: null,
      event_name_en: null,
      event_name_vi: null,
      source: "off",
    },
    previewSeasonalPreset: null,
    effectiveSeasonalPreset: "none",
    setSiteName: vi.fn(),
    setThemeColor: vi.fn(),
    setDefaultFont: vi.fn(),
    setLogoIcon: vi.fn(),
    setCustomLogoUrl: vi.fn(),
    setSeasonalTheme: vi.fn(),
    refreshSeasonalTheme: vi.fn(),
    setPreviewSeasonalPreset: vi.fn(),
  }),
}));

const mockedServerGet = vi.mocked(serverGet);
const mockedGetCurrentUser = vi.mocked(getCurrentUser);
const mockedApi = vi.mocked(api);

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "u-1",
    username: "alice",
    email: "alice@example.com",
    full_name: "Alice Member",
    avatar_url: null,
    bio: "",
    pronouns: "",
    profile_url: "",
    social_links: [],
    company: "",
    is_active: true,
    is_superuser: false,
    is_effective_admin: false,
    is_protected: false,
    receive_admin_emails: false,
    totp_enabled: false,
    last_login_at: null,
    privacy_accepted_at: null,
    created_at: "2026-01-01T00:00:00Z",
    groups: [],
    group_memberships: [],
    global_permissions: [],
    global_permission_overrides: [],
    global_permissions_from_groups: [],
    ...overrides,
  };
}

const MAIL_SUMMARY: MailSummary = {
  has_mailbox: false,
  has_inbox: false,
  mailbox_id: null,
  mailbox_email: null,
  health_status: null,
  health_error: null,
  unread_count: 0,
  latest_request_at: null,
  can_send_account_mail: true,
};

function makeLoginPanel(): LoginPanel {
  return {
    hide_image: false,
    en: {
      tagline: null,
      headline: null,
      subheading: null,
      footer: null,
      features: [
        { enabled: true, title: null, description: null },
        { enabled: true, title: null, description: null },
        { enabled: true, title: null, description: null },
      ],
    },
    vi: {
      tagline: null,
      headline: null,
      subheading: null,
      footer: null,
      features: [
        { enabled: true, title: null, description: null },
        { enabled: true, title: null, description: null },
        { enabled: true, title: null, description: null },
      ],
    },
  };
}

function makeSiteSettings2faAll(): SiteSettings {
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
      announcement: null,
      seasonal_theme: null,
      login_panel: null,
      session_ttl_hours: null,
      trash_retention_days: null,
      public_shares_enabled: null,
      chat_enabled: null,
      require_2fa_mode: "all",
    },
    effective: {
      site_name: "WikiHub",
      theme_color: "blue",
      default_font: "inter",
      logo_icon: "default",
      custom_logo_url: null,
      max_upload_size_mb: 25,
      max_upload_size_bytes: 25 * 1024 * 1024,
      max_backup_import_size_mb: 2048,
      max_backup_import_size_bytes: 2048 * 1024 * 1024,
      allowed_attachment_types: [".png"],
      sidebar_permissions: {
        home: ["admin", "member"],
        spaces: ["admin", "member"],
        favorites: ["admin", "member"],
        pinned: ["admin", "member"],
        settings: ["admin"],
        backups: ["admin"],
      },
      session_ttl_hours: 168,
      trash_retention_days: 30,
      public_shares_enabled: true,
      chat_enabled: true,
      require_2fa_mode: "all",
    },
    updated_at: null,
    updated_by_username: null,
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  mockedGetCurrentUser.mockResolvedValue({
    ...makeUser({
      id: "admin-1",
      username: "root",
      is_superuser: true,
      is_effective_admin: true,
      is_protected: true,
    }),
    impersonator: null,
  });
  mockedApi.get.mockResolvedValue({ items: [], total: 0, limit: 100, offset: 0 });
  mockedApi.post.mockResolvedValue({});
  mockedApi.patch.mockResolvedValue({});
  mockedApi.delete.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe("lib/admin.ts & AdminAuditLogsPage coverage", () => {
  it("builds date-range query params for getStatsOverview and getStatsTopContributors", async () => {
    mockedServerGet.mockImplementation(async (path: string) => {
      if (path.includes("/top-contributors")) {
        return {
          range_days: 10,
          start_date: "2026-10-01",
          end_date: "2026-10-10",
          items: [],
        } satisfies StatsTopContributors;
      }
      return {} as StatsOverview;
    });

    await getStatsOverview({ start: "2026-10-01", end: "2026-10-10" });
    expect(mockedServerGet).toHaveBeenCalledWith(
      "/api/v1/admin/statistics/overview?start=2026-10-01&end=2026-10-10",
    );

    await getStatsOverview({ range: "7d" });
    expect(mockedServerGet).toHaveBeenCalledWith("/api/v1/admin/statistics/overview?range=7d");

    await getStatsTopContributors("7d");
    expect(mockedServerGet).toHaveBeenCalledWith(
      "/api/v1/admin/statistics/top-contributors?range=7d",
    );

    await getStatsTopContributors({ start: "2026-10-01", end: "2026-10-10" });
    expect(mockedServerGet).toHaveBeenCalledWith(
      "/api/v1/admin/statistics/top-contributors?start=2026-10-01&end=2026-10-10",
    );
  });

  it("summarizes email, full_name, source, self_service, reason, and health in AdminAuditLogsPage", async () => {
    const entries: AuditLogEntry[] = [
      {
        id: "aud-1",
        created_at: "2026-10-10T10:00:00Z",
        actor_id: "u-1",
        actor_username: "root",
        impersonator_username: null,
        action: "user_updated",
        entity_type: "user",
        entity_id: "u-2",
        entity_label: "alice",
        ip_address: "127.0.0.1",
        details: {
          email: "a@b.com",
          full_name: "Alice",
          source: "manual",
        },
      },
      {
        id: "aud-2",
        created_at: "2026-10-10T10:01:00Z",
        actor_id: "u-2",
        actor_username: "alice",
        impersonator_username: null,
        action: "two_factor_reset",
        entity_type: "user",
        entity_id: "u-2",
        entity_label: "alice",
        ip_address: null,
        details: {
          self_service: true,
          reason: "cleanup",
          health: "ok",
        },
      },
      {
        id: "aud-3",
        created_at: "2026-10-10T10:02:00Z",
        actor_id: "admin-1",
        actor_username: "root",
        impersonator_username: null,
        action: "two_factor_reset",
        entity_type: "user",
        entity_id: "u-3",
        entity_label: "bob",
        ip_address: "10.0.0.1",
        details: {
          self_service: false,
        },
      },
    ];

    mockedServerGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/v1/audit-logs/actions")) return ["user_updated", "two_factor_reset"];
      if (path.startsWith("/api/v1/audit-logs/actors")) return ["root", "alice"];
      return {
        items: entries,
        total: entries.length,
        limit: 50,
        offset: 0,
      } satisfies Page<AuditLogEntry>;
    });

    const node = await AdminAuditLogsPage({
      searchParams: Promise.resolve({}),
    });

    render(<LocaleProvider initialLocale="en">{node}</LocaleProvider>);

    expect(screen.getByText("email: a@b.com")).toBeInTheDocument();
    expect(screen.getByText("name: Alice")).toBeInTheDocument();
    expect(screen.getByText("source: manual")).toBeInTheDocument();
    expect(screen.getByText("self-service")).toBeInTheDocument();
    expect(screen.getByText("reason: cleanup")).toBeInTheDocument();
    expect(screen.getByText("health: ok")).toBeInTheDocument();
    expect(screen.getByText("by admin")).toBeInTheDocument();
  });
});

describe("AddAdminDialog, CreateUserDialog, UserRowActions, LoginPanelSettings, SiteSettingsForm coverage", () => {
  it("reports warning when account email delivery fails in AddAdminDialog promote and create flows", async () => {
    const user = userEvent.setup();
    const eligibleMember = makeUser({ id: "u-bob", username: "bob", full_name: "Bob Member" });

    mockedApi.get.mockImplementation(async (path: string) => {
      if (path.includes("role=member")) {
        return { items: [eligibleMember], total: 1, limit: 100, offset: 0 } satisfies Page<User>;
      }
      return { items: [], total: 0, limit: 10, offset: 0 } satisfies Page<User>;
    });

    mockedApi.patch.mockResolvedValue(
      makeUser({ id: "u-bob", username: "bob", is_superuser: true, is_effective_admin: true }),
    );
    mockedApi.post.mockImplementation(async (path: string) => {
      if (path === "/api/v1/admin-mail/notify-admin-granted") {
        return { email_sent: false, email_error: "SMTP 535" };
      }
      if (path === "/api/v1/users") {
        return makeUser({
          id: "u-dave",
          username: "dave",
          email: "dave@corp.com",
          full_name: "Dave Smith",
          is_superuser: true,
          is_effective_admin: true,
        });
      }
      if (path === "/api/v1/admin-mail/notify-account-created") {
        return { email_sent: false, email_error: "Mailbox down" };
      }
      return {};
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider initialLocale="en">
          <MailSummaryProvider initial={MAIL_SUMMARY} poll={false}>
            <AddAdminDialog viewerIsSystemAdmin />
          </MailSummaryProvider>
        </LocaleProvider>
      </QueryClientProvider>,
    );

    // 1. Promote member flow -> email_error error toast
    await user.click(screen.getByRole("button", { name: "Add administrator" }));
    const promoteTrigger = await screen.findByText("Select a member to promote…");
    await user.click(promoteTrigger);
    await user.click(await screen.findByText(/Bob Member/));
    await user.click(screen.getByRole("button", { name: "Add as administrator" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("SMTP 535")),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // 2. Create new administrator flow -> email_error error toast
    await user.click(screen.getByRole("button", { name: "Add administrator" }));
    await user.click(await screen.findByRole("button", { name: "Create new administrator" }));
    await user.type(document.getElementById("new-admin-first-name")!, "Dave");
    await user.type(document.getElementById("new-admin-last-name")!, "Smith");
    await user.type(document.getElementById("new-admin-username")!, "dave");
    await user.type(document.getElementById("new-admin-email")!, "dave@corp.com");
    await user.type(document.getElementById("new-admin-password")!, "StrongPass123!");

    const createBtn = screen.getByRole("button", { name: "Create administrator" });
    await waitFor(() => expect(createBtn).toBeEnabled(), { timeout: 2000 });
    await user.click(createBtn);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Mailbox down")),
    );
  });

  it("reports warning when welcome email delivery fails in CreateUserDialog", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    mockedApi.get.mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
    mockedApi.post.mockImplementation(async (path: string) => {
      if (path === "/api/v1/users") {
        return makeUser({
          id: "u-jdoe",
          username: "jdoe",
          email: "jdoe@example.com",
          full_name: "Jane Doe",
        });
      }
      if (path === "/api/v1/admin-mail/notify-account-created") {
        return { email_sent: false, email_error: "Relay refused" };
      }
      return {};
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider initialLocale="en">
          <MailSummaryProvider initial={MAIL_SUMMARY} poll={false}>
            <CreateUserDialog viewerIsSystemAdmin open onOpenChange={onOpenChange} />
          </MailSummaryProvider>
        </LocaleProvider>
      </QueryClientProvider>,
    );

    await user.type(document.getElementById("new-first-name")!, "Jane");
    await user.type(document.getElementById("new-last-name")!, "Doe");
    await user.type(document.getElementById("new-username")!, "jdoe");
    await user.type(document.getElementById("new-email")!, "jdoe@example.com");
    await user.type(document.getElementById("new-password")!, "StrongPass123!");

    const dialog = screen.getByRole("dialog");
    const submitBtn = dialog.querySelector('button[type="submit"]') as HTMLButtonElement;
    await waitFor(() => expect(submitBtn).toBeEnabled(), { timeout: 2000 });
    await user.click(submitBtn);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Relay refused")),
    );
  });

  it("covers UserRowActions peer-admin 2FA title/disabled styling and non-ApiError 2FA reset failure", async () => {
    const user = userEvent.setup();

    const peerAdmin = makeUser({
      id: "u-peer",
      username: "peeradmin",
      is_superuser: true,
      is_effective_admin: true,
      totp_enabled: true,
    });
    const memberWith2fa = makeUser({
      id: "u-member",
      username: "alice",
      totp_enabled: true,
    });

    render(
      <LocaleProvider initialLocale="en">
        <UserRowActions
          user={peerAdmin}
          isSelf={false}
          viewerIsProtected={false}
          viewerIsSystemAdmin
        />
        <UserRowActions
          user={memberWith2fa}
          isSelf={false}
          viewerIsProtected={false}
          viewerIsSystemAdmin
        />
      </LocaleProvider>,
    );

    const peerResetBtn = screen.getByRole("button", { name: "Reset 2FA for peeradmin" });
    expect(peerResetBtn).toBeDisabled();
    expect(peerResetBtn).toHaveAttribute(
      "title",
      "Only the built-in super administrator can edit another administrator's account.",
    );

    mockedApi.post.mockRejectedValueOnce(new Error("socket hangup"));
    await user.click(screen.getByRole("button", { name: "Reset 2FA for alice" }));
    const confirmDlg = await screen.findByRole("alertdialog");
    await user.click(within(confirmDlg).getByRole("button", { name: "Reset 2FA" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not reset two-factor authentication."),
    );
  });

  it("updates and clears Blurb 1 description in LoginPanelSettings and shows All users 2FA badge in SiteSettingsForm", () => {
    const onPanelChange = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <LoginPanelSettings
          value={makeLoginPanel()}
          onChange={onPanelChange}
          imageUrl={null}
          onImageUrlChange={vi.fn()}
          hasUploadedImage={false}
          siteName="WikiHub"
          themeColor="blue"
          pending={false}
          dirty={false}
        />
        <SiteSettingsForm settings={makeSiteSettings2faAll()} />
      </LocaleProvider>,
    );

    const descInput = screen.getByLabelText("Blurb 1 description");
    fireEvent.change(descInput, { target: { value: "Fast indexing" } });
    expect(onPanelChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        en: expect.objectContaining({
          features: expect.arrayContaining([
            expect.objectContaining({ description: "Fast indexing" }),
          ]),
        }),
      }),
    );

    fireEvent.change(descInput, { target: { value: "" } });
    expect(onPanelChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        en: expect.objectContaining({
          features: expect.arrayContaining([
            expect.objectContaining({ description: null }),
          ]),
        }),
      }),
    );

    expect(screen.getByText("All users")).toBeInTheDocument();
  });
});
