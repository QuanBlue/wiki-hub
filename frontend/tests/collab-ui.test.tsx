import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as awarenessProtocol from "y-protocols/awareness";
import * as Y from "yjs";

import { SiteSettingsForm } from "@/components/admin/site-settings-form";
import {
  renderCollabCaretElement,
  renderCollabSelectionAttrs,
} from "@/components/pages/editor/extensions";
import { PageHistoryModal } from "@/components/pages/page-history-modal";
import { PagePresence } from "@/components/pages/page-presence";
import {
  RichTextEditor,
  type RichTextCollabSession,
} from "@/components/pages/rich-text-editor";
import { PageEditorPane } from "@/components/pages/workspace/page-editor-pane";
import { WorkspaceDialogs } from "@/components/pages/workspace/workspace-dialogs";
import { PageReaderPane } from "@/components/pages/workspace/page-reader-pane";
import { api } from "@/lib/api-client";
import { WikiHubCollabProvider } from "@/lib/collab/provider";
import { LocaleProvider } from "@/lib/i18n/context";
import type { PageRevisionItem, PresenceUser, SiteSettings, Space, WikiPage } from "@/types/api";

const { toastSuccess, toastError, routerRefresh } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  routerRefresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: routerRefresh }),
}));
vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError, info: vi.fn() },
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/components/theme-color-provider", () => ({
  useThemeSettings: () => ({
    setSiteName: vi.fn(),
    setThemeColor: vi.fn(),
    setDefaultFont: vi.fn(),
    setLogoIcon: vi.fn(),
    setCustomLogoUrl: vi.fn(),
    setPreviewSeasonalPreset: vi.fn(),
    setSeasonalTheme: vi.fn(),
    seasonalTheme: { preset: "none", source: "auto", mode: "auto" },
  }),
}));

afterEach(() => {
  vi.useRealTimers();
});

describe("collaboration editor extensions & RichTextEditor session", () => {
  it("renders caret DOM with idle fade timer and selection attributes", () => {
    vi.useFakeTimers();
    const el = renderCollabCaretElement({ id: "u-1", name: "Alice", slot: 3 });
    document.body.appendChild(el);
    expect(el.getAttribute("data-collab-slot")).toBe("3");
    expect(el.getAttribute("data-collab-user-id")).toBe("u-1");
    expect(el.textContent).toBe("Alice");
    expect(el.getAttribute("data-collab-idle")).toBeNull();

    vi.advanceTimersByTime(4000);
    expect(el.getAttribute("data-collab-idle")).toBe("true");
    el.remove();

    const fallback = renderCollabCaretElement({});
    expect(fallback.getAttribute("data-collab-slot")).toBe("1");
    expect(fallback.getAttribute("data-collab-user-id")).toBeNull();

    expect(renderCollabSelectionAttrs({ slot: 5 })).toEqual({
      nodeName: "span",
      class: "collaboration-carets__selection",
      "data-collab-slot": "5",
    });
    expect(renderCollabSelectionAttrs({})["data-collab-slot"]).toBe("1");
  });

  it("mounts RichTextEditor in collab mode, seeds fragment, applies HTML, locates cursors, and toggles editable", async () => {
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    const fakeProvider = { awareness } as unknown as WikiHubCollabProvider;
    const onChange = vi.fn();
    const onSeedApplied = vi.fn();
    const onHtmlApplied = vi.fn();
    let registeredJump: ((userId: string) => boolean) | null = null;

    const baseSession: RichTextCollabSession = {
      config: {
        document: doc,
        provider: fakeProvider,
        user: { id: "u-self", name: "Self", slot: 1, color: "#2563eb" },
      },
      pendingSeed: { html: "<p>Seeded body</p>", token: 1 },
      pendingApplyHtml: null,
      onSeedApplied,
      onHtmlApplied,
      editable: true,
      onJumpToUserReady: (fn) => {
        registeredJump = fn;
      },
    };

    const { rerender, container } = render(
      <LocaleProvider initialLocale="en">
        <RichTextEditor
          content="<p>Seeded body</p>"
          onChange={onChange}
          collaboration={baseSession}
        />
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(onSeedApplied).toHaveBeenCalledWith(1);
    });
    expect(registeredJump).not.toBeNull();
    expect(registeredJump!("missing-user")).toBe(false);

    // Put a synthetic peer caret inside ProseMirror DOM and invoke jumpToUser
    const pm = container.querySelector(".ProseMirror")!;
    const caret = document.createElement("span");
    caret.setAttribute("data-collab-user-id", "u-peer");
    pm.appendChild(caret);

    vi.useFakeTimers();
    expect(registeredJump!("u-peer")).toBe(true);
    expect(caret.classList.contains("wh-collab-jump-highlight")).toBe(true);
    act(() => {
      vi.advanceTimersByTime(2200);
    });
    expect(caret.classList.contains("wh-collab-jump-highlight")).toBe(false);
    vi.useRealTimers();

    // Apply HTML from mode switch & disable editing on revocation
    rerender(
      <LocaleProvider initialLocale="en">
        <RichTextEditor
          content="<p>Updated from markdown</p>"
          onChange={onChange}
          collaboration={{
            ...baseSession,
            pendingSeed: { html: "<p>Seeded body</p>", token: 1 },
            pendingApplyHtml: { html: "<p>Updated from markdown</p>", token: 2 },
            editable: false,
          }}
        />
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(onHtmlApplied).toHaveBeenCalledWith(2);
    });
    awareness.destroy();
    doc.destroy();
  });

  it("rebinds when collaboration transitions from null, syncs real-time edits across two editors, keeps blurred peer carets, and omits focus ring", async () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const awarenessA = new awarenessProtocol.Awareness(docA);
    const awarenessB = new awarenessProtocol.Awareness(docB);

    docA.on("update", (update, origin) => {
      if (origin !== "remote") {
        Y.applyUpdate(docB, update, "remote");
      }
    });
    docB.on("update", (update, origin) => {
      if (origin !== "remote") {
        Y.applyUpdate(docA, update, "remote");
      }
    });
    awarenessA.on(
      "update",
      (
        {
          added,
          updated,
          removed,
        }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        if (origin === "remote") return;
        const changed = added.concat(updated).concat(removed);
        if (changed.length === 0) return;
        awarenessProtocol.applyAwarenessUpdate(
          awarenessB,
          awarenessProtocol.encodeAwarenessUpdate(awarenessA, changed),
          "remote",
        );
      },
    );
    awarenessB.on(
      "update",
      (
        {
          added,
          updated,
          removed,
        }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        if (origin === "remote") return;
        const changed = added.concat(updated).concat(removed);
        if (changed.length === 0) return;
        awarenessProtocol.applyAwarenessUpdate(
          awarenessA,
          awarenessProtocol.encodeAwarenessUpdate(awarenessB, changed),
          "remote",
        );
      },
    );

    const providerA = { awareness: awarenessA } as unknown as WikiHubCollabProvider;
    const providerB = { awareness: awarenessB } as unknown as WikiHubCollabProvider;
    const onSeedApplied = vi.fn();

    const makeSessionA = (pendingSeed: { html: string; token: number } | null): RichTextCollabSession => ({
      config: {
        document: docA,
        provider: providerA,
        user: { id: "u-a", name: "Alice", slot: 1, color: "#216fc0" },
      },
      pendingSeed,
      pendingApplyHtml: null,
      onSeedApplied,
      onHtmlApplied: vi.fn(),
      editable: true,
    });

    const sessionB: RichTextCollabSession = {
      config: {
        document: docB,
        provider: providerB,
        user: { id: "u-b", name: "Bob", slot: 2, color: "#c2410c" },
      },
      pendingSeed: null,
      pendingApplyHtml: null,
      onSeedApplied: vi.fn(),
      onHtmlApplied: vi.fn(),
      editable: true,
    };

    // Start Editor A with null (pre-effect frame), then transition to active session
    const viewA = render(
      <LocaleProvider initialLocale="en">
        <RichTextEditor content="" onChange={vi.fn()} collaboration={null} />
      </LocaleProvider>,
    );
    const viewB = render(
      <LocaleProvider initialLocale="en">
        <RichTextEditor content="" onChange={vi.fn()} collaboration={sessionB} />
      </LocaleProvider>,
    );

    const wrapperA = viewA.container.firstElementChild?.querySelector(".ProseMirror")?.parentElement;
    expect(wrapperA?.className).not.toContain("focus-within:ring-ring");
    expect(wrapperA?.className).not.toContain("focus-within:ring-2");

    viewA.rerender(
      <LocaleProvider initialLocale="en">
        <RichTextEditor
          content=""
          onChange={vi.fn()}
          collaboration={makeSessionA({ html: "<p>Hello collab</p>", token: 1 })}
        />
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(onSeedApplied).toHaveBeenCalledWith(1);
      expect(docA.getXmlFragment("prosemirror").length).toBeGreaterThan(0);
    });

    const pmB = viewB.container.querySelector(".ProseMirror") as HTMLElement & {
      editor?: import("@tiptap/core").Editor;
    };
    await waitFor(() => {
      expect(pmB.textContent).toContain("Hello collab");
    });

    // Live edit on Editor A propagates to Editor B in real time
    const pmA = viewA.container.querySelector(".ProseMirror") as HTMLElement & {
      editor?: import("@tiptap/core").Editor;
    };
    act(() => {
      pmA.editor?.commands.setTextSelection(6);
      pmA.editor?.commands.insertContent(" world");
    });
    await waitFor(() => {
      expect(pmB.textContent).toContain("Hello world collab");
    });

    // Publish remote cursor when Alice is focused vs blurred (cursor: null, lastSelection retained)
    const fragA = docA.getXmlFragment("prosemirror");
    const relPos = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(fragA.get(0), 2));
    act(() => {
      awarenessA.setLocalState({
        user: { id: "u-a", name: "Alice", slot: 1, color: "#216fc0" },
        cursor: { anchor: relPos, head: relPos },
        lastSelection: {
          prosemirror: { anchor: relPos, head: relPos, time: Date.now(), focused: true },
        },
      });
    });

    await waitFor(() => {
      const caretEl = pmB.querySelector('[data-collab-user-id="u-a"]');
      expect(caretEl).not.toBeNull();
      expect(caretEl?.textContent).toContain("Alice");
    });

    act(() => {
      awarenessA.setLocalState({
        user: { id: "u-a", name: "Alice", slot: 1, color: "#216fc0" },
        cursor: null,
        lastSelection: {
          prosemirror: { anchor: relPos, head: relPos, time: Date.now(), focused: false },
        },
      });
    });

    await waitFor(() => {
      const idleCaretEl = pmB.querySelector('[data-collab-user-id="u-a"]');
      expect(idleCaretEl).not.toBeNull();
      expect(idleCaretEl?.getAttribute("data-collab-idle")).toBe("true");
    });

    // Remove peer awareness completely -> caret disappears
    act(() => {
      awarenessProtocol.removeAwarenessStates(awarenessA, [docA.clientID], "disconnect");
    });
    await waitFor(() => {
      expect(pmB.querySelector('[data-collab-user-id="u-a"]')).toBeNull();
    });

    viewA.unmount();
    viewB.unmount();
    awarenessA.destroy();
    awarenessB.destroy();
    docA.destroy();
    docB.destroy();
  });
});

describe("PagePresence jump-to-cursor & slots", () => {
  it("supports clicking editing avatars directly and inside Editing overflow popover while separating Viewing", async () => {
    const actor = userEvent.setup();
    const onJump = vi.fn();
    const users: PresenceUser[] = [
      {
        user_id: "u-1",
        username: "bob",
        full_name: "Bob Editor",
        avatar_url: null,
        state: "editing",
        last_seen: new Date().toISOString(),
      },
      {
        user_id: "u-3",
        username: "dan",
        full_name: "Dan Coeditor",
        avatar_url: null,
        state: "editing",
        last_seen: new Date().toISOString(),
      },
      {
        user_id: "u-2",
        username: "carol",
        full_name: "Carol Viewer",
        avatar_url: null,
        state: "viewing",
        last_seen: new Date().toISOString(),
      },
    ];

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <PagePresence
          users={users}
          maxVisible={1}
          onJumpToUser={onJump}
          userSlots={{ "u-1": 2, "u-3": 4 }}
        />
      </LocaleProvider>,
    );

    expect(container.querySelector('[data-presence-group="editing"]')).toHaveTextContent("Editing(2)");
    expect(container.querySelector('[data-presence-group="viewing"]')).toHaveTextContent("Viewing(1)");

    await actor.click(screen.getByRole("button", { name: "Jump to Bob Editor's cursor" }));
    expect(onJump).toHaveBeenCalledWith("u-1", "Bob Editor");

    // Open Editing overflow popover and click the jump icon button for the 2nd editor
    await actor.click(screen.getByRole("button", { name: "Editing (2)" }));
    await actor.click(await screen.findByRole("button", { name: "Jump to Dan Coeditor's cursor" }));
    expect(onJump).toHaveBeenCalledTimes(2);
    expect(onJump).toHaveBeenLastCalledWith("u-3", "Dan Coeditor");
  });
});

describe("PageHistoryModal co-authors badge", () => {
  it("lists single and multiple co-authors in revision history", async () => {
    const actor = userEvent.setup();
    const revs: PageRevisionItem[] = [
      {
        id: "r-2",
        page_id: "p-1",
        version: 2,
        title: "Doc",
        content: "<p>v2</p>",
        content_format: "html",
        created_at: "2026-06-01T12:00:00Z",
        change_summary: "Collab publish",
        created_by_username: "alice",
        created_by_full_name: "Alice",
        co_authors: [
          { user_id: "u-2", username: "bob", full_name: "Bob" },
          { user_id: null, username: null, full_name: "Guest Editor" },
        ],
      },
      {
        id: "r-1",
        page_id: "p-1",
        version: 1,
        title: "Doc",
        content: "<p>v1</p>",
        content_format: "html",
        created_at: "2026-06-01T10:00:00Z",
        change_summary: null,
        created_by_username: "alice",
        created_by_full_name: "Alice",
        co_authors: [{ user_id: "u-2", username: "bob", full_name: "Bob" }],
      },
    ];

    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.endsWith("/revisions")) return revs;
      if (url.includes("/diff")) {
        return {
          from_version: 1,
          to_version: 2,
          title_changed: false,
          from_title: "Doc",
          to_title: "Doc",
          chunks: [],
          added_count: 1,
          deleted_count: 0,
          lines: [],
        };
      }
      if (url.endsWith("/ai/status")) return { enabled: false, can_configure: false };
      return null;
    });

    render(
      <LocaleProvider initialLocale="en">
        <PageHistoryModal
          spaceKey="ENG"
          slug="doc"
          pageTitle="Doc"
          open
          onOpenChange={() => {}}
          onRestored={() => {}}
        />
      </LocaleProvider>,
    );

    const manyBadge = await screen.findByRole("button", { name: "+2 co-authors" });
    expect(screen.getByRole("button", { name: "+1 co-author" })).toBeInTheDocument();

    await actor.click(manyBadge);
    expect(await screen.findByText("Co-authors")).toBeInTheDocument();
    expect(screen.getByText("Guest Editor")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Co-authors"));
  });
});

describe("SiteSettingsForm collaborative editing toggle", () => {
  it("toggles collab_enabled and sends it in PATCH payload", async () => {
    const actor = userEvent.setup();
    const settings: SiteSettings = {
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
        session_ttl_hours: null,
        trash_retention_days: null,
        collab_enabled: null,
      },
      effective: {
        site_name: "WikiHub",
        theme_color: "blue",
        default_font: "inter",
        logo_icon: "default",
        custom_logo_url: null,
        max_upload_size_mb: 50,
        max_upload_size_bytes: 50 * 1024 * 1024,
        max_backup_import_size_mb: 1024,
        max_backup_import_size_bytes: 1024 * 1024 * 1024,
        allowed_attachment_types: [],
        sidebar_permissions: {
          home: ["admin", "member"],
          spaces: ["admin", "member"],
          favorites: ["admin", "member"],
          pinned: ["admin", "member"],
          settings: ["admin"],
          backups: ["admin"],
        },
        session_ttl_hours: 12,
        trash_retention_days: 30,
        collab_enabled: true,
        seasonal_theme: {
          mode: "auto",
          manual_preset: "none",
          reminder_enabled: true,
          reminder_days_before: 7,
          reminder_send_email: true,
          events: [],
          notified_occurrences: {},
        },
      },
      updated_at: null,
      updated_by_username: null,
    };

    vi.mocked(api.patch).mockResolvedValueOnce({
      ...settings,
      overrides: { ...settings.overrides, collab_enabled: false },
      effective: { ...settings.effective, collab_enabled: false },
    });

    render(
      <LocaleProvider initialLocale="en">
        <SiteSettingsForm settings={settings} />
      </LocaleProvider>,
    );

    const toggle = screen.getByRole("switch", { name: "Enable real-time collaborative editing" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await actor.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");

    const saveBtn = screen.getByRole("button", { name: /Save General/ });
    await actor.click(saveBtn);
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({ collab_enabled: false }),
      );
    });
  });
});

describe("WorkspaceDialogs shared draft discard modal", () => {
  const space: Space = {
    id: "sp-1",
    key: "ENG",
    name: "Engineering",
    description: "",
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
  const page: WikiPage = {
    id: "pg-1",
    space_id: "sp-1",
    parent_id: null,
    title: "Home",
    slug: "home",
    content: "<p>Hi</p>",
    content_format: "html",
    is_restricted: false,
    own_restricted: false,
    inherit_restrictions: true,
    created_by_username: "ann",
    updated_by_username: "ann",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };

  it("warns about active editors when other editors are present and closes on dismiss", async () => {
    const actor = userEvent.setup();
    const setOpen = vi.fn();
    const onDiscard = vi.fn(async () => {});

    render(
      <LocaleProvider initialLocale="en">
        <WorkspaceDialogs
          space={space}
          pages={[page]}
          members={[]}
          groups={[]}
          currentPage={page}
          canAdmin
          canManageRestrictions
          related={null}
          leaveHref={null}
          reloadPending={false}
          cancelEditPending={false}
          pageEditDirty={false}
          savePending={false}
          draftNowPending={false}
          onDismissLeaveDialog={() => {}}
          onLeaveWithoutSaving={() => {}}
          onSaveDraftAndCancel={async () => {}}
          onSaveBeforeLeave={async () => {}}
          conversionMode={null}
          onDismissConversion={() => {}}
          onConfirmConversion={() => {}}
          discardDraftOpen={false}
          setDiscardDraftOpen={() => {}}
          discardDraftPending={false}
          onDiscardRecoveryDraft={async () => {}}
          overwriteConfirmOpen={false}
          setOverwriteConfirmOpen={() => {}}
          onConfirmOverwrite={() => {}}
          movePageOpen={false}
          setMovePageOpen={() => {}}
          pageAccessOpen={false}
          setPageAccessOpen={() => {}}
          presentOpen={false}
          setPresentOpen={() => {}}
          pageLabels={[]}
          summaryOpen={false}
          setSummaryOpen={() => {}}
          shareDialogOpen={false}
          setShareDialogOpen={() => {}}
          onCopyLink={async () => {}}
          onShared={() => {}}
          publicShareDialogOpen={false}
          setPublicShareDialogOpen={() => {}}
          historyModalOpen={false}
          setHistoryModalOpen={() => {}}
          onRefresh={() => {}}
          editSpaceModalOpen={false}
          setEditSpaceModalOpen={() => {}}
          trashOpen={false}
          setTrashOpen={() => {}}
          mapOpen={false}
          setMapOpen={() => {}}
          healthOpen={false}
          setHealthOpen={() => {}}
          relatedOpen={false}
          setRelatedOpen={() => {}}
          importDialogOpen={false}
          setImportDialogOpen={() => {}}
          attachmentsDialogOpen={false}
          setAttachmentsDialogOpen={() => {}}
          labelsDialogOpen={false}
          setLabelsDialogOpen={() => {}}
          onPageLabelsChange={() => {}}
          deletePageOpen={false}
          setDeletePageOpen={() => {}}
          trashDays={30}
          deletePagePending={false}
          onDeletePage={async () => {}}
          discardCollabOpen
          setDiscardCollabOpen={setOpen}
          discardCollabPending={false}
          collabOtherEditorsCount={2}
          onDiscardCollabDraft={onDiscard}
        />
      </LocaleProvider>,
    );

    expect(
      screen.getByText(/2 other people are currently editing this page/),
    ).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Discard draft" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    await actor.click(screen.getByRole("button", { name: "Cancel" }));
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  it("renders PageReaderPane unpublished collab banner without contributors or action callbacks", () => {
    render(
      <LocaleProvider initialLocale="en">
        <PageReaderPane
          space={space}
          members={[]}
          currentPage={page}
          title={page.title}
          body={page.content}
          author="ann"
          updatedBy="ann"
          updatedAt={page.updated_at}
          canEdit
          activeUsers={[]}
          pageLabels={[]}
          likeStatus={{ liked_by_me: false, like_count: 0 }}
          likePending={false}
          shareCount={0}
          composerSlot={null}
          setComposerSlot={() => {}}
          onToggleLiked={async () => {}}
          onOpenLabelsDialog={() => {}}
          onOpenShareDialog={() => {}}
          collabStatus={{
            enabled: true,
            has_unpublished_changes: true,
            active_editors_count: 1,
            contributors: [],
            updated_at: null,
            base_updated_at: null,
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText("Unpublished collaborative draft")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue editing" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Discard draft" })).toBeNull();
  });

  it("renders polished concurrent-editing banner with avatars and quick-jump action in PageEditorPane", async () => {
    const actor = userEvent.setup();
    const onJump = vi.fn();
    const yDoc = new Y.Doc();
    const provider = {
      awareness: new awarenessProtocol.Awareness(yDoc),
      destroy: vi.fn(),
    } as unknown as WikiHubCollabProvider;
    const otherEditors: PresenceUser[] = [
      {
        user_id: "u-2",
        username: "bob",
        full_name: "Bob Editor",
        avatar_url: null,
        state: "editing",
        last_seen: new Date().toISOString(),
      },
    ];

    render(
      <LocaleProvider initialLocale="en">
        <PageEditorPane
          space={space}
          currentPage={page}
          editMode="normal"
          titleDraft={page.title}
          draftContent={page.content}
          markdownDraft=""
          previewing={false}
          previewSplit={50}
          setPreviewSplit={() => {}}
          previewLayout="split"
          setPreviewLayout={() => {}}
          conflictNotice={null}
          activeUsers={otherEditors}
          otherEditors={otherEditors}
          onSubmit={async () => {}}
          onUpdateTitleDraft={() => {}}
          onUpdateDraftContent={() => {}}
          onUpdateMarkdownDraft={() => {}}
          onUploadFile={async () => ({
            id: "a-1",
            filename: "x.png",
            content_type: "image/png",
            content_url: "/x.png",
          })}
          onSubpageCreated={() => {}}
          onOpenHistoryModal={() => {}}
          onOpenOverwriteConfirm={() => {}}
          collabSession={{
            config: {
              document: yDoc,
              provider,
              user: { id: "u-1", name: "Alice", slot: 1, color: "#216fc0" },
            },
            pendingSeed: null,
            pendingApplyHtml: null,
            onSeedApplied: () => {},
            onHtmlApplied: () => {},
            editable: true,
          }}
          collabUserSlots={{ "u-2": 2 }}
          onJumpToUser={onJump}
        />
      </LocaleProvider>,
    );

    const banner = screen.getByTestId("concurrent-editing-banner");
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent("Bob Editor is also editing this page.");
    expect(banner).toHaveTextContent("BE");

    await actor.click(banner.querySelector('button[aria-label="Jump to cursor"]')!);
    expect(onJump).toHaveBeenCalledWith("u-2", "Bob Editor");

    // Also verify multiple concurrent editors render stacked avatars and named jump buttons
    render(
      <LocaleProvider initialLocale="en">
        <PageEditorPane
          space={space}
          currentPage={page}
          editMode="normal"
          titleDraft={page.title}
          draftContent={page.content}
          markdownDraft=""
          previewing={false}
          previewSplit={50}
          setPreviewSplit={() => {}}
          previewLayout="split"
          setPreviewLayout={() => {}}
          conflictNotice={null}
          activeUsers={otherEditors}
          otherEditors={[
            ...otherEditors,
            {
              user_id: "u-3",
              username: "dan",
              full_name: "",
              avatar_url: null,
              state: "editing",
              last_seen: new Date().toISOString(),
            },
          ]}
          onSubmit={async () => {}}
          onUpdateTitleDraft={() => {}}
          onUpdateDraftContent={() => {}}
          onUpdateMarkdownDraft={() => {}}
          onUploadFile={async () => ({
            id: "a-1",
            filename: "x.png",
            content_type: "image/png",
            content_url: "/x.png",
          })}
          onSubpageCreated={() => {}}
          onOpenHistoryModal={() => {}}
          onOpenOverwriteConfirm={() => {}}
          collabSession={{
            config: {
              document: yDoc,
              provider,
              user: { id: "u-1", name: "Alice", slot: 1, color: "#216fc0" },
            },
            pendingSeed: null,
            pendingApplyHtml: null,
            onSeedApplied: () => {},
            onHtmlApplied: () => {},
            editable: true,
          }}
          collabUserSlots={{ "u-2": 2 }}
          onJumpToUser={onJump}
        />
      </LocaleProvider>,
    );

    const banners = screen.getAllByTestId("concurrent-editing-banner");
    const multiBanner = banners[banners.length - 1]!;
    expect(multiBanner).toHaveTextContent("Bob Editor, dan is also editing this page.");
    await actor.click(multiBanner.querySelector('button[aria-label="dan"]')!);
    expect(onJump).toHaveBeenLastCalledWith("u-3", "dan");

    provider.awareness.destroy();
    yDoc.destroy();
  });
});
