import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PublicSharePage from "@/app/share/[token]/page";
import { ReportIssueDialog } from "@/components/issues/report-issue-dialog";
import { ExportShell } from "@/components/print/export-shell";
import { api } from "@/lib/api-client";
import { PRESENT_OPEN_EVENT } from "@/lib/page-presentation";
import { matchCommands, matchNavigation } from "@/lib/search-navigation";
import type { ExportBundle, Me } from "@/types/api";

let emptyRenderer = false;
let pendingDiagram = false;
let initialIncompleteImg = false;
let triggerOnReady = false;

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/spaces/ENG/pages/home",
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("@/components/pages/rich-text-editor", () => ({
  RichTextContent: ({
    content,
    onReady,
  }: {
    content: string;
    onReady?: () => void;
  }) => {
    useEffect(() => {
      if (triggerOnReady) onReady?.();
    }, [onReady]);
    return (
      <div data-testid="rich-text-content">
        {emptyRenderer ? <div className="react-renderer" /> : null}
        {pendingDiagram ? <div data-diagram-pending="true" /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {initialIncompleteImg ? <img alt="init" src="/init.png" /> : null}
        <span dangerouslySetInnerHTML={{ __html: content }} />
      </div>
    );
  },
}));
vi.mock("@/components/pages/page-presentation-modal", () => ({
  PagePresentationModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="presentation-modal-open" /> : null,
}));

const baseBundle = {
  page: {
    id: "p1",
    title: "Runbook",
    slug: "runbook",
    content: "<table><tbody><tr><td><table></table></td></tr></tbody></table>",
  },
  space: { key: "ENG", name: "Engineering", font_family: null },
  site: { site_name: "WikiHub", theme_color: "blue", default_font: "inter" },
  theme: "light",
  fmt: "pdf",
} as unknown as ExportBundle;

beforeEach(() => {
  vi.clearAllMocks();
  emptyRenderer = false;
  pendingDiagram = false;
  initialIncompleteImg = false;
  triggerOnReady = false;
  delete document.body.dataset.exportReady;
  window.localStorage.clear();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
  Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
  delete document.body.dataset.exportReady;
});

describe("matchNavigation present entry", () => {
  it("includes the present navigation item only when pathname supports presentation", () => {
    const user = { is_superuser: false, global_permissions: [] } as unknown as Me;
    const t = (key: string) => key;

    const pageMatches = matchNavigation("present", user, t, 5, "/spaces/ENG/pages/home");
    expect(pageMatches.map((m) => m.entry.id)).toContain("present");

    const shareMatches = matchNavigation("slideshow", user, t, 5, "/share/tok-1");
    expect(shareMatches.map((m) => m.entry.id)).toContain("present");

    const helpMatches = matchNavigation("present", user, t, 5, "/help");
    expect(helpMatches).toEqual([]);

    expect(matchCommands("present", null, t, false)).toEqual([]);
    const cmdMatches = matchCommands("pre", user, t, false, null, "/spaces/ENG/pages/home");
    expect(cmdMatches.map((m) => m.entry.id)).toContain("present");
  });
});

describe("PublicSharePage presentation listeners", () => {
  it("opens presentation mode on shortcut and PRESENT_OPEN_EVENT, ignoring prevented or input targets", async () => {
    vi.mocked(api.get).mockResolvedValue({
      title: "Shared Runbook",
      content_html: "<p>Hello slides</p>",
      space_key: "ENG",
      space_name: "Engineering",
      created_at: "2026-11-01T08:00:00Z",
      updated_at: "2026-11-01T08:00:00Z",
      expires_at: null,
      has_password: false,
      is_password_verified: false,
      view_count: 1,
    });

    const listen = vi.spyOn(window, "addEventListener");
    const first = render(
      <PublicSharePage params={Promise.resolve({ token: "pub-tok" })} />,
    );
    expect(await screen.findByText("Shared Runbook")).toBeInTheDocument();
    // The listeners attach in an effect after the text shows. Until then the
    // "is ignored" checks below would pass without testing anything.
    await waitFor(() =>
      expect(listen).toHaveBeenCalledWith(PRESENT_OPEN_EVENT, expect.any(Function)),
    );
    listen.mockRestore();

    // 1. Default-prevented keydown is ignored
    const prevented = new KeyboardEvent("keydown", {
      key: "p",
      code: "KeyP",
      ctrlKey: true,
      altKey: true,
      cancelable: true,
      bubbles: true,
    });
    prevented.preventDefault();
    window.dispatchEvent(prevented);
    expect(screen.queryByTestId("presentation-modal-open")).toBeNull();

    // 2. Shortcut from inside an input is ignored
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, {
      key: "p",
      code: "KeyP",
      ctrlKey: true,
      altKey: true,
    });
    expect(screen.queryByTestId("presentation-modal-open")).toBeNull();
    input.remove();

    // 3. Matching shortcut opens presentation modal
    await waitFor(() => {
      fireEvent.keyDown(document.body, {
        key: "p",
        code: "KeyP",
        ctrlKey: true,
        altKey: true,
      });
      expect(screen.getByTestId("presentation-modal-open")).toBeInTheDocument();
    });
    first.unmount();

    // 4. Custom PRESENT_OPEN_EVENT also opens presentation modal
    render(<PublicSharePage params={Promise.resolve({ token: "pub-tok-2" })} />);
    expect(await screen.findByText("Shared Runbook")).toBeInTheDocument();
    await waitFor(() => {
      window.dispatchEvent(new CustomEvent(PRESENT_OPEN_EVENT));
      expect(screen.getByTestId("presentation-modal-open")).toBeInTheDocument();
    });
  });
});

describe("ExportShell empty renderer timeout & late images", () => {
  it("times out deterministically when an empty react-renderer never populates", async () => {
    vi.useFakeTimers();
    emptyRenderer = true;
    triggerOnReady = true;

    render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <ExportShell bundle={baseBundle} />
      </ThemeProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(document.body.dataset.exportReady).toBe("true");
  });

  it("handles unmount cleanly while empty renderer timer is still pending", async () => {
    vi.useFakeTimers();
    emptyRenderer = true;
    triggerOnReady = true;

    const view = render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <ExportShell bundle={baseBundle} />
      </ThemeProvider>,
    );
    view.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(document.body.dataset.exportReady).toBe("true");
  });

  it("waits for pending diagrams to clear or time out and decodes initial incomplete images", async () => {
    vi.useFakeTimers();
    pendingDiagram = true;
    initialIncompleteImg = true;
    triggerOnReady = true;
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => false,
    });
    const initDecode = vi.fn().mockRejectedValue(new Error("broken initial"));
    Object.defineProperty(HTMLImageElement.prototype, "decode", {
      configurable: true,
      value: initDecode,
    });

    const first = render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <ExportShell bundle={baseBundle} />
      </ThemeProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(document.body.dataset.exportReady).not.toBe("true");
    first.container.querySelector('[data-diagram-pending="true"]')?.removeAttribute("data-diagram-pending");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(document.body.dataset.exportReady).toBe("true");
    expect(initDecode).toHaveBeenCalledTimes(1);
    first.unmount();

    // Diagram that stays pending hits 6s timeout deterministically
    delete document.body.dataset.exportReady;
    render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <ExportShell bundle={baseBundle} />
      </ThemeProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6200);
    });
    expect(document.body.dataset.exportReady).toBe("true");
  });

  it("decodes both completed and late-loading images mounted after node views populate", async () => {
    emptyRenderer = true;
    triggerOnReady = true;

    const { container } = render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <ExportShell bundle={baseBundle} />
      </ThemeProvider>,
    );

    const host = await waitFor(() => {
      const el = container.querySelector(".react-renderer");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    const readyImg = document.createElement("img");
    readyImg.src = "/ready.png";
    Object.defineProperty(readyImg, "complete", { configurable: true, get: () => true });

    const lateImg = document.createElement("img");
    lateImg.src = "/late.png";
    Object.defineProperty(lateImg, "complete", { configurable: true, get: () => false });
    const decodeSpy = vi.fn().mockRejectedValue(new Error("decode fail"));
    Object.defineProperty(lateImg, "decode", { configurable: true, value: decodeSpy });

    host.appendChild(readyImg);
    host.appendChild(lateImg);

    await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"));
    expect(decodeSpy).toHaveBeenCalledTimes(1);
  });
});

describe("ReportIssueDialog uncovered drag/drop, attachment, label, cancel, and discard flows", () => {
  it("covers clean cancel, drag overlay and close reset, file attachments (B/KB/MB + remove), label chips, and discard", async () => {
    const actor = userEvent.setup();
    const onOpenChange = vi.fn();

    // 1. Clean Cancel calls onOpenChange(false) directly
    const { rerender } = render(<ReportIssueDialog open onOpenChange={onOpenChange} />);
    await actor.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // 2. Drag events show/hide overlay and closing resets isDragging
    const form = document.querySelector("form")!;
    fireEvent.dragEnter(form, { dataTransfer: { types: ["text/plain"] } });
    expect(screen.queryByText("Drop files or images here to attach")).toBeNull();

    fireEvent.dragEnter(form, { dataTransfer: { types: ["Files"] } });
    expect(screen.getByText("Drop files or images here to attach")).toBeInTheDocument();
    const dropEffectTarget = { types: ["Files"], dropEffect: "none" };
    fireEvent.dragOver(form, { dataTransfer: dropEffectTarget });
    expect(dropEffectTarget.dropEffect).toBe("copy");

    fireEvent.dragLeave(form, { dataTransfer: { types: ["Files"] } });
    expect(screen.queryByText("Drop files or images here to attach")).toBeNull();

    // Enter drag, then close dialog -> resets isDragging when reopened
    fireEvent.dragEnter(form, { dataTransfer: { types: ["Files"] } });
    expect(screen.getByText("Drop files or images here to attach")).toBeInTheDocument();
    rerender(<ReportIssueDialog open={false} onOpenChange={onOpenChange} />);
    rerender(<ReportIssueDialog open onOpenChange={onOpenChange} />);
    expect(screen.queryByText("Drop files or images here to attach")).toBeNull();

    // 3. Drop empty file list (no-op) then 3 non-image files (B, KB, MB) + remove one
    const liveForm = document.querySelector("form")!;
    fireEvent.drop(liveForm, { dataTransfer: { files: [] } });

    const tiny = new File([new Uint8Array(500)], "tiny.txt", { type: "text/plain" });
    const docs = new File([new Uint8Array(10240)], "notes.pdf", { type: "application/pdf" });
    const zip = new File([new Uint8Array(2 * 1024 * 1024)], "archive.zip", {
      type: "application/zip",
    });
    fireEvent.drop(liveForm, { dataTransfer: { files: [tiny, docs, zip] } });

    expect(screen.getByText("500 B")).toBeInTheDocument();
    expect(screen.getByText("10.0 KB")).toBeInTheDocument();
    expect(screen.getByText("2.0 MB")).toBeInTheDocument();

    await actor.click(screen.getByRole("button", { name: "Remove tiny.txt" }));
    expect(screen.queryByText("tiny.txt")).toBeNull();

    // 4. Select a label to render LabelChip
    const labelsBtn = screen.getByRole("button", { name: /Labels/i });
    await actor.click(labelsBtn);
    await actor.click(await screen.findByRole("option", { name: /bug/i }));
    await actor.click(labelsBtn);
    expect(screen.queryByText("No labels")).toBeNull();

    // 5. Dirty Cancel -> Discard resets and closes
    onOpenChange.mockClear();
    await actor.type(screen.getByLabelText(/^Add a title/u), "Temporary draft");
    await actor.click(screen.getByRole("button", { name: "Cancel" }));
    const confirmDlg = await screen.findByRole("alertdialog");
    await actor.click(within(confirmDlg).getByRole("button", { name: "Discard" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
