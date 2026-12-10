import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CreatePageDialog } from "@/components/pages/create-page-dialog";
import { SaveAsTemplateDialog } from "@/components/pages/save-as-template-dialog";
import { SpaceTemplatesDialog } from "@/components/pages/space-templates-dialog";
import { resetAiStatus } from "@/lib/ai-summary";
import { ApiError, api } from "@/lib/api-client";
import type { PageTemplate, Space } from "@/types/api";

const { push, toastSuccess, toastError } = vi.hoisted(() => ({
  push: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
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
}));
vi.mock("next/dynamic", () => ({
  default: () =>
    function MockPreview({ content }: { content: string }) {
      return <div data-testid="draft-preview">{content}</div>;
    },
}));
vi.mock("@/components/templates/template-manager", () => ({
  TemplateManager: ({ mode, spaceKey }: { mode: string; spaceKey?: string }) => (
    <div data-testid="mock-template-manager">
      {mode}:{spaceKey}
    </div>
  ),
}));

const mockedApi = vi.mocked(api);

const TPL_WITH_DESC: PageTemplate = {
  id: "tpl-1",
  scope: "space",
  is_builtin: false,
  space_id: "s1",
  space_key: "ENG",
  name: "Runbook",
  description: "Incident recovery guide",
  category: "Operations",
  icon: "🛠️",
  content: "<p>Steps</p>",
  content_format: "html",
  created_by_username: "alice",
  updated_by_username: "alice",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const TPL_NO_DESC_EMPTY: PageTemplate = {
  id: "tpl-2",
  scope: "global",
  is_builtin: false,
  space_id: null,
  space_key: null,
  name: "Empty Shell",
  description: "",
  category: "General",
  icon: "📄",
  content: "   ",
  content_format: "html",
  created_by_username: "admin",
  updated_by_username: "admin",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const SPACE: Space = {
  id: "s1",
  key: "ENG",
  name: "Engineering",
  description: "",
  icon: "",
  status: "active",
  visibility: "open",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  created_by_username: "admin",
  owners: [],
  is_owner: true,
  member_count: 1,
  group_permission_count: 0,
  direct_user_permission_count: 0,
  is_favorite: false,
  my_role: "admin",
  my_permissions: ["view", "edit", "delete", "admin"],
};

beforeEach(() => {
  vi.clearAllMocks();
  resetAiStatus();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CreatePageDialog uncovered branches", () => {
  it("handles template load failure and !aiKnown label when templates load before aiStatus", async () => {
    // 1. Template fetch rejects -> falls back to []
    mockedApi.get.mockImplementation(async (path: string) => {
      if (path === "/api/v1/spaces/ENG/templates") {
        throw new Error("templates unavailable");
      }
      return { enabled: false, can_configure: false };
    });

    const actor = userEvent.setup();
    const view1 = render(<CreatePageDialog spaceKey="ENG" />);
    await actor.click(screen.getByRole("button", { name: "Create page" }));
    const dialog1 = await screen.findByRole("dialog");
    expect(await within(dialog1).findByLabelText("Content")).toBeInTheDocument();
    view1.unmount();

    // 2. Templates resolve while aiStatus is still pending -> hits templates.length > 0 && !aiKnown label branch
    resetAiStatus();
    mockedApi.get.mockImplementation((path: string) => {
      if (path === "/api/v1/spaces/ENG/templates") {
        return Promise.resolve([TPL_WITH_DESC]);
      }
      return new Promise(() => {});
    });

    render(<CreatePageDialog spaceKey="ENG" />);
    await actor.click(screen.getByRole("button", { name: "Create page" }));
    const dialog2 = await screen.findByRole("dialog");
    await within(dialog2).findByRole("radio", { name: /Runbook/i });
    expect(within(dialog2).getByLabelText("Content")).toBeInTheDocument();
  });

  it("filters templates by search, renders empty-content/no-description templates, and triggers Draft it with AI from template grid", async () => {
    mockedApi.get.mockImplementation(async (path: string) => {
      if (path === "/api/v1/spaces/ENG/templates") {
        return [TPL_WITH_DESC, TPL_NO_DESC_EMPTY];
      }
      return { enabled: true, can_configure: false };
    });
    mockedApi.post
      .mockResolvedValueOnce({ done: true, questions: [], related: [] })
      .mockResolvedValueOnce({
        title: "Grafana Setup",
        content: "<p>Drafted</p>",
      });

    const actor = userEvent.setup();
    render(<CreatePageDialog spaceKey="ENG" />);
    await actor.click(screen.getByRole("button", { name: "Create page" }));
    const dialog = await screen.findByRole("dialog");

    await within(dialog).findByRole("radio", { name: /Runbook/i });
    expect(
      within(dialog).getByRole("radio", { name: /Empty Shell/i }),
    ).toBeInTheDocument();

    // Search by description, category, and non-match
    const searchInput = within(dialog).getByLabelText("Search templates...");
    await actor.type(searchInput, "recovery");
    expect(
      within(dialog).getByRole("radio", { name: /Runbook/i }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("radio", { name: /Empty Shell/i }),
    ).toBeNull();

    await actor.clear(searchInput);
    await actor.type(searchInput, "operations");
    expect(
      within(dialog).getByRole("radio", { name: /Runbook/i }),
    ).toBeInTheDocument();

    await actor.clear(searchInput);
    await actor.type(searchInput, "zzz-no-match");
    expect(
      within(dialog).queryByRole("radio", { name: /Runbook/i }),
    ).toBeNull();

    await actor.clear(searchInput);

    // Select template with empty content -> shows previewEmpty notice
    await actor.click(
      within(dialog).getByRole("radio", { name: /Empty Shell/i }),
    );
    expect(
      within(dialog).getByText("This template has no body content yet."),
    ).toBeInTheDocument();

    // Switch back to Blank page -> shows AI hint & "Draft it with AI" button inside templates grid
    await actor.click(
      within(dialog).getByRole("button", { name: "Use blank page" }),
    );
    await actor.type(
      within(dialog).getByLabelText("Content"),
      "Grafana monitoring setup",
    );
    await actor.click(
      within(dialog).getByRole("button", { name: "Draft it with AI" }),
    );

    expect(
      await within(dialog).findByTestId("draft-preview"),
    ).toHaveTextContent("Drafted");
  });
});

describe("OfficeAttachmentEditor uncovered branches", () => {
  it("rewrites localhost document server URL for remote hostnames, retries after failure, and ignores destroyEditor exceptions", async () => {
    vi.resetModules();
    delete (window as unknown as { DocsAPI?: unknown }).DocsAPI;
    vi.stubEnv(
      "NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL",
      "http://localhost:8080/",
    );
    vi.stubGlobal("location", {
      ...window.location,
      hostname: "wiki.corp.local",
    });

    const scripts: HTMLScriptElement[] = [];
    vi.spyOn(document.head, "appendChild").mockImplementation(((node: Node) => {
      scripts.push(node as HTMLScriptElement);
      return node;
    }) as never);

    const destroyEditor = vi.fn(() => {
      throw new Error("iframe detached");
    });
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: { message: "Temporary error" } }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ config: { document: {}, events: {} } }),
      } as Response);
    vi.stubGlobal("fetch", fetchSpy);

    const { OfficeAttachmentEditor } = await import(
      "@/components/pages/office-attachment-editor"
    );
    const view = render(
      <OfficeAttachmentEditor attachmentId="att-retry" filename="deck.pptx" />,
    );

    expect(await screen.findByText("Temporary error")).toBeInTheDocument();

    // Click Retry button -> sets error null, resets flags, increments attempt
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(scripts).toHaveLength(1));
    expect(scripts[0]!.src).toBe(
      "http://wiki.corp.local:8080/web-apps/apps/api/documents/api.js",
    );

    let capturedOnReady: (() => void) | undefined;
    (window as unknown as { DocsAPI?: unknown }).DocsAPI = {
      DocEditor: function (
        _id: string,
        config: { events: { onDocumentReady?: () => void } },
      ) {
        capturedOnReady = config.events.onDocumentReady;
        return { destroyEditor };
      },
    };
    await act(async () => {
      scripts[0]!.onload?.(new Event("load"));
    });
    await waitFor(() => expect(capturedOnReady).toBeDefined());

    // Unmount triggers destroyEditor() which throws and is safely caught
    expect(() => view.unmount()).not.toThrow();
    expect(destroyEditor).toHaveBeenCalledTimes(1);

    // Also cover hostname === "127.0.0.1" branch in documentServerUrl()
    vi.stubGlobal("location", {
      ...window.location,
      hostname: "127.0.0.1",
    });
    const view2 = render(
      <OfficeAttachmentEditor attachmentId="att-local" filename="local.docx" />,
    );
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(3));
    view2.unmount();
  });
});

describe("SaveAsTemplateDialog & SpaceTemplatesDialog uncovered branches", () => {
  it("reports API error when save fails and calls onOpenChange(false) when closed via Dialog", async () => {
    const onOpenChange = vi.fn();
    mockedApi.post.mockRejectedValueOnce(
      new ApiError(500, "err", "Template name already used"),
    );

    const actor = userEvent.setup();
    render(
      <SaveAsTemplateDialog
        spaceKey="ENG"
        page={{ id: "page-1", title: "Weekly Sync" }}
        open={true}
        onOpenChange={onOpenChange}
      />,
    );

    const dialog = await screen.findByRole("dialog");
    await actor.click(
      within(dialog).getByRole("button", { name: "Save as template" }),
    );
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Template name already used"),
    );

    await actor.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders SpaceTemplatesDialog closed and open with TemplateManager in space mode", async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <SpaceTemplatesDialog
        space={SPACE}
        open={false}
        onOpenChange={onOpenChange}
      />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(
      <SpaceTemplatesDialog
        space={SPACE}
        open={true}
        onOpenChange={onOpenChange}
      />,
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("mock-template-manager")).toHaveTextContent(
      "space:ENG",
    );
  });
});
