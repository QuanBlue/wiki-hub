import { webcrypto } from "node:crypto";

import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type ChangeEvent, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import { BackupPanel } from "@/components/admin/backup-panel";
import { ImportSection } from "@/components/admin/backup/import-section";
import { useConfluenceImport } from "@/components/admin/backup/use-confluence-import";
import { useWikihubRestore } from "@/components/admin/backup/use-wikihub-restore";
import type { ConfluenceArchive, ImportReport } from "@/types/api";

import {
  CONFLUENCE_ARCHIVE,
  FakeUploadXHR,
  RESTORE_ARCHIVE,
  baseRoutes,
  confluenceExportZip,
  confluenceUploadRoutes,
  mockFetch,
  restoreUploadRoutes,
  stubUploadXHR,
  wikihubBackupZip,
  type Route,
  type RouteHandler,
} from "./backup-panel-harness";

/** What the two import flows do when an answer arrives after they moved on, or says little. */

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const METADATA_KEY = "wikihub-confluence-upload-current";

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
  vi.stubGlobal("crypto", {
    subtle: { digest: (name: string, data: BufferSource) => webcrypto.subtle.digest(name, data) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const shared = () => ({
  siteSettings: null,
  renewUploadSession: vi.fn().mockResolvedValue(undefined),
  startUploadSessionRenewal: () => vi.fn(),
  rejectWrongArchiveFormat: vi.fn().mockResolvedValue(undefined),
});

/** A request that is answered only when the test says so. */
function held(answer: { status?: number; body: unknown }) {
  let release!: () => void;
  let asked!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    asked = resolve;
  });
  const handler: RouteHandler = async () => {
    asked();
    await gate;
    return answer;
  };
  return { handler, release, started };
}

const get = (path: string, handler: RouteHandler): Route => ({
  method: "GET",
  match: (p) => p === path,
  handler,
});
const requested = (spy: ReturnType<typeof mockFetch>) => spy.mock.calls.map(([url]) => String(url));
const picked = (files: File[]) =>
  ({ target: { files, value: "" } }) as unknown as ChangeEvent<HTMLInputElement>;

const CONFLUENCE = "/api/v1/confluence-imports";
const ACTIVE = `${CONFLUENCE}/uploads/active`;
const PROGRESS = `${CONFLUENCE}/archives/conf-1/upload`;

describe("useConfluenceImport", () => {
  const upload = (overrides: Record<string, unknown> = {}) => ({
    archive_id: "conf-1",
    filename: "conf.zip",
    size_bytes: 100,
    sha256: null,
    status: "uploading",
    part_size_bytes: 50,
    uploaded_parts: [1],
    ...overrides,
  });

  async function start(routes: Route[]) {
    const spy = mockFetch([...routes, ...baseRoutes()]);
    const options = { ...shared(), setSiteSettings: vi.fn() };
    const hook = renderHook(() => useConfluenceImport(options));
    await act(async () => {});
    return { spy, hook, now: () => hook.result.current };
  }

  type Started = Awaited<ReturnType<typeof start>>;

  /** Restores, but another run takes over while ``request`` is still open. */
  async function supersede({ now }: Started, request: ReturnType<typeof held>) {
    await act(async () => {
      const restoring = now().restoreStoredConfluenceUpload();
      await request.started;
      now().uploadRestoreRun.current += 1;
      request.release();
      await restoring;
    });
  }

  it("leaves a scanned archive alone when it was replaced while being fetched", async () => {
    const archive = held({ body: CONFLUENCE_ARCHIVE });
    const started = await start([
      get(ACTIVE, () => ({ body: [upload({ status: "scanned" })] })),
      get(`${CONFLUENCE}/archives/conf-1`, archive.handler),
    ]);
    await supersede(started, archive);
    expect(started.now().confluenceArchive).toBeNull();
    expect(started.now().storedConfluenceUpload).toBeNull();
  });

  it("does not adopt progress that arrives for a replaced upload", async () => {
    const progress = held({ body: upload() });
    const started = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, progress.handler),
    ]);
    await supersede(started, progress);
    expect(started.now().uploadProgress).toBe(0);
    expect(window.localStorage.getItem(METADATA_KEY)).toBeNull();
  });

  it("does not report a failure of a replaced upload", async () => {
    const progress = held({ status: 500, body: { error: { code: "x", message: "Broken." } } });
    const started = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, progress.handler),
    ]);
    await supersede(started, progress);
    expect(started.now().confluenceUploadError).toBeNull();
  });

  it("does not open the archive of a replaced upload once it is scanned", async () => {
    const scan = held({ body: CONFLUENCE_ARCHIVE });
    const started = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ body: upload({ status: "uploaded" }) })),
      { method: "POST", match: (p) => p.endsWith("/conf-1/scan"), handler: scan.handler },
    ]);
    await supersede(started, scan);
    expect(started.now().confluenceArchive).toBeNull();
    expect(started.now().preparationLogs.join("\n")).not.toContain(
      "Archive scan completed. Spaces are ready.",
    );
  });

  it("does not open an already scanned archive of a replaced upload", async () => {
    const archive = held({ body: CONFLUENCE_ARCHIVE });
    const started = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ body: upload({ status: "scanned" }) })),
      get(`${CONFLUENCE}/archives/conf-1`, archive.handler),
    ]);
    await supersede(started, archive);
    expect(started.now().confluenceArchive).toBeNull();
  });

  it("keeps what a newer run shows when it starts while the saved record is being written", async () => {
    let active: unknown[] = [upload()];
    let status = "uploading";
    const { now } = await start([
      get(ACTIVE, () => ({ body: active })),
      get(PROGRESS, () => ({ body: upload({ status }) })),
    ]);
    const takeOver = () => {
      now().uploadRestoreRun.current += 1;
    };
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(takeOver);
    await act(() => now().restoreStoredConfluenceUpload());
    // The server has half of it, but that belongs to the run that was replaced.
    expect(now().uploadProgress).toBe(0);
    set.mockRestore();

    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().uploadProgress).toBe(50);

    window.localStorage.clear();
    const remove = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(takeOver);
    // Nothing left to resume, then only an upload that failed: neither clears the newer state.
    active = [];
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().storedConfluenceUpload?.archiveId).toBe("conf-1");
    active = [upload()];
    status = "failed";
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().storedConfluenceUpload?.archiveId).toBe("conf-1");
    remove.mockRestore();
  });

  it("opens an archive that was scanned in another tab", async () => {
    const { now } = await start([
      get(ACTIVE, () => ({ body: [upload({ status: "scanned" })] })),
      get(`${CONFLUENCE}/archives/conf-1`, () => ({ body: CONFLUENCE_ARCHIVE })),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().confluenceArchive?.id).toBe("conf-1");
    expect(now().storedConfluenceUpload).toBeNull();
  });

  it("scans an upload that was complete, and opens the archive", async () => {
    const { now } = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ body: upload({ status: "uploaded" }) })),
      ...confluenceUploadRoutes(),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().confluenceArchive?.id).toBe("conf-1");
    expect(now().preparationLogs.join("\n")).toContain("Archive scan completed. Spaces are ready.");
  });

  it("opens the archive of an upload that turns out to be scanned", async () => {
    const { now } = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ body: upload({ status: "scanned" }) })),
      get(`${CONFLUENCE}/archives/conf-1`, () => ({ body: CONFLUENCE_ARCHIVE })),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().confluenceArchive?.id).toBe("conf-1");
    expect(window.localStorage.getItem(METADATA_KEY)).toBeNull();
  });

  it("forgets an upload that failed on the server", async () => {
    const { now } = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ body: upload({ status: "failed" }) })),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().storedConfluenceUpload).toBeNull();
    expect(now().uploadProgress).toBeNull();
  });

  it("has nothing to resume when the server knows of no upload", async () => {
    const { now } = await start([]);
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().storedConfluenceUpload).toBeNull();
    expect(now().uploadProgress).toBeNull();
  });

  it("says why the progress of an upload could not be read", async () => {
    const { now } = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ status: 500, body: { error: { code: "x", message: "Broken." } } })),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().confluenceUploadError).toContain("Broken.");
    expect(now().storedConfluenceUpload?.archiveId).toBe("conf-1");
  });

  it("still asks for the file when the same upload is looked up twice", async () => {
    const { now } = await start([
      get(ACTIVE, () => ({ body: [upload()] })),
      get(PROGRESS, () => ({ body: upload() })),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    await act(() => now().restoreStoredConfluenceUpload());
    expect(now().storedUploadNeedsFile).toBe(true);
    expect(now().uploadProgress).toBe(50);
  });

  it("has nothing to upload before a file is chosen", async () => {
    const { now, spy } = await start([]);
    spy.mockClear();
    await act(() => now().uploadConfluence());
    expect(spy).not.toHaveBeenCalled();
    expect(now().confluencePending).toBe(false);
  });

  it("forgets the conflicts of an archive that was discarded with every space chosen", async () => {
    const { now } = await start([]);
    act(() => {
      now().setConfluenceArchive(CONFLUENCE_ARCHIVE as unknown as ConfluenceArchive);
      now().setImportAllSpaces(true);
    });
    expect(now().conflictingSelectedSpaces.map((space) => space.key)).toEqual(["OPS"]);
    await act(() => now().discardConfluenceArchive());
    expect(now().conflictingSelectedSpaces).toEqual([]);
  });

  it("resumes a paused upload with the file it still has, from the start of the bar", async () => {
    stubUploadXHR({ hold: true });
    const file = confluenceExportZip("conf.zip");
    const mine = upload({
      size_bytes: file.size,
      part_size_bytes: file.size,
      uploaded_parts: [],
    });
    const { now } = await start([
      get(ACTIVE, () => ({ body: [mine] })),
      get(PROGRESS, () => ({ body: mine })),
      ...confluenceUploadRoutes(),
    ]);
    await act(() => now().restoreStoredConfluenceUpload());
    act(() => now().resetAfterImportSuccess());
    expect(now().uploadProgress).toBeNull();

    act(() => now().handleConfluenceFileChange(picked([file])));
    expect(now().uploadProgress).toBe(0);
    await waitFor(() => expect(FakeUploadXHR.last).not.toBeNull());
    await act(async () => now().cancelConfluenceUpload("pause"));
    await waitFor(() => expect(now().confluencePending).toBe(false));
    expect(now().canResumeStoredUpload).toBe(true);

    stubUploadXHR();
    await act(() => now().uploadConfluence(true));
    expect(now().confluenceArchive?.id).toBe("conf-1");
    expect(now().isSpaceModalOpen).toBe(true);
  });

  it("counts what an import reports, and zero for what it does not", async () => {
    const job = {
      id: "job-1",
      archive_id: "conf-1",
      status: "running",
      phase: "importing",
      counters: { pages_total: 10 },
    };
    const { now } = await start([
      get(`${CONFLUENCE}/jobs`, () => ({ body: [job] })),
      get(`${CONFLUENCE}/jobs/job-1`, () => ({
        body: { ...job, status: "completed", counters: {} },
      })),
      get(`${CONFLUENCE}/jobs/job-1/logs`, () => ({ body: { items: [] } })),
    ]);
    await waitFor(() => expect(now().jobPagesSummary).toBe("0/10 pages"));
    await waitFor(() => expect(now().isImportSuccessModalOpen).toBe(true), { timeout: 4000 });
    expect(now().importSuccessCounts).toEqual({ space: 0, page: 0, attachment: 0 });
  });
});

describe("useWikihubRestore", () => {
  const BACKUP = "/api/v1/backup/archives";

  async function start(routes: Route[]) {
    const spy = mockFetch([...routes, ...baseRoutes()]);
    const options = {
      ...shared(),
      portableBackupJob: null,
      setPortableBackupJob: vi.fn(),
      setActiveSection: vi.fn(),
      settledRestoreJobIdRef: { current: null },
    };
    const hook = renderHook(() => useWikihubRestore(options));
    await act(async () => {});
    return { spy, now: () => hook.result.current };
  }

  const target = {
    archive_id: "archive-1",
    part_size_bytes: 1_000_000,
    uploaded_parts: [],
    status: "uploading",
    sha256: null,
    reused: false,
  };

  it.each([
    ["the upload is being opened", "start", { body: target }, "upload-parts"],
    ["the parts are being joined", "complete", { body: {} }, "scan"],
    ["the archive is being scanned", "scan", { body: RESTORE_ARCHIVE }, null],
  ])("goes no further when paused while %s", async (_when, step, answer, next) => {
    stubUploadXHR();
    const request = held(answer);
    const { spy, now } = await start(
      restoreUploadRoutes({ start: () => ({ body: target }), [step]: request.handler }),
    );
    await act(async () => {
      const uploading = now().uploadAndScanBackupArchive(wikihubBackupZip("backup.zip"));
      await request.started;
      now().pauseBackupArchiveUpload();
      request.release();
      await uploading;
    });
    if (next) expect(requested(spy)).not.toContain(`${BACKUP}/archive-1/${next}`);
    expect(now().backupArchive).toBeNull();
    expect(now().isImportSpacePickerOpen).toBe(false);
    expect(now().isScanningBackupArchive).toBe(false);
    expect(now().error).toBeNull();
  });

  it("does not finish the upload when paused just as the last part lands", async () => {
    stubUploadXHR({ hold: true });
    const { spy, now } = await start(restoreUploadRoutes({ start: () => ({ body: target }) }));
    let uploading!: Promise<void>;
    act(() => {
      uploading = now().uploadAndScanBackupArchive(wikihubBackupZip("backup.zip"));
    });
    await waitFor(() => expect(FakeUploadXHR.last).not.toBeNull());
    await act(async () => {
      FakeUploadXHR.last!.status = 200;
      FakeUploadXHR.last!.onload!();
      now().pauseBackupArchiveUpload();
      await uploading;
    });
    expect(requested(spy)).not.toContain(`${BACKUP}/archive-1/complete-upload`);
    expect(now().isUploadingBackupArchive).toBe(false);
  });

  it("uploads and scans an archive, then asks which spaces to restore", async () => {
    stubUploadXHR();
    const { now } = await start(restoreUploadRoutes({ start: () => ({ body: target }) }));
    await act(() => now().uploadAndScanBackupArchive(wikihubBackupZip("backup.zip")));
    expect(now().backupArchive?.id).toBe("archive-1");
    expect(now().isImportSpacePickerOpen).toBe(true);
    expect(toast.success).toHaveBeenCalledWith(
      "Archive scanned. Choose which spaces to restore.",
    );
  });

  describe("with an unfinished upload on the server", () => {
    const deleted = vi.fn(() => ({ body: {} }));
    const routes: Route[] = [
      get(`${BACKUP}/uploads/active`, () => ({
        body: [
          {
            ...target,
            filename: "other.zip",
            size_bytes: 400,
            uploaded_parts: [1],
          },
        ],
      })),
      { method: "DELETE", match: (p) => p === `${BACKUP}/archive-1/upload`, handler: deleted },
    ];

    it("discards it", async () => {
      const { now } = await start(routes);
      await waitFor(() => expect(now().pendingRestoreUpload).not.toBeNull());
      await act(() => now().discardPendingRestoreUpload());
      expect(deleted).toHaveBeenCalledTimes(1);
      expect(now().pendingRestoreUpload).toBeNull();
      expect(toast.success).toHaveBeenCalledWith("Unfinished upload discarded.");
    });

    it("discards it for a different file, which is uploaded instead", async () => {
      stubUploadXHR();
      const { now } = await start([
        ...routes,
        ...restoreUploadRoutes({ start: () => ({ body: target }) }),
      ]);
      await waitFor(() => expect(now().pendingRestoreUpload).not.toBeNull());
      await act(async () =>
        now().handleRestoreFileInputChange(picked([wikihubBackupZip("backup.zip")])),
      );
      expect(now().mismatchedResumeFile?.name).toBe("backup.zip");

      await act(() => now().uploadMismatchedFileInstead());

      expect(deleted).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(now().backupArchive?.id).toBe("archive-1"));
      expect(now().mismatchedResumeFile).toBeNull();
    });
  });

  it("applies a chosen JSON backup and shows its report", async () => {
    const report = { dry_run: false, version: 1, created: { page: 2 }, entries: [] };
    const { spy, now } = await start([
      { method: "POST", match: (p) => p === "/api/v1/backup/import", handler: () => ({ body: report }) },
    ]);
    act(() => now().handleRestoreFileInputChange(picked([new File(["{}"], "backup.json")])));
    await act(() => now().submitImport());

    const [, init] = spy.mock.calls.find(([url]) => String(url).endsWith("/backup/import"))!;
    const form = init!.body as FormData;
    expect((form.get("file") as File).name).toBe("backup.json");
    expect(form.get("dry_run")).toBe("false");
    expect(now().report).toEqual(report);
    expect(toast.success).toHaveBeenCalledWith("Import applied.");
    expect(now().pending).toBeNull();
  });

  it("does nothing without a file, an archive or an unfinished upload", async () => {
    const { spy, now } = await start([]);
    act(() => now().handleRestoreFileInputChange(picked([wikihubBackupZip("backup.zip")])));
    expect(now().file?.name).toBe("backup.zip");
    // The file dialog was opened again and cancelled.
    act(() => now().handleRestoreFileInputChange(picked([])));
    expect(now().file).toBeNull();

    spy.mockClear();
    await act(() => now().submitImport());
    await act(() => now().discardPendingRestoreUpload());
    await act(() => now().uploadMismatchedFileInstead());
    expect(spy).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(now().pending).toBeNull();
  });
});

describe("BackupPanel while an archive is in hand", () => {
  it("starts no upload when it is left while the archive is fingerprinted", async () => {
    let finish!: () => void;
    let hashing = false;
    vi.stubGlobal("crypto", {
      subtle: {
        digest: () => {
          hashing = true;
          return new Promise<ArrayBuffer>((resolve) => {
            finish = () => resolve(new ArrayBuffer(32));
          });
        },
      },
    });
    const spy = mockFetch([...confluenceUploadRoutes(), ...baseRoutes()]);
    const user = userEvent.setup({ applyAccept: false });
    const view = render(<BackupPanel />);
    await user.click(screen.getByRole("tab", { name: /import \/ restore/i }));
    const card = document.getElementById("confluence-backup-file") as HTMLInputElement;
    await user.upload(card, confluenceExportZip("conf.zip"));
    const uploads = screen.getAllByRole("button", { name: /^upload and scan$/i });
    await user.click(uploads.find((button) => !(button as HTMLButtonElement).disabled)!);
    await waitFor(() => expect(hashing).toBe(true));

    view.unmount();
    await act(async () => finish());
    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(expect.stringContaining("Upload paused.")),
    );
    expect(requested(spy)).not.toContain(`${CONFLUENCE}/uploads`);
  });

  it("asks before cancelling an upload that waits for its file", async () => {
    const waiting = {
      archive_id: "conf-1",
      filename: "conf.zip",
      size_bytes: 100,
      sha256: null,
      status: "uploading",
      part_size_bytes: 50,
      uploaded_parts: [1],
    };
    mockFetch([
      get(ACTIVE, () => ({ body: [waiting] })),
      get(PROGRESS, () => ({ body: waiting })),
      ...baseRoutes(),
    ]);
    const user = userEvent.setup();
    render(<BackupPanel />);
    await user.click(screen.getByRole("tab", { name: /import \/ restore/i }));
    await screen.findByRole("button", { name: "Select file to resume" });
    await user.click(screen.getByRole("button", { name: "Cancel upload" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(window.localStorage.getItem(METADATA_KEY)).not.toBeNull();
  });
});

describe("ImportSection with missing details", () => {
  type Props = ComponentProps<typeof ImportSection>;

  async function show(restore: Partial<Props["restore"]>, confluence: Partial<Props["confluence"]> = {}) {
    mockFetch(baseRoutes());
    const options = { ...shared(), setSiteSettings: vi.fn() };
    const idle = renderHook(() => ({
      confluence: useConfluenceImport(options),
      restore: useWikihubRestore({
        ...options,
        portableBackupJob: null,
        setPortableBackupJob: vi.fn(),
        setActiveSection: vi.fn(),
        settledRestoreJobIdRef: { current: null },
      }),
    }));
    await act(async () => {});
    render(
      <ImportSection
        visible
        siteSettings={null}
        portableBackupJob={null}
        isPortableJobRunning={false}
        cancelExportPending={false}
        onRequestCancelPortableJob={vi.fn()}
        restoreLockedByConfluence={false}
        confluenceLockedByRestore={false}
        restoreInputsLocked={false}
        restore={{ ...idle.result.current.restore, ...restore }}
        confluence={{ ...idle.result.current.confluence, ...confluence }}
        restoreFileInputRef={createRef()}
        restoreLogsListRef={createRef()}
        confluenceFileInputRef={createRef()}
        confluenceLogsListRef={createRef()}
      />,
    );
    await act(async () => {});
  }

  const stats = { loaded: 50, total: 100, bytesPerSecond: 0, secondsRemaining: null };

  it("shows progress without the name of a file it no longer has", async () => {
    await show({
      isHashingBackupArchive: true,
      backupHashStats: stats,
      restoreUploadProgress: 40,
      restoreUploadStats: stats,
      pending: "apply",
    });
    expect(screen.getByText(/Checking archive fingerprint/)).toHaveTextContent(/: 50%/);
    expect(screen.getByText(/Press Resume upload to carry on/)).toBeInTheDocument();
    expect(screen.getByText(/Uploading and applying the archive\./)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/null|undefined/);
  });

  it("starts a Confluence download at zero before any byte is counted", async () => {
    const job = {
      id: "job-1",
      status: "running",
      phase: "downloading",
      counters: {},
    } as unknown as Props["confluence"]["confluenceJob"];
    await show({}, { confluenceJob: job });
    expect(screen.getByText(/Downloading archive: 0 B \/ 0 B/)).toBeInTheDocument();
  });

  it("marks a report that wrote nothing as a preview", async () => {
    const report: ImportReport = {
      dry_run: true,
      version: 1,
      includes_credentials: false,
      created: { page: 1 },
      skipped: {},
      errors: {},
      users_without_password: ["ada"],
      entries: [{ kind: "page", label: "Home", outcome: "created", reason: "" }],
      entries_truncated: false,
      conflicting_space_keys: [],
    };
    await show({ report });
    const heading = screen.getByRole("heading", { name: "Preview" });
    expect(within(heading.parentElement!).getByText("nothing written")).toBeInTheDocument();
    expect(screen.getByText(/from the Users tab: ada$/)).toBeInTheDocument();
    expect(screen.getByText("Per-item detail (1)")).toBeInTheDocument();
  });
});
