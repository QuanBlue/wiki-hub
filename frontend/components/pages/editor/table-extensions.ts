import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import { Extension } from "@tiptap/core";
import { joinForward } from "@tiptap/pm/commands";
import {
  Fragment,
  type Node as PMNode,
  type NodeType,
  type ResolvedPos,
  type Schema,
  Slice,
} from "@tiptap/pm/model";
import {
  type EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from "@tiptap/pm/state";
import { joinPoint, Transform } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  CellSelection,
  columnIsHeader,
  handlePaste as pmTableHandlePaste,
  isInTable,
  rowIsHeader,
  selectedRect,
  TableMap,
  tableNodeTypes,
} from "@tiptap/pm/tables";
import { type Editor } from "@tiptap/react";

const NO_BORDER_VALUE = "0px solid transparent";

function isNoBorderValue(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim().toLowerCase();
  return (
    trimmed === "none" ||
    trimmed === "0" ||
    trimmed.startsWith("0px") ||
    trimmed.includes(" none")
  );
}

function parseUniformBorder(element: HTMLElement): string | null {
  const shorthand = element.style.getPropertyValue("border").trim();
  if (shorthand) return shorthand;
  if (
    element.style.borderStyle === "none" ||
    element.style.borderWidth === "0px"
  ) {
    return NO_BORDER_VALUE;
  }
  return null;
}

function parseSideBorder(
  element: HTMLElement,
  side: "top" | "right" | "bottom" | "left",
): string | null {
  if (parseUniformBorder(element)) return null;
  const value = element.style.getPropertyValue(`border-${side}`).trim();
  if (value) return value;
  const styleProp = element.style
    .getPropertyValue(`border-${side}-style`)
    .trim();
  const widthProp = element.style
    .getPropertyValue(`border-${side}-width`)
    .trim();
  if (styleProp === "none" || widthProp === "0px") return NO_BORDER_VALUE;
  return null;
}

const tableCellFormattingAttributes = {
  backgroundColor: {
    default: null,
    parseHTML: (element: HTMLElement) => element.style.backgroundColor || null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.backgroundColor
        ? { style: `background-color: ${attributes.backgroundColor}` }
        : {},
  },
  textAlign: {
    default: null,
    parseHTML: (element: HTMLElement) => element.style.textAlign || null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.textAlign ? { style: `text-align: ${attributes.textAlign}` } : {},
  },
  color: {
    default: null,
    parseHTML: (element: HTMLElement) => element.style.color || null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.color ? { style: `color: ${attributes.color}` } : {},
  },
  fontSize: {
    default: null,
    parseHTML: (element: HTMLElement) => element.style.fontSize || null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {},
  },
  widthPercent: {
    default: null,
    parseHTML: (element: HTMLElement) => {
      const value = element.style.width.trim();
      return value.endsWith("%") ? value : null;
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.widthPercent
        ? { style: `width: ${attributes.widthPercent}` }
        : {},
  },
  verticalAlign: {
    default: null,
    parseHTML: (element: HTMLElement) => element.style.verticalAlign || null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.verticalAlign
        ? { style: `vertical-align: ${attributes.verticalAlign}` }
        : {},
  },
  border: {
    default: null,
    parseHTML: (element: HTMLElement) => parseUniformBorder(element),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.border ? { style: `border: ${attributes.border}` } : {},
  },
  borderTop: {
    default: null,
    parseHTML: (element: HTMLElement) => parseSideBorder(element, "top"),
    renderHTML: (attributes: Record<string, unknown>) =>
      !attributes.border && attributes.borderTop
        ? { style: `border-top: ${attributes.borderTop}` }
        : {},
  },
  borderRight: {
    default: null,
    parseHTML: (element: HTMLElement) => parseSideBorder(element, "right"),
    renderHTML: (attributes: Record<string, unknown>) =>
      !attributes.border && attributes.borderRight
        ? { style: `border-right: ${attributes.borderRight}` }
        : {},
  },
  borderBottom: {
    default: null,
    parseHTML: (element: HTMLElement) => parseSideBorder(element, "bottom"),
    renderHTML: (attributes: Record<string, unknown>) =>
      !attributes.border && attributes.borderBottom
        ? { style: `border-bottom: ${attributes.borderBottom}` }
        : {},
  },
  borderLeft: {
    default: null,
    parseHTML: (element: HTMLElement) => parseSideBorder(element, "left"),
    renderHTML: (attributes: Record<string, unknown>) =>
      !attributes.border && attributes.borderLeft
        ? { style: `border-left: ${attributes.borderLeft}` }
        : {},
  },
  diagonalDown: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute("data-diagonal-down") || null,
    renderHTML: (attributes: Record<string, unknown>) => {
      if (typeof attributes.diagonalDown !== "string" || !attributes.diagonalDown)
        return {};
      const parsed = parseBorderDeclaration(attributes.diagonalDown);
      const halfWidth = parsed
        ? Math.max(0.75, Number.parseFloat(parsed.width) / 2)
        : 0.75;
      const color = parsed?.color ?? DEFAULT_BORDER_COLOR;
      return {
        "data-diagonal-down": attributes.diagonalDown,
        style: `--wh-diag-down-color: ${color}; --wh-diag-down-width: ${halfWidth}px`,
      };
    },
  },
  diagonalUp: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute("data-diagonal-up") || null,
    renderHTML: (attributes: Record<string, unknown>) => {
      if (typeof attributes.diagonalUp !== "string" || !attributes.diagonalUp)
        return {};
      const parsed = parseBorderDeclaration(attributes.diagonalUp);
      const halfWidth = parsed
        ? Math.max(0.75, Number.parseFloat(parsed.width) / 2)
        : 0.75;
      const color = parsed?.color ?? DEFAULT_BORDER_COLOR;
      return {
        "data-diagonal-up": attributes.diagonalUp,
        style: `--wh-diag-up-color: ${color}; --wh-diag-up-width: ${halfWidth}px`,
      };
    },
  },
  colHeader: {
    default: false,
    parseHTML: (element: HTMLElement) => {
      const value = element.getAttribute("data-header-col");
      return value === "true" || value === "1";
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.colHeader ? { "data-header-col": "true" } : {},
  },
};

export const TableCellWithBackground = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...tableCellFormattingAttributes,
    };
  },
});
export const TableHeaderWithBackground = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...tableCellFormattingAttributes,
    };
  },
});

export type TableBorderScope = "table" | "cells";
export type TableBorderPlacement =
  | "bottom"
  | "top"
  | "left"
  | "right"
  | "none"
  | "all"
  | "outer"
  | "inside"
  | "inside-horizontal"
  | "inside-vertical"
  | "diagonal-down"
  | "diagonal-up";
export type TableBorderStyle =
  | "solid"
  | "dotted"
  | "dashed"
  | "double"
  | "groove"
  | "ridge"
  | "inset"
  | "outset";
export type TableBorderWidth = "1px" | "2px" | "3px" | "4px";

export type TableBorderConfig = {
  placement: TableBorderPlacement;
  style: TableBorderStyle;
  width: TableBorderWidth;
  color: string;
};

const DEFAULT_BORDER_COLOR = "var(--border-strong)";

const BORDER_STYLE_RE =
  /^(\d+(?:\.\d+)?px)\s+(solid|dotted|dashed|double|groove|ridge|inset|outset)\s+(.+)$/i;

function parseBorderDeclaration(raw: string | null | undefined): {
  width: TableBorderWidth;
  style: TableBorderStyle;
  color: string;
} | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || isNoBorderValue(trimmed)) return null;
  const match = trimmed.match(BORDER_STYLE_RE);
  if (!match) return null;
  const px = Math.round(Number.parseFloat(match[1]!));
  const width: TableBorderWidth =
    px >= 4 ? "4px" : px === 3 ? "3px" : px === 2 ? "2px" : "1px";
  const style = match[2]!.toLowerCase() as TableBorderStyle;
  const color = match[3]!.trim();
  return { width, style, color };
}

export function hasMultiCellSelection(editor: Editor | null): boolean {
  if (!editor) return false;
  const sel = editor.state.selection as unknown as {
    $anchorCell?: { pos: number };
    $headCell?: { pos: number };
  };
  return Boolean(
    sel.$anchorCell &&
      sel.$headCell &&
      sel.$anchorCell.pos !== sel.$headCell.pos,
  );
}

export function getSelectedCellCount(editor: Editor | null): number {
  if (!editor) return 0;
  const { selection } = editor.state;
  if (selection instanceof CellSelection) {
    let count = 0;
    selection.forEachCell(() => {
      count += 1;
    });
    return count;
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const role = $from.node(depth).type.spec.tableRole;
    if (role === "cell" || role === "header_cell") return 1;
  }
  return 0;
}

export function readTableBorderConfig(editor: Editor | null): TableBorderConfig {
  const fallback: TableBorderConfig = {
    placement: "all",
    style: "solid",
    width: "1px",
    color: DEFAULT_BORDER_COLOR,
  };
  if (!editor) return fallback;

  const { $from } = editor.state.selection;
  let cellAttrs: Record<string, unknown> | null = null;
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
      cellAttrs = node.attrs;
      break;
    }
  }
  if (!cellAttrs) return fallback;

  const border = typeof cellAttrs.border === "string" ? cellAttrs.border : null;
  const borderTop =
    typeof cellAttrs.borderTop === "string" ? cellAttrs.borderTop : null;
  const borderRight =
    typeof cellAttrs.borderRight === "string" ? cellAttrs.borderRight : null;
  const borderBottom =
    typeof cellAttrs.borderBottom === "string" ? cellAttrs.borderBottom : null;
  const borderLeft =
    typeof cellAttrs.borderLeft === "string" ? cellAttrs.borderLeft : null;
  const diagonalDown =
    typeof cellAttrs.diagonalDown === "string" ? cellAttrs.diagonalDown : null;
  const diagonalUp =
    typeof cellAttrs.diagonalUp === "string" ? cellAttrs.diagonalUp : null;

  if (isNoBorderValue(border)) {
    const diagParsed =
      parseBorderDeclaration(diagonalDown) ?? parseBorderDeclaration(diagonalUp);
    if (diagParsed) {
      return {
        placement: diagonalDown ? "diagonal-down" : "diagonal-up",
        ...diagParsed,
      };
    }
    return { ...fallback, placement: "none" };
  }

  const parsedUniform = parseBorderDeclaration(border);
  if (parsedUniform) {
    return { placement: "all", ...parsedUniform };
  }

  const sides = [borderTop, borderRight, borderBottom, borderLeft];
  const parsedSide = sides
    .map((s) => parseBorderDeclaration(s))
    .find((p) => p !== null);

  if (parsedSide) {
    const hasTop = !isNoBorderValue(borderTop) && borderTop !== null;
    const hasRight = !isNoBorderValue(borderRight) && borderRight !== null;
    const hasBottom = !isNoBorderValue(borderBottom) && borderBottom !== null;
    const hasLeft = !isNoBorderValue(borderLeft) && borderLeft !== null;
    let placement: TableBorderPlacement = "outer";
    if (hasBottom && !hasTop && !hasLeft && !hasRight) placement = "bottom";
    else if (hasTop && !hasBottom && !hasLeft && !hasRight) placement = "top";
    else if (hasLeft && !hasTop && !hasBottom && !hasRight) placement = "left";
    else if (hasRight && !hasTop && !hasBottom && !hasLeft) placement = "right";
    else if ((hasTop || hasBottom) && !hasLeft && !hasRight)
      placement = "inside-horizontal";
    else if ((hasLeft || hasRight) && !hasTop && !hasBottom)
      placement = "inside-vertical";
    return { placement, ...parsedSide };
  }

  if (sides.some((s) => isNoBorderValue(s))) {
    return { ...fallback, placement: "outer" };
  }

  return fallback;
}

function expandCellSides(attrs: Record<string, unknown>): {
  borderTop: string | null;
  borderRight: string | null;
  borderBottom: string | null;
  borderLeft: string | null;
} {
  const uniform = typeof attrs.border === "string" ? attrs.border : null;
  if (uniform) {
    return {
      borderTop: uniform,
      borderRight: uniform,
      borderBottom: uniform,
      borderLeft: uniform,
    };
  }
  return {
    borderTop: typeof attrs.borderTop === "string" ? attrs.borderTop : null,
    borderRight:
      typeof attrs.borderRight === "string" ? attrs.borderRight : null,
    borderBottom:
      typeof attrs.borderBottom === "string" ? attrs.borderBottom : null,
    borderLeft: typeof attrs.borderLeft === "string" ? attrs.borderLeft : null,
  };
}

export function applyTableBorder(
  editor: Editor | null,
  scope: TableBorderScope,
  config: TableBorderConfig | "reset",
): boolean {
  if (!editor) return false;

  return editor
    .chain()
    .command(({ state, tr, dispatch }) => {
      const { selection } = state;
      const { $from, $to } = selection;

      let tableDepth = -1;
      for (let depth = $from.depth; depth >= 1; depth -= 1) {
        if ($from.node(depth).type.name === "table") {
          tableDepth = depth;
          break;
        }
      }
      if (tableDepth < 0) return false;

      const tableNode = $from.node(tableDepth);
      const tableStart = $from.before(tableDepth) + 1;
      const map = TableMap.get(tableNode);

      const targetOffsets = new Set<number>();
      let bounds = {
        top: 0,
        bottom: map.height,
        left: 0,
        right: map.width,
      };

      if (scope === "table") {
        for (const offset of map.map) {
          targetOffsets.add(offset);
        }
      } else {
        const cellSel = selection as unknown as {
          $anchorCell?: { pos: number };
          $headCell?: { pos: number };
        };
        if (cellSel.$anchorCell && cellSel.$headCell) {
          const rect = map.rectBetween(
            cellSel.$anchorCell.pos - tableStart,
            cellSel.$headCell.pos - tableStart,
          );
          bounds = rect;
          for (const offset of map.cellsInRect(rect)) {
            targetOffsets.add(offset);
          }
        } else {
          let minTop = map.height;
          let maxBottom = 0;
          let minLeft = map.width;
          let maxRight = 0;
          const seen = new Set<number>();
          for (const offset of map.map) {
            if (seen.has(offset)) continue;
            seen.add(offset);
            const cellNode = tableNode.nodeAt(offset);
            if (!cellNode) continue;
            const cellPos = tableStart + offset;
            const cellEnd = cellPos + cellNode.nodeSize - 1;
            const matches = selection.empty
              ? $from.pos >= cellPos && $from.pos <= cellEnd + 1
              : $from.pos <= cellEnd && $to.pos >= cellPos + 1;
            if (matches) {
              targetOffsets.add(offset);
              const r = map.findCell(offset);
              minTop = Math.min(minTop, r.top);
              maxBottom = Math.max(maxBottom, r.bottom);
              minLeft = Math.min(minLeft, r.left);
              maxRight = Math.max(maxRight, r.right);
            }
          }
          if (targetOffsets.size > 0) {
            bounds = {
              top: minTop,
              bottom: maxBottom,
              left: minLeft,
              right: maxRight,
            };
          }
        }
      }

      if (targetOffsets.size === 0) return false;

      const value =
        config === "reset"
          ? null
          : `${config.width} ${config.style} ${config.color}`;

      // For diagonal toggles, check if every target cell already has the exact same diagonal.
      const allHaveDiagonalDown =
        config !== "reset" &&
        config.placement === "diagonal-down" &&
        Array.from(targetOffsets).every(
          (offset) => tableNode.nodeAt(offset)?.attrs.diagonalDown === value,
        );
      const allHaveDiagonalUp =
        config !== "reset" &&
        config.placement === "diagonal-up" &&
        Array.from(targetOffsets).every(
          (offset) => tableNode.nodeAt(offset)?.attrs.diagonalUp === value,
        );

      for (const offset of targetOffsets) {
        const cellNode = tableNode.nodeAt(offset);
        if (!cellNode) continue;
        const r = map.findCell(offset);

        let borderAttrs: Record<string, string | null>;
        if (config === "reset") {
          borderAttrs = {
            border: null,
            borderTop: null,
            borderRight: null,
            borderBottom: null,
            borderLeft: null,
            diagonalDown: null,
            diagonalUp: null,
          };
        } else if (config.placement === "none") {
          borderAttrs = {
            border: NO_BORDER_VALUE,
            borderTop: null,
            borderRight: null,
            borderBottom: null,
            borderLeft: null,
            diagonalDown: null,
            diagonalUp: null,
          };
        } else if (config.placement === "all") {
          borderAttrs = {
            border: value,
            borderTop: null,
            borderRight: null,
            borderBottom: null,
            borderLeft: null,
          };
        } else if (config.placement === "outer") {
          borderAttrs = {
            border: null,
            borderTop: r.top === bounds.top ? value : NO_BORDER_VALUE,
            borderRight: r.right === bounds.right ? value : NO_BORDER_VALUE,
            borderBottom: r.bottom === bounds.bottom ? value : NO_BORDER_VALUE,
            borderLeft: r.left === bounds.left ? value : NO_BORDER_VALUE,
          };
        } else if (config.placement === "inside") {
          borderAttrs = {
            border: null,
            borderTop: r.top > bounds.top ? value : NO_BORDER_VALUE,
            borderRight: r.right < bounds.right ? value : NO_BORDER_VALUE,
            borderBottom: r.bottom < bounds.bottom ? value : NO_BORDER_VALUE,
            borderLeft: r.left > bounds.left ? value : NO_BORDER_VALUE,
          };
        } else if (config.placement === "inside-horizontal") {
          borderAttrs = {
            border: null,
            borderTop: r.top > bounds.top ? value : NO_BORDER_VALUE,
            borderRight: NO_BORDER_VALUE,
            borderBottom: r.bottom < bounds.bottom ? value : NO_BORDER_VALUE,
            borderLeft: NO_BORDER_VALUE,
          };
        } else if (config.placement === "inside-vertical") {
          borderAttrs = {
            border: null,
            borderTop: NO_BORDER_VALUE,
            borderRight: r.right < bounds.right ? value : NO_BORDER_VALUE,
            borderBottom: NO_BORDER_VALUE,
            borderLeft: r.left > bounds.left ? value : NO_BORDER_VALUE,
          };
        } else if (config.placement === "bottom") {
          if (r.bottom !== bounds.bottom) continue;
          const sides = expandCellSides(cellNode.attrs);
          borderAttrs = {
            border: null,
            ...sides,
            borderBottom: value,
          };
        } else if (config.placement === "top") {
          if (r.top !== bounds.top) continue;
          const sides = expandCellSides(cellNode.attrs);
          borderAttrs = {
            border: null,
            ...sides,
            borderTop: value,
          };
        } else if (config.placement === "left") {
          if (r.left !== bounds.left) continue;
          const sides = expandCellSides(cellNode.attrs);
          borderAttrs = {
            border: null,
            ...sides,
            borderLeft: value,
          };
        } else if (config.placement === "right") {
          if (r.right !== bounds.right) continue;
          const sides = expandCellSides(cellNode.attrs);
          borderAttrs = {
            border: null,
            ...sides,
            borderRight: value,
          };
        } else if (config.placement === "diagonal-down") {
          borderAttrs = {
            diagonalDown: allHaveDiagonalDown ? null : value,
          };
        } else {
          borderAttrs = {
            diagonalUp: allHaveDiagonalUp ? null : value,
          };
        }

        tr.setNodeMarkup(tableStart + offset, undefined, {
          ...cellNode.attrs,
          ...borderAttrs,
        });
      }

      if (dispatch && tr.docChanged) dispatch(tr);
      return true;
    })
    .run();
}

function normaliseTableRowHeight(value: unknown): number | null {
  const height = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(height) && height >= 32 && height <= 2000
    ? Math.round(height)
    : null;
}

export type TableHeaderLevel = 1 | 2 | null;

export function normaliseTableHeaderLevel(value: unknown): TableHeaderLevel {
  if (value === 1 || value === "1") return 1;
  if (value === 2 || value === "2") return 2;
  return null;
}

export const TableRowWithHeight = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      height: {
        default: null,
        parseHTML: (element) => normaliseTableRowHeight(element.style.height),
        renderHTML: (attributes) => {
          const height = normaliseTableRowHeight(attributes.height);
          return height ? { style: `height: ${height}px` } : {};
        },
      },
      headerLevel: {
        default: null,
        parseHTML: (element) =>
          normaliseTableHeaderLevel(element.getAttribute("data-header-level")),
        renderHTML: (attributes) => {
          const level = normaliseTableHeaderLevel(attributes.headerLevel);
          return level ? { "data-header-level": String(level) } : {};
        },
      },
    };
  },

  // Rendering rows through a node view lets TableRowResize preview a drag by
  // writing `<tr>.style.height` directly, the way TableColumnResize previews
  // on `<col>.style.width`. Without `ignoreMutation`, ProseMirror's DOM
  // observer would see that style change (it is the very thing `height` parses
  // from) as an unexpected edit and redraw the row back. Previewing in the DOM
  // rather than dispatching per frame is what keeps the drag smooth: every
  // transaction re-serialises the whole document through onTransaction and
  // re-renders the live preview.
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("tr");
      const applyRowAttrs = (source: typeof node) => {
        const height = normaliseTableRowHeight(source.attrs.height);
        dom.style.height = height ? `${height}px` : "";
        const level = normaliseTableHeaderLevel(source.attrs.headerLevel);
        if (level) dom.setAttribute("data-header-level", String(level));
        else dom.removeAttribute("data-header-level");
      };
      applyRowAttrs(node);
      return {
        dom,
        contentDOM: dom,
        // Only the row's own attributes are ignored; child mutations still
        // have to reach ProseMirror so typing inside cells is read normally.
        ignoreMutation: (mutation) =>
          mutation.type === "attributes" && mutation.target === dom,
        update: (updated) => {
          if (updated.type !== node.type) return false;
          applyRowAttrs(updated);
          return true;
        },
      };
    };
  },
});

// Keep these grab zones thin: a wide band along every cell edge swallows the
// mousedown of a text-selection drag and turns it into a row/column resize.
const TABLE_ROW_RESIZE_ZONE = 3;
const TABLE_COLUMN_RESIZE_ZONE = 4;
export const TABLE_CELL_MIN_WIDTH = 48;
const TABLE_ROW_MIN_HEIGHT = 32;

const BORDER_ATTR_KEYS = [
  "border",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
] as const;

function uniformTextStyleAttr(
  cell: PMNode,
  attr: "color" | "fontSize",
): string | null {
  let seen: string | null = null;
  let mismatch = false;
  cell.descendants((node) => {
    if (mismatch) return false;
    if (!node.isText || !node.text || !node.text.trim()) return;
    const mark = node.marks.find((item) => item.type.name === "textStyle");
    const raw = mark?.attrs?.[attr];
    const value = typeof raw === "string" && raw ? raw : null;
    if (!value) {
      mismatch = true;
      return false;
    }
    if (seen === null) {
      seen = value;
    } else if (seen !== value) {
      mismatch = true;
      return false;
    }
  });
  return mismatch ? null : seen;
}

function inheritedCellAttrs(
  refCell: PMNode | null,
  copyStyle: boolean,
  widthAttrs: { colwidth: number[] | null; widthPercent: string | null },
): Record<string, unknown> {
  const attrs: Record<string, unknown> = {
    colspan: 1,
    rowspan: 1,
    colwidth: widthAttrs.colwidth,
    widthPercent: widthAttrs.widthPercent,
    diagonalDown: null,
    diagonalUp: null,
    colHeader: false,
  };
  if (refCell) {
    for (const key of BORDER_ATTR_KEYS) {
      if (refCell.attrs[key] !== undefined) {
        attrs[key] = refCell.attrs[key];
      }
    }
    if (copyStyle) {
      attrs.backgroundColor = refCell.attrs.backgroundColor ?? null;
      attrs.textAlign = refCell.attrs.textAlign ?? null;
      attrs.verticalAlign = refCell.attrs.verticalAlign ?? null;
      attrs.color =
        refCell.attrs.color ?? uniformTextStyleAttr(refCell, "color");
      attrs.fontSize =
        refCell.attrs.fontSize ?? uniformTextStyleAttr(refCell, "fontSize");
    }
  }
  return attrs;
}

function createFormattedEmptyCell(
  schema: Schema,
  cellType: NodeType,
  cellAttrs: Record<string, unknown>,
  refCell: PMNode | null,
  copyStyle: boolean,
): PMNode {
  if (copyStyle && refCell?.firstChild?.type === schema.nodes.paragraph) {
    const pAttrs: Record<string, unknown> = {};
    if (refCell.firstChild.attrs.textAlign != null) {
      pAttrs.textAlign = refCell.firstChild.attrs.textAlign;
    }
    if (Number(refCell.firstChild.attrs.indent) > 0) {
      pAttrs.indent = refCell.firstChild.attrs.indent;
    }
    const paragraph = schema.nodes.paragraph.create(
      Object.keys(pAttrs).length > 0 ? pAttrs : null,
    );
    return cellType.create(cellAttrs, paragraph);
  }
  return cellType.createAndFill(cellAttrs) ?? cellType.create(cellAttrs);
}

function readSavedTableColumnWidths(
  table: PMNode,
  map: TableMap,
): { hasColwidth: boolean; widths: Array<number | null> } {
  const widths: Array<number | null> = Array(map.width).fill(null);
  let hasColwidth = false;
  const seen = new Set<number>();
  for (const offset of map.map) {
    if (seen.has(offset)) continue;
    seen.add(offset);
    const cell = table.nodeAt(offset);
    if (!cell) continue;
    const colwidth = Array.isArray(cell.attrs.colwidth)
      ? (cell.attrs.colwidth as unknown[])
      : null;
    if (!colwidth) continue;
    const startCol = map.colCount(offset);
    const span = Math.max(1, Number(cell.attrs.colspan) || 1);
    for (let j = 0; j < span; j += 1) {
      const raw = Number(colwidth[j]);
      if (Number.isFinite(raw) && raw > 0 && startCol + j < map.width) {
        hasColwidth = true;
        if (widths[startCol + j] === null) {
          widths[startCol + j] = Math.max(
            TABLE_CELL_MIN_WIDTH,
            Math.round(raw),
          );
        }
      }
    }
  }
  return { hasColwidth, widths };
}

function parsePercentWidth(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.endsWith("%")) return null;
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function formatPercentWidth(value: number): string {
  return `${Number(value.toFixed(4))}%`;
}

function readSavedTableWidthPercents(
  table: PMNode,
  map: TableMap,
): { hasWidthPercent: boolean; percents: Array<number | null> } {
  const percents: Array<number | null> = Array(map.width).fill(null);
  let hasWidthPercent = false;
  const seen = new Set<number>();
  const spanning: Array<{ startCol: number; span: number; pct: number }> = [];
  for (const offset of map.map) {
    if (seen.has(offset)) continue;
    seen.add(offset);
    const cell = table.nodeAt(offset);
    if (!cell) continue;
    const pct = parsePercentWidth(cell.attrs.widthPercent);
    if (pct === null) continue;
    hasWidthPercent = true;
    const startCol = map.colCount(offset);
    const span = Math.max(1, Number(cell.attrs.colspan) || 1);
    if (span === 1 && startCol < map.width) {
      if (percents[startCol] === null) percents[startCol] = pct;
    } else {
      spanning.push({ startCol, span, pct });
    }
  }
  for (const { startCol, span, pct } of spanning) {
    const share = pct / span;
    for (let j = 0; j < span && startCol + j < map.width; j += 1) {
      if (percents[startCol + j] === null) {
        percents[startCol + j] = share;
      }
    }
  }
  return { hasWidthPercent, percents };
}

function insertTableRow(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  position: "before" | "after",
): boolean {
  if (!isInTable(state)) return false;
  if (!dispatch) return true;

  const rect = selectedRect(state);
  const { map, tableStart, table } = rect;
  const schema = table.type.schema;
  const types = tableNodeTypes(schema);
  const insertRow = position === "before" ? rect.top : rect.bottom;
  const sourceRow = position === "before" ? rect.top : rect.bottom - 1;
  const rowLevels = resolveTableRowHeaderLevels(table);

  let insideSpannedHeaderLevel: TableHeaderLevel = null;
  if (insertRow > 0 && insertRow < map.height) {
    const prevLevel = rowLevels[insertRow - 1] ?? null;
    if (prevLevel !== null) {
      for (
        let col = 0, index = map.width * insertRow;
        col < map.width;
        col += 1, index += 1
      ) {
        if (map.map[index] === map.map[index - map.width]) {
          insideSpannedHeaderLevel = prevLevel;
          break;
        }
      }
    }
  }

  let refRowIndex = sourceRow;
  let copyStyle = true;
  if (insideSpannedHeaderLevel === null && rowIsHeader(map, table, sourceRow)) {
    if (
      position === "after" &&
      insertRow < map.height &&
      !rowIsHeader(map, table, insertRow)
    ) {
      refRowIndex = insertRow;
    } else if (
      position === "before" &&
      insertRow > 0 &&
      !rowIsHeader(map, table, insertRow - 1)
    ) {
      refRowIndex = insertRow - 1;
    } else {
      copyStyle = false;
    }
  }

  const { hasColwidth, widths } = readSavedTableColumnWidths(table, map);
  const { hasWidthPercent, percents } = hasColwidth
    ? { hasWidthPercent: false, percents: [] as Array<number | null> }
    : readSavedTableWidthPercents(table, map);

  const tr = state.tr;
  let rowPos = tableStart;
  for (let i = 0; i < insertRow; i += 1) {
    rowPos += table.child(i).nodeSize;
  }

  const cells: PMNode[] = [];
  for (
    let col = 0, index = map.width * insertRow;
    col < map.width;
    col += 1, index += 1
  ) {
    if (
      insertRow > 0 &&
      insertRow < map.height &&
      map.map[index] === map.map[index - map.width]
    ) {
      const pos = map.map[index];
      const cell = table.nodeAt(pos);
      if (cell) {
        tr.setNodeMarkup(tableStart + pos, null, {
          ...cell.attrs,
          rowspan: (Number(cell.attrs.rowspan) || 1) + 1,
        });
        col += Math.max(1, Number(cell.attrs.colspan) || 1) - 1;
      }
      continue;
    }

    const refCell = table.nodeAt(map.map[refRowIndex * map.width + col]);
    const isColHeader = Boolean(refCell?.attrs.colHeader);
    const cellType =
      insideSpannedHeaderLevel !== null || isColHeader
        ? types.header_cell
        : copyStyle && refCell
          ? refCell.type
          : types.cell;
    const widthAttrs = hasColwidth
      ? {
          colwidth: [widths[col] ?? TABLE_CELL_MIN_WIDTH],
          widthPercent: null,
        }
      : hasWidthPercent
        ? {
            colwidth: null,
            widthPercent:
              percents[col] !== null ? formatPercentWidth(percents[col]!) : null,
          }
        : { colwidth: null, widthPercent: null };
    const cellAttrs = {
      ...inheritedCellAttrs(refCell, copyStyle, widthAttrs),
      colHeader: isColHeader,
    };
    cells.push(
      createFormattedEmptyCell(schema, cellType, cellAttrs, refCell, copyStyle),
    );
  }

  const refRowHeight = copyStyle
    ? (table.child(refRowIndex).attrs.height ?? null)
    : null;
  tr.insert(
    tr.mapping.map(rowPos),
    types.row.create(
      refRowHeight
        ? { height: refRowHeight, headerLevel: insideSpannedHeaderLevel }
        : { headerLevel: insideSpannedHeaderLevel },
      cells,
    ),
  );
  dispatch(tr);
  return true;
}

function insertTableColumn(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  position: "before" | "after",
): boolean {
  if (!isInTable(state)) return false;
  if (!dispatch) return true;

  const rect = selectedRect(state);
  const { map, tableStart, table } = rect;
  const schema = table.type.schema;
  const types = tableNodeTypes(schema);
  const insertCol = position === "before" ? rect.left : rect.right;
  const refCol = position === "before" ? rect.left : rect.right - 1;

  const { hasColwidth, widths } = readSavedTableColumnWidths(table, map);
  const { hasWidthPercent, percents } = hasColwidth
    ? { hasWidthPercent: false, percents: [] as Array<number | null> }
    : readSavedTableWidthPercents(table, map);

  const newColWidth = widths[refCol] ?? TABLE_CELL_MIN_WIDTH;
  const refPct = percents[refCol] ?? 100 / Math.max(1, map.width);
  const pctScale = 100 / (100 + refPct);

  const tr = state.tr;

  if (hasColwidth) {
    const seen = new Set<number>();
    for (const offset of map.map) {
      if (seen.has(offset)) continue;
      seen.add(offset);
      const cell = table.nodeAt(offset);
      if (!cell) continue;
      const startCol = map.colCount(offset);
      const span = Math.max(1, Number(cell.attrs.colspan) || 1);
      const existing = Array.isArray(cell.attrs.colwidth)
        ? (cell.attrs.colwidth as unknown[])
        : [];
      const needsFix =
        existing.length !== span ||
        existing.some((val) => !(Number(val) > 0));
      if (needsFix) {
        const resolved: number[] = [];
        for (let j = 0; j < span; j += 1) {
          const raw = Number(existing[j]);
          resolved.push(
            Number.isFinite(raw) && raw > 0
              ? Math.max(TABLE_CELL_MIN_WIDTH, Math.round(raw))
              : (widths[startCol + j] ?? TABLE_CELL_MIN_WIDTH),
          );
        }
        tr.setNodeMarkup(tableStart + offset, null, {
          ...cell.attrs,
          colwidth: resolved,
        });
      }
    }
  } else if (hasWidthPercent) {
    const seen = new Set<number>();
    for (const offset of map.map) {
      if (seen.has(offset)) continue;
      seen.add(offset);
      const cell = table.nodeAt(offset);
      if (!cell) continue;
      const startCol = map.colCount(offset);
      const span = Math.max(1, Number(cell.attrs.colspan) || 1);
      let rawPct = parsePercentWidth(cell.attrs.widthPercent);
      if (rawPct === null) {
        let sum = 0;
        let allKnown = true;
        for (let j = 0; j < span; j += 1) {
          const colPct = percents[startCol + j];
          if (colPct === null) {
            allKnown = false;
            break;
          }
          sum += colPct;
        }
        if (allKnown) rawPct = sum;
      }
      if (rawPct !== null) {
        tr.setNodeMarkup(tableStart + offset, null, {
          ...cell.attrs,
          widthPercent: formatPercentWidth(rawPct * pctScale),
        });
      }
    }
  }

  for (let row = 0; row < map.height; row += 1) {
    const index = row * map.width + insertCol;
    if (
      insertCol > 0 &&
      insertCol < map.width &&
      map.map[index - 1] === map.map[index]
    ) {
      const pos = map.map[index];
      const mappedPos = tr.mapping.map(tableStart + pos);
      const cell = tr.doc.nodeAt(mappedPos);
      if (cell) {
        const span = Math.max(1, Number(cell.attrs.colspan) || 1);
        const spliceAt = insertCol - map.colCount(pos);
        const nextAttrs: Record<string, unknown> = {
          ...cell.attrs,
          colspan: span + 1,
        };
        if (hasColwidth && Array.isArray(cell.attrs.colwidth)) {
          const nextColwidth = [...(cell.attrs.colwidth as number[])];
          nextColwidth.splice(spliceAt, 0, newColWidth);
          nextAttrs.colwidth = nextColwidth;
        } else if (!hasColwidth && hasWidthPercent) {
          const currentPct = parsePercentWidth(cell.attrs.widthPercent);
          if (currentPct !== null) {
            nextAttrs.widthPercent = formatPercentWidth(
              currentPct + refPct * pctScale,
            );
          }
        }
        tr.setNodeMarkup(mappedPos, null, nextAttrs);
        row += Math.max(1, Number(cell.attrs.rowspan) || 1) - 1;
      }
    } else {
      const refCell = table.nodeAt(map.map[row * map.width + refCol]);
      const copyStyle = !(
        map.height > 1 &&
        !rowIsHeader(map, table, row) &&
        columnIsHeader(map, table, refCol)
      );
      const cellType = copyStyle && refCell ? refCell.type : types.cell;
      const widthAttrs = hasColwidth
        ? { colwidth: [newColWidth], widthPercent: null }
        : hasWidthPercent
          ? {
              colwidth: null,
              widthPercent: formatPercentWidth(refPct * pctScale),
            }
          : { colwidth: null, widthPercent: null };
      const cellAttrs = inheritedCellAttrs(refCell, copyStyle, widthAttrs);
      const newCell = createFormattedEmptyCell(
        schema,
        cellType,
        cellAttrs,
        refCell,
        copyStyle,
      );
      const insertPos = map.positionAt(row, insertCol, table);
      tr.insert(tr.mapping.map(tableStart + insertPos), newCell);
    }
  }

  dispatch(tr);
  return true;
}

export const CustomTable = Table.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      addRowBefore:
        () =>
        ({ state, dispatch }) =>
          insertTableRow(state, dispatch, "before"),
      addRowAfter:
        () =>
        ({ state, dispatch }) =>
          insertTableRow(state, dispatch, "after"),
      addColumnBefore:
        () =>
        ({ state, dispatch }) =>
          insertTableColumn(state, dispatch, "before"),
      addColumnAfter:
        () =>
        ({ state, dispatch }) =>
          insertTableColumn(state, dispatch, "after"),
    };
  },
});

type TableColumnResizeState = {
  table: HTMLTableElement;
  tableNode: ReturnType<Editor["state"]["doc"]["nodeAt"]>;
  tableStart: number;
  leftColumn: number;
  startX: number;
  startLeftWidth: number;
  startTableWidth: number;
  widths: number[];
};

function tableContextAtCell(view: Editor["view"], cell: HTMLElement) {
  const $position = view.state.doc.resolve(view.posAtDOM(cell, 0));
  // A cell always sits inside a table, so the walk up always finds one.
  let depth = $position.depth;
  while ($position.node(depth).type.name !== "table") depth -= 1;
  const start = $position.start(depth);
  // table > row > cell: the cell sits two levels below the table.
  const cellOffset = $position.before(depth + 2) - start;
  return { node: $position.node(depth), start, cellOffset };
}

export function hoveredTableCellGridInfo(
  view: Editor["view"],
  cell: HTMLElement,
): {
  tableStart: number;
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
} | null {
  try {
    const { node, start, cellOffset } = tableContextAtCell(view, cell);
    const map = TableMap.get(node);
    const rect = map.findCell(cellOffset);
    return {
      tableStart: start,
      rowStart: rect.top,
      rowEnd: rect.bottom - 1,
      colStart: rect.left,
      colEnd: rect.right - 1,
    };
  } catch {
    return null;
  }
}

export function expandRowRangeForRowspans(
  map: TableMap,
  top: number,
  bottom: number,
): { top: number; bottom: number } {
  let minTop = Math.max(0, top);
  let maxBottom = Math.min(map.height, bottom);
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = minTop; r < maxBottom; r += 1) {
      for (let c = 0; c < map.width; c += 1) {
        const offset = map.map[r * map.width + c]!;
        const cellRect = map.findCell(offset);
        if (cellRect.top < minTop) {
          minTop = cellRect.top;
          changed = true;
        }
        if (cellRect.bottom > maxBottom) {
          maxBottom = cellRect.bottom;
          changed = true;
        }
      }
    }
  }
  return { top: minTop, bottom: maxBottom };
}

export function getTableRowHeaderLevel(
  editor: Editor | null,
): 1 | 2 | "mixed" | null {
  if (!editor || !isInTable(editor.state)) return null;
  const rect = selectedRect(editor.state);
  const expanded = expandRowRangeForRowspans(rect.map, rect.top, rect.bottom);
  const levels = resolveTableRowHeaderLevels(rect.table);
  let uniform: 1 | 2 | null | undefined;
  for (let r = expanded.top; r < expanded.bottom; r += 1) {
    const effective = levels[r] ?? null;
    if (uniform === undefined) {
      uniform = effective;
    } else if (uniform !== effective) {
      return "mixed";
    }
  }
  return uniform ?? null;
}

export function setTableRowHeaderLevel(
  editor: Editor | null,
  level: TableHeaderLevel,
): boolean {
  if (!editor || !isInTable(editor.state)) return false;
  const { state } = editor;
  const rect = selectedRect(state);
  const expanded = expandRowRangeForRowspans(rect.map, rect.top, rect.bottom);
  const { table, tableStart } = rect;
  const types = tableNodeTypes(table.type.schema);
  const tr = state.tr;

  table.forEach((rowNode, rowOffset, rowIndex) => {
    if (rowIndex < expanded.top || rowIndex >= expanded.bottom) return;
    const rowPos = tableStart + rowOffset;
    tr.setNodeMarkup(tr.mapping.map(rowPos), undefined, {
      ...rowNode.attrs,
      headerLevel: level,
    });
    rowNode.forEach((cellNode, cellOffset) => {
      const targetCellType =
        level !== null || Boolean(cellNode.attrs.colHeader)
          ? types.header_cell
          : types.cell;
      if (cellNode.type !== targetCellType) {
        const cellPos = rowPos + 1 + cellOffset;
        tr.setNodeMarkup(tr.mapping.map(cellPos), targetCellType, {
          ...cellNode.attrs,
        });
      }
    });
  });

  if (tr.docChanged) editor.view.dispatch(tr);
  editor.view.focus();
  return true;
}

function columnHeaderTargetOffsets(
  map: TableMap,
  left: number,
  right: number,
): number[] {
  const seen = new Set<number>();
  const offsets: number[] = [];
  for (const offset of map.cellsInRect({
    left,
    right,
    top: 0,
    bottom: map.height,
  })) {
    if (seen.has(offset)) continue;
    seen.add(offset);
    const cellRect = map.findCell(offset);
    if (cellRect.left >= left && cellRect.right <= right) {
      offsets.push(offset);
    }
  }
  return offsets;
}

export function getTableColumnHeaderState(
  editor: Editor | null,
): boolean | "mixed" {
  if (!editor || !isInTable(editor.state)) return false;
  const rect = selectedRect(editor.state);
  const offsets = columnHeaderTargetOffsets(rect.map, rect.left, rect.right);
  if (offsets.length === 0) return false;
  let allOn = true;
  let allOff = true;
  for (const offset of offsets) {
    const cell = rect.table.nodeAt(offset);
    if (!cell) continue;
    if (cell.attrs.colHeader) allOff = false;
    else allOn = false;
  }
  if (allOn) return true;
  if (allOff) return false;
  return "mixed";
}

export function setTableColumnHeader(
  editor: Editor | null,
  enabled: boolean,
): boolean {
  if (!editor || !isInTable(editor.state)) return false;
  const { state } = editor;
  const rect = selectedRect(state);
  const { map, table, tableStart } = rect;
  const offsets = columnHeaderTargetOffsets(map, rect.left, rect.right);
  if (offsets.length === 0) return false;
  const rowLevels = resolveTableRowHeaderLevels(table);
  const types = tableNodeTypes(table.type.schema);
  const tr = state.tr;

  for (const offset of offsets) {
    const cell = table.nodeAt(offset);
    if (!cell) continue;
    const cellRect = map.findCell(offset);
    let inHeaderRow = false;
    for (let r = cellRect.top; r < cellRect.bottom; r += 1) {
      if (rowLevels[r] !== null) {
        inHeaderRow = true;
        break;
      }
    }
    const targetType =
      enabled || inHeaderRow ? types.header_cell : types.cell;
    if (
      cell.type !== targetType ||
      Boolean(cell.attrs.colHeader) !== enabled
    ) {
      tr.setNodeMarkup(tableStart + offset, targetType, {
        ...cell.attrs,
        colHeader: enabled,
      });
    }
  }

  if (tr.docChanged) editor.view.dispatch(tr);
  editor.view.focus();
  return true;
}

export function toggleTableColumnHeader(editor: Editor | null): boolean {
  return setTableColumnHeader(
    editor,
    getTableColumnHeaderState(editor) !== true,
  );
}

export function selectTableRow(
  editor: Editor | null,
  options?: { tableStart: number; rowStart: number; rowEnd?: number },
): boolean {
  if (!editor) return false;
  const { state } = editor;
  let tableStart: number;
  let map: TableMap;
  let top: number;
  let bottom: number;

  if (options) {
    const tableNode = state.doc.nodeAt(options.tableStart - 1);
    if (!tableNode || tableNode.type.name !== "table") return false;
    tableStart = options.tableStart;
    map = TableMap.get(tableNode);
    top = Math.max(0, Math.min(options.rowStart, map.height - 1));
    bottom = Math.max(top, Math.min(options.rowEnd ?? top, map.height - 1));
  } else {
    if (!isInTable(state)) return false;
    const rect = selectedRect(state);
    tableStart = rect.tableStart;
    map = rect.map;
    if (
      state.selection instanceof CellSelection &&
      rect.top === 0 &&
      rect.bottom === map.height &&
      rect.right - rect.left < map.width
    ) {
      const anchorRect = map.findCell(state.selection.$anchorCell.pos - tableStart);
      top = anchorRect.top;
      bottom = anchorRect.bottom - 1;
    } else {
      top = rect.top;
      bottom = Math.max(top, rect.bottom - 1);
    }
  }

  const anchorPos = tableStart + map.map[top * map.width]!;
  const headPos = tableStart + map.map[bottom * map.width + map.width - 1]!;
  editor.view.dispatch(
    state.tr.setSelection(CellSelection.create(state.doc, anchorPos, headPos)),
  );
  editor.view.focus();
  return true;
}

export function selectTableColumn(
  editor: Editor | null,
  options?: { tableStart: number; colStart: number; colEnd?: number },
): boolean {
  if (!editor) return false;
  const { state } = editor;
  let tableStart: number;
  let map: TableMap;
  let left: number;
  let right: number;

  if (options) {
    const tableNode = state.doc.nodeAt(options.tableStart - 1);
    if (!tableNode || tableNode.type.name !== "table") return false;
    tableStart = options.tableStart;
    map = TableMap.get(tableNode);
    left = Math.max(0, Math.min(options.colStart, map.width - 1));
    right = Math.max(left, Math.min(options.colEnd ?? left, map.width - 1));
  } else {
    if (!isInTable(state)) return false;
    const rect = selectedRect(state);
    tableStart = rect.tableStart;
    map = rect.map;
    if (
      state.selection instanceof CellSelection &&
      rect.left === 0 &&
      rect.right === map.width &&
      rect.bottom - rect.top < map.height
    ) {
      const anchorRect = map.findCell(state.selection.$anchorCell.pos - tableStart);
      left = anchorRect.left;
      right = anchorRect.right - 1;
    } else {
      left = rect.left;
      right = Math.max(left, rect.right - 1);
    }
  }

  const anchorPos = tableStart + map.map[left]!;
  const headPos = tableStart + map.map[(map.height - 1) * map.width + right]!;
  editor.view.dispatch(
    state.tr.setSelection(CellSelection.create(state.doc, anchorPos, headPos)),
  );
  editor.view.focus();
  return true;
}

function persistTableColumnWidths(
  view: Editor["view"],
  table: NonNullable<TableColumnResizeState["tableNode"]>,
  tableStart: number,
  widths: number[],
) {
  const map = TableMap.get(table);
  const transaction = view.state.tr;
  const seen = new Set<number>();

  for (const cellOffset of map.map) {
    if (seen.has(cellOffset)) continue;
    seen.add(cellOffset);
    const cell = table.nodeAt(cellOffset);
    if (!cell) continue;
    const attributes = cell.attrs;
    const startColumn = map.colCount(cellOffset);
    const span = Math.max(1, Number(attributes.colspan) || 1);
    const columnWidths = widths.slice(startColumn, startColumn + span);
    if (columnWidths.length !== span) continue;

    const currentWidths = Array.isArray(attributes.colwidth)
      ? attributes.colwidth
      : null;
    const widthsUnchanged =
      currentWidths !== null &&
      currentWidths.length === columnWidths.length &&
      currentWidths.every((value, index) => value === columnWidths[index]);
    if (widthsUnchanged && !attributes.widthPercent) continue;

    transaction.setNodeMarkup(tableStart + cellOffset, undefined, {
      ...attributes,
      colwidth: columnWidths,
      widthPercent: null,
    });
  }

  if (transaction.docChanged) view.dispatch(transaction);
}

export const TABLE_COLUMN_HOVER_KEY = new PluginKey<{
  key: string | null;
  decorations: DecorationSet;
}>("tableColumnResizeHover");

/**
 * Resizes only the dragged column and adjusts total table width by the same
 * delta so neighbouring columns keep their widths and shift cleanly instead of
 * shrinking to accommodate the dragged column.
 */
export const TableColumnResize = Extension.create({
  name: "tableColumnResize",
  priority: 1000,
  addProseMirrorPlugins() {
    let activeResize: TableColumnResizeState | undefined;
    let disposeDrag = () => undefined;

    // Highlight hovered column edges via ProseMirror decorations rather than
    // mutating `<td>`/`<th>` classes directly. Direct classList edits trigger
    // ProseMirror's DOMObserver (`readDOMChange`), which re-reads the hidden
    // native selection inside the last cell and collapses an active
    // CellSelection into a single-cell TextSelection.
    const updateColumnHover = (
      view: Editor["view"],
      target: ReturnType<typeof resizeTarget>,
    ) => {
      const nextKey = target
        ? `${target.context.start}:${target.leftColumn}`
        : null;
      const currentKey =
        TABLE_COLUMN_HOVER_KEY.getState(view.state)?.key ?? null;
      if (nextKey === currentKey) return;

      let decorations = DecorationSet.empty;
      if (target) {
        // A merged cell spans several grid columns, and a rowspan cell is missing
        // from the rows it covers, so a cell's index among its row's DOM children
        // is not its grid column. Every lookup below goes through the TableMap.
        const { map, context, leftColumn } = target;
        const nodes: Decoration[] = [];
        const seen = new Set<number>();
        for (let row = 0; row < map.height; row += 1) {
          const offset = map.map[row * map.width + leftColumn];
          if (seen.has(offset)) continue;
          seen.add(offset);
          const cellNode = context.node.nodeAt(offset);
          // Only a cell that *ends* at this boundary has a real edge here; one
          // that merely spans across it has no line to grab, or to light up.
          if (!cellNode) continue;
          if (
            map.colCount(offset) + cellNode.attrs.colspan - 1 !==
            leftColumn
          ) {
            continue;
          }
          const pos = context.start + offset;
          nodes.push(
            Decoration.node(pos, pos + cellNode.nodeSize, {
              class: "wikihub-column-resize-target",
            }),
          );
        }
        decorations = DecorationSet.create(view.state.doc, nodes);
      }

      view.dispatch(
        view.state.tr
          .setMeta(TABLE_COLUMN_HOVER_KEY, { key: nextKey, decorations })
          .setMeta("addToHistory", false),
      );
    };

    const clearColumnHover = (view: Editor["view"]) => {
      updateColumnHover(view, null);
    };

    const resizeTarget = (view: Editor["view"], event: MouseEvent) => {
      const cell = (event.target as HTMLElement | null)?.closest(
        "th, td",
      ) as HTMLTableCellElement | null;
      const table = cell?.closest("table") as HTMLTableElement | null;
      if (!cell || !table) return null;
      const context = tableContextAtCell(view, cell);
      const map = TableMap.get(context.node);
      if (map.width < 2) return null;
      const rect = map.findCell(context.cellOffset);

      const bounds = cell.getBoundingClientRect();
      const nearLeft = event.clientX - bounds.left <= TABLE_COLUMN_RESIZE_ZONE;
      const nearRight =
        bounds.right - event.clientX <= TABLE_COLUMN_RESIZE_ZONE;
      // The cell's own edges only: a merged cell has no boundary inside it.
      const leftColumn = nearRight
        ? rect.right - 1
        : nearLeft
          ? rect.left - 1
          : -1;
      // The table's outer *left* edge has nothing to its left to resize, so it
      // stays inert. Every column's right edge resizes that column while
      // preserving all neighbouring column widths.
      if (leftColumn < 0) return null;
      return { table, context, map, leftColumn };
    };

    // Rendered width of every grid column. Cells that span several columns
    // only contribute an even share for a column no single-column cell covers.
    const gridColumnWidths = (
      view: Editor["view"],
      target: NonNullable<ReturnType<typeof resizeTarget>>,
    ) => {
      const { map, context } = target;
      const widths: number[] = Array(map.width).fill(0);
      const seen = new Set<number>();
      const spanning: {
        column: number;
        span: number;
        width: number;
        colwidth: number[] | null;
      }[] = [];
      for (const offset of map.map) {
        if (seen.has(offset)) continue;
        seen.add(offset);
        const cellNode = context.node.nodeAt(offset);
        const dom = view.nodeDOM(context.start + offset);
        if (!cellNode || !(dom instanceof HTMLElement)) continue;
        const width = dom.getBoundingClientRect().width;
        const column = map.colCount(offset);
        if (cellNode.attrs.colspan === 1) widths[column] = width;
        else
          spanning.push({
            column,
            span: cellNode.attrs.colspan,
            width,
            colwidth: Array.isArray(cellNode.attrs.colwidth)
              ? cellNode.attrs.colwidth
              : null,
          });
      }
      for (const { column, span, width, colwidth } of spanning) {
        for (let index = column; index < column + span; index += 1) {
          if (!widths[index]) {
            const savedWidth = colwidth?.[index - column];
            widths[index] =
              typeof savedWidth === "number" && savedWidth > 0
                ? savedWidth
                : width / span;
          }
        }
      }
      return widths.map((width) =>
        Math.max(TABLE_CELL_MIN_WIDTH, Math.round(width)),
      );
    };

    return [
      new Plugin({
        key: TABLE_COLUMN_HOVER_KEY,
        state: {
          init: () => ({ key: null, decorations: DecorationSet.empty }),
          apply: (tr, value) => {
            const next = tr.getMeta(TABLE_COLUMN_HOVER_KEY);
            if (next !== undefined) return next;
            if (tr.docChanged) {
              const mapped = value.decorations.map(tr.mapping, tr.doc);
              return mapped === DecorationSet.empty
                ? { key: null, decorations: DecorationSet.empty }
                : { key: value.key, decorations: mapped };
            }
            return value;
          },
        },
        props: {
          decorations: (state) =>
            TABLE_COLUMN_HOVER_KEY.getState(state)?.decorations ??
            DecorationSet.empty,
          handleDOMEvents: {
            mousemove: (view, event) => {
              if (activeResize || !view.editable) return false;
              // Never mutate column-hover decorations while a mouse button is
              // held down (e.g. dragging to select text or multiple cells).
              if (event.buttons !== 0) {
                clearColumnHover(view);
                return false;
              }
              const target = resizeTarget(view, event);
              updateColumnHover(view, target);
              return false;
            },
            mouseleave: (view) => {
              if (!activeResize) clearColumnHover(view);
              return false;
            },
            mousedown: (view, event) => {
              if (!view.editable || event.button !== 0) return false;
              const target = resizeTarget(view, event);
              if (!target) return false;
              const { context } = target;

              const columns = Array.from(target.table.querySelectorAll("col"));
              const widths = gridColumnWidths(view, target);
              if (columns.length !== widths.length) return false;

              event.preventDefault();
              clearColumnHover(view);
              const tableWidth = widths.reduce((sum, width) => sum + width, 0);
              target.table.style.width = `${tableWidth}px`;
              target.table.style.minWidth = "";
              columns.forEach((column, index) => {
                column.style.width = `${widths[index]}px`;
                column.style.minWidth = "";
              });

              activeResize = {
                table: target.table,
                tableNode: context.node,
                tableStart: context.start,
                leftColumn: target.leftColumn,
                startX: event.clientX,
                startLeftWidth: widths[target.leftColumn],
                startTableWidth: tableWidth,
                widths,
              };
              const initialCursor = document.body.style.cursor;
              document.body.style.cursor = "col-resize";

              const move = (moveEvent: MouseEvent) => {
                if (!activeResize) return;
                const { leftColumn } = activeResize;
                const delta = moveEvent.clientX - activeResize.startX;
                const minDelta =
                  TABLE_CELL_MIN_WIDTH - activeResize.startLeftWidth;
                const boundedDelta = Math.max(minDelta, delta);
                const columns = activeResize.table.querySelectorAll("col");

                activeResize.widths[leftColumn] = Math.round(
                  activeResize.startLeftWidth + boundedDelta,
                );
                columns[leftColumn].style.width =
                  `${activeResize.widths[leftColumn]}px`;
                activeResize.table.style.width = `${Math.round(
                  activeResize.startTableWidth + boundedDelta,
                )}px`;
              };
              const end = () => {
                if (!activeResize) return;
                const { tableNode, tableStart, widths } = activeResize;
                const currentTable =
                  view.state.doc.nodeAt(tableStart - 1) ?? tableNode;
                if (currentTable) {
                  persistTableColumnWidths(
                    view,
                    currentTable,
                    tableStart,
                    widths,
                  );
                }
                activeResize = undefined;
                document.body.style.cursor = initialCursor;
                disposeDrag();
              };
              disposeDrag = () => {
                window.removeEventListener("mousemove", move);
                window.removeEventListener("mouseup", end);
              };
              window.addEventListener("mousemove", move);
              window.addEventListener("mouseup", end, { once: true });
              return true;
            },
          },
        },
        view: () => ({
          destroy: () => disposeDrag(),
        }),
      }),
    ];
  },
});

function tableRowPosition(view: Editor["view"], row: HTMLTableRowElement) {
  // `posAtDOM(row, 0)` is just inside the row, so the tableRow node itself
  // starts one position earlier.
  return view.posAtDOM(row, 0) - 1;
}

/** Commits a finished row drag. Called once, on release. */
function persistTableRowHeight(
  view: Editor["view"],
  position: number,
  height: number | null,
) {
  const node = view.state.doc.nodeAt(position);
  if (!node || (node.attrs.height ?? null) === height) return;
  view.dispatch(
    view.state.tr.setNodeMarkup(position, undefined, {
      ...node.attrs,
      height,
    }),
  );
}

/**
 * The tallest a row's own content needs, ignoring any height already applied
 * to it. Used as the drag floor: clamping anywhere below this leaves a dead
 * zone where the pointer keeps moving but the row - held open by its content,
 * since a row renders at `max(its own height, its tallest cell)` - visibly
 * cannot, which is what makes a drag feel like it stopped tracking.
 *
 * Clearing the height to measure is safe because TableRowWithHeight's node
 * view ignores its own attribute mutations, and it is restored before this
 * returns, so the browser never paints the intermediate state.
 */
function measureTableRowContentHeight(row: HTMLTableRowElement) {
  const previous = row.style.height;
  row.style.height = "";
  const natural = Math.max(
    TABLE_ROW_MIN_HEIGHT,
    Math.ceil(row.getBoundingClientRect().height),
  );
  row.style.height = previous;
  return natural;
}

/**
 * Adds row-height resizing to Tiptap's built-in column-resize support.
 *
 * Mirrors TableColumnResize's shape: the drag is previewed purely in the DOM
 * and committed with a single transaction on release.
 */
export const TableRowResize = Extension.create({
  name: "tableRowResize",
  priority: 1000,
  addProseMirrorPlugins() {
    let activeResize:
      | {
          row: HTMLTableRowElement;
          position: number;
          startY: number;
          startHeight: number;
          minHeight: number;
          dragged: boolean;
          resetToAuto: boolean;
        }
      | undefined;
    let disposeDrag = () => undefined;

    const resizeTarget = (event: MouseEvent) => {
      const cell = (event.target as HTMLElement | null)?.closest(
        "th, td",
      ) as HTMLTableCellElement | null;
      const row = cell?.parentElement as HTMLTableRowElement | null;
      const table = row?.closest("table") as HTMLTableElement | null;
      if (!cell || !row || !table) return null;
      const rows = Array.from(table.querySelectorAll("tr")).filter(
        (item) => item.closest("table") === table,
      );
      const rowIndex = rows.indexOf(row);
      if (rowIndex < 0 || rows.length < 2) return null;

      // Measure the *cell*, not its row: a cell merged down over several rows
      // has no edge at the boundaries it spans, so those must not be grabbable
      // (they are drawn as nothing), while its true bottom edge is the bottom
      // of the last row it covers.
      const bounds = cell.getBoundingClientRect();
      const nearTop = event.clientY - bounds.top <= TABLE_ROW_RESIZE_ZONE;
      const nearBottom = bounds.bottom - event.clientY <= TABLE_ROW_RESIZE_ZONE;
      const lastCoveredRow = rowIndex + Math.max(1, cell.rowSpan) - 1;
      const upperRowIndex = nearBottom
        ? lastCoveredRow
        : nearTop
          ? rowIndex - 1
          : -1;
      // Only the table's outer *top* edge is inert - it has no row above it to
      // resize. The bottom edge resizes the last row like any other boundary,
      // since a drag only ever changes the row above it.
      if (upperRowIndex < 0) return null;
      return { table, upperRowIndex, rows };
    };

    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            // No hover tracking here: the row boundary has no accent line to
            // light up, so the CSS hitbox's row-resize cursor is the whole
            // affordance and mousemove has nothing to do.
            mousedown: (view, event) => {
              if (!view.editable || event.button !== 0) return false;
              const target = resizeTarget(event);
              if (!target) return false;

              const upperRow = target.rows[target.upperRowIndex];
              const position = tableRowPosition(view, upperRow);

              event.preventDefault();

              const bounds = upperRow.getBoundingClientRect();
              activeResize = {
                row: upperRow,
                position,
                startY: event.clientY,
                // Start from what the row currently shows, so the boundary
                // sits under the pointer from the very first frame.
                startHeight: Math.max(
                  TABLE_ROW_MIN_HEIGHT,
                  Math.round(bounds.height),
                ),
                minHeight: measureTableRowContentHeight(upperRow),
                dragged: false,
                resetToAuto: false,
              };
              const initialCursor = document.body.style.cursor;
              document.body.style.cursor = "row-resize";

              const move = (moveEvent: MouseEvent) => {
                if (!activeResize) return;
                const requested =
                  activeResize.startHeight +
                  moveEvent.clientY -
                  activeResize.startY;
                if (requested <= activeResize.minHeight) {
                  activeResize.resetToAuto = true;
                  activeResize.row.style.height = "";
                } else {
                  activeResize.resetToAuto = false;
                  const height = Math.round(Math.min(2000, requested));
                  activeResize.row.style.height = `${height}px`;
                }
                activeResize.dragged = true;
              };
              const end = () => {
                if (!activeResize) return;
                const {
                  row: resizedRow,
                  position: rowPosition,
                  dragged,
                  resetToAuto,
                } = activeResize;
                activeResize = undefined;
                document.body.style.cursor = initialCursor;
                disposeDrag();

                // A press that never moved the boundary must leave the
                // document untouched rather than committing the height the
                // row happened to be rendering.
                if (!dragged) return;
                if (resetToAuto) {
                  persistTableRowHeight(view, rowPosition, null);
                  return;
                }
                const height = normaliseTableRowHeight(resizedRow.style.height);
                if (height) persistTableRowHeight(view, rowPosition, height);
              };
              disposeDrag = () => {
                window.removeEventListener("mousemove", move);
                window.removeEventListener("mouseup", end);
              };
              window.addEventListener("mousemove", move);
              window.addEventListener("mouseup", end, { once: true });
              return true;
            },
          },
        },
        view: () => ({
          destroy: () => {
            disposeDrag();
          },
        }),
      }),
    ];
  },
});
/**
 * Triple-click inside a table cell selects that line's text straight away.
 * prosemirror-tables otherwise answers a triple-click by selecting the whole
 * cell first, so the cell flashed highlighted before the line selection
 * landed. Runs ahead of the table plugin (priority) and claims the click.
 */
export const TableCellTripleClick = Extension.create({
  name: "tableCellTripleClick",
  priority: 1000,
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleTripleClick(view, pos) {
            const $pos = view.state.doc.resolve(pos);
            if (!$pos.parent.isTextblock) return false;
            let inCell = false;
            for (let depth = $pos.depth; depth > 0; depth -= 1) {
              const name = $pos.node(depth).type.name;
              if (name === "tableCell" || name === "tableHeader") {
                inCell = true;
                break;
              }
            }
            if (!inCell) return false;
            view.dispatch(
              view.state.tr.setSelection(
                TextSelection.create(view.state.doc, $pos.start(), $pos.end()),
              ),
            );
            return true;
          },
        },
      }),
    ];
  },
});

function cellPosFromDOM(
  view: Editor["view"],
  cell: HTMLElement,
): number | null {
  try {
    const innerPos = view.posAtDOM(cell, 0);
    const $pos = view.state.doc.resolve(innerPos);
    for (let depth = $pos.depth; depth > 0; depth -= 1) {
      const role = $pos.node(depth).type.spec.tableRole;
      if (role === "cell" || role === "header_cell") {
        return $pos.before(depth);
      }
    }
  } catch {
    return null;
  }
  return null;
}

function sameTableCells(
  doc: Editor["state"]["doc"],
  anchorCellPos: number,
  headCellPos: number,
): boolean {
  try {
    const $a = doc.resolve(anchorCellPos);
    const $h = doc.resolve(headCellPos);
    return (
      $a.depth === $h.depth &&
      $a.depth >= 2 &&
      $a.start(-1) === $h.start(-1)
    );
  } catch {
    return false;
  }
}

function findCellInTableAtPoint(
  table: HTMLTableElement,
  clientX: number,
  clientY: number,
  eventTarget: EventTarget | null,
): HTMLTableCellElement | null {
  const direct =
    eventTarget instanceof Element
      ? (eventTarget.closest("td, th") as HTMLTableCellElement | null)
      : null;
  if (direct && direct.closest("table") === table) {
    return direct;
  }

  const probe = (x: number, y: number): HTMLTableCellElement | null => {
    if (typeof document.elementsFromPoint === "function") {
      const elements = document.elementsFromPoint(x, y);
      for (const el of elements) {
        const cell = el.closest("td, th") as HTMLTableCellElement | null;
        if (cell && cell.closest("table") === table) return cell;
      }
    }
    return null;
  };

  const atCursor = probe(clientX, clientY);
  if (atCursor) return atCursor;

  // When dragging past the table's outer edge (e.g. selecting an entire row or
  // column), clamp the coordinates into the table rect and pick the nearest
  // cell so the drag still reaches the first/last row or column.
  const rect = table.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    const clampedX = Math.min(rect.right - 2, Math.max(rect.left + 2, clientX));
    const clampedY = Math.min(rect.bottom - 2, Math.max(rect.top + 2, clientY));
    const atClamped = probe(clampedX, clampedY);
    if (atClamped) return atClamped;

    // Fallback by geometry (also works in test environments without elementsFromPoint).
    const cells = Array.from(table.querySelectorAll("td, th")).filter(
      (cell) => cell.closest("table") === table,
    ) as HTMLTableCellElement[];
    for (const cell of cells) {
      const box = cell.getBoundingClientRect();
      if (
        clampedX >= box.left &&
        clampedX <= box.right &&
        clampedY >= box.top &&
        clampedY <= box.bottom
      ) {
        return cell;
      }
    }
  }

  return null;
}

/**
 * Reliable multi-cell drag and Shift+Click selection for tables.
 *
 * prosemirror-tables resolves the hovered cell via `view.posAtCoords`, which
 * can return null or collapse to the starting cell when crossing resize handle
 * pseudo-elements, empty cells, nested tables, or custom row node views.
 * Resolving cells directly from DOM (`posAtDOM`) and clamping drags that go
 * past the table edge keeps row/column selection smooth and predictable.
 */
export const TableCellDragSelection = Extension.create({
  name: "tableCellDragSelection",
  priority: 500,
  addProseMirrorPlugins() {
    let disposeDrag = () => undefined;

    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown: (view, event) => {
              if (
                !view.editable ||
                event.button !== 0 ||
                event.ctrlKey ||
                event.metaKey ||
                event.defaultPrevented
              ) {
                return false;
              }

              const target =
                event.target instanceof Element
                  ? event.target
                  : event.target instanceof Node
                    ? event.target.parentElement
                    : null;
              const startCell = target?.closest(
                "td, th",
              ) as HTMLTableCellElement | null;
              const anchorTable = startCell?.closest(
                "table",
              ) as HTMLTableElement | null;
              if (!startCell || !anchorTable || !view.dom.contains(anchorTable)) {
                return false;
              }

              const startCellPos = cellPosFromDOM(view, startCell);
              if (startCellPos === null) return false;

              // Shift+Click extends a cell selection from the active cell.
              if (event.shiftKey) {
                const { selection } = view.state;
                let anchorPos: number | null = null;
                if (selection instanceof CellSelection) {
                  anchorPos = selection.$anchorCell.pos;
                } else {
                  const $a = selection.$anchor;
                  for (let d = $a.depth; d > 0; d -= 1) {
                    const role = $a.node(d).type.spec.tableRole;
                    if (role === "cell" || role === "header_cell") {
                      anchorPos = $a.before(d);
                      break;
                    }
                  }
                }
                if (
                  anchorPos !== null &&
                  anchorPos !== startCellPos &&
                  sameTableCells(view.state.doc, anchorPos, startCellPos)
                ) {
                  event.preventDefault();
                  view.dispatch(
                    view.state.tr.setSelection(
                      CellSelection.create(
                        view.state.doc,
                        anchorPos,
                        startCellPos,
                      ),
                    ),
                  );
                  return true;
                }
              }

              disposeDrag();
              let selectingCells = false;

              const move = (moveEvent: MouseEvent) => {
                if (moveEvent.buttons === 0) {
                  stop();
                  return;
                }
                const currentCell = findCellInTableAtPoint(
                  anchorTable,
                  moveEvent.clientX,
                  moveEvent.clientY,
                  moveEvent.target,
                );
                if (!currentCell) return;

                if (!selectingCells) {
                  if (currentCell === startCell) return;
                  selectingCells = true;
                  window.getSelection()?.removeAllRanges();
                }

                // Prevent prosemirror-tables' own mousemove listener and native
                // text drag from overriding the multi-cell selection.
                moveEvent.preventDefault();
                moveEvent.stopImmediatePropagation();

                const headCellPos = cellPosFromDOM(view, currentCell);
                if (
                  headCellPos === null ||
                  !sameTableCells(view.state.doc, startCellPos, headCellPos)
                ) {
                  return;
                }

                const nextSelection = CellSelection.create(
                  view.state.doc,
                  startCellPos,
                  headCellPos,
                );
                if (!view.state.selection.eq(nextSelection)) {
                  view.dispatch(view.state.tr.setSelection(nextSelection));
                }
              };

              const stop = (upEvent?: Event) => {
                if (selectingCells && upEvent instanceof MouseEvent) {
                  upEvent.preventDefault();
                }
                disposeDrag();
              };

              disposeDrag = () => {
                window.removeEventListener("mousemove", move, true);
                window.removeEventListener("mouseup", stop, true);
                window.removeEventListener("blur", stop);
                disposeDrag = () => undefined;
              };

              window.addEventListener("mousemove", move, true);
              window.addEventListener("mouseup", stop, true);
              window.addEventListener("blur", stop);
              return false;
            },
          },
        },
        view: () => ({
          destroy: () => disposeDrag(),
        }),
      }),
    ];
  },
});

export const TABLE_ACTIVE_ROW_KEY = new PluginKey<{ focused: boolean }>(
  "tableActiveRowHighlight",
);

/**
 * Adds a subtle background guide class to every table row intersecting the
 * current cursor or CellSelection while the editor is focused in edit mode,
 * making wide multi-column tables easy to read without overriding explicit
 * `.selectedCell` fills.
 */
export const TableActiveRowHighlight = Extension.create({
  name: "tableActiveRowHighlight",
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: TABLE_ACTIVE_ROW_KEY,
        state: {
          init: () => ({ focused: false }),
          apply: (tr, value) => tr.getMeta(TABLE_ACTIVE_ROW_KEY) ?? value,
        },
        props: {
          handleDOMEvents: {
            focus: (view) => {
              if (!TABLE_ACTIVE_ROW_KEY.getState(view.state)?.focused) {
                view.dispatch(
                  view.state.tr
                    .setMeta(TABLE_ACTIVE_ROW_KEY, { focused: true })
                    .setMeta("addToHistory", false),
                );
              }
              return false;
            },
            blur: (view, event) => {
              const related = event.relatedTarget;
              if (
                related instanceof Element &&
                related.closest(
                  '[role="toolbar"], [role="menu"], [data-radix-menu-content]',
                )
              ) {
                return false;
              }
              if (TABLE_ACTIVE_ROW_KEY.getState(view.state)?.focused) {
                view.dispatch(
                  view.state.tr
                    .setMeta(TABLE_ACTIVE_ROW_KEY, { focused: false })
                    .setMeta("addToHistory", false),
                );
              }
              return false;
            },
          },
          decorations: (state) => {
            if (
              !editor.isEditable ||
              !TABLE_ACTIVE_ROW_KEY.getState(state)?.focused ||
              !isInTable(state)
            ) {
              return DecorationSet.empty;
            }
            if (
              state.selection instanceof CellSelection &&
              state.selection.isColSelection() &&
              !state.selection.isRowSelection()
            ) {
              return DecorationSet.empty;
            }
            const rect = selectedRect(state);
            const nodes: Decoration[] = [];
            rect.table.forEach((rowNode, rowOffset, rowIndex) => {
              if (rowIndex >= rect.top && rowIndex < rect.bottom) {
                const pos = rect.tableStart + rowOffset;
                nodes.push(
                  Decoration.node(pos, pos + rowNode.nodeSize, {
                    class: "wikihub-active-table-row",
                  }),
                );
              }
            });
            return DecorationSet.create(state.doc, nodes);
          },
        },
      }),
    ];
  },
});

const TABLE_HEADER_BADGES_KEY = new PluginKey<{
  editable: boolean;
  decorations: DecorationSet;
}>("tableHeaderBadges");

export function resolveTableRowHeaderLevels(table: PMNode): TableHeaderLevel[] {
  let inLeadingImplicit = true;
  let spannedUntil = -1;
  let spannedLevel: TableHeaderLevel = null;
  const levels: TableHeaderLevel[] = [];
  table.forEach((rowNode, _rowOffset, rowIndex) => {
    let allHeaderCells = rowNode.childCount > 0;
    let allColHeaders = rowNode.childCount > 0;
    let maxSpan = 1;
    rowNode.forEach((cell) => {
      if (cell.type.spec.tableRole !== "header_cell") allHeaderCells = false;
      if (!cell.attrs.colHeader) allColHeaders = false;
      maxSpan = Math.max(
        maxSpan,
        Math.max(1, Number(cell.attrs.rowspan) || 1),
      );
    });
    if (rowIndex === 0 && (!allHeaderCells || allColHeaders)) {
      inLeadingImplicit = false;
    }
    const explicit = normaliseTableHeaderLevel(rowNode.attrs.headerLevel);
    let level: TableHeaderLevel = null;
    if (explicit !== null) {
      inLeadingImplicit = false;
      level = explicit;
    } else if (
      rowIndex <= spannedUntil &&
      allHeaderCells &&
      spannedLevel !== null
    ) {
      level = spannedLevel;
    } else if (inLeadingImplicit && allHeaderCells && !allColHeaders) {
      level = 1;
    } else {
      inLeadingImplicit = false;
    }
    if (level !== null && maxSpan > 1) {
      spannedUntil = Math.max(spannedUntil, rowIndex + maxSpan - 1);
      spannedLevel = level;
    }
    levels.push(level);
  });
  return levels;
}

function createTableHeaderBadgeElement(level: 1 | 2): HTMLElement {
  const badge = document.createElement("span");
  badge.className = "wikihub-table-header-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.setAttribute("contenteditable", "false");
  badge.setAttribute("data-table-header-badge", String(level));
  return badge;
}

function createTableColumnHeaderBadgeElement(): HTMLElement {
  const badge = document.createElement("span");
  badge.className = "wikihub-table-col-header-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.setAttribute("contenteditable", "false");
  badge.setAttribute("data-table-col-header-badge", "true");
  return badge;
}

function buildTableHeaderBadgeDecorations(
  doc: PMNode,
  editable: boolean,
): DecorationSet {
  if (!editable) return DecorationSet.empty;
  const widgets: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "table") return undefined;
    const levels = resolveTableRowHeaderLevels(node);
    const map = TableMap.get(node);
    const tableStart = pos + 1;
    node.forEach((rowNode, rowOffset, rowIndex) => {
      const level = levels[rowIndex];
      if (!level || rowNode.childCount === 0) return;
      const groupTop = expandRowRangeForRowspans(
        map,
        rowIndex,
        rowIndex + 1,
      ).top;
      if (groupTop < rowIndex && levels[groupTop] === level) {
        return;
      }
      const firstCell = rowNode.firstChild!;
      const firstCellPos = tableStart + rowOffset + 1;
      const widgetPos = firstCellPos + firstCell.nodeSize - 1;
      widgets.push(
        Decoration.widget(widgetPos, () => createTableHeaderBadgeElement(level), {
          side: 1,
          ignoreSelection: true,
          key: `table-header-badge-${level}`,
        }),
      );
    });

    const seenColOffsets = new Set<number>();
    for (let col = 0; col < map.width; col += 1) {
      for (let row = 0; row < map.height; row += 1) {
        const offset = map.map[row * map.width + col]!;
        if (seenColOffsets.has(offset)) break;
        const cell = node.nodeAt(offset);
        if (cell?.attrs.colHeader) {
          seenColOffsets.add(offset);
          const cellPos = tableStart + offset;
          const widgetPos = cellPos + cell.nodeSize - 1;
          widgets.push(
            Decoration.widget(
              widgetPos,
              () => createTableColumnHeaderBadgeElement(),
              {
                side: 1,
                ignoreSelection: true,
                key: `table-col-header-badge-${col}`,
              },
            ),
          );
          break;
        }
      }
    }
    return false;
  });
  return widgets.length > 0
    ? DecorationSet.create(doc, widgets)
    : DecorationSet.empty;
}

/**
 * Anchors compact `H1` / `H2` header-level corner micro-tabs directly inside the
 * first cell of each sticky header row (and `HC` inside the top cell of each
 * sticky header column) in edit mode so they never lag or detach during scroll.
 */
export const TableHeaderBadges = Extension.create({
  name: "tableHeaderBadges",

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin<{ editable: boolean; decorations: DecorationSet }>({
        key: TABLE_HEADER_BADGES_KEY,
        state: {
          init: (_config, state) => ({
            editable: editor.isEditable,
            decorations: buildTableHeaderBadgeDecorations(
              state.doc,
              editor.isEditable,
            ),
          }),
          apply: (tr, prev, _oldState, newState) => {
            const editable = editor.isEditable;
            if (!editable) {
              return prev.editable
                ? { editable: false, decorations: DecorationSet.empty }
                : prev;
            }
            if (!tr.docChanged && prev.editable) {
              return prev;
            }
            return {
              editable: true,
              decorations: buildTableHeaderBadgeDecorations(newState.doc, true),
            };
          },
        },
        props: {
          decorations: (state) =>
            editor.isEditable
              ? (TABLE_HEADER_BADGES_KEY.getState(state)?.decorations ??
                DecorationSet.empty)
              : DecorationSet.empty,
        },
      }),
    ];
  },
});

export const TABLE_STICKY_COLUMNS_KEY = new PluginKey<{
  widthsByTable: Map<number, number[]>;
  decorations: DecorationSet;
}>("tableStickyColumns");

function buildStickyColumnDecorations(
  doc: PMNode,
  widthsByTable: Map<number, number[]>,
): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "table") return undefined;
    const map = TableMap.get(node);
    const stickyCols = Array<boolean>(map.width).fill(false);
    const colHeaderOffsets: number[] = [];
    const seen = new Set<number>();
    for (const offset of map.map) {
      if (seen.has(offset)) continue;
      seen.add(offset);
      const cell = node.nodeAt(offset);
      if (!cell?.attrs.colHeader) continue;
      colHeaderOffsets.push(offset);
      const cellRect = map.findCell(offset);
      for (let c = cellRect.left; c < cellRect.right; c += 1) {
        stickyCols[c] = true;
      }
    }
    if (colHeaderOffsets.length === 0) return false;

    const measured = widthsByTable.get(pos);
    const saved = readSavedTableColumnWidths(node, map).widths;
    const colWidths = Array.from({ length: map.width }, (_, c) => {
      const m = measured?.[c];
      if (m && m > 0) return m;
      const s = saved[c];
      return s && s > 0 ? s : 120;
    });

    let accLeft = 0;
    let lastStickyCol = -1;
    const stickyLeftByCol: number[] = Array(map.width).fill(0);
    for (let c = 0; c < map.width; c += 1) {
      if (stickyCols[c]) {
        stickyLeftByCol[c] = accLeft;
        accLeft += colWidths[c]!;
        lastStickyCol = c;
      }
    }

    const tableStart = pos + 1;
    for (const offset of colHeaderOffsets) {
      const cell = node.nodeAt(offset)!;
      const cellRect = map.findCell(offset);
      const left = stickyLeftByCol[cellRect.left]!;
      const isLast = cellRect.right - 1 === lastStickyCol;
      decorations.push(
        Decoration.node(
          tableStart + offset,
          tableStart + offset + cell.nodeSize,
          {
            style: `--wh-sticky-col-left: ${left}px;`,
            ...(isLast ? { class: "wikihub-sticky-col-last" } : {}),
          },
        ),
      );
    }
    return false;
  });
  return decorations.length > 0
    ? DecorationSet.create(doc, decorations)
    : DecorationSet.empty;
}

/**
 * Computes `--wh-sticky-col-left` offsets and right-edge border class on
 * `colHeader` cells in both edit and read views so one or more pinned header
 * columns stay stacked cleanly during horizontal table scrolling.
 */
export const TableStickyColumns = Extension.create({
  name: "tableStickyColumns",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: TABLE_STICKY_COLUMNS_KEY,
        state: {
          init: (_config, state) => {
            const widthsByTable = new Map<number, number[]>();
            return {
              widthsByTable,
              decorations: buildStickyColumnDecorations(
                state.doc,
                widthsByTable,
              ),
            };
          },
          apply: (tr, prev, _oldState, newState) => {
            const meta = tr.getMeta(TABLE_STICKY_COLUMNS_KEY) as
              | { tablePos: number; colWidths: number[] }
              | undefined;
            if (!tr.docChanged && !meta) return prev;
            const widthsByTable = tr.docChanged
              ? new Map<number, number[]>()
              : new Map(prev.widthsByTable);
            if (meta) {
              widthsByTable.set(meta.tablePos, meta.colWidths);
            }
            return {
              widthsByTable,
              decorations: buildStickyColumnDecorations(
                newState.doc,
                widthsByTable,
              ),
            };
          },
        },
        props: {
          decorations: (state) =>
            TABLE_STICKY_COLUMNS_KEY.getState(state)?.decorations,
        },
      }),
    ];
  },
});

function findEnclosingCell($pos: ResolvedPos) {
  for (let d = $pos.depth; d >= 1; d -= 1) {
    const role = $pos.node(d).type.spec.tableRole;
    if (role === "cell" || role === "header_cell") {
      return {
        depth: d,
        start: $pos.start(d),
        end: $pos.end(d),
        pos: $pos.before(d),
      };
    }
  }
  return null;
}

function isAtCellBoundary(
  $pos: ResolvedPos,
  cellDepth: number,
  dir: -1 | 1,
): boolean {
  if (dir === 1) {
    if ($pos.parentOffset !== $pos.parent.content.size) return false;
    for (let d = $pos.depth; d > cellDepth; d -= 1) {
      if ($pos.index(d - 1) !== $pos.node(d - 1).childCount - 1) return false;
    }
    return true;
  }
  if ($pos.parentOffset !== 0) return false;
  for (let d = $pos.depth; d > cellDepth; d -= 1) {
    if ($pos.index(d - 1) !== 0) return false;
  }
  return true;
}

function findListItemInsideCell($pos: ResolvedPos, cellDepth: number): number {
  for (let d = $pos.depth; d > cellDepth; d -= 1) {
    const name = $pos.node(d).type.name;
    if (name === "listItem" || name === "taskItem") return d;
  }
  return -1;
}

function hasSiblingListItemAfter(
  $pos: ResolvedPos,
  cellDepth: number,
): boolean {
  for (let d = $pos.depth; d > cellDepth + 1; d -= 1) {
    const name = $pos.node(d).type.name;
    if (
      (name === "listItem" || name === "taskItem") &&
      $pos.index(d - 1) < $pos.node(d - 1).childCount - 1
    ) {
      return true;
    }
  }
  return false;
}

function hasSublistAfterInListItem(
  $pos: ResolvedPos,
  itemDepth: number,
): boolean {
  if (itemDepth < 0) return false;
  const listItem = $pos.node(itemDepth);
  const nextChild = listItem.maybeChild($pos.index(itemDepth) + 1);
  if (!nextChild) return false;
  return (
    nextChild.type.name === "bulletList" ||
    nextChild.type.name === "orderedList" ||
    nextChild.type.name === "taskList"
  );
}

/**
 * Prevents `Delete` / `Backspace` and Tiptap's `joinItemForward` / `joinItemBackward`
 * from jumping across `<td>` / `<th>` cell boundaries when editing lists or blocks
 * inside table cells.
 */
export const TableCellBoundaryGuard = Extension.create({
  name: "tableCellBoundaryGuard",
  priority: 1000,

  addCommands() {
    const safeJoinItem =
      (dir: 1 | -1) =>
      () =>
      ({
        state,
        dispatch,
        tr,
      }: {
        state: EditorState;
        dispatch?: (tr: Transaction) => void;
        tr: Transaction;
      }) => {
        const cell = findEnclosingCell(state.selection.$from);
        try {
          const point = joinPoint(state.doc, state.selection.$from.pos, dir);
          if (point === null || point === undefined) return false;
          if (cell && (point <= cell.start || point >= cell.end)) {
            return false;
          }
          tr.join(point, 2);
          if (dispatch) dispatch(tr);
          return true;
        } catch {
          return false;
        }
      };

    return {
      joinItemForward: safeJoinItem(1),
      joinItemBackward: safeJoinItem(-1),
    };
  },

  addKeyboardShortcuts() {
    const handleForwardDelete = () => {
      const { state, view } = this.editor;
      const { selection } = state;
      if (selection instanceof CellSelection) return false;

      if (!selection.empty) {
        const fromCell = findEnclosingCell(selection.$from);
        const toCell = findEnclosingCell(selection.$to);
        if (fromCell && toCell && fromCell.pos !== toCell.pos) return true;
        return false;
      }

      const cell = findEnclosingCell(selection.$from);
      if (!cell) return false;

      if (isAtCellBoundary(selection.$from, cell.depth, 1)) {
        return true;
      }

      if (selection.$from.parentOffset === selection.$from.parent.content.size) {
        const itemDepth = findListItemInsideCell(selection.$from, cell.depth);
        if (
          itemDepth > cell.depth &&
          !hasSiblingListItemAfter(selection.$from, cell.depth) &&
          !hasSublistAfterInListItem(selection.$from, itemDepth)
        ) {
          if (!joinForward(state, view.dispatch, view)) {
            const listItem = selection.$from.node(itemDepth);
            const isEmptySingleBlock =
              listItem.childCount === 1 &&
              selection.$from.parent.content.size === 0;
            if (isEmptySingleBlock) {
              const itemStart = selection.$from.before(itemDepth);
              const itemEnd = itemStart + listItem.nodeSize;
              if (itemEnd < cell.end) {
                const listDepth = itemDepth - 1;
                const listStart = selection.$from.before(listDepth);
                const tr = state.tr;
                if (selection.$from.node(listDepth).childCount === 1) {
                  tr.delete(listStart, listStart + selection.$from.node(listDepth).nodeSize);
                } else {
                  tr.delete(itemStart, itemEnd);
                }
                tr.setSelection(
                  TextSelection.near(
                    tr.doc.resolve(Math.min(tr.doc.content.size, tr.mapping.map(itemEnd))),
                    1,
                  ),
                );
                view.dispatch(tr.scrollIntoView());
              }
            }
          }
          return true;
        }
      }

      return false;
    };

    const handleBackwardDelete = () => {
      const { state } = this.editor;
      const { selection } = state;
      if (selection instanceof CellSelection) return false;

      if (!selection.empty) {
        const fromCell = findEnclosingCell(selection.$from);
        const toCell = findEnclosingCell(selection.$to);
        if (fromCell && toCell && fromCell.pos !== toCell.pos) return true;
        return false;
      }

      const cell = findEnclosingCell(selection.$from);
      if (!cell) return false;

      if (
        isAtCellBoundary(selection.$from, cell.depth, -1) &&
        selection.$from.depth === cell.depth + 1 &&
        selection.$from.parent.type.name === "paragraph"
      ) {
        return true;
      }

      return false;
    };

    return {
      Delete: handleForwardDelete,
      "Mod-Delete": handleForwardDelete,
      Backspace: handleBackwardDelete,
      "Mod-Backspace": handleBackwardDelete,
    };
  },
});

export const CELL_STYLE_ATTR_KEYS = [
  "backgroundColor",
  "color",
  "fontSize",
  "textAlign",
  "verticalAlign",
  "border",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
  "diagonalDown",
  "diagonalUp",
] as const;

export type CellStyleAttrKey = (typeof CELL_STYLE_ATTR_KEYS)[number];

function sliceIsTableCells(slice: Slice): boolean {
  if (slice.size === 0) return false;
  let { content, openStart, openEnd } = slice;
  while (
    content.childCount === 1 &&
    ((openStart > 0 && openEnd > 0) ||
      content.child(0).type.spec.tableRole === "table")
  ) {
    openStart = Math.max(0, openStart - 1);
    openEnd = Math.max(0, openEnd - 1);
    content = content.child(0).content;
  }
  const first = content.firstChild;
  if (!first) return false;
  const role = first.type.spec.tableRole;
  return role === "row" || role === "cell" || role === "header_cell";
}

function fitSliceToCellContent(cellType: NodeType, slice: Slice): Fragment {
  if (slice.size === 0) {
    return cellType.createAndFill()?.content ?? Fragment.empty;
  }
  const empty = cellType.createAndFill();
  if (!empty) return Fragment.empty;
  const fitted = new Transform(empty).replace(0, empty.content.size, slice).doc;
  return fitted.content;
}

/**
 * Preserves existing destination cell styling (background fill, borders, text
 * style, alignment) and table column widths when pasting content into a
 * multi-cell selection or pasting table cells into another table.
 */
export const TablePastePreserveFormatting = Extension.create({
  name: "tablePastePreserveFormatting",
  priority: 1000,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste(view, event, slice) {
            if (!view.editable || !isInTable(view.state)) return false;
            const sel = view.state.selection;

            if (!sliceIsTableCells(slice)) {
              if (!(sel instanceof CellSelection)) return false;
              const cells: Array<{ pos: number; node: PMNode }> = [];
              sel.forEachCell((node, pos) => {
                cells.push({ pos, node });
              });
              if (cells.length === 0) return false;
              cells.sort((a, b) => b.pos - a.pos);

              const tr = view.state.tr;
              for (const { pos, node } of cells) {
                const content = fitSliceToCellContent(node.type, slice);
                tr.replaceWith(pos + 1, pos + node.nodeSize - 1, content);
              }
              const nextAnchor = tr.doc.resolve(
                tr.mapping.map(sel.$anchorCell.pos, -1),
              );
              const nextHead = tr.doc.resolve(
                tr.mapping.map(sel.$headCell.pos, -1),
              );
              tr.setSelection(new CellSelection(nextAnchor, nextHead));
              view.dispatch(tr.scrollIntoView());
              return true;
            }

            const preRect = selectedRect(view.state);
            const { table: preTable, tableStart, map: preMap } = preRect;
            const { hasColwidth, widths } = readSavedTableColumnWidths(
              preTable,
              preMap,
            );
            const { hasWidthPercent, percents } = hasColwidth
              ? {
                  hasWidthPercent: false,
                  percents: [] as Array<number | null>,
                }
              : readSavedTableWidthPercents(preTable, preMap);

            const origAttrsByCoord = new Map<string, Record<string, unknown>>();
            for (let r = 0; r < preMap.height; r += 1) {
              for (let c = 0; c < preMap.width; c += 1) {
                const offset = preMap.map[r * preMap.width + c]!;
                const node = preTable.nodeAt(offset);
                if (node) origAttrsByCoord.set(`${r}:${c}`, node.attrs);
              }
            }

            const dispatchCapture: { tr: Transaction | null } = { tr: null };
            const proxyView = Object.create(view, {
              dispatch: {
                value: (tr: Transaction) => {
                  dispatchCapture.tr = tr;
                },
              },
            }) as Editor["view"];

            pmTableHandlePaste(proxyView, event, slice);

            const capturedTr = dispatchCapture.tr!;
            const updatedTable = capturedTr.doc.nodeAt(tableStart - 1);
            if (updatedTable && updatedTable.type.name === "table") {
              const postMap = TableMap.get(updatedTable);
              const postSel = capturedTr.selection as CellSelection;
              const bounds = postMap.rectBetween(
                postSel.$anchorCell.pos - tableStart,
                postSel.$headCell.pos - tableStart,
              );

              const seen = new Set<number>();
              for (let r = bounds.top; r < bounds.bottom; r += 1) {
                for (let c = bounds.left; c < bounds.right; c += 1) {
                  const offset = postMap.map[r * postMap.width + c]!;
                  if (seen.has(offset)) continue;
                  seen.add(offset);
                  const cell = updatedTable.nodeAt(offset);
                  if (!cell) continue;

                  const destAttrs = origAttrsByCoord.get(`${r}:${c}`);
                  const nextAttrs: Record<string, unknown> = { ...cell.attrs };
                  let changed = false;

                  for (const key of CELL_STYLE_ATTR_KEYS) {
                    if (nextAttrs[key] == null && destAttrs?.[key] != null) {
                      nextAttrs[key] = destAttrs[key];
                      changed = true;
                    }
                  }

                  const span = Math.max(1, Number(cell.attrs.colspan) || 1);
                  if (hasColwidth) {
                    const resolvedColwidths: number[] = [];
                    const existingCw = Array.isArray(cell.attrs.colwidth)
                      ? (cell.attrs.colwidth as unknown[])
                      : [];
                    for (let j = 0; j < span; j += 1) {
                      const colIdx = c + j;
                      if (colIdx < widths.length) {
                        resolvedColwidths.push(
                          widths[colIdx] ?? TABLE_CELL_MIN_WIDTH,
                        );
                      } else {
                        const raw = Number(existingCw[j]);
                        resolvedColwidths.push(
                          Number.isFinite(raw) && raw > 0
                            ? raw
                            : TABLE_CELL_MIN_WIDTH,
                        );
                      }
                    }
                    const prevCw = Array.isArray(cell.attrs.colwidth)
                      ? cell.attrs.colwidth
                      : null;
                    const cwMatches =
                      prevCw !== null &&
                      prevCw.length === resolvedColwidths.length &&
                      prevCw.every((v, i) => v === resolvedColwidths[i]);
                    if (!cwMatches || cell.attrs.widthPercent != null) {
                      nextAttrs.colwidth = resolvedColwidths;
                      nextAttrs.widthPercent = null;
                      changed = true;
                    }
                  } else if (hasWidthPercent) {
                    let sumPct = 0;
                    let allKnown = true;
                    for (let j = 0; j < span; j += 1) {
                      const pct =
                        c + j < percents.length ? percents[c + j] : null;
                      if (pct == null) {
                        allKnown = false;
                        break;
                      }
                      sumPct += pct;
                    }
                    if (allKnown) {
                      const formatted = formatPercentWidth(sumPct);
                      if (
                        nextAttrs.widthPercent !== formatted ||
                        nextAttrs.colwidth != null
                      ) {
                        nextAttrs.widthPercent = formatted;
                        nextAttrs.colwidth = null;
                        changed = true;
                      }
                    }
                  }

                  if (changed) {
                    capturedTr.setNodeMarkup(
                      tableStart + offset,
                      undefined,
                      nextAttrs,
                    );
                  }
                }
              }
            }

            view.dispatch(capturedTr.scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});
