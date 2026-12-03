"use client";

import { Extension } from "@tiptap/core";
import {
  type Mark,
  type Node as PMNode,
  type NodeType,
  type ResolvedPos,
  type Schema,
} from "@tiptap/pm/model";
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from "@tiptap/pm/state";
import { CellSelection, isInTable, selectedRect } from "@tiptap/pm/tables";
import { type EditorView } from "@tiptap/pm/view";
import { type Editor } from "@tiptap/react";
import { toast } from "sonner";
import { translate } from "@/lib/i18n/core";

import {
  CELL_STYLE_ATTR_KEYS,
  type CellStyleAttrKey,
  normaliseTableHeaderLevel,
  type TableHeaderLevel,
} from "./table-extensions";

export type FormatPainterMode = "idle" | "once" | "locked";

export interface CopiedTextStyle {
  color: string | null;
  backgroundColor: string | null;
  fontSize: string | null;
  fontFamily: string | null;
}

export interface CopiedTextFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  textStyle: CopiedTextStyle;
}

export interface CopiedBlockFormat {
  blockType: "paragraph" | "heading";
  headingLevel: 1 | 2 | 3 | 4 | null;
  textAlign: string | null;
  indent: number;
}

export interface CopiedCellFormat {
  isHeaderCell: boolean;
  cellAttrs: Record<CellStyleAttrKey, string | null>;
  text: CopiedTextFormat;
  block: CopiedBlockFormat;
}

export interface CopiedTableFormat {
  rows: number;
  cols: number;
  cells: CopiedCellFormat[][];
  rowHeaderLevels: TableHeaderLevel[];
  isFullRowSelection: boolean;
}

export interface CopiedFormat {
  text: CopiedTextFormat;
  block: CopiedBlockFormat;
  table: CopiedTableFormat | null;
}

export interface FormatPainterState {
  mode: FormatPainterMode;
  copied: CopiedFormat | null;
}

export const FORMAT_PAINTER_KEY = new PluginKey<FormatPainterState>(
  "formatPainter",
);

const INITIAL_PAINTER_STATE: FormatPainterState = {
  mode: "idle",
  copied: null,
};

const FORMATTING_MARK_NAMES = [
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "textStyle",
] as const;

const WORD_CHAR_RE = /[\p{L}\p{N}\p{M}_]/u;

function normaliseOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function emptyTextFormat(): CopiedTextFormat {
  return {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    code: false,
    textStyle: {
      color: null,
      backgroundColor: null,
      fontSize: null,
      fontFamily: null,
    },
  };
}

function marksToTextFormat(marks: readonly Mark[]): CopiedTextFormat {
  const format = emptyTextFormat();
  for (const mark of marks) {
    switch (mark.type.name) {
      case "bold":
        format.bold = true;
        break;
      case "italic":
        format.italic = true;
        break;
      case "underline":
        format.underline = true;
        break;
      case "strike":
        format.strike = true;
        break;
      case "code":
        format.code = true;
        break;
      case "textStyle":
        format.textStyle = {
          color: normaliseOptionalString(mark.attrs.color),
          backgroundColor: normaliseOptionalString(mark.attrs.backgroundColor),
          fontSize: normaliseOptionalString(mark.attrs.fontSize),
          fontFamily: normaliseOptionalString(mark.attrs.fontFamily),
        };
        break;
      default:
        break;
    }
  }
  return format;
}

function defaultBlockFormat(): CopiedBlockFormat {
  return {
    blockType: "paragraph",
    headingLevel: null,
    textAlign: null,
    indent: 0,
  };
}

function normaliseHeadingLevel(value: unknown): 1 | 2 | 3 | 4 {
  const num = Number(value);
  if (num === 1 || num === 2 || num === 3 || num === 4) return num;
  return 1;
}

function blockToFormat(node: PMNode | null | undefined): CopiedBlockFormat {
  if (!node) return defaultBlockFormat();
  if (node.type.name === "heading") {
    return {
      blockType: "heading",
      headingLevel: normaliseHeadingLevel(node.attrs.level),
      textAlign: normaliseOptionalString(node.attrs.textAlign),
      indent: Math.max(0, Number(node.attrs.indent) || 0),
    };
  }
  if (node.type.name === "paragraph") {
    return {
      blockType: "paragraph",
      headingLevel: null,
      textAlign: normaliseOptionalString(node.attrs.textAlign),
      indent: Math.max(0, Number(node.attrs.indent) || 0),
    };
  }
  return defaultBlockFormat();
}

function sampleMarksFromTextSelection(state: EditorState): readonly Mark[] {
  const { selection } = state;
  if (selection.empty) {
    if (state.storedMarks) return state.storedMarks;
    const { $from } = selection;
    if ($from.nodeBefore?.isText) return $from.marks();
    if ($from.nodeAfter?.isText) return $from.nodeAfter.marks;
    return $from.marks();
  }

  let sampled: readonly Mark[] | null = null;
  state.doc.nodesBetween(selection.from, selection.to, (node) => {
    if (sampled !== null) return false;
    if (node.isText) {
      sampled = node.marks;
      return false;
    }
    return undefined;
  });
  return sampled ?? selection.$from.marks();
}

function findEnclosingCell($pos: ResolvedPos): {
  pos: number;
  start: number;
  end: number;
  node: PMNode;
} | null {
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    const node = $pos.node(depth);
    const role = node.type.spec.tableRole;
    if (role === "cell" || role === "header_cell") {
      return {
        pos: $pos.before(depth),
        start: $pos.start(depth),
        end: $pos.end(depth),
        node,
      };
    }
  }
  return null;
}

function selectionCoversEntireSingleCell(state: EditorState): boolean {
  const { selection } = state;
  if (selection instanceof CellSelection || selection instanceof NodeSelection) {
    return false;
  }
  const fromCell = findEnclosingCell(selection.$from);
  const toCell = findEnclosingCell(selection.$to);
  if (!fromCell || !toCell || fromCell.pos !== toCell.pos) return false;

  const firstSel = TextSelection.findFrom(
    state.doc.resolve(fromCell.start),
    1,
    true,
  );
  const lastSel = TextSelection.findFrom(
    state.doc.resolve(fromCell.end),
    -1,
    true,
  );
  if (!firstSel || !lastSel) return true;
  return selection.from <= firstSel.from && selection.to >= lastSel.to;
}

function findFirstTextMarksAndBlockInNode(container: PMNode): {
  marks: readonly Mark[] | null;
  block: CopiedBlockFormat;
} {
  let marks: readonly Mark[] | null = null;
  let blockNode: PMNode | null = null;
  container.descendants((node) => {
    if (
      !blockNode &&
      (node.type.name === "paragraph" || node.type.name === "heading")
    ) {
      blockNode = node;
    }
    if (marks === null && node.isText) {
      marks = node.marks;
    }
    if (blockNode && marks !== null) return false;
    return undefined;
  });
  return {
    marks,
    block: blockToFormat(blockNode),
  };
}

function extractCellFormat(
  cellNode: PMNode,
  overrideText?: CopiedTextFormat,
): CopiedCellFormat {
  const cellAttrs = {} as Record<CellStyleAttrKey, string | null>;
  for (const key of CELL_STYLE_ATTR_KEYS) {
    cellAttrs[key] = normaliseOptionalString(cellNode.attrs[key]);
  }
  const { marks, block } = findFirstTextMarksAndBlockInNode(cellNode);
  return {
    isHeaderCell: cellNode.type.name === "tableHeader",
    cellAttrs,
    text: overrideText ?? (marks ? marksToTextFormat(marks) : emptyTextFormat()),
    block,
  };
}

function findBlockForTextSelection(state: EditorState): CopiedBlockFormat {
  const { selection } = state;
  const { $from } = selection;
  if ($from.parent.type.name === "paragraph" || $from.parent.type.name === "heading") {
    return blockToFormat($from.parent);
  }
  let found: PMNode | null = null;
  state.doc.nodesBetween(selection.from, selection.to, (node) => {
    if (found) return false;
    if (node.type.name === "paragraph" || node.type.name === "heading") {
      found = node;
      return false;
    }
    return undefined;
  });
  return blockToFormat(found);
}

/**
 * Captures the formatting at the current cursor or selection, including both
 * inline/block text styling and (when applicable) table cell/row styling.
 */
export function captureFormatFromState(state: EditorState): CopiedFormat {
  const { selection } = state;
  const sampledText =
    selection instanceof CellSelection || selection instanceof NodeSelection
      ? null
      : marksToTextFormat(sampleMarksFromTextSelection(state));
  const sampledBlock =
    selection instanceof CellSelection || selection instanceof NodeSelection
      ? defaultBlockFormat()
      : findBlockForTextSelection(state);

  const shouldCaptureTable =
    isInTable(state) &&
    (selection instanceof CellSelection ||
      selection.empty ||
      selectionCoversEntireSingleCell(state));

  if (shouldCaptureTable) {
    const rect = selectedRect(state);
    const { table, map, top, bottom, left, right } = rect;
    const rows = Math.max(1, bottom - top);
    const cols = Math.max(1, right - left);
    const isFullRowSelection =
      selection instanceof CellSelection &&
      left === 0 &&
      right === map.width;

    const cursorInText =
      rows === 1 &&
      cols === 1 &&
      selection.empty &&
      (state.storedMarks !== null ||
        selection.$from.nodeBefore?.isText === true ||
        selection.$from.nodeAfter?.isText === true);

    const cells: CopiedCellFormat[][] = [];
    const rowHeaderLevels: TableHeaderLevel[] = [];

    for (let r = top; r < bottom; r += 1) {
      const rowNode = r >= 0 && r < table.childCount ? table.child(r) : null;
      rowHeaderLevels.push(normaliseTableHeaderLevel(rowNode?.attrs.headerLevel));
      const rowCells: CopiedCellFormat[] = [];
      for (let c = left; c < right; c += 1) {
        const offset = map.map[r * map.width + c]!;
        const cellNode = table.nodeAt(offset);
        if (!cellNode) {
          rowCells.push({
            isHeaderCell: false,
            cellAttrs: Object.fromEntries(
              CELL_STYLE_ATTR_KEYS.map((key) => [key, null]),
            ) as Record<CellStyleAttrKey, string | null>,
            text: emptyTextFormat(),
            block: defaultBlockFormat(),
          });
        } else {
          const useCursorText =
            cursorInText && r === top && c === left && sampledText !== null;
          rowCells.push(
            extractCellFormat(
              cellNode,
              useCursorText ? sampledText : undefined,
            ),
          );
        }
      }
      cells.push(rowCells);
    }

    const topLeft = cells[0]![0]!;
    const effectiveText: CopiedTextFormat = {
      ...topLeft.text,
      bold: topLeft.text.bold || topLeft.isHeaderCell,
      textStyle: {
        ...topLeft.text.textStyle,
        color: topLeft.text.textStyle.color ?? topLeft.cellAttrs.color,
        fontSize: topLeft.text.textStyle.fontSize ?? topLeft.cellAttrs.fontSize,
      },
    };
    const effectiveBlock: CopiedBlockFormat = {
      ...topLeft.block,
      textAlign: topLeft.block.textAlign ?? topLeft.cellAttrs.textAlign,
    };

    return {
      text: effectiveText,
      block: effectiveBlock,
      table: {
        rows,
        cols,
        cells,
        rowHeaderLevels,
        isFullRowSelection,
      },
    };
  }

  return {
    text: sampledText ?? emptyTextFormat(),
    block: sampledBlock,
    table: null,
  };
}

function buildMarksFromCopiedText(
  schema: Schema,
  text: CopiedTextFormat,
): Mark[] {
  const marks: Mark[] = [];
  if (text.bold && schema.marks.bold) {
    marks.push(schema.marks.bold.create());
  }
  if (text.italic && schema.marks.italic) {
    marks.push(schema.marks.italic.create());
  }
  if (text.underline && schema.marks.underline) {
    marks.push(schema.marks.underline.create());
  }
  if (text.strike && schema.marks.strike) {
    marks.push(schema.marks.strike.create());
  }
  if (text.code && schema.marks.code) {
    marks.push(schema.marks.code.create());
  }

  const { color, backgroundColor, fontSize, fontFamily } = text.textStyle;
  if (
    schema.marks.textStyle &&
    (color !== null ||
      backgroundColor !== null ||
      fontSize !== null ||
      fontFamily !== null)
  ) {
    marks.push(
      schema.marks.textStyle.create({
        color,
        backgroundColor,
        fontSize,
        fontFamily,
      }),
    );
  }
  return marks;
}

function applyInlineMarksToRange(
  tr: Transaction,
  schema: Schema,
  origFrom: number,
  origTo: number,
  text: CopiedTextFormat,
): void {
  const from = tr.mapping.map(origFrom);
  const to = tr.mapping.map(origTo);
  if (to <= from) return;

  for (const markName of FORMATTING_MARK_NAMES) {
    const markType = schema.marks[markName];
    if (markType) {
      tr.removeMark(from, to, markType);
    }
  }
  const nextMarks = buildMarksFromCopiedText(schema, text);
  for (const mark of nextMarks) {
    tr.addMark(from, to, mark);
  }
}

function applyBlockFormatToNode(
  tr: Transaction,
  schema: Schema,
  origPos: number,
  node: PMNode,
  block: CopiedBlockFormat,
  allowHeadingConversion: boolean,
): void {
  if (node.type.name !== "paragraph" && node.type.name !== "heading") return;

  const mappedPos = tr.mapping.map(origPos);
  const currentNode = tr.doc.nodeAt(mappedPos);
  if (
    !currentNode ||
    (currentNode.type.name !== "paragraph" &&
      currentNode.type.name !== "heading")
  ) {
    return;
  }

  let targetType: NodeType = currentNode.type;
  if (allowHeadingConversion) {
    const desiredType =
      block.blockType === "heading"
        ? schema.nodes.heading
        : schema.nodes.paragraph;
    if (desiredType && desiredType !== currentNode.type) {
      const $pos = tr.doc.resolve(mappedPos);
      const index = $pos.index();
      if ($pos.parent.canReplaceWith(index, index + 1, desiredType)) {
        targetType = desiredType;
      }
    }
  }

  const nextAlign = block.textAlign ?? null;
  const nextIndent = Math.max(0, block.indent || 0);
  const nextAttrs: Record<string, unknown> = { ...currentNode.attrs };

  if (targetType.name === "heading") {
    nextAttrs.level =
      block.blockType === "heading"
        ? normaliseHeadingLevel(block.headingLevel)
        : normaliseHeadingLevel(currentNode.attrs.level);
  } else {
    delete nextAttrs.level;
    delete nextAttrs.id;
  }
  nextAttrs.textAlign = nextAlign;
  nextAttrs.indent = nextIndent;

  const currentAlign = normaliseOptionalString(currentNode.attrs.textAlign);
  const currentIndent = Math.max(0, Number(currentNode.attrs.indent) || 0);
  const currentLevel =
    currentNode.type.name === "heading"
      ? normaliseHeadingLevel(currentNode.attrs.level)
      : null;
  const targetLevel =
    targetType.name === "heading"
      ? normaliseHeadingLevel(nextAttrs.level)
      : null;

  if (
    targetType !== currentNode.type ||
    currentAlign !== nextAlign ||
    currentIndent !== nextIndent ||
    currentLevel !== targetLevel
  ) {
    tr.setNodeMarkup(mappedPos, targetType, nextAttrs);
  }
}

function findWordRangeAtCaret($pos: ResolvedPos): {
  from: number;
  to: number;
} | null {
  const parent = $pos.parent;
  if (!parent.isTextblock || parent.content.size === 0) return null;
  const blockStart = $pos.start();
  const caretOffset = $pos.parentOffset;

  const segments: Array<{ startOffset: number; endOffset: number; text: string }> =
    [];
  parent.forEach((child, offset) => {
    if (!child.isText || !child.text) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.endOffset === offset) {
      prev.text += child.text;
      prev.endOffset = offset + child.text.length;
    } else {
      segments.push({
        startOffset: offset,
        endOffset: offset + child.text.length,
        text: child.text,
      });
    }
  });

  const segment = segments.find(
    (item) => caretOffset >= item.startOffset && caretOffset <= item.endOffset,
  );
  if (!segment) return null;

  const rel = caretOffset - segment.startOffset;
  let anchor = -1;
  if (rel < segment.text.length && WORD_CHAR_RE.test(segment.text[rel]!)) {
    anchor = rel;
  } else if (rel > 0 && WORD_CHAR_RE.test(segment.text[rel - 1]!)) {
    anchor = rel - 1;
  }
  if (anchor < 0) return null;

  let left = anchor;
  while (left > 0 && WORD_CHAR_RE.test(segment.text[left - 1]!)) {
    left -= 1;
  }
  let right = anchor + 1;
  while (
    right < segment.text.length &&
    WORD_CHAR_RE.test(segment.text[right]!)
  ) {
    right += 1;
  }

  return {
    from: blockStart + segment.startOffset + left,
    to: blockStart + segment.startOffset + right,
  };
}

function applyBlockFormatInsideCell(
  tr: Transaction,
  schema: Schema,
  cellPos: number,
  cellNode: PMNode,
  block: CopiedBlockFormat,
): void {
  const cellContentStart = cellPos + 1;
  cellNode.descendants((node, relPos) => {
    if (node.type.name === "paragraph" || node.type.name === "heading") {
      applyBlockFormatToNode(
        tr,
        schema,
        cellContentStart + relPos,
        node,
        block,
        true,
      );
      return false;
    }
    return undefined;
  });
}

function collectSelectedTableCells(state: EditorState) {
  const destRect = selectedRect(state);
  const { table, map, top, bottom, left, right } = destRect;
  const seen = new Set<number>();
  const cells: Array<{
    offset: number;
    rowIndex: number;
    colIndex: number;
    node: PMNode;
  }> = [];

  for (let r = top; r < bottom; r += 1) {
    for (let c = left; c < right; c += 1) {
      const offset = map.map[r * map.width + c]!;
      if (seen.has(offset)) continue;
      seen.add(offset);
      const node = table.nodeAt(offset);
      if (node) {
        cells.push({ offset, rowIndex: r, colIndex: c, node });
      }
    }
  }
  return { destRect, cells };
}

/**
 * Applies a previously captured `CopiedFormat` to the active selection in `view`
 * inside one atomic transaction. Returns true if a transaction was dispatched.
 */
export function applyFormatToView(
  view: EditorView,
  copied: CopiedFormat,
  options?: { exitAfterApply?: boolean },
): boolean {
  if (!view.editable) return false;
  const { state } = view;
  const { selection, schema } = state;
  if (selection instanceof NodeSelection) return false;

  const tr = state.tr;
  const targetIsTable =
    selection instanceof CellSelection ||
    (copied.table !== null &&
      isInTable(state) &&
      (selection.empty || selectionCoversEntireSingleCell(state)));

  if (targetIsTable) {
    const { destRect, cells } = collectSelectedTableCells(state);
    const { table, tableStart, map, top, bottom, left, right } = destRect;

    if (copied.table !== null) {
      const tableFormat = copied.table;
      for (const { offset, rowIndex, colIndex, node: cellNode } of cells) {
        const patRow = (rowIndex - top) % tableFormat.rows;
        const patCol = (colIndex - left) % tableFormat.cols;
        const patCell = tableFormat.cells[patRow]![patCol]!;
        const cellPos = tableStart + offset;

        const nextAttrs: Record<string, unknown> = { ...cellNode.attrs };
        for (const key of CELL_STYLE_ATTR_KEYS) {
          nextAttrs[key] = patCell.cellAttrs[key] ?? null;
        }
        if (cellNode.textContent.length === 0) {
          if (nextAttrs.color == null && patCell.text.textStyle.color != null) {
            nextAttrs.color = patCell.text.textStyle.color;
          }
          if (
            nextAttrs.fontSize == null &&
            patCell.text.textStyle.fontSize != null
          ) {
            nextAttrs.fontSize = patCell.text.textStyle.fontSize;
          }
        }

        const nextCellType = patCell.isHeaderCell
          ? (schema.nodes.tableHeader ?? cellNode.type)
          : (schema.nodes.tableCell ?? cellNode.type);

        tr.setNodeMarkup(tr.mapping.map(cellPos), nextCellType, nextAttrs);
        applyInlineMarksToRange(
          tr,
          schema,
          cellPos + 1,
          cellPos + cellNode.nodeSize - 1,
          patCell.text,
        );
        applyBlockFormatInsideCell(tr, schema, cellPos, cellNode, patCell.block);
      }

      if (
        tableFormat.isFullRowSelection &&
        selection instanceof CellSelection &&
        left === 0 &&
        right === map.width
      ) {
        table.forEach((rowNode, rowOffset, rIndex) => {
          if (rIndex < top || rIndex >= bottom) return;
          const level =
            tableFormat.rowHeaderLevels[(rIndex - top) % tableFormat.rows] ??
            null;
          if (normaliseTableHeaderLevel(rowNode.attrs.headerLevel) !== level) {
            tr.setNodeMarkup(tr.mapping.map(tableStart + rowOffset), undefined, {
              ...rowNode.attrs,
              headerLevel: level,
            });
          }
        });
      }

      if (selection instanceof CellSelection) {
        const nextAnchor = tr.doc.resolve(
          tr.mapping.map(selection.$anchorCell.pos, -1),
        );
        const nextHead = tr.doc.resolve(
          tr.mapping.map(selection.$headCell.pos, -1),
        );
        tr.setSelection(new CellSelection(nextAnchor, nextHead));
      } else if (selection.empty) {
        tr.setStoredMarks(
          buildMarksFromCopiedText(schema, tableFormat.cells[0]![0]!.text),
        );
      }
    } else {
      for (const { offset, node: cellNode } of cells) {
        const cellPos = tableStart + offset;
        const nextAttrs: Record<string, unknown> = { ...cellNode.attrs };
        let cellAttrsChanged = false;

        if (cellNode.textContent.length === 0) {
          const desiredColor = copied.text.textStyle.color;
          const desiredSize = copied.text.textStyle.fontSize;
          if (normaliseOptionalString(cellNode.attrs.color) !== desiredColor) {
            nextAttrs.color = desiredColor;
            cellAttrsChanged = true;
          }
          if (normaliseOptionalString(cellNode.attrs.fontSize) !== desiredSize) {
            nextAttrs.fontSize = desiredSize;
            cellAttrsChanged = true;
          }
        } else {
          if (cellNode.attrs.color != null) {
            nextAttrs.color = null;
            cellAttrsChanged = true;
          }
          if (cellNode.attrs.fontSize != null) {
            nextAttrs.fontSize = null;
            cellAttrsChanged = true;
          }
        }

        if (cellNode.attrs.textAlign != null) {
          const nextCellAlign = copied.block.textAlign ?? null;
          if (normaliseOptionalString(cellNode.attrs.textAlign) !== nextCellAlign) {
            nextAttrs.textAlign = nextCellAlign;
            cellAttrsChanged = true;
          }
        }

        if (cellAttrsChanged) {
          tr.setNodeMarkup(tr.mapping.map(cellPos), undefined, nextAttrs);
        }

        applyInlineMarksToRange(
          tr,
          schema,
          cellPos + 1,
          cellPos + cellNode.nodeSize - 1,
          copied.text,
        );
        applyBlockFormatInsideCell(tr, schema, cellPos, cellNode, copied.block);
      }

      if (selection instanceof CellSelection) {
        const nextAnchor = tr.doc.resolve(
          tr.mapping.map(selection.$anchorCell.pos, -1),
        );
        const nextHead = tr.doc.resolve(
          tr.mapping.map(selection.$headCell.pos, -1),
        );
        tr.setSelection(new CellSelection(nextAnchor, nextHead));
      }
    }
  } else if (selection.empty) {
    const word = findWordRangeAtCaret(selection.$from);
    if (word) {
      applyInlineMarksToRange(tr, schema, word.from, word.to, copied.text);
    }
    tr.setStoredMarks(buildMarksFromCopiedText(schema, copied.text));

    const { $from } = selection;
    if ($from.depth >= 1) {
      applyBlockFormatToNode(
        tr,
        schema,
        $from.before($from.depth),
        $from.parent,
        copied.block,
        true,
      );
    }
  } else {
    applyInlineMarksToRange(
      tr,
      schema,
      selection.from,
      selection.to,
      copied.text,
    );

    const coversFullBlocks =
      !selection.$from.sameParent(selection.$to) ||
      (selection.$from.parentOffset === 0 &&
        selection.$to.parentOffset === selection.$to.parent.content.size);

    if (coversFullBlocks) {
      const blocks: Array<{ pos: number; node: PMNode }> = [];
      state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
        if (node.type.name === "paragraph" || node.type.name === "heading") {
          blocks.push({ pos, node });
          return false;
        }
        return undefined;
      });
      for (const blockItem of blocks) {
        applyBlockFormatToNode(
          tr,
          schema,
          blockItem.pos,
          blockItem.node,
          copied.block,
          true,
        );
      }
    }
  }

  if (options?.exitAfterApply) {
    tr.setMeta(FORMAT_PAINTER_KEY, {
      mode: "idle",
      copied,
    } satisfies FormatPainterState);
  }

  if (tr.docChanged || tr.storedMarksSet || options?.exitAfterApply) {
    view.dispatch(tr.scrollIntoView());
    return true;
  }
  return false;
}

export function getFormatPainterState(state: EditorState): FormatPainterState {
  return FORMAT_PAINTER_KEY.getState(state) ?? INITIAL_PAINTER_STATE;
}

export function isFormatPainterActive(editor: Editor | null): boolean {
  if (!editor) return false;
  return getFormatPainterState(editor.state).mode !== "idle";
}

export function activateFormatPainter(
  editor: Editor | null,
  mode: "once" | "locked",
  options?: { reuseExistingIfActive?: boolean },
): boolean {
  if (!editor || !editor.isEditable) return false;
  const existing = getFormatPainterState(editor.state);
  const copied =
    options?.reuseExistingIfActive &&
    existing.copied !== null &&
    existing.mode !== "idle"
      ? existing.copied
      : captureFormatFromState(editor.state);

  editor.view.dispatch(
    editor.state.tr.setMeta(FORMAT_PAINTER_KEY, {
      mode,
      copied,
    } satisfies FormatPainterState),
  );
  if (!editor.isFocused) {
    editor.view.focus();
  }
  return true;
}

export function copyFormatOnly(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) return false;
  const copied = captureFormatFromState(editor.state);
  editor.view.dispatch(
    editor.state.tr.setMeta(FORMAT_PAINTER_KEY, {
      mode: "idle",
      copied,
    } satisfies FormatPainterState),
  );
  const locale =
    typeof document !== "undefined" && document.documentElement.lang === "vi"
      ? "vi"
      : "en";
  toast.success(translate(locale, "editor.formatCopied"));
  return true;
}

export function cancelFormatPainter(editor: Editor | null): boolean {
  if (!editor) return false;
  const existing = getFormatPainterState(editor.state);
  if (existing.mode === "idle") return false;
  editor.view.dispatch(
    editor.state.tr.setMeta(FORMAT_PAINTER_KEY, {
      mode: "idle",
      copied: existing.copied,
    } satisfies FormatPainterState),
  );
  return true;
}

export function applyCopiedFormat(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) return false;
  const state = getFormatPainterState(editor.state);
  if (!state.copied) return false;
  return applyFormatToView(editor.view, state.copied, {
    exitAfterApply: state.mode === "once",
  });
}

export function applyFormatPainterIfActive(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) return false;
  const state = getFormatPainterState(editor.state);
  if (state.mode === "idle" || !state.copied) return false;
  return applyFormatToView(editor.view, state.copied, {
    exitAfterApply: state.mode === "once",
  });
}

/**
 * Word/Google Docs-style Format Painter supporting single-use click mode,
 * double-click locked mode, `Escape` cancel, and `Ctrl+Alt+C` / `Ctrl+Alt+V`
 * keyboard shortcuts across both prose text and table cells/rows/columns.
 */
export const FormatPainter = Extension.create({
  name: "formatPainter",
  priority: 200,

  addKeyboardShortcuts() {
    const handleCopy = () => copyFormatOnly(this.editor);
    const handleApply = () => applyCopiedFormat(this.editor);

    return {
      "Mod-Alt-c": handleCopy,
      "Mod-Alt-C": handleCopy,
      "Mod-Alt-v": handleApply,
      "Mod-Alt-V": handleApply,
      Escape: () => {
        if (!isFormatPainterActive(this.editor)) return false;
        return cancelFormatPainter(this.editor);
      },
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin<FormatPainterState>({
        key: FORMAT_PAINTER_KEY,
        state: {
          init: () => INITIAL_PAINTER_STATE,
          apply(tr, value) {
            const meta = tr.getMeta(FORMAT_PAINTER_KEY) as
              | FormatPainterState
              | undefined;
            return meta ?? value;
          },
        },
        props: {
          attributes(state): Record<string, string> {
            const painter = getFormatPainterState(state);
            if (!editor.isEditable || painter.mode === "idle") {
              return {};
            }
            return {
              class: "wikihub-format-painter-active",
              "data-format-painter": painter.mode,
            };
          },
        },
        view(editorView) {
          let pointerDownInEditor = false;
          let applyTimer: number | null = null;

          const clearApplyTimer = () => {
            if (applyTimer !== null) {
              window.clearTimeout(applyTimer);
              applyTimer = null;
            }
          };

          const onDomMouseDown = (event: MouseEvent) => {
            if (!editorView.editable || event.button !== 0) return;
            if (getFormatPainterState(editorView.state).mode === "idle") return;

            if (
              event.defaultPrevented &&
              !(
                event.shiftKey &&
                editorView.state.selection instanceof CellSelection
              )
            ) {
              return;
            }

            const target =
              event.target instanceof Element
                ? event.target
                : event.target instanceof Node
                  ? event.target.parentElement
                  : null;
            if (
              target?.closest(
                '[contenteditable="false"], .column-resize-handle, button',
              )
            ) {
              return;
            }

            pointerDownInEditor = true;
          };

          const onWindowMouseUp = () => {
            if (!pointerDownInEditor) return;
            pointerDownInEditor = false;

            // Run on the next macrotask so ProseMirror and TableCellDragSelection
            // finish finalizing the clicked/dragged selection before painting.
            clearApplyTimer();
            applyTimer = window.setTimeout(() => {
              applyTimer = null;
              if (editorView.isDestroyed || !editorView.editable) return;
              const painter = getFormatPainterState(editorView.state);
              if (painter.mode === "idle" || !painter.copied) return;
              applyFormatToView(editorView, painter.copied, {
                exitAfterApply: painter.mode === "once",
              });
            }, 0);
          };

          const onWindowKeyDown = (event: KeyboardEvent) => {
            if (
              event.key === "Escape" &&
              !editorView.isDestroyed &&
              getFormatPainterState(editorView.state).mode !== "idle"
            ) {
              cancelFormatPainter(editor);
            }
          };

          editorView.dom.addEventListener("mousedown", onDomMouseDown);
          window.addEventListener("mouseup", onWindowMouseUp);
          window.addEventListener("keydown", onWindowKeyDown);

          return {
            destroy() {
              clearApplyTimer();
              editorView.dom.removeEventListener("mousedown", onDomMouseDown);
              window.removeEventListener("mouseup", onWindowMouseUp);
              window.removeEventListener("keydown", onWindowKeyDown);
            },
          };
        },
      }),
    ];
  },
});
