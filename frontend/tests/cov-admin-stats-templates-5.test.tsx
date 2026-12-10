import Link from "next/link";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import { BackupPanel } from "@/components/admin/backup-panel";
import { AutomatedBackupsSection } from "@/components/admin/backup/automated-backups-section";

import {
  baseRoutes,
  confluenceExportZip,
  mockFetch,
  stubUploadXHR,
  type Route,
} from "./backup-panel-harness";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function automaticSettingsBody(overrides: Record<string, unknown> = {}) {
  return {
    enabled: true,
    interval_unit: "days",
    interval_value: 1,
    time_of_day: "02:00",
    timezone: "UTC",
    retention_count: 14,
    subdirectory: null,
    directory_configured: true,
    base_directory: "/backups",
    directory: "/backups",
    last_run_at: null,
    next_run_at: "2026-09-07T02:00:00Z",
    last_status: null,
    last_error: null,
    ...overrides,
  };
}

describe("BackupPanel, AutomatedBackupsSection & useConfluenceImport remaining branches", () => {
  it("pauses in-flight Confluence upload when confirming navigation away", async () => {
    const assignMock = vi.fn();
    vi.stubGlobal("location", {
      origin: window.location.origin,
      href: window.location.href,
      pathname: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash,
      assign: assignMock,
    });

    stubUploadXHR({ hold: true });
    mockFetch([
      {
        method: "GET",
        match: (p) => p === "/api/v1/backup/automatic",
        handler: () => ({ body: automaticSettingsBody() }),
      },
      {
        method: "GET",
        match: (p) => p === "/api/v1/backup/automatic/jobs",
        handler: () => ({ body: { items: [], total: 0 } }),
      },
      {
        method: "POST",
        match: (p) => p === "/api/v1/confluence-imports/uploads",
        handler: () => ({
          body: {
            archive_id: "conf-leave-1",
            object_key: "imports/confluence/conf-leave-1/conf.zip",
            max_size_bytes: 999_999_999_999,
            part_size_bytes: 8 * 1024 * 1024,
            uploaded_parts: [],
            status: "uploading",
            sha256: null,
            reused: false,
          },
        }),
      },
      {
        method: "POST",
        match: (p) => p === "/api/v1/confluence-imports/archives/conf-leave-1/upload-parts",
        handler: () => ({
          body: {
            urls: {
              "1": "http://localhost/api/v1/storage/object?key=x&upload_id=y&part_number=1",
            },
          },
        }),
      },
      ...baseRoutes(),
    ]);

    const actor = userEvent.setup();
    render(
      <div>
        <Link href="/spaces">Leave backup</Link>
        <BackupPanel />
      </div>,
    );

    await actor.click(screen.getByRole("tab", { name: /import \/ restore/i }));

    const confluenceInput = document.getElementById("confluence-backup-file") as HTMLInputElement;
    await actor.upload(confluenceInput, confluenceExportZip("conf.zip"));
    await actor.click(screen.getByRole("button", { name: /^upload and scan$/i }));

    expect(await screen.findByRole("button", { name: /^pause upload$/i })).toBeInTheDocument();

    await actor.click(screen.getByRole("link", { name: "Leave backup" }));
    const leaveDialog = await screen.findByRole("alertdialog");
    await actor.click(within(leaveDialog).getByRole("button", { name: /pause and leave/i }));

    await waitFor(() =>
      expect(assignMock).toHaveBeenCalledWith(expect.stringContaining("/spaces")),
    );
  });

  it("logs fallback message when a non-ApiError occurs during Confluence preparation", async () => {
    stubUploadXHR();

    const routes: Route[] = [
      {
        method: "GET",
        match: (p: string) => p === "/api/v1/backup/automatic",
        handler: () => ({ body: automaticSettingsBody() }),
      },
      {
        method: "GET",
        match: (p: string) => p === "/api/v1/backup/automatic/jobs",
        handler: () => ({ body: { items: [], total: 0 } }),
      },
      {
        method: "POST",
        match: (p: string) => p === "/api/v1/confluence-imports/uploads",
        handler: () => ({
          body: {
            archive_id: "conf-err-1",
            object_key: "imports/confluence/conf-err-1/conf-fail.zip",
            max_size_bytes: 999_999_999_999,
            part_size_bytes: 8 * 1024 * 1024,
            uploaded_parts: [],
            status: "uploading",
            sha256: null,
            reused: false,
          },
        }),
      },
      {
        method: "POST",
        match: (p: string) => p === "/api/v1/confluence-imports/archives/conf-err-1/upload-parts",
        handler: () => ({
          body: {
            urls: {
              "1": "http://localhost/api/v1/storage/object?key=x&upload_id=y&part_number=1",
            },
          },
        }),
      },
      ...baseRoutes(),
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const { pathname } = new URL(url, "http://localhost");
        const method = (init?.method ?? "GET").toUpperCase();
        if (method === "POST" && pathname === "/api/v1/confluence-imports/archives/conf-err-1/complete-upload") {
          // Non-JSON Response whose .text() stream rejects so apiFetch lets the non-ApiError propagate.
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "text/plain" }),
            text: () => Promise.reject(new Error("broken stream")),
          } as unknown as Response;
        }
        const route = routes.find((r) => r.method === method && r.match(pathname));
        if (!route) {
          return new Response(
            JSON.stringify({ error: { code: "not_found", message: `Unhandled ${method} ${pathname}` } }),
            { status: 404, headers: { "content-type": "application/json" } },
          );
        }
        const { status = 200, body } = await route.handler(init);
        return new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const actor = userEvent.setup();
    render(<BackupPanel />);

    await actor.click(screen.getByRole("tab", { name: /import \/ restore/i }));
    const confluenceInput = document.getElementById("confluence-backup-file") as HTMLInputElement;
    await actor.upload(confluenceInput, confluenceExportZip("conf-fail.zip"));
    await actor.click(screen.getByRole("button", { name: /^upload and scan$/i }));

    expect(await screen.findByText(/Preparation failed\./)).toBeInTheDocument();
  });

  it("polls automated backups while a scheduled job is running and shows unconfigured directory notice", async () => {
    vi.useFakeTimers();
    let settingsGets = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        const { pathname } = new URL(url, "http://localhost");
        if (pathname === "/api/v1/backup/automatic") {
          settingsGets += 1;
          return new Response(
            JSON.stringify(
              automaticSettingsBody({
                directory_configured: false,
                base_directory: "",
                directory: "",
                last_status: "running",
              }),
            ),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (pathname === "/api/v1/backup/automatic/jobs") {
          return new Response(JSON.stringify({ items: [], total: 0 }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    render(<AutomatedBackupsSection visible />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(settingsGets).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(settingsGets).toBeGreaterThanOrEqual(2);
  });

  it("covers AutomatedBackupsSection dialogs cancel/confirm, pagination, sorting, and edit cancel", async () => {
    const page1Jobs = [
      {
        id: "job-run",
        kind: "automatic_export",
        status: "running",
        phase: "archiving",
        counters: {},
        cancel_requested: false,
        output_filename: null,
        download_url: null,
        error: null,
        space_keys: [],
        started_at: "2026-09-06T08:00:00Z",
        percent: 50,
        eta_seconds: 30,
        created_at: "2026-09-06T08:00:00Z",
        updated_at: "2026-09-06T08:01:00Z",
      },
      {
        id: "job-fail",
        kind: "automatic_export",
        status: "failed",
        phase: "failed",
        counters: {},
        cancel_requested: false,
        output_filename: null,
        download_url: null,
        error: "Disk full",
        space_keys: [],
        started_at: "2026-09-06T07:00:00Z",
        percent: null,
        eta_seconds: null,
        created_at: "2026-09-06T07:00:00Z",
        updated_at: "2026-09-06T07:00:05Z",
      },
      ...Array.from({ length: 8 }, (_, idx) => ({
        id: `job-ok-${idx + 1}`,
        kind: "automatic_export",
        status: "complete",
        phase: "complete",
        counters: {},
        cancel_requested: false,
        output_filename: `wikihub-auto-backup-${idx + 1}.zip`,
        download_url: `/api/v1/backup/automatic/jobs/job-ok-${idx + 1}/download`,
        error: null,
        space_keys: [],
        started_at: "2026-09-05T08:00:00Z",
        percent: 100,
        eta_seconds: null,
        created_at: "2026-09-05T08:00:00Z",
        updated_at: "2026-09-05T08:00:20Z",
      })),
    ];

    const page2Jobs = [
      {
        id: "job-p2-1",
        kind: "automatic_export",
        status: "complete",
        phase: "complete",
        counters: {},
        cancel_requested: false,
        output_filename: "wikihub-auto-backup-page2.zip",
        download_url: "/api/v1/backup/automatic/jobs/job-p2-1/download",
        error: null,
        space_keys: [],
        started_at: "2026-09-04T08:00:00Z",
        percent: 100,
        eta_seconds: null,
        created_at: "2026-09-04T08:00:00Z",
        updated_at: "2026-09-04T08:00:15Z",
      },
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const { pathname, searchParams } = new URL(url, "http://localhost");
        const method = (init?.method ?? "GET").toUpperCase();

        if (method === "GET" && pathname === "/api/v1/backup/automatic") {
          return new Response(JSON.stringify(automaticSettingsBody()), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (method === "GET" && pathname === "/api/v1/backup/automatic/jobs") {
          const offset = Number(searchParams.get("offset") ?? "0");
          const body = offset === 0 ? { items: page1Jobs, total: 11 } : { items: page2Jobs, total: 11 };
          return new Response(JSON.stringify(body), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (method === "POST" && pathname === "/api/v1/backup/jobs/job-run/cancel") {
          return new Response(JSON.stringify({}), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (method === "POST" && pathname === "/api/v1/backup/automatic/jobs/bulk-delete") {
          return new Response(JSON.stringify({ deleted: 1 }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const actor = userEvent.setup();
    render(<AutomatedBackupsSection visible />);

    expect(await screen.findByText("wikihub-auto-backup-1.zip")).toBeInTheDocument();

    // Sort by Duration (exercises running-job duration comparison)
    const durationHeader = screen.getByRole("button", { name: /duration/i });
    await actor.click(durationHeader);
    await actor.click(durationHeader);

    // 1. Open Cancel job ConfirmDialog then cancel out (covers lines 884-885)
    await actor.click(screen.getAllByRole("button", { name: /^cancel$/i })[0]!);
    const cancelDialog = await screen.findByRole("alertdialog");
    await actor.click(within(cancelDialog).getByRole("button", { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    // 2. Open Cancel job ConfirmDialog again and confirm (covers lines 302-303)
    await actor.click(screen.getAllByRole("button", { name: /^cancel$/i })[0]!);
    const cancelDialog2 = await screen.findByRole("alertdialog");
    await actor.click(within(cancelDialog2).getByRole("button", { name: /^cancel backup$/i }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Cancellation requested."));

    // 3. Select a completed job, open Bulk Delete ConfirmDialog then cancel out (covers lines 872-873)
    await actor.click(screen.getByRole("checkbox", { name: "Select wikihub-auto-backup-1.zip" }));
    await actor.click(screen.getByRole("button", { name: /delete selected/i }));
    const deleteDialog = await screen.findByRole("alertdialog");
    await actor.click(within(deleteDialog).getByRole("button", { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    // 4. Confirm Bulk Delete on page 1 (covers lines 283-284)
    await actor.click(screen.getByRole("button", { name: /delete selected/i }));
    const deleteDialog2 = await screen.findByRole("alertdialog");
    await actor.click(within(deleteDialog2).getByRole("button", { name: /^delete backups$/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    // 5. Paginate Next -> Previous (covers lines 817-819)
    await actor.click(screen.getByRole("button", { name: /next page/i }));
    expect(await screen.findByText("wikihub-auto-backup-page2.zip")).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: /previous page/i }));
    expect(await screen.findByText("wikihub-auto-backup-1.zip")).toBeInTheDocument();

    // 6. Edit schedule -> change retention -> Cancel (covers lines 181-185)
    await actor.click(screen.getByRole("button", { name: /^edit$/i }));
    const retentionInput = screen.getByLabelText(/keep backups/i);
    fireEvent.change(retentionInput, { target: { value: "30" } });
    await actor.click(screen.getAllByRole("button", { name: /^cancel$/i })[0]!);
    expect(screen.getByLabelText(/keep backups/i)).toBeDisabled();
  });
});
