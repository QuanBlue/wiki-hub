import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import { IssuesList } from "@/components/admin/issues-list";
import { MailDeliveryLogs } from "@/components/admin/mail-delivery-logs";
import { MailSections } from "@/components/admin/mail-sections";
import { OfficePreviewViewer } from "@/components/admin/office-preview-viewer";
import { RequestActions } from "@/components/admin/request-actions";
import { MailSummaryProvider } from "@/components/layout/mail-summary-provider";
import { api, apiFetch } from "@/lib/api-client";
import type {
  AdminAccount,
  AdminMailbox,
  AdminMailLog,
  InboxItem,
  Issue,
  MailLogCounts,
  MailSummary,
  Page,
  RequestActionPreview,
} from "@/types/api";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  apiFetch: vi.fn(),
}));

const mockedApi = vi.mocked(api);
const mockedApiFetch = vi.mocked(apiFetch);

const MAILBOX: AdminMailbox = {
  id: "mb-1",
  user_id: "u-1",
  username: "admin",
  user_full_name: "Admin",
  user_is_active: true,
  email: "ops@company.com",
  display_name: "WikiHub",
  smtp_host: "smtp.company.com",
  smtp_port: 587,
  smtp_security: "starttls",
  smtp_username: "ops@company.com",
  has_password: true,
  is_enabled: true,
  effective_enabled: true,
  health_status: "ok",
  health_checked_at: "2026-11-25T08:00:00Z",
  health_error: null,
  created_at: "2026-11-01T08:00:00Z",
};

function makeLog(overrides: Partial<AdminMailLog> = {}): AdminMailLog {
  return {
    id: "log-1",
    created_at: "2026-11-25T09:00:00Z",
    mailbox_id: "mb-1",
    from_email: "ops@company.com",
    to_email: "user@company.com",
    subject: "Welcome",
    kind: "account_created",
    status: "sent",
    error_code: null,
    error: null,
    recipients: null,
    actor_id: "u-1",
    actor_username: "admin",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete (window as unknown as { DocsAPI?: unknown }).DocsAPI;
});

describe("MailSections & MailDeliveryLogs", () => {
  it("switches between Mail pool and Delivery logs tabs in MailSections", async () => {
    const user = userEvent.setup();
    mockedApi.get.mockImplementation(async (url: string) => {
      if (url.includes("/logs/counts")) return { all: 0, sent: 0, failed: 0 };
      return { items: [], total: 0, limit: 25, offset: 0 };
    });

    render(
      <MailSections
        initialMailboxes={[MAILBOX]}
        administrators={[{ id: "u-1", username: "admin", full_name: "Admin" } as AdminAccount]}
        currentUserId="u-1"
        currentUserIsProtected={false}
      />,
    );

    expect(screen.getByRole("tab", { name: "Mail pool" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Delivery logs" }));
    expect(screen.getByRole("tab", { name: "Delivery logs" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Email delivery history")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Mail pool" }));
    expect(screen.getByRole("tab", { name: "Mail pool" })).toHaveAttribute("aria-selected", "true");
  });

  it("covers all filters, status tabs, search/clear, pagination, group recipients, error toast, and detail modal", async () => {
    const user = userEvent.setup();
    const sentLog = makeLog({
      id: "log-sent",
      status: "sent",
      from_email: "",
      subject: "",
      actor_username: null,
      recipients: null,
    });
    const singleFailedLog = makeLog({
      id: "log-single-fail",
      status: "failed",
      from_email: "",
      to_email: "bad@example.com",
      subject: "Reset failed",
      kind: "password_reset",
      error_code: null,
      error: "Connection refused",
      recipients: null,
      actor_username: "admin",
    });
    const groupAllSentLog = makeLog({
      id: "log-group-4",
      status: "sent",
      subject: "Group sent",
      recipients: [
        { to_email: "a@x.com", from_email: "", mailbox_id: "mb-1", status: "sent", error_code: null, error: null },
        { to_email: "b@x.com", from_email: "ops@x.com", mailbox_id: "mb-1", status: "sent", error_code: null, error: null },
        { to_email: "c@x.com", from_email: "ops@x.com", mailbox_id: "mb-1", status: "sent", error_code: null, error: null },
        { to_email: "d@x.com", from_email: "ops@x.com", mailbox_id: "mb-1", status: "sent", error_code: null, error: null },
      ],
    });

    const counts: MailLogCounts = { all: 30, sent: 28, failed: 2 };
    let failNext = false;
    let emptyNext = false;

    mockedApi.get.mockImplementation(async (url: string) => {
      if (failNext) throw new Error("load error");
      if (url.includes("/logs/counts")) return counts;
      if (emptyNext) {
        return { items: [], total: 0, limit: 25, offset: 0 } satisfies Page<AdminMailLog>;
      }
      return {
        items: [sentLog, singleFailedLog, groupAllSentLog],
        total: 30,
        limit: 25,
        offset: 0,
      } satisfies Page<AdminMailLog>;
    });

    render(<MailDeliveryLogs mailboxes={[MAILBOX]} />);
    await screen.findByText("4 recipients");
    expect(screen.getByText("+1")).toBeInTheDocument();

    // Toggle sort direction on already-active column (created_at)
    await user.click(screen.getByRole("button", { name: "Time" }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("sort=created_at&order=asc")),
    );

    // Status tab switch (Sent -> Failed)
    await user.click(screen.getByRole("tab", { name: /^Sent/ }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("status=sent")),
    );

    // Kind Select + Mailbox Select
    await user.click(screen.getAllByRole("button", { name: "Type" })[0]!);
    await user.click(await screen.findByRole("menuitemradio", { name: "Password reset" }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("kind=password_reset")),
    );

    await user.click(screen.getByRole("button", { name: "Mailbox" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "ops@company.com" }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("mailbox_id=mb-1")),
    );

    // Clear all filters
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument(),
    );

    // Search input + Clear search X button
    const searchBox = screen.getByLabelText("Search recipient, subject, or error…");
    await user.type(searchBox, "bad");
    await waitFor(
      () => expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("q=bad")),
      { timeout: 2000 },
    );
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(searchBox).toHaveValue("");

    // Rows per page + Next / Prev pagination + Refresh
    await user.click(screen.getByRole("button", { name: "Rows" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "10" }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("limit=10")),
    );
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("offset=10")),
    );
    await user.click(screen.getByRole("button", { name: "Previous" }));
    await waitFor(() =>
      expect(mockedApi.get).toHaveBeenCalledWith(expect.stringContaining("offset=0")),
    );
    await user.click(screen.getByRole("button", { name: "Refresh delivery logs" }));

    // Inspect single-recipient failed log (shows From/To + Failure reason, no error_code) and close
    const inspectBtns = screen.getAllByRole("button", { name: "Inspect" });
    await user.click(inspectBtns[1]!);
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("Failure reason")).toBeInTheDocument();
    expect(within(dlg).getByText("No mailbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Inspect single-recipient sent log (no error panel) and group log (from_email fallback)
    await user.click(screen.getAllByRole("button", { name: "Inspect" })[0]!);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(screen.getAllByRole("button", { name: "Inspect" })[2]!);
    expect(await screen.findByText("Recipients breakdown")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Empty state + load failure + mailboxes=[] branch
    emptyNext = true;
    await user.click(screen.getByRole("button", { name: "Refresh delivery logs" }));
    expect(await screen.findByText("No email delivery logs found")).toBeInTheDocument();

    emptyNext = false;
    failNext = true;
    await user.click(screen.getByRole("button", { name: "Refresh delivery logs" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not load email delivery logs."));

    failNext = false;
    cleanup();
    render(<MailDeliveryLogs mailboxes={[]} />);
    expect(screen.queryAllByRole("button", { name: "Mailbox" })).toHaveLength(0);
  });
});

describe("OfficePreviewViewer coverage edges", () => {
  it("rewrites localhost document server host for remote hostnames, handles timeout + Retry, and ignores destroyEditor errors", async () => {
    vi.stubEnv("NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL", "http://localhost:8080/");
    const origLocation = window.location;
    vi.stubGlobal("location", { ...origLocation, hostname: "wiki.corp.test" });

    const appendedScripts: HTMLScriptElement[] = [];
    vi.spyOn(document.head, "appendChild").mockImplementation(((node: Node) => {
      appendedScripts.push(node as HTMLScriptElement);
      return node;
    }) as never);

    const editors: Array<{
      config: { events: { onDocumentReady?: () => void } };
      destroyEditor: ReturnType<typeof vi.fn>;
    }> = [];
    (window as unknown as { DocsAPI?: unknown }).DocsAPI = {
      DocEditor: function (_id: string, config: { events: { onDocumentReady?: () => void } }) {
        const ed = {
          config,
          destroyEditor: vi.fn(() => {
            throw new Error("teardown boom");
          }),
        };
        editors.push(ed);
        return ed;
      },
    };

    mockedApiFetch.mockResolvedValue({ config: { document: {}, events: {} } });

    vi.useFakeTimers();
    const { unmount } = render(<OfficePreviewViewer storageKey="docs/test.docx" filename="test.docx" />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(editors).toHaveLength(1);

    // Advance past the 60s start timeout
    await act(async () => {
      vi.advanceTimersByTime(60_001);
    });
    expect(screen.getByText(/took too long to respond/)).toBeInTheDocument();

    // Retry resets error and re-mounts editor; ready succeeds
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(editors).toHaveLength(2);
    act(() => editors[1]!.config.events.onDocumentReady?.());
    expect(screen.queryByText("Loading preview…")).not.toBeInTheDocument();

    // Unmount hits catch around destroyEditor()
    expect(() => unmount()).not.toThrow();
    expect(editors[1]!.destroyEditor).toHaveBeenCalled();

    // Also test hostname rewrite when DocsAPI is NOT yet installed (checks script.src)
    delete (window as unknown as { DocsAPI?: unknown }).DocsAPI;
    render(<OfficePreviewViewer storageKey="docs/two.docx" filename="two.docx" />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(appendedScripts.at(-1)?.src).toBe("http://wiki.corp.test:8080/web-apps/apps/api/documents/api.js");
  });
});

describe("IssuesList assignIssue inside dialog", () => {
  it("assigns with full name, username fallback, and unassigns from the issue dialog", async () => {
    const user = userEvent.setup();
    const baseIssue: Issue = {
      id: "issue-1",
      title: "Broken export",
      description: "Details",
      status: "open",
      page_url: "/spaces/ENG",
      labels: [],
      reporter: { id: "u1", username: "alice", full_name: "Alice" },
      assignee: null,
      attachments: [],
      notes: [],
      created_at: "2026-10-02T08:00:00Z",
      updated_at: "2026-10-02T08:00:00Z",
      resolved_at: null,
      can_claim: true,
      can_set_status: true,
    };
    const people = [
      { id: "u2", username: "bob", full_name: "Bob Tran" },
      { id: "u3", username: "carol", full_name: "   " },
    ];
    mockedApi.get.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/v1/issues/counts")) return { open: 1, in_progress: 0, done: 0 };
      if (path.startsWith("/api/v1/issues/people")) return people;
      if (path.startsWith("/api/v1/issues/assignees")) return people;
      return { items: [baseIssue], total: 1, limit: 20, offset: 0 };
    });
    mockedApi.put
      .mockResolvedValueOnce({ ...baseIssue, assignee: people[0] })
      .mockResolvedValueOnce({ ...baseIssue, assignee: people[1] })
      .mockResolvedValueOnce({ ...baseIssue, assignee: null });

    render(<IssuesList />);
    await user.click(await screen.findByRole("button", { name: /Broken export/ }));
    const dialog = await screen.findByRole("dialog");

    // Assign to Bob Tran (uses full_name)
    await user.click(within(dialog).getByRole("button", { name: "Assign" }));
    await user.click(await screen.findByRole("option", { name: /bob.*Bob Tran/ }));
    await waitFor(() =>
      expect(mockedApi.put).toHaveBeenCalledWith("/api/v1/issues/issue-1/assignee", {
        assignee_id: "u2",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("Assigned to Bob Tran.");

    // Assign to Carol (blank full_name falls back to username)
    await user.click(within(dialog).getByRole("button", { name: "Assign" }));
    await user.click(await screen.findByRole("option", { name: /^carol$/ }));
    await waitFor(() =>
      expect(mockedApi.put).toHaveBeenCalledWith("/api/v1/issues/issue-1/assignee", {
        assignee_id: "u3",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("Assigned to carol.");

    // Unassign (NOBODY -> null)
    await user.click(within(dialog).getByRole("button", { name: "Assign" }));
    await user.click(await screen.findByRole("option", { name: /Nobody/ }));
    await waitFor(() =>
      expect(mockedApi.put).toHaveBeenCalledWith("/api/v1/issues/issue-1/assignee", {
        assignee_id: null,
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("Issue unassigned.");
  });
});

describe("RequestActions SetPasswordDialog email notification branches", () => {
  function renderWithMail(item: InboxItem) {
    const summary: MailSummary = {
      has_mailbox: true,
      has_inbox: true,
      mailbox_id: "mb-1",
      mailbox_email: "ops@example.test",
      health_status: "ok",
      health_error: null,
      unread_count: 1,
      can_send_account_mail: true,
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <MailSummaryProvider initial={summary} poll={false}>
          <RequestActions item={item} onChanged={vi.fn()} />
        </MailSummaryProvider>
      </QueryClientProvider>,
    );
  }

  it("emails the new password when canEmailAccounts is true and reports success, email_error, and generic failure", async () => {
    const user = userEvent.setup();
    const item: InboxItem = {
      id: "req-1",
      kind: "password_reset",
      requester_name: "Bob Tran",
      requester_email: "attacker@example.org",
      requester_username: "bob",
      message: "",
      created_at: "2026-09-28T08:00:00Z",
      read_at: "2026-09-28T08:01:00Z",
      resolved_at: null,
      delivery_status: "sent",
      delivery_error: null,
      mailbox_email: "ops@example.test",
    };
    const preview: RequestActionPreview = {
      kind: "password_reset",
      suggested_username: null,
      email_in_use: false,
      matched_account: {
        id: "u-9",
        username: "bob",
        full_name: "Bob Tran",
        email: "bob@example.org",
        is_active: true,
      },
      email_matches: false,
      auto_action: "reset_password",
      auto_allowed: false,
      auto_blocked: "email_mismatch",
    };

    mockedApi.get.mockResolvedValue(preview);
    mockedApi.patch.mockResolvedValue({ ...item, resolved_at: "2026-09-28T09:00:00Z" });
    mockedApi.post
      // 1st attempt: password-reset + notify-password-reset succeeds
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ email_sent: true, email_error: null })
      // 2nd attempt: password-reset + notify-password-reset fails with email_error
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ email_sent: false, email_error: "535 auth" })
      // 3rd attempt: password-reset + notify-password-reset fails without email_error
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ email_sent: false, email_error: null });

    for (const expectedToast of [
      { type: "success" as const, text: "New password emailed to bob@example.org." },
      {
        type: "error" as const,
        text: "Could not email the new password to bob@example.org (535 auth). Share it another way.",
      },
      {
        type: "error" as const,
        text: "Could not email the new password to bob@example.org. Share it another way.",
      },
    ]) {
      const { unmount } = renderWithMail(item);
      const manual = await screen.findByRole("button", { name: "Set password manually" });
      await waitFor(() => expect(manual).toBeEnabled());
      await user.click(manual);

      const dlg = await screen.findByRole("dialog", { name: "Set a password for bob" });
      await user.type(within(dlg).getByLabelText("New password"), "StrongPass-123");
      await user.click(within(dlg).getByRole("button", { name: "Set password" }));

      if (expectedToast.type === "success") {
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expectedToast.text));
      } else {
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expectedToast.text));
      }
      unmount();
    }
  });
});
