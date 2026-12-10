import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import AdminTemplatesPage from "@/app/admin/templates/page";
import { TemplateIcon } from "@/components/templates/template-icon";
import { TemplateManager } from "@/components/templates/template-manager";
import { api } from "@/lib/api-client";
import {
  createGlobalTemplate,
  createSpaceTemplate,
  deleteGlobalTemplate,
  deleteSpaceTemplate,
  getTemplate,
  listGlobalTemplates,
  listSpaceTemplates,
  savePageAsTemplate,
  updateGlobalTemplate,
  updateSpaceTemplate,
} from "@/lib/templates";
import type { Me, PageTemplate } from "@/types/api";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  locale: "en" as const,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("@/lib/i18n/server", () => ({
  getServerLocale: async () => ({
    t: (key: string, vars?: Record<string, string>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
    locale: mocks.locale,
  }),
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
vi.mock("@/components/pages/rich-text-editor", () => ({
  RichTextEditor: ({
    content,
    onChange,
  }: {
    content: string;
    onChange: (html: string) => void;
  }) => (
    <textarea
      aria-label="Rich text editor"
      value={content}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  RichTextContent: ({ content }: { content: string }) => (
    <div data-testid="rich-text-content">{content}</div>
  ),
}));

const mockedApi = vi.mocked(api);

function makeTpl(overrides: Partial<PageTemplate> = {}): PageTemplate {
  return {
    id: "tpl-1",
    scope: "global",
    is_builtin: false,
    space_id: null,
    space_key: null,
    name: "Runbook",
    description: "Service runbook",
    category: "operations",
    icon: "rocket",
    content: "<h2>Steps</h2><p>Check metrics</p>",
    content_format: "html",
    created_by_username: "alice",
    updated_by_username: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("lib/templates.ts", () => {
  it("calls all global, space, and save-page template endpoints and guards non-arrays", async () => {
    mockedApi.get.mockResolvedValueOnce("not-an-array");
    expect(await listGlobalTemplates()).toEqual([]);
    expect(mockedApi.get).toHaveBeenLastCalledWith("/api/v1/templates", {
      query: { scope: "all", lang: undefined },
    });

    const t = makeTpl();
    mockedApi.get.mockResolvedValueOnce([t]);
    expect(await listGlobalTemplates({ scope: "builtin", lang: "vi" })).toEqual([t]);
    expect(mockedApi.get).toHaveBeenLastCalledWith("/api/v1/templates", {
      query: { scope: "builtin", lang: "vi" },
    });

    mockedApi.get.mockResolvedValueOnce(t);
    expect(await getTemplate("a/b", "en")).toEqual(t);
    expect(mockedApi.get).toHaveBeenLastCalledWith("/api/v1/templates/a%2Fb", {
      query: { lang: "en" },
    });

    mockedApi.post.mockResolvedValueOnce(t);
    await createGlobalTemplate({ name: "N", content: "<p>x</p>", content_format: "html" });
    expect(mockedApi.post).toHaveBeenLastCalledWith("/api/v1/templates", expect.any(Object));

    mockedApi.patch.mockResolvedValueOnce(t);
    await updateGlobalTemplate("a/b", { name: "N2" });
    expect(mockedApi.patch).toHaveBeenLastCalledWith(
      "/api/v1/templates/a%2Fb",
      { name: "N2" },
    );

    mockedApi.delete.mockResolvedValueOnce(undefined);
    await deleteGlobalTemplate("a/b");
    expect(mockedApi.delete).toHaveBeenLastCalledWith("/api/v1/templates/a%2Fb");

    mockedApi.get.mockResolvedValueOnce(null);
    expect(await listSpaceTemplates("E G", "vi")).toEqual([]);
    expect(mockedApi.get).toHaveBeenLastCalledWith(
      "/api/v1/spaces/E%20G/templates",
      { query: { lang: "vi" } },
    );

    mockedApi.get.mockResolvedValueOnce([t]);
    expect(await listSpaceTemplates("ENG")).toEqual([t]);

    mockedApi.post.mockResolvedValueOnce(t);
    await createSpaceTemplate("E G", { name: "S", content: "hi", content_format: "markdown" });
    expect(mockedApi.post).toHaveBeenLastCalledWith(
      "/api/v1/spaces/E%20G/templates",
      expect.any(Object),
    );

    mockedApi.patch.mockResolvedValueOnce(t);
    await updateSpaceTemplate("E G", "t/1", { name: "S2" });
    expect(mockedApi.patch).toHaveBeenLastCalledWith(
      "/api/v1/spaces/E%20G/templates/t%2F1",
      { name: "S2" },
    );

    mockedApi.delete.mockResolvedValueOnce(undefined);
    await deleteSpaceTemplate("E G", "t/1");
    expect(mockedApi.delete).toHaveBeenLastCalledWith(
      "/api/v1/spaces/E%20G/templates/t%2F1",
    );

    mockedApi.post.mockResolvedValueOnce(t);
    await savePageAsTemplate("E G", "p/1", { name: "FromPage", scope: "space" });
    expect(mockedApi.post).toHaveBeenLastCalledWith(
      "/api/v1/spaces/E%20G/pages/p%2F1/save-as-template",
      { name: "FromPage", scope: "space" },
    );
  });
});

describe("TemplateIcon", () => {
  it("renders default icon for blank, known lucide icon, fallback for unknown ASCII slug, and emoji text", () => {
    const { container, rerender } = render(<TemplateIcon icon="   " />);
    expect(container.querySelector("svg")).toBeInTheDocument();

    rerender(<TemplateIcon icon={null} />);
    expect(container.querySelector("svg")).toBeInTheDocument();

    rerender(<TemplateIcon icon="Rocket" />);
    expect(container.querySelector("svg")).toBeInTheDocument();

    rerender(<TemplateIcon icon="nonexistent-icon-slug" />);
    expect(container.querySelector("svg")).toBeInTheDocument();

    rerender(<TemplateIcon icon="🚀" />);
    expect(screen.getByText("🚀")).toBeInTheDocument();
  });
});

describe("AdminTemplatesPage", () => {
  it("shows permission required when viewer is not a system admin", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const view1 = render(await AdminTemplatesPage());
    expect(screen.getByText("adminShared.permissionRequiredTitle")).toBeInTheDocument();
    view1.unmount();

    mocks.getCurrentUser.mockResolvedValueOnce({
      is_superuser: false,
      global_permissions: [],
    } as unknown as Me);
    render(await AdminTemplatesPage());
    expect(screen.getByText("adminShared.permissionRequiredTitle")).toBeInTheDocument();
  });

  it("renders global TemplateManager for superuser or system_admin", async () => {
    mockedApi.get.mockResolvedValue([]);
    mocks.getCurrentUser.mockResolvedValueOnce({
      is_superuser: false,
      global_permissions: ["system_admin"],
    } as unknown as Me);
    render(await AdminTemplatesPage());
    expect(screen.getByText("templates.adminTitle")).toBeInTheDocument();
    await waitFor(() => expect(mockedApi.get).toHaveBeenCalled());
  });
});

describe("TemplateManager coverage", () => {
  it("handles initial load failure and unmount while pending", async () => {
    let rejectPending!: (e: unknown) => void;
    mockedApi.get.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectPending = reject;
      }),
    );
    const { unmount } = render(<TemplateManager mode="global" />);
    unmount();
    rejectPending(new Error("cancelled"));

    mockedApi.get.mockRejectedValueOnce(new Error("network"));
    render(<TemplateManager mode="global" />);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not load templates."),
    );
  });

  it("covers search, scope/category filtering, list/grid toggle, preview modal, duplicate, editor mode transforms, and empty states", async () => {
    const user = userEvent.setup();
    const tGlobalBob = makeTpl({
      id: "t-global-bob",
      scope: "global",
      name: "Deploy Checklist",
      description: "",
      category: "",
      icon: "",
      content: "## Check\n\nItem",
      content_format: "markdown",
      created_by_username: "bob",
      updated_by_username: null,
    });
    const tGlobalCarol = makeTpl({
      id: "t-global-carol",
      scope: "global",
      name: "ADR Template",
      description: "Decision record",
      category: "architecture",
      icon: "layers",
      content: "<p>Decision</p>",
      content_format: "html",
      created_by_username: null,
      updated_by_username: "carol",
    });
    const tSpaceReadOnly = makeTpl({
      id: "t-space-ro",
      scope: "space",
      space_id: "s1",
      space_key: "ENG",
      name: "Space ReadOnly",
      description: "",
      category: "",
      icon: "rocket",
      content: "<p>RO</p>",
      content_format: "html",
    });
    const tGlobalNoUser = makeTpl({
      id: "t-global-empty",
      scope: "global",
      name: "Blankish",
      description: "No body yet",
      category: "planning",
      icon: "book-open",
      content: "   ",
      content_format: "html",
      created_by_username: null,
      updated_by_username: null,
    });
    const tBuiltin = makeTpl({
      id: "t-builtin",
      scope: "builtin",
      is_builtin: true,
      name: "Builtin Brief",
      description: "Built-in summary",
      category: "general",
      icon: "sparkles",
      content: "<p>Brief</p>",
      content_format: "html",
      created_by_username: null,
      updated_by_username: null,
    });

    mockedApi.get.mockResolvedValue([
      tGlobalBob,
      tGlobalCarol,
      tSpaceReadOnly,
      tGlobalNoUser,
      tBuiltin,
    ]);

    render(<TemplateManager mode="global" />);
    await screen.findByText("Deploy Checklist");

    // Category dropdown appears when > 1 category
    const categorySelect = screen.getByLabelText("Category");
    await user.selectOptions(categorySelect, "architecture");
    expect(screen.queryByText("Deploy Checklist")).not.toBeInTheDocument();
    expect(screen.getByText("ADR Template")).toBeInTheDocument();

    // Switch scope to Built-in so selected category ("architecture") resets to "all"
    const scopeGroup = screen.getByRole("group", { name: "Scope" });
    await user.click(within(scopeGroup).getByRole("button", { name: /Built-in/i }));
    expect(screen.getByText("Builtin Brief")).toBeInTheDocument();

    // Switch scope to Custom (still filtered to "architecture"), then reset category to "all"
    await user.click(within(scopeGroup).getByRole("button", { name: /Custom/i }));
    expect(screen.getByText("ADR Template")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Category"), "all");
    expect(screen.getByText("Deploy Checklist")).toBeInTheDocument();
    await user.click(within(scopeGroup).getByRole("button", { name: /All/i }));

    // Search matching description and category, then unmatched + clear button
    const searchInput = screen.getByLabelText("Search templates...");
    await user.type(searchInput, "decision record");
    expect(screen.getByText("ADR Template")).toBeInTheDocument();
    await user.clear(searchInput);
    await user.type(searchInput, "planning");
    expect(screen.getByText("Blankish")).toBeInTheDocument();
    await user.clear(searchInput);
    await user.type(searchInput, "nomatch-xyz");
    expect(screen.getByText("No templates found")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Deploy Checklist")).toBeInTheDocument();

    // Switch to grid view and inspect cards (updatedBy, createdBy, empty meta, read-only)
    await user.click(screen.getByRole("button", { name: "Grid view" }));
    expect(screen.getByText("Created by bob")).toBeInTheDocument();
    expect(screen.getByText("Updated by carol")).toBeInTheDocument();

    // Open preview from card title (markdown content -> dynamically renders RichTextContent)
    await user.click(screen.getByRole("button", { name: "Deploy Checklist" }));
    const previewDlg1 = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(within(previewDlg1).getByTestId("rich-text-content")).toBeInTheDocument(),
    );
    // Duplicate from preview dialog
    await user.click(within(previewDlg1).getByRole("button", { name: "Duplicate" }));
    const dupDialog = await screen.findByRole("dialog");
    expect(within(dupDialog).getByLabelText("Name")).toHaveValue("Deploy Checklist (copy)");
    await user.click(within(dupDialog).getByRole("button", { name: "Cancel" }));

    // Switch back to list view and click title + Preview button on empty-content editable global template
    await user.click(screen.getByRole("button", { name: "List view" }));
    await user.click(screen.getByRole("button", { name: "Preview Blankish" }));
    const previewDlg2 = await screen.findByRole("dialog");
    expect(
      within(previewDlg2).getByText("This template has no body content yet."),
    ).toBeInTheDocument();
    // Click Edit from inside Preview dialog
    await user.click(within(previewDlg2).getByRole("button", { name: "Edit" }));
    const editDlg = await screen.findByRole("dialog");

    // Test editor format switching (normal -> html -> markdown -> html -> normal, plus same mode)
    const fmt = within(editDlg).getByLabelText("Format");
    fireEvent.change(fmt, { target: { value: "normal" } });
    await user.selectOptions(fmt, "html");
    const textarea = within(editDlg).getByLabelText("Content");
    await user.type(textarea, "<h2>Intro</h2><p>Hello</p>");
    await user.selectOptions(fmt, "markdown");
    expect((within(editDlg).getByLabelText("Content") as HTMLTextAreaElement).value).toContain(
      "Intro",
    );
    await user.selectOptions(fmt, "html");
    await user.selectOptions(fmt, "normal");
    const rich = within(editDlg).getByLabelText("Rich text editor");
    fireEvent.change(rich, { target: { value: "<p>Edited rich</p>" } });
    await user.selectOptions(fmt, "html");

    // Edit icon input and test Write / Preview tabs in editor
    const iconInput = within(editDlg).getByLabelText("Icon");
    await user.clear(iconInput);
    await user.type(iconInput, "📝");
    await user.click(within(editDlg).getByRole("button", { name: "Preview" }));
    await waitFor(() =>
      expect(within(editDlg).getByTestId("rich-text-content")).toBeInTheDocument(),
    );
    await user.click(within(editDlg).getByRole("button", { name: "Write" }));

    // Empty name submit early-return guard
    const nameInput = within(editDlg).getByLabelText("Name");
    await user.clear(nameInput);
    fireEvent.submit(editDlg.querySelector("form")!);
    expect(mockedApi.patch).not.toHaveBeenCalled();

    // Save with empty icon falls back to default emoji
    await user.clear(iconInput);
    await user.type(nameInput, "Blankish Updated");
    mockedApi.patch.mockRejectedValueOnce(new Error("save err"));
    await user.click(within(editDlg).getByRole("button", { name: "Save template" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not save template."),
    );

    // Close preview/editor
    await user.click(within(editDlg).getByRole("button", { name: "Cancel" }));

    // Open preview from list title link & close via Escape
    await user.click(screen.getByRole("button", { name: "Builtin Brief" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Open empty-state New template button and check empty Preview tab text
    await user.type(searchInput, "none-at-all");
    await user.click(screen.getAllByRole("button", { name: "New template" })[1]!);
    const newDlg = await screen.findByRole("dialog");
    await user.click(within(newDlg).getByRole("button", { name: "Preview" }));
    expect(
      within(newDlg).getByText("This template has no body content yet."),
    ).toBeInTheDocument();
    // Switch empty editor from normal -> html -> markdown -> normal
    const newFmt = within(newDlg).getByLabelText("Format");
    await user.selectOptions(newFmt, "html");
    await user.selectOptions(newFmt, "markdown");
    await user.selectOptions(newFmt, "normal");
    await user.click(within(newDlg).getByRole("button", { name: "Cancel" }));
  });

  it("supports create, update, delete, and error handling in space mode", async () => {
    const user = userEvent.setup();
    const spaceTpl = makeTpl({
      id: "s-1",
      scope: "space",
      space_id: "sp1",
      space_key: "ENG",
      name: "Incident",
      icon: "",
      content: "<p>Body</p>",
      content_format: "html",
    });
    const createdTpl = makeTpl({
      id: "s-2",
      scope: "space",
      space_id: "sp1",
      space_key: "ENG",
      name: "Created Space Tpl",
      content_format: "markdown",
      content: "# Heading",
    });

    mockedApi.get.mockResolvedValue([spaceTpl]);
    mockedApi.post.mockResolvedValueOnce(createdTpl);
    mockedApi.patch.mockResolvedValueOnce({ ...spaceTpl, name: "Incident v2" });
    mockedApi.delete
      .mockRejectedValueOnce(new Error("delete fail"))
      .mockResolvedValueOnce(undefined);

    render(<TemplateManager mode="space" spaceKey="ENG" />);
    await screen.findByText("Incident");

    // Grid actions: Preview, Duplicate, Edit, Delete
    await user.click(screen.getByRole("button", { name: "Preview Incident" }));
    const pDlg = await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(pDlg).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Duplicate Incident" }));
    const dDlg = await screen.findByRole("dialog");
    await user.click(within(dDlg).getByRole("button", { name: "Cancel" }));

    // Create in space mode
    await user.click(screen.getByRole("button", { name: "New template" }));
    const cDlg = await screen.findByRole("dialog");
    await user.type(within(cDlg).getByLabelText("Name"), "Created Space Tpl");
    await user.selectOptions(within(cDlg).getByLabelText("Format"), "markdown");
    await user.type(within(cDlg).getByLabelText("Content"), "# Heading");
    await user.click(within(cDlg).getByRole("button", { name: "Create template" }));

    await waitFor(() =>
      expect(mockedApi.post).toHaveBeenCalledWith(
        "/api/v1/spaces/ENG/templates",
        expect.objectContaining({ name: "Created Space Tpl", content_format: "markdown" }),
      ),
    );
    expect(await screen.findByText("Created Space Tpl")).toBeInTheDocument();

    // Update in space mode
    await user.click(screen.getByRole("button", { name: "Edit Incident" }));
    const eDlg = await screen.findByRole("dialog");
    const nameEl = within(eDlg).getByLabelText("Name");
    await user.clear(nameEl);
    await user.type(nameEl, "Incident v2");
    await user.click(within(eDlg).getByRole("button", { name: "Save template" }));
    await waitFor(() =>
      expect(mockedApi.patch).toHaveBeenCalledWith(
        "/api/v1/spaces/ENG/templates/s-1",
        expect.objectContaining({ name: "Incident v2" }),
      ),
    );

    // Delete cancel, delete error, then delete success in space mode
    await user.click(screen.getByRole("button", { name: "Delete Incident v2" }));
    const alert1 = await screen.findByRole("alertdialog");
    await user.click(within(alert1).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Delete Incident v2" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Delete template",
      }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not delete template."),
    );

    // ConfirmDialog stays open on failure? Let's check or reopen if closed
    const confirmBtn = screen.queryByRole("button", { name: "Delete template" });
    if (confirmBtn) {
      await user.click(confirmBtn);
    } else {
      await user.click(screen.getByRole("button", { name: "Delete Incident v2" }));
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Delete template",
        }),
      );
    }
    await waitFor(() =>
      expect(mockedApi.delete).toHaveBeenCalledWith(
        "/api/v1/spaces/ENG/templates/s-1",
      ),
    );
  });
});
