import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SpaceWorkspace } from "@/components/pages/space-workspace";
import { PageTree } from "@/components/pages/workspace/page-tree";
import { WorkspaceDialogs } from "@/components/pages/workspace/workspace-dialogs";
import { api } from "@/lib/api-client";
import * as drafts from "@/lib/drafts";
import { PRESENT_OPEN_EVENT } from "@/lib/page-presentation";
import type { Group, Space, SpaceMember, WikiPage } from "@/types/api";

const { push, refresh, toastSuccess, toastError, toastInfo, sidebar } =
  vi.hoisted(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    toastInfo: vi.fn(),
    sidebar: {
      collapsed: false,
      setCollapsed: vi.fn(),
      mobileOpen: false,
      setMobileOpen: vi.fn(),
    },
  }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("sonner", () => ({
  toast: Object.assign(toastInfo, {
    success: toastSuccess,
    error: toastError,
    loading: vi.fn(() => "t1"),
  }),
}));
vi.mock("@/components/layout/sidebar-context", () => ({
  useSidebar: () => sidebar,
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
vi.mock("@/lib/drafts", () => ({
  clearLocalPageDraft: vi.fn(),
  discardPageDraft: vi.fn().mockResolvedValue(undefined),
  getLocalPageDraft: vi.fn().mockReturnValue(null),
  getPageDraft: vi.fn().mockResolvedValue(null),
  saveLocalPageDraft: vi.fn(),
  savePageDraft: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/use-page-presence", () => ({
  usePagePresence: () => ({ activeUsers: [] }),
}));
vi.mock("@/components/pages/rich-text-editor", () => ({
  RichTextEditor: ({
    content,
    onChange,
  }: {
    content: string;
    onChange: (v: string) => void;
  }) => (
    <textarea
      aria-label="Rich editor"
      value={content}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  RichTextContent: ({ content }: { content: string }) => (
    <div data-testid="rendered" dangerouslySetInnerHTML={{ __html: content }} />
  ),
  isAttachmentHref: () => false,
}));
vi.mock("@/components/pages/source-code-editor", () => ({
  SourceCodeEditor: () => null,
}));
vi.mock("@/components/pages/page-content-loading", () => ({
  PageContentLoading: () => null,
}));
vi.mock("@/components/users/user-profile-trigger", () => ({
  UserProfileTrigger: ({ username }: { username: string }) => (
    <span>@{username}</span>
  ),
}));
vi.mock("@/components/comments/likers-popover", () => ({
  LikersPopover: () => null,
}));
vi.mock("@/components/comments/page-comments", () => ({
  PageComments: () => null,
}));
vi.mock("@/components/pages/page-presentation-modal", () => ({
  PagePresentationModal: ({
    open,
    updatedAtFormatted,
    onOpenChange,
  }: {
    open: boolean;
    updatedAtFormatted: string | null;
    onOpenChange: (open: boolean) => void;
  }) =>
    open ? (
      <div
        role="dialog"
        aria-label="Presentation"
        data-updated-at={updatedAtFormatted === null ? "null" : updatedAtFormatted}
      >
        <button type="button" onClick={() => onOpenChange(false)}>
          Close presentation
        </button>
      </div>
    ) : null,
}));
vi.mock("@/components/templates/template-manager", () => ({
  TemplateManager: () => null,
}));
vi.mock("@/components/admin/edit-space-modal", () => ({
  EditSpaceModal: () => null,
}));
vi.mock("@/components/pages/move-page-dialog", () => ({
  MovePageDialog: () => null,
}));
vi.mock("@/components/pages/page-restrictions-dialog", () => ({
  PageRestrictionsDialog: () => null,
}));
vi.mock("@/components/pages/page-summary-dialog", () => ({
  PageSummaryDialog: () => null,
}));
vi.mock("@/components/pages/share-page-dialog", () => ({
  SharePageDialog: () => null,
}));
vi.mock("@/components/pages/public-share-dialog", () => ({
  PublicShareDialog: () => null,
}));
vi.mock("@/components/pages/page-history-modal", () => ({
  PageHistoryModal: () => null,
}));
vi.mock("@/components/pages/space-trash", () => ({
  SpaceTrashDialog: () => null,
}));
vi.mock("@/components/pages/space-graph", () => ({
  SpaceGraphDialog: () => null,
}));
vi.mock("@/components/pages/space-health", () => ({
  SpaceHealthDialog: () => null,
}));
vi.mock("@/components/pages/related-pages", () => ({
  RelatedPagesDialog: () => null,
  usePageRelated: () => null,
}));
vi.mock("@/components/pages/import-pages-dialog", () => ({
  ImportPagesDialog: () => null,
}));
vi.mock("@/components/pages/page-attachments-dialog", () => ({
  PageAttachmentsDialog: () => null,
}));
vi.mock("@/components/pages/page-labels-dialog", () => ({
  PageLabelsDialog: () => null,
}));

const mockedApi = vi.mocked(api);
const mockedDrafts = vi.mocked(drafts);

const SPACE: Space = {
  id: "s1",
  key: "ENG",
  name: "Engineering",
  description: "<p>Overview</p>",
  icon: "",
  font_family: null,
  status: "active",
  visibility: "open",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
  created_by_username: "ann",
  owners: [],
  is_owner: false,
  member_count: 1,
  group_permission_count: 0,
  direct_user_permission_count: 0,
  is_favorite: false,
  my_role: "admin",
} as Space;

function makePage(id: string, overrides: Partial<WikiPage> = {}): WikiPage {
  return {
    id,
    space_id: "s1",
    parent_id: null,
    title: `Page ${id}`,
    slug: id,
    content: "<p>Body</p>",
    content_format: "html",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-03-04T05:06:07Z",
    created_by_username: "ann",
    updated_by_username: "ann",
    can_edit: true,
    can_move: true,
    can_delete: true,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  mockedDrafts.getPageDraft.mockResolvedValue(null);
  mockedDrafts.getLocalPageDraft.mockReturnValue(null);
  mockedDrafts.savePageDraft.mockResolvedValue(undefined as never);
  mockedDrafts.discardPageDraft.mockResolvedValue(undefined);
  mockedApi.get.mockImplementation(async (path: string) => {
    if (path.endsWith("/audience")) {
      return { users: 1, groups: 0, everyone: true };
    }
    if (path.endsWith("/like")) return { liked_by_me: false, like_count: 0 };
    if (path.endsWith("/shares")) return { share_count: 0 };
    if (path === "/api/v1/users/me/pins") return [];
    if (path === "/api/v1/meta") {
      return { trash_retention_days: 30, public_shares_enabled: true };
    }
    if (path === "/api/v1/ai/status") {
      return { enabled: false, can_configure: false };
    }
    return [];
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PageTree icon-click toggle", () => {
  it("toggles parent folders when clicking [data-tree-icon] and leaves leaf/title clicks as regular navigation", () => {
    const home = makePage("eng", { title: "Engineering" });
    const parent = makePage("guides", { parent_id: "eng", title: "Guides" });
    const child = makePage("setup", { parent_id: "guides", title: "Setup" });
    const leaf = makePage("faq", { parent_id: "eng", title: "FAQ" });

    const { container } = render(
      <ul>
        <PageTree
          pages={[home, parent, child, leaf]}
          spaceKey="ENG"
          activeSlug={null}
        />
      </ul>,
    );

    expect(screen.queryByText("Setup")).toBeNull();

    // Click [data-tree-icon] inside parent link -> expands child
    const icons = container.querySelectorAll("[data-tree-icon]");
    expect(icons).toHaveLength(2);
    const parentIcon = icons[0]!;
    const leafIcon = icons[1]!;

    // Track whether click on link was defaultPrevented
    let lastDefaultPrevented: boolean | null = null;
    container.addEventListener("click", (e) => {
      lastDefaultPrevented = e.defaultPrevented;
      e.preventDefault(); // prevent jsdom navigation error
    });

    fireEvent.click(parentIcon);
    expect(lastDefaultPrevented).toBe(true);
    expect(screen.getByText("Setup")).toBeInTheDocument();

    // Clicking title text on parent does NOT toggle collapse
    fireEvent.click(screen.getByText("Guides"));
    expect(lastDefaultPrevented).toBe(false);
    expect(screen.getByText("Setup")).toBeInTheDocument();

    // Clicking leaf icon does NOT prevent default or toggle
    fireEvent.click(leafIcon);
    expect(lastDefaultPrevented).toBe(false);

    // Clicking parent icon again collapses it
    fireEvent.click(parentIcon);
    expect(screen.queryByText("Setup")).toBeNull();
  });
});

describe("WorkspaceDialogs uncovered updated_at fallback", () => {
  it("passes null updatedAtFormatted to PagePresentationModal when currentPage.updated_at is empty", () => {
    const pageNoDate = makePage("p1", { updated_at: "" });

    render(
      <WorkspaceDialogs
        space={SPACE}
        pages={[pageNoDate]}
        members={[] as SpaceMember[]}
        groups={[] as Group[]}
        currentPage={pageNoDate}
        canAdmin={false}
        canManageRestrictions={false}
        related={null}
        leaveHref={null}
        reloadPending={false}
        cancelEditPending={false}
        pageEditDirty={false}
        savePending={false}
        draftNowPending={false}
        onDismissLeaveDialog={vi.fn()}
        onLeaveWithoutSaving={vi.fn()}
        onSaveDraftAndCancel={vi.fn().mockResolvedValue(undefined)}
        onSaveBeforeLeave={vi.fn().mockResolvedValue(undefined)}
        conversionMode={null}
        onDismissConversion={vi.fn()}
        onConfirmConversion={vi.fn()}
        discardDraftOpen={false}
        setDiscardDraftOpen={vi.fn()}
        discardDraftPending={false}
        onDiscardRecoveryDraft={vi.fn().mockResolvedValue(undefined)}
        overwriteConfirmOpen={false}
        setOverwriteConfirmOpen={vi.fn()}
        onConfirmOverwrite={vi.fn()}
        movePageOpen={false}
        setMovePageOpen={vi.fn()}
        pageAccessOpen={false}
        setPageAccessOpen={vi.fn()}
        presentOpen={true}
        setPresentOpen={vi.fn()}
        pageLabels={[]}
        summaryOpen={false}
        setSummaryOpen={vi.fn()}
        shareDialogOpen={false}
        setShareDialogOpen={vi.fn()}
        onCopyLink={vi.fn().mockResolvedValue(undefined)}
        onShared={vi.fn()}
        publicShareDialogOpen={false}
        setPublicShareDialogOpen={vi.fn()}
        historyModalOpen={false}
        setHistoryModalOpen={vi.fn()}
        onRefresh={vi.fn()}
        editSpaceModalOpen={false}
        setEditSpaceModalOpen={vi.fn()}
        trashOpen={false}
        setTrashOpen={vi.fn()}
        mapOpen={false}
        setMapOpen={vi.fn()}
        healthOpen={false}
        setHealthOpen={vi.fn()}
        relatedOpen={false}
        setRelatedOpen={vi.fn()}
        importDialogOpen={false}
        setImportDialogOpen={vi.fn()}
        attachmentsDialogOpen={false}
        setAttachmentsDialogOpen={vi.fn()}
        labelsDialogOpen={false}
        setLabelsDialogOpen={vi.fn()}
        onPageLabelsChange={vi.fn()}
        deletePageOpen={false}
        setDeletePageOpen={vi.fn()}
        trashDays={30}
        deletePagePending={false}
        onDeletePage={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "Presentation" });
    expect(dialog).toHaveAttribute("data-updated-at", "null");
  });
});

describe("SpaceWorkspace presentation shortcuts & event", () => {
  it("handles PRESENT_OPEN_EVENT and page.present keyboard shortcut with input/editing guards", async () => {
    const page = makePage("guides", { title: "Guides" });

    render(
      <div>
        <input data-testid="outside-input" />
        <textarea data-testid="outside-textarea" />
        <SpaceWorkspace
          space={SPACE}
          pages={[page]}
          members={[]}
          groups={[]}
          currentPage={page}
          canEdit={true}
          canExport={true}
          canManageRestrictions={true}
          currentUser={{ id: "u1", username: "ann" } as never}
        />
      </div>,
    );

    // Wait for initial effects
    await waitFor(() => expect(mockedApi.get).toHaveBeenCalled());

    // 1. Keydown inside INPUT, TEXTAREA, and contentEditable element should NOT open presentation
    const inputEl = screen.getByTestId("outside-input");
    fireEvent.keyDown(inputEl, { ctrlKey: true, altKey: true, code: "KeyP" });
    expect(screen.queryByRole("dialog", { name: "Presentation" })).toBeNull();

    const textareaEl = screen.getByTestId("outside-textarea");
    fireEvent.keyDown(textareaEl, { ctrlKey: true, altKey: true, code: "KeyP" });
    expect(screen.queryByRole("dialog", { name: "Presentation" })).toBeNull();

    const editableDiv = document.createElement("div");
    editableDiv.setAttribute("contenteditable", "true");
    // jsdom does not always compute isContentEditable from attribute alone; define getter
    Object.defineProperty(editableDiv, "isContentEditable", { value: true });
    document.body.appendChild(editableDiv);
    fireEvent.keyDown(editableDiv, {
      ctrlKey: true,
      altKey: true,
      code: "KeyP",
    });
    expect(screen.queryByRole("dialog", { name: "Presentation" })).toBeNull();
    editableDiv.remove();

    // 2. Non-matching shortcut keydown does not open presentation
    fireEvent.keyDown(window, { ctrlKey: true, code: "KeyX" });
    expect(screen.queryByRole("dialog", { name: "Presentation" })).toBeNull();

    // 3. Matching page.present shortcut (Mod+Alt+P) opens presentation
    fireEvent.keyDown(window, { ctrlKey: true, altKey: true, code: "KeyP" });
    expect(
      await screen.findByRole("dialog", { name: "Presentation" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close presentation" }));
    expect(screen.queryByRole("dialog", { name: "Presentation" })).toBeNull();

    // 4. PRESENT_OPEN_EVENT opens presentation when not editing
    act(() => {
      window.dispatchEvent(new CustomEvent(PRESENT_OPEN_EVENT));
    });
    expect(
      await screen.findByRole("dialog", { name: "Presentation" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close presentation" }));

    // 5. While editing, both PRESENT_OPEN_EVENT and shortcut return early without opening
    const actor = userEvent.setup();
    const editBtn = screen
      .getAllByRole("button", { name: /^Edit/ })
      .find((b) => b.getAttribute("aria-haspopup") === "menu")!;
    await actor.click(editBtn);
    await actor.click(
      await screen.findByRole("menuitem", { name: "Normal editor" }),
    );
    await screen.findByLabelText("Rich editor");

    act(() => {
      window.dispatchEvent(new CustomEvent(PRESENT_OPEN_EVENT));
    });
    fireEvent.keyDown(window, { ctrlKey: true, altKey: true, code: "KeyP" });
    expect(screen.queryByRole("dialog", { name: "Presentation" })).toBeNull();
  });
});
