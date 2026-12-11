"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { toast } from "sonner";
import * as Y from "yjs";
import type { CommentsUser } from "@/components/comments/page-comments";
import type { RichTextCollabSession } from "@/components/pages/rich-text-editor";
import { aiStatus } from "@/lib/ai-summary";
import { api } from "@/lib/api-client";
import { discardCollabDraft, getCollabStatus } from "@/lib/collab/api";
import { collabSlotForUser, resolveCollabCaretColor } from "@/lib/collab/colors";
import { WikiHubCollabProvider } from "@/lib/collab/provider";
import { applyTitleToYText } from "@/lib/collab/title-sync";
import {
  clearLocalPageDraft,
  discardPageDraft,
  getLocalPageDraft,
  getPageDraft,
  saveLocalPageDraft,
  savePageDraft,
} from "@/lib/drafts";
import { useTranslation } from "@/lib/i18n/context";
import { matchesShortcut } from "@/lib/keyboard-shortcuts";
import { markdownToHtml } from "@/lib/markdown-html";
import type {
  CollabConnectionStatus,
  CollabRevokedReason,
  CollabStatus,
  PageAttachmentUpload,
  PageDraft,
  PageSavedEvent,
  Space,
  WikiPage,
} from "@/types/api";
import {
  formatForMode,
  htmlToMarkdown,
  navigationTargetOf,
  prettyHtml,
  prettyMarkdownEmbeddedHtml,
} from "./content-transforms";
import type { EditMode } from "./types";

function describeRevokedReason(
  reason: CollabRevokedReason,
  t: (key: string) => string,
): string {
  if (reason === "collab_disabled") {
    return t("workspace.collabRevokedDisabled");
  }
  if (reason === "session_expired" || reason === "invalid_token" || reason === "authentication_required") {
    return t("workspace.collabRevokedSession");
  }
  if (reason === "impersonation_not_allowed") {
    return t("workspace.collabRevokedImpersonation");
  }
  return t("workspace.collabRevokedPermission");
}

export function usePageEditor({
  space,
  currentPage,
  canEdit,
  collabEnabled = true,
  isImpersonating = false,
  currentUser,
  onShareCurrentPage,
  onOpenLabelsDialog,
}: {
  space: Space;
  currentPage?: WikiPage | null;
  canEdit: boolean;
  collabEnabled?: boolean;
  isImpersonating?: boolean;
  currentUser?: CommentsUser;
  onShareCurrentPage: () => Promise<void>;
  onOpenLabelsDialog: () => void;
}) {
  const router = useRouter();
  const { t } = useTranslation();

  const useCollab = Boolean(
    collabEnabled &&
      !isImpersonating &&
      currentPage &&
      canEdit &&
      space.status === "active" &&
      currentUser?.id,
  );

  const [editing, setEditing] = useState(false);
  const [editMode, setEditMode] = useState<EditMode>("normal");
  const [conversionMode, setConversionMode] = useState<EditMode | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewSplit, setPreviewSplit] = useState(50);
  // "split" keeps the editor beside the preview; "full" hands the whole width
  // to the preview so a page can be read the way it will actually look. The
  // editor stays mounted either way - unmounting it would throw away the
  // caret and the undo history every time the layout changed.
  const [previewLayout, setPreviewLayout] = useState<"split" | "full">("split");

  const [draftContent, setDraftContent] = useState("");
  const [markdownDraft, setMarkdownDraft] = useState("");
  const [titleDraft, setTitleDraft] = useState("");
  const [savePending, setSavePending] = useState(false);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [draftNowPending, setDraftNowPending] = useState(false);
  // Content (HTML or Markdown, whichever mode is active) last stored as a
  // draft this session. Drafts hold no title, so only content is compared.
  const [draftSavedContent, setDraftSavedContent] = useState<string | null>(
    null,
  );
  const [autoSaveStatus, setAutoSaveStatus] = useState<
    "idle" | "saving" | "saved"
  >("idle");
  const autoSaveInFlight = useRef(false);
  const autoSaveResetTimer = useRef<number | null>(null);
  const draftSaveTimer = useRef<number | null>(null);
  const draftSaveInFlight = useRef<Promise<boolean> | null>(null);
  const allowUnload = useRef(false);

  const [recoveryDraft, setRecoveryDraft] = useState<PageDraft | null>(null);
  const [discardDraftOpen, setDiscardDraftOpen] = useState(false);
  const [discardDraftPending, setDiscardDraftPending] = useState(false);
  const [conflictNotice, setConflictNotice] = useState<PageSavedEvent | null>(null);
  const [overwriteConfirmOpen, setOverwriteConfirmOpen] = useState(false);

  const [collabStatus, setCollabStatus] = useState<CollabStatus | null>(null);
  const [collabSessionVersion, setCollabSessionVersion] = useState(0);
  const [collabConnectionStatus, setCollabConnectionStatus] =
    useState<CollabConnectionStatus>("connecting");
  const [collabEditorsCount, setCollabEditorsCount] = useState(1);
  const [collabHasUnpublished, setCollabHasUnpublished] = useState(false);
  const [collabRevokedReason, setCollabRevokedReason] =
    useState<CollabRevokedReason | null>(null);
  const [collabUserSlots, setCollabUserSlots] = useState<Record<string, number>>(
    {},
  );
  const [pendingSeed, setPendingSeed] = useState<{
    html: string;
    token: number;
  } | null>(null);
  const [pendingApplyHtml, setPendingApplyHtml] = useState<{
    html: string;
    token: number;
  } | null>(null);
  const [discardCollabOpen, setDiscardCollabOpen] = useState(false);
  const [discardCollabPending, setDiscardCollabPending] = useState(false);
  const [hasLocalBodyEdits, setHasLocalBodyEdits] = useState(false);
  const [hasLocalTitleEdits, setHasLocalTitleEdits] = useState(false);
  const [collabRuntime, setCollabRuntime] = useState<{
    instanceId: number;
    doc: Y.Doc;
    provider: WikiHubCollabProvider;
    user: { id: string; name: string; slot: number; color: string };
  } | null>(null);
  const seedCounterRef = useRef(0);
  const applyCounterRef = useRef(0);
  const collabInstanceCounterRef = useRef(0);
  const jumpToUserFnRef = useRef<((userId: string) => boolean) | null>(null);
  const discardLocalBodyEditsRef = useRef<(() => boolean) | null>(null);
  const titleUndoManagerRef = useRef<Y.UndoManager | null>(null);

  const [leaveHref, setLeaveHref] = useState<string | null>(null);
  const [reloadPending, setReloadPending] = useState(false);
  const [cancelEditPending, setCancelEditPending] = useState(false);
  const [overviewEditing, setOverviewEditing] = useState(false);
  const [overviewDraft, setOverviewDraft] = useState(space.description);
  const [overviewSavePending, setOverviewSavePending] = useState(false);

  const pageEditBaseline = useRef({ html: "", markdown: "", title: "" });
  const pageEditDirtyRef = useRef(false);
  const overviewEditBaseline = useRef(space.description);
  const latestPageDraft = useRef({
    currentPage,
    draftContent,
    markdownDraft,
    titleDraft,
    editMode,
  });
  latestPageDraft.current = {
    currentPage,
    draftContent,
    markdownDraft,
    titleDraft,
    editMode,
  };

  useEffect(() => {
    if (!currentPage || !currentPage.can_edit || useCollab) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear page-scoped recovery state when navigation changes page or collab is active
      setRecoveryDraft(null);
      return;
    }

    let active = true;
    void getPageDraft(space.key, currentPage.slug)
      .then((draft) => {
        if (!active) return;
        const localDraft = getLocalPageDraft(space.key, currentPage.slug);
        if (localDraft && (!draft || localDraft.saved_at > draft.updated_at)) {
          setRecoveryDraft({
            ...localDraft,
            id: `local-${currentPage.id}`,
            page_id: currentPage.id,
            updated_at: localDraft.saved_at,
            is_conflict: localDraft.base_updated_at !== currentPage.updated_at,
          });
          return;
        }
        setRecoveryDraft(draft);
      })
      .catch(() => {
        if (active) setRecoveryDraft(null);
      });

    return () => {
      active = false;
    };
  }, [currentPage?.can_edit, currentPage?.slug, space.key, useCollab]);

  useEffect(() => {
    if (!useCollab || editing || !currentPage) {
      if (!useCollab) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- clear collab status when collaborative editing is inactive
        setCollabStatus(null);
      }
      return;
    }
    let active = true;
    void getCollabStatus(space.key, currentPage.slug)
      .then((status) => {
        if (active) setCollabStatus(status);
      })
      .catch(() => {
        if (active) setCollabStatus(null);
      });
    return () => {
      active = false;
    };
  }, [useCollab, editing, currentPage?.slug, space.key, collabSessionVersion]);

  useEffect(() => {
    if (!useCollab || !editing || !currentPage || !currentUser?.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tear down collab runtime outside edit mode
      setCollabRuntime(null);
      return;
    }

    const doc = new Y.Doc();
    const slot = collabSlotForUser(currentUser.id);
    const color = resolveCollabCaretColor(slot);
    const displayName = (currentUser.full_name || "").trim() || currentUser.username;

    setCollabRevokedReason(null);
    setCollabConnectionStatus("connecting");
    setCollabEditorsCount(1);
    setPendingSeed(null);
    setHasLocalBodyEdits(false);
    setHasLocalTitleEdits(false);

    const yTitle = doc.getText("title");
    const titleUndoManager = new Y.UndoManager(yTitle, {
      trackedOrigins: new Set(["wikihub-local-title"]),
      captureTimeout: 0,
    });
    titleUndoManagerRef.current = titleUndoManager;
    const syncHasLocalTitleEdits = () => {
      setHasLocalTitleEdits(titleUndoManager.undoStack.length > 0);
    };
    titleUndoManager.on("stack-item-added", syncHasLocalTitleEdits);
    titleUndoManager.on("stack-item-popped", syncHasLocalTitleEdits);
    titleUndoManager.on("stack-cleared", syncHasLocalTitleEdits);

    const provider = new WikiHubCollabProvider({
      spaceKey: space.key,
      pageSlug: currentPage.slug,
      doc,
      user: {
        id: currentUser.id,
        username: currentUser.username,
        name: displayName,
        slot,
        color,
        avatarUrl: currentUser.avatar_url,
      },
      onStatusChange: setCollabConnectionStatus,
      onUnpublishedChange: setCollabHasUnpublished,
      onEditorsCountChange: (count) => {
        setCollabEditorsCount(count);
        if (count >= 2 && latestPageDraft.current.editMode !== "normal") {
          const nextHtml =
            latestPageDraft.current.editMode === "markdown"
              ? markdownToHtml(latestPageDraft.current.markdownDraft)
              : latestPageDraft.current.draftContent;
          latestPageDraft.current.draftContent = nextHtml;
          latestPageDraft.current.editMode = "normal";
          setDraftContent(nextHtml);
          setEditMode("normal");
          setPendingApplyHtml({
            html: nextHtml,
            token: ++applyCounterRef.current,
          });
          toast.info(t("workspace.collabSourceModeLocked"));
        }
      },
      onSeedRequest: (seed) => {
        applyTitleToYText(yTitle, seed.initial_title, "wikihub-seed");
        titleUndoManager.clear();
        const html =
          seed.content_format === "markdown"
            ? markdownToHtml(seed.initial_content)
            : seed.initial_content;
        setPendingSeed({ html, token: ++seedCounterRef.current });
      },
      onPublished: (event) => {
        if (event.actor_id !== currentUser.id) {
          toast.info(
            t("workspace.collabPublishedByPeer", {
              name: event.actor_name,
              version: event.version,
            }),
          );
        }
        pageEditBaseline.current = {
          html: latestPageDraft.current.draftContent,
          markdown: latestPageDraft.current.markdownDraft,
          title: latestPageDraft.current.titleDraft,
        };
        titleUndoManager.clear();
        setCollabHasUnpublished(false);
        router.refresh();
      },
      onPeerDiscarded: (event) => {
        if (event.actor_id !== currentUser.id) {
          toast.info(
            t("workspace.collabPeerDiscardedOwnEdits", {
              name: event.actor_name,
            }),
          );
        }
      },
      onReset: (event) => {
        if (event.reason === "discarded" && event.actor_id === currentUser.id) {
          return;
        }
        const msgKey =
          event.reason === "restored"
            ? "workspace.collabRestoredReset"
            : event.reason === "updated_externally"
              ? "workspace.collabUpdatedExternally"
              : "workspace.collabDiscardedByPeer";
        toast.info(t(msgKey, { name: event.actor_name || "" }));
        setCollabHasUnpublished(false);
        setCollabSessionVersion((prev) => prev + 1);
        router.refresh();
      },
      onRevoked: (reason) => {
        setCollabRevokedReason(reason);
        toast.error(
          t("workspace.collabRevokedNotice", {
            reason: describeRevokedReason(reason, t),
          }),
        );
      },
    });

    const handleRemoteTitle = (
      _event: Y.YTextEvent,
      transaction: Y.Transaction,
    ) => {
      if (transaction.origin === "wikihub-local-title") return;
      const nextTitle = yTitle.toString();
      latestPageDraft.current.titleDraft = nextTitle;
      setTitleDraft(nextTitle);
    };
    yTitle.observe(handleRemoteTitle);

    const handleAwareness = () => {
      const slots: Record<string, number> = {};
      provider.awareness.getStates().forEach((state) => {
        const u = state?.user as { id?: unknown; slot?: unknown } | undefined;
        if (typeof u?.id === "string" && typeof u?.slot === "number") {
          slots[u.id] = u.slot;
        }
      });
      setCollabUserSlots(slots);
    };
    provider.awareness.on("change", handleAwareness);
    handleAwareness();

    const instanceId = ++collabInstanceCounterRef.current;
    setCollabRuntime({
      instanceId,
      doc,
      provider,
      user: { id: currentUser.id, name: displayName, slot, color },
    });

    return () => {
      titleUndoManager.off("stack-item-added", syncHasLocalTitleEdits);
      titleUndoManager.off("stack-item-popped", syncHasLocalTitleEdits);
      titleUndoManager.off("stack-cleared", syncHasLocalTitleEdits);
      titleUndoManager.destroy();
      if (titleUndoManagerRef.current === titleUndoManager) {
        titleUndoManagerRef.current = null;
      }
      yTitle.unobserve(handleRemoteTitle);
      provider.awareness.off("change", handleAwareness);
      provider.destroy();
      doc.destroy();
      setCollabRuntime(null);
    };
  }, [
    useCollab,
    editing,
    currentPage?.slug,
    space.key,
    currentUser?.id,
    collabSessionVersion,
  ]);

  const pageEditDirty =
    editing &&
    Boolean(currentPage) &&
    (titleDraft !== pageEditBaseline.current.title ||
      (editMode === "markdown"
        ? markdownDraft !== pageEditBaseline.current.markdown
        : draftContent !== pageEditBaseline.current.html));
  pageEditDirtyRef.current = pageEditDirty;

  const currentEditContent = editMode === "markdown" ? markdownDraft : draftContent;
  // Enabled only while there is content the stored draft does not already have.
  const draftDirty =
    !useCollab &&
    pageEditDirty &&
    (editMode === "markdown"
      ? markdownDraft !== pageEditBaseline.current.markdown
      : draftContent !== pageEditBaseline.current.html) &&
    currentEditContent !== draftSavedContent;

  const overviewEditDirty =
    overviewEditing && overviewDraft !== overviewEditBaseline.current;
  const hasUnsavedChanges = useCollab
    ? overviewEditDirty ||
      (editing && collabConnectionStatus === "reconnecting" && collabHasUnpublished)
    : pageEditDirty || overviewEditDirty;
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const message = t("workspace.leaveWithoutSavingMessage");
    const confirmUnload = (event: BeforeUnloadEvent) => {
      if (allowUnload.current) return;
      // The debounce timer may not have fired before a refresh or tab close.
      // Keep the newest editor state in flight while the document unloads.
      void persistDraft({ keepalive: true });
      event.preventDefault();
      event.returnValue = message;
    };
    const confirmInternalNavigation = (event: MouseEvent) => {
      const destination = navigationTargetOf(event);
      if (!destination) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveHref(destination.href);
    };

    window.addEventListener("beforeunload", confirmUnload);
    document.addEventListener("click", confirmInternalNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", confirmUnload);
      document.removeEventListener("click", confirmInternalNavigation, true);
    };
  }, [hasUnsavedChanges, t]);

  function navigateTo(destination: URL) {
    if (destination.origin === window.location.origin) {
      router.push(
        `${destination.pathname}${destination.search}${destination.hash}`,
      );
    } else {
      window.location.assign(destination.href);
    }
  }

  function leaveWithoutSaving() {
    if (cancelEditPending) {
      setCancelEditPending(false);
      if (draftSaveTimer.current !== null) {
        window.clearTimeout(draftSaveTimer.current);
        draftSaveTimer.current = null;
      }
      void discardCurrentDraft().finally(() => cancelEditing());
      return;
    }
    if (reloadPending) {
      setReloadPending(false);
      void persistDraft().finally(() => {
        allowUnload.current = true;
        window.location.reload();
      });
      return;
    }
    if (!leaveHref) return;
    const destination = new URL(leaveHref, window.location.href);
    setLeaveHref(null);
    void persistDraft().finally(() => navigateTo(destination));
  }

  async function saveBeforeLeave() {
    const saved = await persistPage();
    if (!saved) return;

    const destinationHref = leaveHref;
    const shouldReload = reloadPending;
    const shouldCancel = cancelEditPending;
    setLeaveHref(null);
    setReloadPending(false);
    setCancelEditPending(false);

    if (shouldCancel) {
      cancelEditing();
      router.refresh();
      return;
    }
    if (shouldReload) {
      allowUnload.current = true;
      window.location.reload();
      return;
    }
    if (!destinationHref) return;
    const destination = new URL(destinationHref, window.location.href);
    if (destination.origin === window.location.origin) {
      router.push(
        `${destination.pathname}${destination.search}${destination.hash}`,
      );
    } else {
      window.location.assign(destination.href);
    }
  }

  function requestCancelEditing() {
    if (useCollab) {
      if (collabConnectionStatus === "reconnecting" && collabHasUnpublished) {
        setCancelEditPending(true);
        return;
      }
      cancelEditing();
      return;
    }
    if (!hasUnsavedChanges) {
      cancelEditing();
      return;
    }
    setCancelEditPending(true);
  }

  async function persistDraft({
    keepalive = false,
  }: { keepalive?: boolean } = {}): Promise<boolean> {
    // A loop, not a single await: two callers waiting on the same request
    // would otherwise both wake and send in parallel (the debounce timer and
    // the Save draft button, say).
    while (draftSaveInFlight.current) {
      await draftSaveInFlight.current;
    }

    const {
      currentPage: page,
      draftContent: htmlDraft,
      markdownDraft: markdownSource,
      editMode: mode,
    } = latestPageDraft.current;
    if (!page || !pageEditDirtyRef.current) return true;

    const savedContent = mode === "markdown" ? markdownSource : htmlDraft;
    const contentFormat = formatForMode(mode);
    const request = savePageDraft(
      space.key,
      page.slug,
      {
        content: savedContent,
        content_format: contentFormat,
        edit_mode: mode,
        base_updated_at: page.updated_at,
      },
      { keepalive },
    )
      .then((savedDraft) => {
        setDraftSavedContent(savedContent);
        setRecoveryDraft(
          savedDraft ?? {
            id: `local-${page.id}`,
            page_id: page.id,
            content: savedContent,
            content_format: contentFormat,
            edit_mode: mode,
            base_updated_at: page.updated_at,
            updated_at: new Date().toISOString(),
            is_conflict: false,
          },
        );
        return true;
      })
      .catch(() => false);
    draftSaveInFlight.current = request;
    try {
      return await request;
    } finally {
      if (draftSaveInFlight.current === request) {
        draftSaveInFlight.current = null;
      }
    }
  }

  async function discardCurrentDraft(): Promise<void> {
    const page = latestPageDraft.current.currentPage;
    if (!page) return;
    if (draftSaveInFlight.current) {
      await draftSaveInFlight.current;
    }
    try {
      await discardPageDraft(space.key, page.slug);
      clearLocalPageDraft(space.key, page.slug);
      setRecoveryDraft(null);
    } catch {
      toast.error(t("workspace.discardDraftError"));
    }
  }

  function openRecoveryDraft() {
    if (!currentPage || !recoveryDraft) return;
    // Recovered drafts always reopen in the rich-text editor. The source
    // editor remains an explicit user choice for a fresh edit session.
    const mode = "normal" as const;
    const markdown =
      recoveryDraft.content_format === "markdown"
        ? recoveryDraft.content
        : htmlToMarkdown(recoveryDraft.content);
    const html =
      recoveryDraft.content_format === "markdown"
        ? markdownToHtml(recoveryDraft.content)
        : recoveryDraft.content;
    const serverMarkdown =
      currentPage.content_format === "markdown"
        ? prettyMarkdownEmbeddedHtml(currentPage.content)
        : htmlToMarkdown(currentPage.content);
    const serverHtml =
      currentPage.content_format === "markdown"
        ? markdownToHtml(currentPage.content)
        : currentPage.content;

    setDraftContent(html);
    setMarkdownDraft(markdown);
    setTitleDraft(currentPage.title);
    latestPageDraft.current.draftContent = html;
    latestPageDraft.current.markdownDraft = markdown;
    latestPageDraft.current.titleDraft = currentPage.title;
    latestPageDraft.current.editMode = mode;
    pageEditBaseline.current = {
      html: serverHtml,
      markdown: serverMarkdown,
      title: currentPage.title,
    };
    pageEditDirtyRef.current =
      html !== serverHtml || markdown !== serverMarkdown;
    setEditMode(mode);
    setPreviewing(false);
    setEditing(true);
  }

  function updateTitleDraft(nextTitle: string) {
    latestPageDraft.current.titleDraft = nextTitle;
    if (useCollab && collabRuntime) {
      applyTitleToYText(
        collabRuntime.doc.getText("title"),
        nextTitle,
        "wikihub-local-title",
      );
    } else {
      pageEditDirtyRef.current = nextTitle !== pageEditBaseline.current.title;
    }
    setTitleDraft(nextTitle);
  }

  function updateDraftContent(nextContent: string) {
    latestPageDraft.current.draftContent = nextContent;
    if (!useCollab) {
      pageEditDirtyRef.current = nextContent !== pageEditBaseline.current.html;
      if (currentPage) {
        saveLocalPageDraft(space.key, currentPage.slug, {
          content: nextContent,
          content_format: formatForMode(editMode),
          edit_mode: editMode,
          base_updated_at: currentPage.updated_at,
        });
      }
    }
    setDraftContent(nextContent);
  }

  async function uploadPageAttachment(
    file: File,
  ): Promise<PageAttachmentUpload> {
    if (!currentPage)
      throw new Error(t("workspace.uploadNeedsPage"));
    const form = new FormData();
    form.append("file", file);
    return api.post<PageAttachmentUpload>(
      `/api/v1/spaces/${encodeURIComponent(space.key)}/pages/${encodeURIComponent(currentPage.slug)}/attachments`,
      undefined,
      { rawBody: form },
    );
  }

  function updateMarkdownDraft(nextContent: string) {
    latestPageDraft.current.markdownDraft = nextContent;
    if (!useCollab) {
      pageEditDirtyRef.current =
        nextContent !== pageEditBaseline.current.markdown;
      if (currentPage) {
        saveLocalPageDraft(space.key, currentPage.slug, {
          content: nextContent,
          content_format: formatForMode(editMode),
          edit_mode: editMode,
          base_updated_at: currentPage.updated_at,
        });
      }
    }
    setMarkdownDraft(nextContent);
  }

  async function discardRecoveryDraft() {
    if (!currentPage) return;
    setDiscardDraftPending(true);
    try {
      await discardPageDraft(space.key, currentPage.slug);
      clearLocalPageDraft(space.key, currentPage.slug);
      setRecoveryDraft(null);
      setDiscardDraftOpen(false);
      toast.success(t("workspace.draftDiscarded"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("workspace.discardDraftError"),
      );
    } finally {
      setDiscardDraftPending(false);
    }
  }

  async function saveDraftNow(): Promise<boolean> {
    if (draftNowPending) return false;
    setDraftNowPending(true);
    try {
      const saved = await persistDraft();
      if (saved) toast.success(t("workspace.draftSaved"));
      else toast.error(t("workspace.draftSaveError"));
      return saved;
    } finally {
      setDraftNowPending(false);
    }
  }

  // Cancel dialog: keep the edits as a draft, then close the editor. A failed
  // save keeps the dialog open so nothing is lost.
  async function saveDraftAndCancel() {
    if (draftSaveTimer.current !== null) {
      window.clearTimeout(draftSaveTimer.current);
      draftSaveTimer.current = null;
    }
    if (draftDirty && !(await saveDraftNow())) return;
    setCancelEditPending(false);
    cancelEditing();
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset stored-draft tracking when editor mode or page changes
    setDraftSavedContent(null);
  }, [editing, currentPage?.slug]);

  function markAutoSaveStatus(status: "idle" | "saving" | "saved") {
    if (autoSaveResetTimer.current !== null) {
      window.clearTimeout(autoSaveResetTimer.current);
      autoSaveResetTimer.current = null;
    }
    setAutoSaveStatus(status);
    if (status === "saved") {
      autoSaveResetTimer.current = window.setTimeout(() => {
        setAutoSaveStatus("idle");
        autoSaveResetTimer.current = null;
      }, 1000);
    }
  }

  useEffect(() => {
    if (!editing || !autoSaveEnabled || useCollab) return;

    const interval = window.setInterval(() => {
      if (!hasUnsavedChangesRef.current || autoSaveInFlight.current) return;
      markAutoSaveStatus("saving");
      void persistDraft().then((saved) => {
        markAutoSaveStatus(saved ? "saved" : "idle");
      });
    }, 30_000);

    return () => window.clearInterval(interval);
  }, [autoSaveEnabled, editing, useCollab]);

  useEffect(() => {
    if (!editing) return;

    const saveWithShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (matchesShortcut("page.reload", event)) {
        event.preventDefault();
        setReloadPending(true);
        return;
      }
      if (!matchesShortcut("page.save", event)) return;
      event.preventDefault();
      if (!hasUnsavedChanges || savePending || autoSaveInFlight.current) return;

      void persistPage();
    };

    window.addEventListener("keydown", saveWithShortcut);
    return () => window.removeEventListener("keydown", saveWithShortcut);
  }, [
    currentPage,
    draftContent,
    editMode,
    editing,
    hasUnsavedChanges,
    markdownDraft,
    savePending,
  ]);

  useEffect(() => {
    const handleWorkspaceShortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (!inInput && matchesShortcut("page.copyLink", event)) {
        if (currentPage) {
          event.preventDefault();
          void onShareCurrentPage();
        }
        return;
      }

      if (!inInput && !editing && matchesShortcut("page.edit", event)) {
        if (currentPage && canEdit && space.status === "active") {
          event.preventDefault();
          beginEditing(
            useCollab
              ? "normal"
              : currentPage.content_format === "markdown"
                ? "markdown"
                : currentPage.content_format === "html"
                  ? "html"
                  : "normal",
          );
        }
        return;
      }
    };

    window.addEventListener("keydown", handleWorkspaceShortcuts);
    return () => window.removeEventListener("keydown", handleWorkspaceShortcuts);
  }, [canEdit, currentPage, editing, space.status, useCollab]);

  useEffect(
    () => () => {
      if (autoSaveResetTimer.current !== null) {
        window.clearTimeout(autoSaveResetTimer.current);
      }
      if (draftSaveTimer.current !== null) {
        window.clearTimeout(draftSaveTimer.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!editing || !pageEditDirty || !currentPage || useCollab) return;
    // Any earlier timer was already cleared by this effect's cleanup below.
    draftSaveTimer.current = window.setTimeout(() => {
      void persistDraft();
      draftSaveTimer.current = null;
    }, 700);
    return () => {
      if (draftSaveTimer.current !== null) {
        window.clearTimeout(draftSaveTimer.current);
        draftSaveTimer.current = null;
      }
    };
  }, [
    currentPage,
    draftContent,
    editMode,
    editing,
    markdownDraft,
    pageEditDirty,
    useCollab,
  ]);

  function openEditor(mode: EditMode) {
    if (!currentPage) return;
    const sourceFormat = currentPage.content_format;
    const markdown =
      sourceFormat === "markdown"
        ? prettyMarkdownEmbeddedHtml(currentPage.content)
        : htmlToMarkdown(currentPage.content);
    const html =
      sourceFormat === "markdown"
        ? markdownToHtml(currentPage.content)
        : currentPage.content;
    const nextHtml = mode === "html" ? prettyHtml(html) : html;
    setDraftContent(nextHtml);
    setMarkdownDraft(markdown);
    setTitleDraft(currentPage.title);
    latestPageDraft.current.draftContent = nextHtml;
    latestPageDraft.current.markdownDraft = markdown;
    latestPageDraft.current.titleDraft = currentPage.title;
    latestPageDraft.current.editMode = mode;
    pageEditDirtyRef.current = false;
    pageEditBaseline.current = {
      html: mode === "html" ? prettyHtml(html) : html,
      markdown,
      title: currentPage.title,
    };
    setAutoSaveEnabled(true);
    markAutoSaveStatus("idle");
    setEditMode(mode);
    setPreviewing(false);
    setEditing(true);
  }

  function beginEditing(mode: EditMode) {
    if (!currentPage) return;
    if (useCollab) {
      openEditor(mode);
      return;
    }
    if (recoveryDraft) {
      openRecoveryDraft();
      return;
    }
    if (currentPage.content_format !== formatForMode(mode)) {
      setConversionMode(mode);
      return;
    }
    openEditor(mode);
  }

  function switchCollabEditMode(nextMode: EditMode) {
    if (!useCollab || nextMode === editMode) return;
    if (nextMode !== "normal" && collabEditorsCount >= 2) {
      toast.info(t("workspace.collabSourceModeLocked"));
      return;
    }
    if (nextMode === "markdown") {
      const md = htmlToMarkdown(latestPageDraft.current.draftContent);
      latestPageDraft.current.markdownDraft = md;
      latestPageDraft.current.editMode = "markdown";
      setMarkdownDraft(md);
      setEditMode("markdown");
      return;
    }
    if (nextMode === "html") {
      const formatted = prettyHtml(latestPageDraft.current.draftContent);
      latestPageDraft.current.draftContent = formatted;
      latestPageDraft.current.editMode = "html";
      setDraftContent(formatted);
      setEditMode("html");
      return;
    }
    const nextHtml =
      editMode === "markdown"
        ? markdownToHtml(latestPageDraft.current.markdownDraft)
        : latestPageDraft.current.draftContent;
    latestPageDraft.current.draftContent = nextHtml;
    latestPageDraft.current.editMode = "normal";
    setDraftContent(nextHtml);
    setPendingApplyHtml({ html: nextHtml, token: ++applyCounterRef.current });
    setEditMode("normal");
  }

  async function discardSharedDraft(): Promise<void> {
    if (!currentPage) return;
    setDiscardCollabPending(true);
    try {
      await discardCollabDraft(space.key, currentPage.slug);
      setDiscardCollabOpen(false);
      setCollabHasUnpublished(false);
      setCollabStatus((prev) =>
        prev
          ? { ...prev, has_unpublished_changes: false, contributors: [] }
          : null,
      );
      if (editing) {
        setCollabSessionVersion((v) => v + 1);
      }
      toast.success(t("workspace.draftDiscarded"));
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("workspace.discardDraftError"),
      );
    } finally {
      setDiscardCollabPending(false);
    }
  }

  function discardMyCollabEdits() {
    const revertedBody = discardLocalBodyEditsRef.current?.() ?? false;
    let revertedTitle = false;
    const titleUndoManager = titleUndoManagerRef.current;
    if (titleUndoManager && titleUndoManager.undoStack.length > 0) {
      while (titleUndoManager.undoStack.length > 0) {
        titleUndoManager.undo();
      }
      titleUndoManager.clear();
      if (collabRuntime) {
        const nextTitle = collabRuntime.doc.getText("title").toString();
        latestPageDraft.current.titleDraft = nextTitle;
        setTitleDraft(nextTitle);
      }
      setHasLocalTitleEdits(false);
      revertedTitle = true;
    }
    setDiscardCollabOpen(false);
    if (revertedBody || revertedTitle) {
      collabRuntime?.provider.notifyLocalEditsDiscarded();
      toast.success(t("workspace.collabOwnEditsDiscarded"));
    }
  }

  const handleSeedApplied = useCallback(
    (token: number) => {
      setPendingSeed((current) => (current?.token === token ? null : current));
      collabRuntime?.provider.notifySeedComplete();
    },
    [collabRuntime],
  );

  const handleHtmlApplied = useCallback((token: number) => {
    setPendingApplyHtml((current) =>
      current?.token === token ? null : current,
    );
  }, []);

  const handleJumpToUserReady = useCallback(
    (jumpFn: ((userId: string) => boolean) | null) => {
      jumpToUserFnRef.current = jumpFn;
    },
    [],
  );

  const handleDiscardLocalEditsReady = useCallback(
    (discardFn: (() => boolean) | null) => {
      discardLocalBodyEditsRef.current = discardFn;
    },
    [],
  );

  const jumpToUser = useCallback(
    (userId: string, displayName: string) => {
      const ok = jumpToUserFnRef.current?.(userId) ?? false;
      if (!ok) {
        toast.info(t("workspace.jumpToCursorNotFound", { name: displayName }));
      }
    },
    [t],
  );

  const collabConfig = useMemo(
    () =>
      collabRuntime
        ? {
            document: collabRuntime.doc,
            provider: collabRuntime.provider,
            user: collabRuntime.user,
          }
        : null,
    [collabRuntime],
  );

  const collabSession: RichTextCollabSession | null = useMemo(() => {
    if (!useCollab || !collabConfig) return null;
    return {
      config: collabConfig,
      pendingSeed,
      pendingApplyHtml,
      onSeedApplied: handleSeedApplied,
      onHtmlApplied: handleHtmlApplied,
      editable: !collabRevokedReason,
      onJumpToUserReady: handleJumpToUserReady,
      onLocalEditsStateChange: setHasLocalBodyEdits,
      onDiscardLocalEditsReady: handleDiscardLocalEditsReady,
    };
  }, [
    useCollab,
    collabConfig,
    pendingSeed,
    pendingApplyHtml,
    handleSeedApplied,
    handleHtmlApplied,
    collabRevokedReason,
    handleJumpToUserReady,
    handleDiscardLocalEditsReady,
  ]);

  function cancelEditing() {
    setEditing(false);
    setConversionMode(null);
    setDraftContent("");
    setMarkdownDraft("");
    setTitleDraft("");
    latestPageDraft.current.draftContent = "";
    latestPageDraft.current.markdownDraft = "";
    latestPageDraft.current.titleDraft = "";
    pageEditDirtyRef.current = false;
    setPreviewing(false);
  }

  function beginOverviewEditing() {
    setOverviewDraft(space.description);
    overviewEditBaseline.current = space.description;
    setOverviewEditing(true);
  }

  function cancelOverviewEditing() {
    setOverviewEditing(false);
    setOverviewDraft(space.description);
  }

  async function saveOverview() {
    setOverviewSavePending(true);
    try {
      await api.patch<Space>(
        `/api/v1/spaces/${encodeURIComponent(space.key)}`,
        {
          description: overviewDraft,
        },
      );
      toast.success(t("workspace.overviewUpdated"));
      setOverviewEditing(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("workspace.overviewError"),
      );
    } finally {
      setOverviewSavePending(false);
    }
  }

  async function persistPage({
    closeEditor = false,
    announce = true,
    force = false,
  }: {
    closeEditor?: boolean;
    announce?: boolean;
    force?: boolean;
  } = {}) {
    const {
      currentPage: page,
      draftContent: htmlDraft,
      markdownDraft: markdownSource,
      titleDraft: nextTitle,
      editMode: mode,
    } = latestPageDraft.current;
    if (!page || autoSaveInFlight.current) return false;
    if (
      useCollab &&
      (collabConnectionStatus === "connecting" ||
        collabConnectionStatus === "reconnecting" ||
        collabRevokedReason !== null)
    ) {
      if (announce) {
        toast.error(t("workspace.collabOfflinePublishDisabled"));
      }
      return false;
    }
    // An emptied-out title falls back to the page's current one rather than
    // failing the save outright - the title field enforces this visually
    // (see the `required` input below), but autosave can still fire mid-edit
    // with a title the user has not finished retyping.
    const title = nextTitle.trim() || page.title;

    autoSaveInFlight.current = true;
    setSavePending(true);
    try {
      const updated = await api.patch<WikiPage>(
        `/api/v1/spaces/${encodeURIComponent(space.key)}/pages/${encodeURIComponent(page.slug)}`,
        {
          title,
          content: mode === "markdown" ? markdownSource : htmlDraft,
          content_format: formatForMode(mode),
          base_updated_at: page.updated_at,
          force,
          from_collab: useCollab,
        },
      );
      setConflictNotice(null);
      setCollabHasUnpublished(false);
      pageEditBaseline.current = {
        html: htmlDraft,
        markdown: markdownSource,
        title,
      };
      pageEditDirtyRef.current = false;
      clearLocalPageDraft(space.key, page.slug);
      setRecoveryDraft(null);
      if (announce) {
        toast.success(t("workspace.pageSaved", { title: updated.title }));
        // When the assistant is on, offer labels and related pages for what was
        // just saved - offered, not run: it costs a model call.
        void aiStatus().then((status) => {
          if (!status?.enabled) return;
          toast(t("ai.suggest.toast"), {
            action: {
              label: t("ai.suggest.toastAction"),
              onClick: onOpenLabelsDialog,
            },
          });
        });
      }
      if (closeEditor) {
        setEditing(false);
        setPreviewing(false);
        router.refresh();
      }
      return true;
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code: string }).code === "page_conflict"
      ) {
        setOverwriteConfirmOpen(true);
        return false;
      }
      if (announce) {
        toast.error(
          error instanceof Error ? error.message : t("workspace.pageSaveError"),
        );
      }
      return false;
    } finally {
      setSavePending(false);
      autoSaveInFlight.current = false;
    }
  }

  async function savePage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await persistPage({ closeEditor: true });
  }

  function dismissLeaveDialog() {
    setLeaveHref(null);
    setReloadPending(false);
    setCancelEditPending(false);
  }

  return {
    editing,
    editMode,
    conversionMode,
    setConversionMode,
    previewing,
    setPreviewing,
    previewSplit,
    setPreviewSplit,
    previewLayout,
    setPreviewLayout,
    draftContent,
    markdownDraft,
    titleDraft,
    savePending,
    autoSaveEnabled,
    setAutoSaveEnabled,
    draftNowPending,
    autoSaveStatus,
    markAutoSaveStatus,
    recoveryDraft,
    discardDraftOpen,
    setDiscardDraftOpen,
    discardDraftPending,
    conflictNotice,
    setConflictNotice,
    overwriteConfirmOpen,
    setOverwriteConfirmOpen,
    leaveHref,
    reloadPending,
    cancelEditPending,
    dismissLeaveDialog,
    overviewEditing,
    overviewDraft,
    setOverviewDraft,
    overviewSavePending,
    pageEditDirty,
    draftDirty,
    navigateTo,
    leaveWithoutSaving,
    saveBeforeLeave,
    requestCancelEditing,
    persistDraft,
    openRecoveryDraft,
    updateTitleDraft,
    updateDraftContent,
    uploadPageAttachment,
    updateMarkdownDraft,
    discardRecoveryDraft,
    saveDraftNow,
    saveDraftAndCancel,
    openEditor,
    beginEditing,
    beginOverviewEditing,
    cancelOverviewEditing,
    saveOverview,
    persistPage,
    savePage,
    useCollab,
    collabStatus,
    collabSessionVersion,
    collabInstanceId: collabRuntime?.instanceId ?? 0,
    collabConnectionStatus,
    collabEditorsCount,
    collabHasUnpublished,
    collabHasLocalEdits: hasLocalBodyEdits || hasLocalTitleEdits,
    collabRevokedReason,
    collabUserSlots,
    collabSession,
    discardCollabOpen,
    setDiscardCollabOpen,
    discardCollabPending,
    discardSharedDraft,
    discardMyCollabEdits,
    switchCollabEditMode,
    jumpToUser,
  };
}
