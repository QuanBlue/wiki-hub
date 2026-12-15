import { Extension } from "@tiptap/core";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import Placeholder from "@tiptap/extension-placeholder";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  setMeta,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import type { WikiHubCollabProvider } from "@/lib/collab/provider";
import { translate } from "@/lib/i18n/core";
import { lowlight } from "@/lib/code-highlight";
import { SlashCommand } from "@/components/pages/slash-command";

import { AttachmentNode } from "./attachment-node";
import { ChildPagesNode } from "./child-pages-node";
import { CustomCodeBlock } from "./code-block";
import { headingLevels } from "./content-normalize";
import {
  AnchorAwareLink,
  BlockIndent,
  CustomBlockquote,
  CustomCalloutNode,
  CustomToggleContentNode,
  CustomToggleNode,
  CustomToggleSummaryNode,
  DiagramNode,
  DiffHighlightMark,
  EmptyLineHint,
  HeadingWithId,
  InlineCode,
  LeadingParagraph,
  StyledListItem,
  TableOfContentsNode,
  TextStyleMark,
  UnderlineMark,
} from "./custom-extensions";
import {
  InlineMentionSuggestion,
  WikiLinkSuggestion,
} from "./inline-suggestions";
import {
  BlockMathNode,
  DateChipNode,
  InlineMathNode,
  StatusBadgeNode,
  UserMentionNode,
} from "./power-nodes";
import { ResizableImage } from "./resizable-image";
import { WhiteboardNode } from "@/components/pages/whiteboard-block";
import { FormatPainter } from "./format-painter";
import {
  CustomTable,
  TABLE_CELL_MIN_WIDTH,
  TableActiveRowHighlight,
  TableCellBoundaryGuard,
  TableCellDragSelection,
  TableCellTripleClick,
  TableCellWithBackground,
  TableColumnResize,
  TableHeaderBadges,
  TableHeaderWithBackground,
  TablePastePreserveFormatting,
  TableRowResize,
  TableRowWithHeight,
  TableStickyColumns,
} from "./table-extensions";

/**
 * Most of the schema is identical for the interactive editor and the
 * read-only render (`RichTextContent`) - only the image node differs.
 * `allowBase64` guards against a user pasting a giant inline image straight
 * into a document while editing, but a static export deliberately inlines
 * every attachment as a `data:` URI first (see export_content.py's
 * `_inline_attachments` - the headless browser that captures PDF/HTML/Word
 * exports has no session to fetch a normal attachment URL with), so the
 * same guard there just makes every exported image parse into nothing.
 */
type PlaceholderText = NonNullable<
  Parameters<typeof Placeholder.configure>[0]
>["placeholder"];

export interface EditorCollaborationConfig {
  document: Y.Doc;
  provider: WikiHubCollabProvider;
  user: {
    id: string;
    name: string;
    slot: number;
    color: string;
  };
}

export function renderCollabCaretElement(
  user: Record<string, unknown>,
): HTMLElement {
  const slot = Number(user.slot) || 1;
  const cursor = document.createElement("span");
  cursor.classList.add("collaboration-carets__caret");
  cursor.setAttribute("data-collab-slot", String(slot));
  if (typeof user.id === "string" && user.id) {
    cursor.setAttribute("data-collab-user-id", user.id);
  }
  const label = document.createElement("div");
  label.classList.add("collaboration-carets__label");
  label.textContent = typeof user.name === "string" ? user.name : "";
  cursor.appendChild(label);
  window.setTimeout(() => {
    if (cursor.isConnected) {
      cursor.setAttribute("data-collab-idle", "true");
    }
  }, 4000);
  return cursor;
}

const idleCollabCaretPluginKey = new PluginKey<DecorationSet>(
  "wikihubIdleCollabCaret",
);

interface AwarenessLastSelectionEntry {
  anchor?: ReturnType<typeof Y.relativePositionToJSON> | Y.RelativePosition;
  head?: ReturnType<typeof Y.relativePositionToJSON> | Y.RelativePosition;
}

interface CachedPeerCursor {
  clientId: number;
  user: Record<string, unknown>;
  anchor: ReturnType<typeof Y.relativePositionToJSON>;
  head: ReturnType<typeof Y.relativePositionToJSON>;
}

function normalizeRelPos(
  pos: ReturnType<typeof Y.relativePositionToJSON> | Y.RelativePosition,
): ReturnType<typeof Y.relativePositionToJSON> {
  return pos instanceof Y.RelativePosition
    ? Y.relativePositionToJSON(pos)
    : pos;
}

function buildIdleCollabDecorations(
  state: import("@tiptap/pm/state").EditorState,
  awareness: Awareness,
  cachedPeerCursors: Map<string, CachedPeerCursor>,
  syncCachedCursors: (localClientId: number) => void,
): DecorationSet {
  const ystate = ySyncPluginKey.getState(state);
  if (
    !ystate ||
    !ystate.doc ||
    !ystate.binding ||
    ystate.binding.invalidContentError !== null ||
    ystate.snapshot != null ||
    ystate.prevSnapshot != null ||
    ystate.binding.mapping.size === 0
  ) {
    return DecorationSet.create(state.doc, []);
  }

  const y = ystate.doc;
  syncCachedCursors(y.clientID);

  const activeUserIds = new Set<string>();
  awareness.getStates().forEach((rawState, clientId) => {
    if (clientId === y.clientID || !rawState) return;
    const aw = rawState as {
      cursor?: unknown;
      user?: Record<string, unknown> | null;
    };
    if (aw.cursor != null) {
      const uid =
        typeof aw.user?.id === "string" && aw.user.id
          ? aw.user.id
          : String(clientId);
      activeUserIds.add(uid);
    }
  });

  const decorations: Decoration[] = [];
  const maxSize = Math.max(state.doc.content.size - 1, 0);
  const fallbackPos = Math.min(1, maxSize);

  cachedPeerCursors.forEach((entry, userId) => {
    // Active focused cursors are already rendered live by yCursorPlugin.
    if (activeUserIds.has(userId)) return;

    const user: Record<string, unknown> = { ...entry.user };
    if (typeof user.name !== "string" || !user.name) {
      user.name = `User: ${entry.clientId}`;
    }

    const relAnchor = Y.createRelativePositionFromJSON(entry.anchor);
    const relHead = Y.createRelativePositionFromJSON(entry.head);

    const resolvedAnchor = relativePositionToAbsolutePosition(
      y,
      ystate.type,
      relAnchor,
      ystate.binding.mapping,
    );
    const resolvedHead = relativePositionToAbsolutePosition(
      y,
      ystate.type,
      relHead,
      ystate.binding.mapping,
    );

    const clampedHead =
      resolvedHead !== null
        ? Math.min(Math.max(resolvedHead, 0), maxSize)
        : fallbackPos;
    const clampedAnchor =
      resolvedAnchor !== null
        ? Math.min(Math.max(resolvedAnchor, 0), maxSize)
        : clampedHead;

    decorations.push(
      Decoration.widget(
        clampedHead,
        () => {
          const el = renderCollabCaretElement(user);
          el.setAttribute("data-collab-idle", "true");
          return el;
        },
        { key: `idle-${userId}`, side: 10 },
      ),
    );

    const from = Math.min(clampedAnchor, clampedHead);
    const to = Math.max(clampedAnchor, clampedHead);
    if (from < to) {
      decorations.push(
        Decoration.inline(from, to, renderCollabSelectionAttrs(user), {
          inclusiveEnd: true,
          inclusiveStart: false,
        }),
      );
    }
  });

  return DecorationSet.create(state.doc, decorations);
}

function createIdleCollabCaretExtension(awareness: Awareness) {
  const cachedPeerCursors = new Map<string, CachedPeerCursor>();
  const clientToUserId = new Map<number, string>();

  const syncCachedCursors = (
    localClientId: number,
    removedClients?: number[],
    origin?: unknown,
  ) => {
    awareness.getStates().forEach((rawState, clientId) => {
      if (clientId === localClientId || !rawState) return;
      const aw = rawState as {
        cursor?: AwarenessLastSelectionEntry | null;
        user?: Record<string, unknown> | null;
        lastSelection?: Record<string, AwarenessLastSelectionEntry> | null;
        lastCursor?: AwarenessLastSelectionEntry | null;
      };
      const user: Record<string, unknown> = { ...(aw.user ?? {}) };
      const userId =
        typeof user.id === "string" && user.id ? user.id : String(clientId);
      clientToUserId.set(clientId, userId);

      const pos = aw.cursor ?? aw.lastSelection?.prosemirror ?? aw.lastCursor;
      if (pos?.anchor && pos?.head) {
        cachedPeerCursors.set(userId, {
          clientId,
          user,
          anchor: normalizeRelPos(pos.anchor),
          head: normalizeRelPos(pos.head),
        });
      }
    });

    // Keep cached last-known carets when a background browser tab hits Yjs
    // awareness timeout; remove only when the peer explicitly disconnects.
    if (removedClients && removedClients.length > 0 && origin !== "timeout") {
      for (const cid of removedClients) {
        const uid = clientToUserId.get(cid);
        clientToUserId.delete(cid);
        if (uid && cachedPeerCursors.get(uid)?.clientId === cid) {
          cachedPeerCursors.delete(uid);
        }
      }
    }
  };

  return Extension.create({
    name: "wikihubIdleCollabCaret",
    priority: 998,
    addProseMirrorPlugins() {
      return [
        new Plugin<DecorationSet>({
          key: idleCollabCaretPluginKey,
          state: {
            init: (_, state) =>
              buildIdleCollabDecorations(
                state,
                awareness,
                cachedPeerCursors,
                syncCachedCursors,
              ),
            apply: (tr, prevState, _oldState, newState) => {
              const ystate = ySyncPluginKey.getState(newState);
              const meta = tr.getMeta(idleCollabCaretPluginKey) as
                | { awarenessUpdated?: boolean }
                | undefined;
              if (ystate?.isChangeOrigin || meta?.awarenessUpdated) {
                return buildIdleCollabDecorations(
                  newState,
                  awareness,
                  cachedPeerCursors,
                  syncCachedCursors,
                );
              }
              if (tr.docChanged) {
                return prevState.map(tr.mapping, tr.doc);
              }
              return prevState;
            },
          },
          props: {
            decorations: (state) =>
              idleCollabCaretPluginKey.getState(state) ?? DecorationSet.empty,
          },
          view: (view) => {
            let lastPublishedKey = "";
            const publishLastCursor = (
              editorView: import("@tiptap/pm/view").EditorView,
            ) => {
              if (editorView.isDestroyed) return;
              const ystate = ySyncPluginKey.getState(editorView.state);
              if (
                !ystate ||
                !ystate.binding ||
                ystate.binding.invalidContentError !== null ||
                ystate.snapshot != null ||
                ystate.prevSnapshot != null ||
                ystate.binding.mapping.size === 0
              ) {
                return;
              }
              if (awareness.getLocalState() === null) return;
              const { anchor: selAnchor, head: selHead } =
                editorView.state.selection;
              const anchor = Y.relativePositionToJSON(
                absolutePositionToRelativePosition(
                  selAnchor,
                  ystate.type,
                  ystate.binding.mapping,
                ),
              );
              const head = Y.relativePositionToJSON(
                absolutePositionToRelativePosition(
                  selHead,
                  ystate.type,
                  ystate.binding.mapping,
                ),
              );
              const key = JSON.stringify([anchor, head]);
              if (key !== lastPublishedKey) {
                lastPublishedKey = key;
                awareness.setLocalStateField("lastCursor", { anchor, head });
              }
            };

            const onAwarenessChange = (
              { removed }: { removed: number[] },
              origin: unknown,
            ) => {
              if (view.isDestroyed) return;
              const ystate = ySyncPluginKey.getState(view.state);
              if (ystate?.doc) {
                syncCachedCursors(ystate.doc.clientID, removed, origin);
              }
              setMeta(view, idleCollabCaretPluginKey, {
                awarenessUpdated: true,
              });
            };
            awareness.on("change", onAwarenessChange);
            queueMicrotask(() => {
              if (!view.isDestroyed) {
                publishLastCursor(view);
                setMeta(view, idleCollabCaretPluginKey, {
                  awarenessUpdated: true,
                });
              }
            });
            return {
              update: publishLastCursor,
              destroy: () => {
                awareness.off("change", onAwarenessChange);
              },
            };
          },
        }),
      ];
    },
  });
}

export function renderCollabSelectionAttrs(user: Record<string, unknown>) {
  const slot = Number(user.slot) || 1;
  return {
    nodeName: "span",
    class: "collaboration-carets__selection",
    "data-collab-slot": String(slot),
  };
}

export function buildEditorExtensions({
  allowBase64 = false,
  placeholder,
  collaboration,
}: {
  allowBase64?: boolean;
  placeholder?: PlaceholderText;
  collaboration?: EditorCollaborationConfig | null;
} = {}) {
  return [
    StarterKit.configure({
      heading: false,
      codeBlock: false,
      blockquote: false,
      // Replaced by InlineCode below, which lets bold/italic/etc. combine with it.
      code: false,
      listItem: false,
      // Replaced by UnderlineMark below, which controls the mark's nesting order.
      underline: false,
      // Collaboration provides its own Yjs UndoManager; disable StarterKit's local one.
      ...(collaboration ? { undoRedo: false } : {}),
      // The stock drop cursor draws a rule across the whole block, which reads
      // like a horizontal divider rather than an insertion point. Styled down to
      // a caret in globals.css; the colour comes from there too.
      dropcursor: { class: "wikihub-dropcursor", width: 2, color: false },
    }),
    ...(collaboration
      ? [
          Collaboration.configure({
            document: collaboration.document,
            field: "prosemirror",
          }),
          CollaborationCaret.configure({
            provider: collaboration.provider,
            user: collaboration.user,
            render: renderCollabCaretElement,
            selectionRender: renderCollabSelectionAttrs,
          }),
          createIdleCollabCaretExtension(collaboration.provider.awareness),
        ]
      : []),
    InlineCode,
    HeadingWithId.configure({ levels: [...headingLevels] }),
    CustomCodeBlock.configure({
      lowlight,
      // Also read by the LowlightPlugin's decoration pass as the fallback for
      // any block with a falsy language, so an untouched block stays
      // monochrome instead of `highlightAuto()` guessing its language.
      defaultLanguage: "plaintext",
    }),
    CustomBlockquote,
    LeadingParagraph,
    SlashCommand,
    CustomCalloutNode,
    CustomToggleSummaryNode,
    CustomToggleContentNode,
    CustomToggleNode,
    TableOfContentsNode,
    ChildPagesNode,
    DiagramNode,
    WhiteboardNode,
    StatusBadgeNode,
    InlineMathNode,
    BlockMathNode,
    UserMentionNode,
    DateChipNode,
    InlineMentionSuggestion,
    WikiLinkSuggestion,
    StyledListItem,
    TaskList.configure({ HTMLAttributes: { class: "wikihub-task-list" } }),
    TaskItem.configure({ nested: true }),
    AnchorAwareLink.configure({
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
    }),
    DiffHighlightMark,
    AttachmentNode,
    ResizableImage.configure({
      allowBase64,
    }),
    TextStyleMark,
    UnderlineMark,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    BlockIndent,
    EmptyLineHint,
    TableCellBoundaryGuard,
    TableActiveRowHighlight,
    TableHeaderBadges,
    TableStickyColumns,
    TablePastePreserveFormatting,
    TableCellTripleClick,
    TableColumnResize,
    TableRowResize,
    TableCellDragSelection,
    FormatPainter,
    CustomTable.configure({
      resizable: false,
      cellMinWidth: TABLE_CELL_MIN_WIDTH,
    }),
    TableRowWithHeight,
    TableHeaderWithBackground,
    TableCellWithBackground,
    Placeholder.configure({
      placeholder: placeholder ?? translate("en", "editor.editorPlaceholder"),
    }),
  ];
}

// RichTextContent's read-only render: see buildEditorExtensions' own comment
// for why this one alone needs to accept a `data:` URI image.
export const readOnlyEditorExtensions = buildEditorExtensions({ allowBase64: true });
