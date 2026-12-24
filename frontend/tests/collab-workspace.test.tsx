import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as awarenessProtocol from "y-protocols/awareness";
import * as Y from "yjs";

import { SpaceWorkspace } from "@/components/pages/space-workspace";
import { usePageEditor } from "@/components/pages/workspace/use-page-editor";
import { api } from "@/lib/api-client";
import type { WikiHubCollabProviderOptions } from "@/lib/collab/provider";
import { LocaleProvider } from "@/lib/i18n/context";
import type { Group, PresenceUser, Space, WikiPage } from "@/types/api";

const {
  push,
  refresh,
  toastSuccess,
  toastError,
  toastInfo,
  providerState,
  presenceState,
  editorCallbacks,
} = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  providerState: {
    latestOptions: null as WikiHubCollabProviderOptions | null,
    latestDoc: null as Y.Doc | null,
    awareness: null as awarenessProtocol.Awareness | null,
    notifySeedComplete: vi.fn(),
    notifyLocalEditsDiscarded: vi.fn(),
    destroy: vi.fn(),
  },
  presenceState: {
    users: [] as PresenceUser[],
  },
  editorCallbacks: {
    jumpFn: vi.fn(() => true),
    discardLocalEditsFn: vi.fn(() => true),
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/components/layout/sidebar-context", () => ({
  useSidebar: () => ({
    collapsed: false,
    setCollapsed: vi.fn(),
    mobileOpen: false,
    setMobileOpen: vi.fn(),
  }),
}));
vi.mock("sonner", () => ({
  toast: Object.assign(toastInfo, {
    info: toastInfo,
    success: toastSuccess,
    error: toastError,
    loading: vi.fn(),
  }),
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/lib/use-page-presence", () => ({
  usePagePresence: () => ({ activeUsers: presenceState.users }),
}));
vi.mock("@/lib/ai-summary", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai-summary")>()),
  aiStatus: async () => ({ enabled: false, can_configure: false }),
}));
vi.mock("@/lib/collab/provider", () => ({
  WikiHubCollabProvider: class MockProvider {
    readonly doc: Y.Doc;
    readonly awareness: awarenessProtocol.Awareness;
    notifySeedComplete = providerState.notifySeedComplete;
    notifyLocalEditsDiscarded = providerState.notifyLocalEditsDiscarded;
    destroy = providerState.destroy;
    constructor(options: WikiHubCollabProviderOptions) {
      providerState.latestOptions = options;
      providerState.latestDoc = options.doc;
      this.doc = options.doc;
      this.awareness = new awarenessProtocol.Awareness(options.doc);
      this.awareness.setLocalStateField("user", options.user);
      providerState.awareness = this.awareness;
    }
  },
}));
vi.mock("@/components/pages/rich-text-editor", () => ({
  RichTextEditor: ({
    content,
    onChange,
    collaboration,
  }: {
    content: string;
    onChange: (html: string) => void;
    collaboration?: {
      pendingSeed: { html: string; token: number } | null;
      pendingApplyHtml: { html: string; token: number } | null;
      onSeedApplied: (token: number) => void;
      onHtmlApplied: (token: number) => void;
      editable?: boolean;
      onJumpToUserReady?: (fn: ((uid: string) => boolean) | null) => void;
      onLocalEditsStateChange?: (hasLocalEdits: boolean) => void;
      onDiscardLocalEditsReady?: (fn: (() => boolean) | null) => void;
    } | null;
  }) => {
    collaboration?.onJumpToUserReady?.(editorCallbacks.jumpFn);
    collaboration?.onDiscardLocalEditsReady?.(editorCallbacks.discardLocalEditsFn);
    return (
      <div
        data-testid="collab-rich-editor"
        data-editable={String(collaboration?.editable ?? true)}
        data-collab-ready={String(Boolean(collaboration))}
      >
        <textarea
          aria-label="Rich editor"
          value={content}
          onChange={(e) => onChange(e.target.value)}
        />
        {collaboration ? (
          <>
            <button
              type="button"
              onClick={() => collaboration.onLocalEditsStateChange?.(true)}
            >
              Mark local edits
            </button>
            <button
              type="button"
              onClick={() => collaboration.onLocalEditsStateChange?.(false)}
            >
              Clear local edits
            </button>
          </>
        ) : null}
        {collaboration?.pendingSeed ? (
          <button
            type="button"
            onClick={() => collaboration.onSeedApplied(collaboration.pendingSeed!.token)}
          >
            Complete seed
          </button>
        ) : null}
        {collaboration?.pendingApplyHtml ? (
          <button
            type="button"
            onClick={() => collaboration.onHtmlApplied(collaboration.pendingApplyHtml!.token)}
          >
            Complete html apply
          </button>
        ) : null}
      </div>
    );
  },
  RichTextContent: ({ content }: { content: string }) => (
    <div data-testid="rendered-content" dangerouslySetInnerHTML={{ __html: content }} />
  ),
  isAttachmentHref: () => false,
}));
vi.mock("@/components/pages/source-code-editor", () => ({
  SourceCodeEditor: ({
    language,
    value,
    onChange,
  }: {
    language: string;
    value: string;
    onChange: (next: string) => void;
  }) => (
    <textarea
      aria-label={`${language} source editor`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const mockedApi = vi.mocked(api);

const SPACE: Space = {
  id: "sp-1",
  key: "ENG",
  name: "Engineering",
  description: "Engineering space",
  icon: "",
  font_family: null,
  max_upload_size_mb: null,
  status: "active",
  visibility: "open",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  created_by_username: "ann",
  owners: [],
  is_owner: false,
  member_count: 1,
  group_permission_count: 0,
  direct_user_permission_count: 0,
  is_favorite: false,
  my_role: "admin",
};

const PAGE: WikiPage = {
  id: "pg-1",
  space_id: "sp-1",
  parent_id: null,
  title: "Runbook",
  slug: "runbook",
  content: "<p>Initial body</p>",
  content_format: "html",
  is_restricted: false,
  own_restricted: false,
  inherit_restrictions: true,
  created_by_username: "ann",
  updated_by_username: "ann",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function renderWorkspace(overrides: Partial<React.ComponentProps<typeof SpaceWorkspace>> = {}) {
  return {
    actor: userEvent.setup(),
    ...render(
      <LocaleProvider initialLocale="en">
        <SpaceWorkspace
          space={SPACE}
          pages={[PAGE]}
          members={[]}
          groups={[] as Group[]}
          currentPage={PAGE}
          canEdit
          canExport
          canManageRestrictions
          currentUser={{
            id: "u-ann",
            username: "ann",
            full_name: "Ann Lee",
            avatar_url: null,
          }}
          {...overrides}
        />
      </LocaleProvider>,
    ),
  };
}

describe("SpaceWorkspace real-time collaboration flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    presenceState.users = [];
    providerState.latestOptions = null;
    providerState.latestDoc = null;
    editorCallbacks.jumpFn.mockReturnValue(true);

    mockedApi.get.mockImplementation(async (path: string) => {
      if (path === "/api/v1/meta") {
        return { trash_retention_days: 30, public_shares_enabled: true, collab_enabled: true };
      }
      if (path.endsWith("/collab/status")) {
        return {
          enabled: true,
          has_unpublished_changes: true,
          active_editors_count: 1,
          contributors: [{ user_id: "u-bob", username: "bob", full_name: "Bob Editor" }],
          updated_at: "2026-06-01T00:00:00Z",
          base_updated_at: PAGE.updated_at,
        };
      }
      if (path.endsWith("/audience")) return { users: 1, groups: 0, everyone: true };
      if (path.endsWith("/like")) return { liked_by_me: false, like_count: 0 };
      if (path.endsWith("/shares")) return { share_count: 0 };
      if (path.endsWith("/related")) return { pages: [] };
      if (path.endsWith("/draft")) return null;
      if (path === "/api/v1/users/me/pins") return [];
      return [];
    });
  });

  afterEach(() => {
    providerState.awareness?.destroy();
    providerState.latestDoc?.destroy();
  });

  it("handles reader unpublished banner, solo mode switches, mode lock on peer join, remote events, jump-to-cursor, publish, and discard", async () => {
    presenceState.users = [
      {
        user_id: "u-bob",
        username: "bob",
        full_name: "Bob Editor",
        avatar_url: null,
        state: "editing",
        last_seen: new Date().toISOString(),
      },
    ];

    const { actor, rerender } = renderWorkspace();

    // 1. Reader mode banner visible when shared draft has unpublished changes
    expect(await screen.findByText("Unpublished collaborative draft")).toBeInTheDocument();
    expect(screen.getByText(/Edited by Bob Editor/)).toBeInTheDocument();

    // Continue editing from reader banner
    await actor.click(screen.getByRole("button", { name: "Continue editing" }));
    await waitFor(() => {
      expect(providerState.latestOptions).not.toBeNull();
      expect(screen.getByTestId("collab-rich-editor")).toHaveAttribute("data-collab-ready", "true");
    });

    // Connecting status pill blocks offline publish
    expect(screen.getByText("Connecting...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();

    // 2. Provider sends status synced, seed_request (markdown + html), unpublished flag, editorsCount
    act(() => {
      providerState.latestOptions!.onStatusChange?.("synced");
      providerState.latestOptions!.onUnpublishedChange?.(true);
      providerState.latestOptions!.onSeedRequest?.({
        initial_title: "Seeded Markdown",
        initial_content: "# Markdown Seed",
        content_format: "markdown",
      });
    });
    expect(screen.getByText("Synced")).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Complete seed" }));
    expect(providerState.notifySeedComplete).toHaveBeenCalledTimes(1);

    // Local title change updates Y.Text and remote Y.Text change updates title input
    const titleInput = screen.getByLabelText("Page title");
    await actor.clear(titleInput);
    await actor.type(titleInput, "Collaborative Title");
    expect(providerState.latestDoc!.getText("title").toString()).toBe("Collaborative Title");

    act(() => {
      providerState.latestDoc!.transact(() => {
        providerState.latestDoc!.getText("title").insert(0, "[Remote] ");
      }, "remote");
    });
    expect(titleInput).toHaveValue("[Remote] Collaborative Title");

    // Jump to cursor: found and not-found fallback
    await actor.click(screen.getByRole("button", { name: "Jump to Bob Editor's cursor" }));
    expect(editorCallbacks.jumpFn).toHaveBeenCalledWith("u-bob");

    editorCallbacks.jumpFn.mockReturnValueOnce(false);
    await actor.click(screen.getByRole("button", { name: "Jump to Bob Editor's cursor" }));
    expect(toastInfo).toHaveBeenCalledWith(
      "Bob Editor does not have an active cursor in the document yet.",
    );

    // 3. Switch solo (while only Bob is editing? wait — when no other editors are active) to Markdown and HTML
    // First remove Bob from editing presence so solo mode switching is unlocked, then re-add Bob on join
    presenceState.users = [];
    rerender(
      <LocaleProvider initialLocale="en">
        <SpaceWorkspace
          space={SPACE}
          pages={[PAGE]}
          members={[]}
          groups={[]}
          currentPage={PAGE}
          canEdit
          canExport
          canManageRestrictions
          currentUser={{
            id: "u-ann",
            username: "ann",
            full_name: "Ann Lee",
            avatar_url: null,
          }}
        />
      </LocaleProvider>,
    );
    await actor.click(screen.getByRole("button", { name: "Normal editor" }));
    await actor.click(await screen.findByRole("menuitem", { name: "Markdown source" }));
    expect(screen.getByLabelText("markdown source editor")).toBeInTheDocument();
    await actor.type(screen.getByLabelText("markdown source editor"), " edit");

    // Switching back to Normal solo applies HTML
    await actor.click(screen.getByRole("button", { name: "Markdown source" }));
    await actor.click(await screen.findByRole("menuitem", { name: "Normal editor" }));
    expect(screen.getByRole("button", { name: "Complete html apply" })).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Complete html apply" }));

    // Switch solo to HTML, manually return to Normal, then test HTML & Markdown auto-fallback when peer joins
    await actor.click(screen.getByRole("button", { name: "Normal editor" }));
    await actor.click(await screen.findByRole("menuitem", { name: "HTML source" }));
    expect(screen.getByLabelText("html source editor")).toBeInTheDocument();

    // Manually return from HTML -> Normal
    await actor.click(screen.getByRole("button", { name: "HTML source" }));
    await actor.click(await screen.findByRole("menuitem", { name: "Normal editor" }));
    await actor.click(screen.getByRole("button", { name: "Complete html apply" }));

    // Re-enter HTML source and trigger peer join auto-fallback
    await actor.click(screen.getByRole("button", { name: "Normal editor" }));
    await actor.click(await screen.findByRole("menuitem", { name: "HTML source" }));
    expect(screen.getByLabelText("html source editor")).toBeInTheDocument();

    act(() => {
      providerState.latestOptions!.onEditorsCountChange?.(2);
      providerState.latestOptions!.onSeedRequest?.({
        initial_title: "Seeded Html",
        initial_content: "<p>HTML Seed</p>",
        content_format: "html",
      });
    });
    expect(toastInfo).toHaveBeenCalledWith(
      "Markdown and HTML source modes are temporarily locked while multiple people are editing together.",
    );
    expect(screen.getByTestId("collab-rich-editor")).toBeInTheDocument();

    // Unlock back to solo, enter Markdown, then have 2nd editor join while in Markdown
    act(() => {
      providerState.latestOptions!.onEditorsCountChange?.(1);
    });
    await actor.click(screen.getByRole("button", { name: "Normal editor" }));
    await actor.click(await screen.findByRole("menuitem", { name: "Markdown source" }));
    act(() => {
      providerState.latestOptions!.onEditorsCountChange?.(2);
    });
    expect(screen.getByTestId("collab-rich-editor")).toBeInTheDocument();

    // 4. Remote published & remote reset events keep editor open smoothly
    act(() => {
      providerState.latestOptions!.onPublished?.({
        actor_id: "u-bob",
        actor_name: "Bob",
        version: 4,
        updated_at: "2026-06-02T00:00:00Z",
        title: "[Remote] Collaborative Title",
      });
    });
    expect(toastInfo).toHaveBeenCalledWith("Bob published version 4.");

    toastInfo.mockClear();
    act(() => {
      providerState.latestOptions!.onReset?.({ reason: "restored", actor_name: "Bob" });
      providerState.latestOptions!.onReset?.({ reason: "updated_externally", actor_name: "Bob" });
      providerState.latestOptions!.onReset?.({ reason: "discarded", actor_name: "Bob" });
      // Self-initiated reset must not trigger a duplicate toast
      providerState.latestOptions!.onReset?.({
        reason: "discarded",
        actor_id: "u-ann",
        actor_name: "Ann Lee",
      });
    });
    expect(toastInfo).toHaveBeenCalledTimes(3);

    // Peer discarding their local edits informs collaborators; self event is ignored
    act(() => {
      providerState.latestOptions!.onPeerDiscarded?.({
        actor_id: "u-bob",
        actor_name: "Bob Editor",
      });
      providerState.latestOptions!.onPeerDiscarded?.({
        actor_id: "u-ann",
        actor_name: "Ann Lee",
      });
    });
    expect(toastInfo).toHaveBeenCalledTimes(4);
    expect(toastInfo).toHaveBeenCalledWith("Bob Editor discarded their unpublished edits.");

    // Seed the fresh post-reset Y.Doc so local title edits undo cleanly back to seed
    act(() => {
      providerState.latestOptions!.onSeedRequest?.({
        initial_title: "[Remote] Collaborative Title",
        initial_content: "<p>Seeded after reset</p>",
        content_format: "html",
      });
    });
    await actor.click(screen.getByRole("button", { name: "Complete seed" }));

    // Co-editing per-user discard flow (reverts local body + local title edits)
    await actor.type(titleInput, " Temp");
    await actor.click(screen.getByRole("button", { name: "Mark local edits" }));
    act(() => {
      providerState.latestOptions!.onStatusChange?.("synced");
      providerState.latestOptions!.onUnpublishedChange?.(true);
      providerState.latestOptions!.onEditorsCountChange?.(2);
    });
    await actor.click(screen.getByRole("button", { name: "Discard my edits" }));
    expect(
      screen.getByRole("heading", { name: "Discard your collaborative edits?" }),
    ).toBeInTheDocument();
    const discardMineConfirm = screen
      .getAllByRole("button", { name: "Discard my edits" })
      .pop()!;
    await actor.click(discardMineConfirm);
    expect(editorCallbacks.discardLocalEditsFn).toHaveBeenCalledTimes(1);
    expect(providerState.notifyLocalEditsDiscarded).toHaveBeenCalledTimes(1);
    expect(titleInput).toHaveValue("[Remote] Collaborative Title");
    expect(toastSuccess).toHaveBeenCalledWith(
      "Your edits in this session were discarded.",
    );
    await actor.click(screen.getByRole("button", { name: "Clear local edits" }));
    act(() => {
      providerState.latestOptions!.onEditorsCountChange?.(1);
    });

    // 5. Reconnecting offline close warning dialog path -> requestCancelEditing prompts
    act(() => {
      providerState.latestOptions!.onUnpublishedChange?.(true);
      providerState.latestOptions!.onStatusChange?.("reconnecting");
    });
    await actor.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByText("Save changes before cancelling?")).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Stay" }));

    // 6. Publish when back online -> sends from_collab: true
    act(() => {
      providerState.latestOptions!.onStatusChange?.("synced");
    });
    mockedApi.patch.mockResolvedValueOnce({ ...PAGE, title: "Published!" });
    await actor.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => {
      expect(mockedApi.patch).toHaveBeenCalledWith(
        "/api/v1/spaces/ENG/pages/runbook",
        expect.objectContaining({ from_collab: true }),
      );
    });

    // 7. Re-open, trigger discard shared draft, and test revocation to read-only
    const editBtn = screen
      .getAllByRole("button", { name: /^Edit/ })
      .find((b) => b.getAttribute("aria-haspopup") === "menu")!;
    await actor.click(editBtn);
    await actor.click(await screen.findByRole("menuitem", { name: "Normal editor" }));
    act(() => {
      providerState.latestOptions!.onStatusChange?.("synced");
      providerState.latestOptions!.onUnpublishedChange?.(true);
    });

    mockedApi.post.mockResolvedValueOnce({ reset: true, active_editors_notified: 1 });
    await actor.click(screen.getByRole("button", { name: "Discard draft" }));
    const confirmBtn = screen.getAllByRole("button", { name: "Discard draft" }).pop()!;
    await actor.click(confirmBtn);
    await waitFor(() => {
      expect(mockedApi.post).toHaveBeenCalledWith("/api/v1/spaces/ENG/pages/runbook/collab/discard");
    });

    act(() => {
      providerState.latestOptions!.onRevoked?.("permission_revoked");
      providerState.latestOptions!.onRevoked?.("session_expired");
      providerState.latestOptions!.onRevoked?.("impersonation_not_allowed");
      providerState.latestOptions!.onRevoked?.("collab_disabled");
    });
    expect(screen.getByText("Read-only")).toBeInTheDocument();
    expect(screen.getByTestId("collab-rich-editor")).toHaveAttribute("data-editable", "false");
  });

  it("shows single-editor notice during admin impersonation", async () => {
    const { actor } = renderWorkspace({ isImpersonating: true });
    const editBtn = screen
      .getAllByRole("button", { name: /^Edit/ })
      .find((b) => b.getAttribute("aria-haspopup") === "menu")!;
    await actor.click(editBtn);
    await actor.click(await screen.findByRole("menuitem", { name: "Normal editor" }));
    expect(
      screen.getByText(
        "You are editing as another user — live collaborative sync is disabled for this session.",
      ),
    ).toBeInTheDocument();
  });

  it("handles reader discard failure, getCollabStatus error fallback, offline Ctrl+S, and disabled collab meta", async () => {
    mockedApi.post.mockRejectedValueOnce(new Error("discard boom"));
    const { actor, unmount } = renderWorkspace();
    expect(await screen.findByText("Unpublished collaborative draft")).toBeInTheDocument();

    await actor.click(screen.getByRole("button", { name: "Discard draft" }));
    const confirmBtn = screen.getAllByRole("button", { name: "Discard draft" }).pop()!;
    await actor.click(confirmBtn);
    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("discard boom");
    });

    mockedApi.get.mockImplementation(async (path: string) => {
      if (path.endsWith("/collab/status")) throw new Error("network");
      if (path === "/api/v1/meta") {
        return { trash_retention_days: 30, public_shares_enabled: true, collab_enabled: true };
      }
      if (path.endsWith("/audience")) return { users: 1, groups: 0, everyone: true };
      if (path.endsWith("/like")) return { liked_by_me: false, like_count: 0 };
      if (path.endsWith("/shares")) return { share_count: 0 };
      if (path.endsWith("/related")) return { pages: [] };
      if (path.endsWith("/draft")) return null;
      return [];
    });

    unmount();
    const res2 = renderWorkspace();
    await waitFor(() => {
      expect(mockedApi.get).toHaveBeenCalledWith("/api/v1/spaces/ENG/pages/runbook/collab/status");
    });
    expect(screen.queryByText("Unpublished collaborative draft")).toBeNull();

    // Enter edit mode and dispatch offline Ctrl+S to cover offline publish toast guard
    const editBtn2 = screen
      .getAllByRole("button", { name: /^Edit/ })
      .find((b) => b.getAttribute("aria-haspopup") === "menu")!;
    await res2.actor.click(editBtn2);
    await res2.actor.click(await screen.findByRole("menuitem", { name: "Normal editor" }));
    act(() => {
      providerState.latestOptions!.onUnpublishedChange?.(true);
      providerState.latestOptions!.onStatusChange?.("reconnecting");
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true }));
    });
    expect(toastError).toHaveBeenCalledWith("Wait for reconnection before publishing.");

    // Also test meta collab_enabled: false cleanly disables collab mode
    mockedApi.get.mockImplementation(async (path: string) => {
      if (path === "/api/v1/meta") {
        return { trash_retention_days: 30, public_shares_enabled: true, collab_enabled: false };
      }
      if (path.endsWith("/audience")) return { users: 1, groups: 0, everyone: true };
      if (path.endsWith("/like")) return { liked_by_me: false, like_count: 0 };
      if (path.endsWith("/shares")) return { share_count: 0 };
      if (path.endsWith("/related")) return { pages: [] };
      if (path.endsWith("/draft")) return null;
      return [];
    });
    res2.unmount();
    renderWorkspace();
    await waitFor(() => {
      expect(mockedApi.get).toHaveBeenCalledWith("/api/v1/meta");
    });

    // Cover direct usePageEditor branches: same-mode no-op, locked source switch toast, non-Error discard failure while collabStatus is null
    mockedApi.post
      .mockResolvedValueOnce({ reset: true, active_editors_notified: 0 })
      .mockRejectedValueOnce("fail");
    const hookWrapper = ({ children }: { children: React.ReactNode }) => (
      <LocaleProvider initialLocale="en">{children}</LocaleProvider>
    );
    const { result } = renderHook(
      () =>
        usePageEditor({
          space: SPACE,
          currentPage: PAGE,
          canEdit: true,
          collabEnabled: true,
          isImpersonating: false,
          currentUser: { id: "u-ann", username: "ann", full_name: "Ann", avatar_url: null },
          onShareCurrentPage: async () => {},
          onOpenLabelsDialog: () => {},
        }),
      { wrapper: hookWrapper },
    );
    act(() => {
      result.current.beginEditing("normal");
    });
    act(() => {
      result.current.switchCollabEditMode("normal");
      providerState.latestOptions?.onEditorsCountChange?.(2);
    });
    act(() => {
      result.current.switchCollabEditMode("markdown");
    });
    expect(toastInfo).toHaveBeenCalledWith(
      "Markdown and HTML source modes are temporarily locked while multiple people are editing together.",
    );
    await act(async () => {
      await result.current.discardSharedDraft();
    });
    await act(async () => {
      await result.current.discardSharedDraft();
    });
    expect(toastError).toHaveBeenCalledWith("Could not discard the draft.");
    act(() => {
      providerState.latestOptions?.onStatusChange?.("synced");
    });
    act(() => {
      result.current.requestCancelEditing();
    });
  });

  it("does not start editing where there is no page, as on a space overview", () => {
    const { result } = renderHook(
      () =>
        usePageEditor({
          space: SPACE,
          currentPage: null,
          canEdit: true,
          onShareCurrentPage: async () => {},
          onOpenLabelsDialog: () => {},
        }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <LocaleProvider initialLocale="en">{children}</LocaleProvider>
        ),
      },
    );

    act(() => result.current.beginEditing("markdown"));
    expect(result.current.editing).toBe(false);
    expect(result.current.conversionMode).toBeNull();
    act(() => result.current.openEditor("markdown"));
    expect(result.current.editing).toBe(false);
    expect(result.current.editMode).toBe("normal");
  });

  it("opens the shared rich editor from the edit shortcut, even for an HTML page", async () => {
    renderWorkspace();
    await screen.findByText("Unpublished collaborative draft");

    fireEvent.keyDown(window, { key: "e", code: "KeyE", ctrlKey: true, altKey: true });

    expect(await screen.findByTestId("collab-rich-editor")).toHaveAttribute(
      "data-collab-ready",
      "true",
    );
    expect(screen.queryByLabelText("html source editor")).toBeNull();
  });
});
