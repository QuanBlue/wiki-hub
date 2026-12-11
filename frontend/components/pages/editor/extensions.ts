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

function buildIdleCollabDecorations(
  state: import("@tiptap/pm/state").EditorState,
  awareness: Awareness,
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
  const decorations: Decoration[] = [];
  const maxSize = Math.max(state.doc.content.size - 1, 0);

  awareness.getStates().forEach((rawState, clientId) => {
    if (clientId === y.clientID || !rawState) return;
    const aw = rawState as {
      cursor?: unknown;
      user?: Record<string, unknown> | null;
      lastSelection?: Record<string, AwarenessLastSelectionEntry> | null;
    };
    // Active focused cursors are already rendered live by yCursorPlugin.
    if (aw.cursor != null) return;
    const lastSel = aw.lastSelection?.prosemirror;
    if (!lastSel?.anchor || !lastSel.head) return;

    const user: Record<string, unknown> = { ...(aw.user ?? {}) };
    if (typeof user.name !== "string" || !user.name) {
      user.name = `User: ${clientId}`;
    }

    const relAnchor =
      lastSel.anchor instanceof Y.RelativePosition
        ? lastSel.anchor
        : Y.createRelativePositionFromJSON(lastSel.anchor);
    const relHead =
      lastSel.head instanceof Y.RelativePosition
        ? lastSel.head
        : Y.createRelativePositionFromJSON(lastSel.head);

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
    if (resolvedAnchor === null || resolvedHead === null) return;

    const clampedAnchor = Math.min(Math.max(resolvedAnchor, 0), maxSize);
    const clampedHead = Math.min(Math.max(resolvedHead, 0), maxSize);

    decorations.push(
      Decoration.widget(
        clampedHead,
        () => {
          const el = renderCollabCaretElement(user);
          el.setAttribute("data-collab-idle", "true");
          return el;
        },
        { key: `idle-${clientId}`, side: 10 },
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
  return Extension.create({
    name: "wikihubIdleCollabCaret",
    priority: 998,
    addProseMirrorPlugins() {
      return [
        new Plugin<DecorationSet>({
          key: idleCollabCaretPluginKey,
          state: {
            init: (_, state) => buildIdleCollabDecorations(state, awareness),
            apply: (tr, prevState, _oldState, newState) => {
              const ystate = ySyncPluginKey.getState(newState);
              const meta = tr.getMeta(idleCollabCaretPluginKey) as
                | { awarenessUpdated?: boolean }
                | undefined;
              if (ystate?.isChangeOrigin || meta?.awarenessUpdated) {
                return buildIdleCollabDecorations(newState, awareness);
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
            const onAwarenessChange = () => {
              if (!view.isDestroyed) {
                setMeta(view, idleCollabCaretPluginKey, {
                  awarenessUpdated: true,
                });
              }
            };
            awareness.on("change", onAwarenessChange);
            return {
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
