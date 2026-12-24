import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MailDeliveryLogs } from "@/components/admin/mail-delivery-logs";
import { api } from "@/lib/api-client";
import type { AdminMailbox, AdminMailLog, MailLogCounts, Page } from "@/types/api";

vi.mock("@/lib/api-client", () => ({
  api: {
    get: vi.fn(),
  },
}));

const mockedGet = vi.mocked(api.get);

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

const BROADCAST_LOG: AdminMailLog = {
  id: "log-1",
  created_at: "2026-11-25T09:00:00Z",
  mailbox_id: "mb-1",
  from_email: "ops@company.com",
  to_email: "a@company.com, b@company.com, c@company.com",
  subject: "[WikiHub] Account request: qa",
  kind: "contact_request",
  status: "partial",
  error_code: "auth_failed",
  error: "c@company.com: 535 Bad credentials",
  recipients: [
    {
      to_email: "a@company.com",
      from_email: "a@company.com",
      mailbox_id: "mb-1",
      status: "sent",
      error_code: null,
      error: null,
    },
    {
      to_email: "b@company.com",
      from_email: "b@company.com",
      mailbox_id: "mb-2",
      status: "sent",
      error_code: null,
      error: null,
    },
    {
      to_email: "c@company.com",
      from_email: "c@company.com",
      mailbox_id: "mb-3",
      status: "failed",
      error_code: "auth_failed",
      error: "535 Bad credentials",
    },
  ],
  actor_id: null,
  actor_username: null,
};

const FAILED_LOG: AdminMailLog = {
  id: "log-2",
  created_at: "2026-11-25T09:05:00Z",
  mailbox_id: "mb-1",
  from_email: "ops@company.com",
  to_email: "bad@wikihub.local",
  subject: "[WikiHub] Your password has been reset",
  kind: "password_reset",
  status: "failed",
  error_code: "undeliverable",
  error: "Recipient address 'bad@wikihub.local' uses a non-routable or invalid domain.",
  recipients: null,
  actor_id: "u-1",
  actor_username: "admin",
};

const COUNTS: MailLogCounts = { all: 2, sent: 0, failed: 2 };

describe("MailDeliveryLogs", () => {
  beforeEach(() => {
    mockedGet.mockReset();
    mockedGet.mockImplementation(async (url: string) => {
      if (url.includes("/logs/counts")) return COUNTS;
      return {
        items: [FAILED_LOG, BROADCAST_LOG],
        total: 2,
        limit: 25,
        offset: 0,
      } satisfies Page<AdminMailLog>;
    });
  });

  it("renders grouped broadcast recipients, supports column sorting, and opens per-recipient breakdown", async () => {
    const actor = userEvent.setup();
    render(<MailDeliveryLogs mailboxes={[MAILBOX]} />);

    await waitFor(() => {
      expect(screen.getByText(/3 recipients/i)).toBeInTheDocument();
      expect(screen.getByText(/Partial \(2\/3\)/i)).toBeInTheDocument();
    });

    await actor.click(screen.getByRole("button", { name: "Subject" }));
    await waitFor(() => {
      expect(mockedGet).toHaveBeenCalledWith(
        expect.stringContaining("sort=subject&order=asc"),
      );
    });

    const inspectButtons = screen.getAllByRole("button", { name: "Inspect" });
    await actor.click(inspectButtons[1]!);
    await waitFor(() => {
      expect(screen.getByText("Recipients breakdown")).toBeInTheDocument();
      expect(screen.getAllByText("c@company.com").length).toBeGreaterThanOrEqual(2);
    });
  });
});

describe("MailDeliveryLogs with sparse records", () => {
  const serve = (items: AdminMailLog[]) =>
    mockedGet.mockReset().mockImplementation(async (url: string) =>
      url.includes("/logs/counts") ? COUNTS : { items, total: items.length, limit: 25, offset: 0 },
    );

  it("turns a column's order around, and starts Time with the newest", async () => {
    serve([FAILED_LOG]);
    const actor = userEvent.setup();
    render(<MailDeliveryLogs mailboxes={[]} />);
    await screen.findByText("bad@wikihub.local");
    const asked = (query: string) =>
      waitFor(() => {
        const lists = mockedGet.mock.calls.map(([url]) => url).filter((url) => url.includes("sort="));
        expect(lists.at(-1)).toContain(query);
      });

    await actor.click(screen.getByRole("button", { name: "Subject" }));
    await asked("sort=subject&order=asc");
    await actor.click(screen.getByRole("button", { name: "Subject" }));
    await asked("sort=subject&order=desc");
    await actor.click(screen.getByRole("button", { name: "Subject" }));
    await asked("sort=subject&order=asc");
    await actor.click(screen.getByRole("button", { name: "Time" }));
    await asked("sort=created_at&order=desc");
  });

  it("ignores a list that arrives after another tab was chosen", async () => {
    let release!: (page: unknown) => void;
    mockedGet.mockReset().mockImplementation((url: string) => {
      if (url.includes("/logs/counts")) return Promise.resolve(COUNTS);
      if (url.includes("status=all")) return new Promise((resolve) => (release = resolve));
      return Promise.resolve({ items: [FAILED_LOG], total: 1, limit: 25, offset: 0 });
    });
    render(<MailDeliveryLogs mailboxes={[]} />);
    await userEvent.setup().click(screen.getByRole("tab", { name: /^Failed/ }));
    await screen.findByText("bad@wikihub.local");

    await act(async () => release({ items: [BROADCAST_LOG], total: 1, limit: 25, offset: 0 }));
    expect(screen.queryByText(/3 recipients/i)).toBeNull();
    expect(screen.getByText("bad@wikihub.local")).toBeInTheDocument();
  });

  it("explains a failure with whatever the server recorded", async () => {
    serve([
      { ...FAILED_LOG, id: "a", to_email: "code@example.test", error: null, error_code: "timeout" },
      { ...FAILED_LOG, id: "b", to_email: "none@example.test", error: null, error_code: null },
      { ...BROADCAST_LOG, id: "c", to_email: "part@example.test", recipients: null },
    ]);
    render(<MailDeliveryLogs mailboxes={[]} />);
    const row = async (email: string) =>
      within((await screen.findByText(email)).closest("tr") as HTMLElement);

    expect((await row("code@example.test")).getByText("timeout")).toBeInTheDocument();
    expect((await row("none@example.test")).getByText("—")).toBeInTheDocument();
    expect((await row("part@example.test")).getByText("Partial (0/0)")).toBeInTheDocument();
  });

  it("still lists and opens a kind of mail it does not know", async () => {
    serve([{ ...FAILED_LOG, kind: "from_a_newer_server" as never }]);
    render(<MailDeliveryLogs mailboxes={[]} />);
    const row = within((await screen.findByText("bad@wikihub.local")).closest("tr") as HTMLElement);
    expect(row.getByText("Contact request")).toBeInTheDocument();

    await userEvent.setup().click(row.getByRole("button", { name: "Inspect" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Contact request")).toBeInTheDocument();
    expect(dialog.getByText("undeliverable")).toBeInTheDocument();
  });

  it("keeps the mailbox filter readable after that mailbox is removed", async () => {
    serve([FAILED_LOG]);
    const actor = userEvent.setup();
    const { rerender } = render(<MailDeliveryLogs mailboxes={[MAILBOX]} />);
    await actor.click(screen.getByRole("button", { name: "Mailbox" }));
    await actor.click(await screen.findByRole("menuitemradio", { name: "ops@company.com" }));
    expect(screen.getByRole("button", { name: "Mailbox" })).toHaveTextContent("ops@company.com");

    rerender(<MailDeliveryLogs mailboxes={[{ ...MAILBOX, id: "mb-2", email: "new@company.com" }]} />);
    expect(screen.getByRole("button", { name: "Mailbox" })).toHaveTextContent("mb-1");
  });
});
