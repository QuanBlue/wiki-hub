"use client";

import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { type Editor } from "@tiptap/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

import {
  normaliseTableHeaderLevel,
  TABLE_STICKY_COLUMNS_KEY,
  type TableHeaderLevel,
} from "./table-extensions";

export type TableRowHeaderMeta = {
  index: number;
  explicitLevel: TableHeaderLevel;
  allHeaderCells: boolean;
  allColHeaders?: boolean;
  maxRowSpan?: number;
  top: number;
  bottom: number;
  height: number;
};

export type StickyHeaderBlock = {
  level: 1 | 2;
  startIndex: number;
  endIndex: number;
  top: number;
  bottom: number;
  height: number;
};

/**
 * Classifies a table's rows into contiguous sticky header blocks.
 * Unmarked leading `<th>` rows auto-classify as Level 1 for backwards
 * compatibility with existing tables; any explicit `data-header-level` row
 * stops implicit inheritance and groups contiguous rows of the same level.
 */
export function classifyTableHeaderBlocks(rows: TableRowHeaderMeta[]): {
  effectiveLevels: TableHeaderLevel[];
  blocks: StickyHeaderBlock[];
} {
  let inLeadingImplicit = true;
  let spannedUntil = -1;
  let spannedLevel: TableHeaderLevel = null;
  const effectiveLevels: TableHeaderLevel[] = rows.map((row, index) => {
    const effectiveRowHeader = row.allHeaderCells && !row.allColHeaders;
    if (index === 0 && !effectiveRowHeader) {
      inLeadingImplicit = false;
    }
    let level: TableHeaderLevel = null;
    if (row.explicitLevel !== null) {
      inLeadingImplicit = false;
      level = row.explicitLevel;
    } else if (
      index <= spannedUntil &&
      row.allHeaderCells &&
      spannedLevel !== null
    ) {
      level = spannedLevel;
    } else if (inLeadingImplicit && effectiveRowHeader) {
      level = 1;
    } else {
      inLeadingImplicit = false;
    }
    const span = Math.max(1, row.maxRowSpan ?? 1);
    if (level !== null && span > 1) {
      spannedUntil = Math.max(spannedUntil, index + span - 1);
      spannedLevel = level;
    }
    return level;
  });

  const blocks: StickyHeaderBlock[] = [];
  let current: StickyHeaderBlock | null = null;
  for (let i = 0; i < rows.length; i += 1) {
    const level = effectiveLevels[i] ?? null;
    const row = rows[i]!;
    if (level === null) {
      if (current) {
        blocks.push(current);
        current = null;
      }
      continue;
    }
    if (current && current.level === level && current.endIndex === i - 1) {
      current.endIndex = i;
      current.bottom = row.bottom;
      current.height = Math.max(0, current.bottom - current.top);
    } else {
      if (current) blocks.push(current);
      current = {
        level,
        startIndex: i,
        endIndex: i,
        top: row.top,
        bottom: row.bottom,
        height: Math.max(0, row.bottom - row.top),
      };
    }
  }
  if (current) blocks.push(current);

  return { effectiveLevels, blocks };
}

/**
 * Resolves which H1 and H2 blocks should currently stick below `stickyTop`,
 * plus the negative `translateY` push-up offset as the next H1 block or the
 * bottom of the table approaches.
 */
export function computeActiveStickyHeaders(
  tableRect: { top: number; bottom: number },
  blocks: StickyHeaderBlock[],
  stickyTop: number,
): {
  h1: StickyHeaderBlock | null;
  h2: StickyHeaderBlock | null;
  translateY: number;
} {
  if (blocks.length === 0 || tableRect.bottom <= stickyTop + 16) {
    return { h1: null, h2: null, translateY: 0 };
  }

  let activeH1Idx = -1;
  let activeH2Idx = -1;
  let h1: StickyHeaderBlock | null = null;
  let h2: StickyHeaderBlock | null = null;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!;
    if (block.level === 1) {
      if (block.top < stickyTop) {
        h1 = block;
        activeH1Idx = i;
        h2 = null;
        activeH2Idx = -1;
      }
    } else {
      const threshold = stickyTop + (h1 ? h1.height : 0);
      if (block.top < threshold) {
        h2 = block;
        activeH2Idx = i;
      }
    }
  }

  if (!h1 && !h2) {
    return { h1: null, h2: null, translateY: 0 };
  }

  const stackHeight = (h1?.height ?? 0) + (h2?.height ?? 0);
  const tableBottomOffset =
    tableRect.bottom < stickyTop + stackHeight
      ? tableRect.bottom - (stickyTop + stackHeight)
      : 0;

  let nextH1Offset = 0;
  const searchStart = Math.max(activeH1Idx, activeH2Idx) + 1;
  for (let i = searchStart; i < blocks.length; i += 1) {
    const candidate = blocks[i]!;
    if (candidate.level === 1) {
      if (
        candidate.top >= stickyTop &&
        candidate.top < stickyTop + stackHeight
      ) {
        nextH1Offset = candidate.top - (stickyTop + stackHeight);
      }
      break;
    }
  }

  const translateY = Math.min(0, tableBottomOffset, nextH1Offset);
  return { h1, h2, translateY };
}

type OverlayEntry = {
  id: string;
  table: HTMLTableElement;
  wrapper: HTMLElement;
  stickyTop: number;
  wrapperLeft: number;
  wrapperWidth: number;
  scrollLeft: number;
  translateY: number;
  tableWidth: number;
  tableClassName: string;
  rowIndices: number[];
  rowHeights: number[];
  h1Height: number;
  h2Height: number;
  colWidths: number[];
  signature: string;
};

function directTableRows(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.querySelectorAll("tr")).filter(
    (row) => row.closest("table") === table,
  );
}

function directTableColumns(table: HTMLTableElement): HTMLTableColElement[] {
  return Array.from(table.querySelectorAll("col")).filter(
    (col) => col.closest("table") === table,
  );
}

function directRowCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
  return Array.from(row.children).filter(
    (child): child is HTMLTableCellElement =>
      child.tagName === "TD" || child.tagName === "TH",
  );
}

function measureStickyChromeBottom(container: HTMLElement): number {
  let maxBottom = 0;
  const viewportHalf = (window.innerHeight || 900) * 0.5;
  const candidates = document.querySelectorAll<HTMLElement>(
    'header, [data-sticky-chrome="true"]',
  );

  candidates.forEach((el) => {
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return;
    const isTopStickyCandidate =
      el.dataset.stickyChrome === "true" ||
      style.position === "sticky" ||
      style.position === "fixed" ||
      el.tagName === "HEADER";
    if (!isTopStickyCandidate) return;

    const rect = el.getBoundingClientRect();
    if (rect.height <= 0 || rect.width <= 0) return;
    if (rect.top <= viewportHalf && rect.bottom <= viewportHalf) {
      maxBottom = Math.max(maxBottom, rect.bottom);
    }
  });

  // Also respect an enclosing vertical scroll box (e.g. a modal or split pane).
  let current: HTMLElement | null = container.parentElement;
  while (current && current !== document.body) {
    const style = window.getComputedStyle(current);
    if (
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      current.scrollHeight > current.clientHeight + 2
    ) {
      const rect = current.getBoundingClientRect();
      if (rect.height > 0) {
        maxBottom = Math.max(maxBottom, rect.top);
      }
      break;
    }
    current = current.parentElement;
  }

  return Math.round(maxBottom);
}

function measureTableColumnWidths(
  table: HTMLTableElement,
  tableWidth: number,
  rows: HTMLTableRowElement[],
): number[] {
  const cols = directTableColumns(table);
  if (cols.length > 0) {
    const widths = cols.map((col) => {
      const rectWidth = col.getBoundingClientRect().width;
      if (rectWidth > 0) return Math.round(rectWidth);
      const styleWidth = Number.parseFloat(col.style.width);
      return Number.isFinite(styleWidth) && styleWidth > 0
        ? Math.round(styleWidth)
        : 0;
    });
    if (widths.every((w) => w > 0)) return widths;
  }

  const firstRow = rows[0];
  if (!firstRow) return [];
  const cells = directRowCells(firstRow);
  const resolved: number[] = [];
  cells.forEach((cell) => {
    const span = Math.max(1, Number(cell.colSpan) || 1);
    const rectWidth = cell.getBoundingClientRect().width;
    const perCol =
      rectWidth > 0
        ? rectWidth / span
        : tableWidth > 0
          ? tableWidth / Math.max(1, cells.length)
          : 100;
    for (let i = 0; i < span; i += 1) {
      resolved.push(Math.max(48, Math.round(perCol)));
    }
  });
  return resolved;
}

function findScrollContainer(element: HTMLElement): HTMLElement | null {
  let current: HTMLElement | null = element.parentElement;
  while (current && current !== document.body) {
    const style = window.getComputedStyle(current);
    if (
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      current.scrollHeight > current.clientHeight + 2
    ) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function buildClonedStickyRow(
  sourceRow: HTMLTableRowElement,
  origRowIndex: number,
  blockEndIndex: number,
  heightPx: number,
): HTMLTableRowElement {
  const clone = sourceRow.cloneNode(true) as HTMLTableRowElement;
  clone.removeAttribute("id");
  clone.classList.remove("wikihub-active-table-row");
  if (heightPx > 0) {
    clone.style.height = `${Math.round(heightPx)}px`;
  }

  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  clone.querySelectorAll("[contenteditable]").forEach((el) => {
    el.removeAttribute("contenteditable");
  });
  clone
    .querySelectorAll("[data-table-header-badge], [data-table-col-header-badge]")
    .forEach((el) => el.remove());

  const maxSpanRemaining = Math.max(1, blockEndIndex - origRowIndex + 1);
  const cells = directRowCells(clone);
  cells.forEach((cell, cellIdx) => {
    cell.classList.remove("selectedCell", "wikihub-column-resize-target");
    cell.setAttribute("data-orig-row-index", String(origRowIndex));
    cell.setAttribute("data-orig-cell-index", String(cellIdx));
    if (cell.rowSpan > maxSpanRemaining) {
      if (maxSpanRemaining === 1) cell.removeAttribute("rowspan");
      else cell.setAttribute("rowspan", String(maxSpanRemaining));
    }
  });

  return clone;
}

function annotateStickyOverlayColumns(
  tableEl: HTMLTableElement,
  colWidths: number[],
) {
  const rows = directTableRows(tableEl);
  if (rows.length === 0 || colWidths.length === 0) return;
  const occupied = new Set<string>();
  const stickyCols = Array<boolean>(colWidths.length).fill(false);
  const stickyCells: Array<{
    cell: HTMLTableCellElement;
    startCol: number;
    endCol: number;
  }> = [];

  rows.forEach((row, r) => {
    let c = 0;
    directRowCells(row).forEach((cell) => {
      while (occupied.has(`${r}:${c}`)) c += 1;
      const colSpan = Math.max(1, Number(cell.colSpan) || 1);
      const rowSpan = Math.max(1, Number(cell.rowSpan) || 1);
      for (let dr = 0; dr < rowSpan; dr += 1) {
        for (let dc = 0; dc < colSpan; dc += 1) {
          occupied.add(`${r + dr}:${c + dc}`);
        }
      }
      if (cell.getAttribute("data-header-col") === "true") {
        stickyCells.push({ cell, startCol: c, endCol: c + colSpan - 1 });
        for (let dc = 0; dc < colSpan && c + dc < stickyCols.length; dc += 1) {
          stickyCols[c + dc] = true;
        }
      }
      c += colSpan;
    });
  });

  if (stickyCells.length === 0) return;

  const naturalLeftByCol: number[] = [];
  const stickyLeftByCol: number[] = [];
  let accNatural = 0;
  let accSticky = 0;
  let lastStickyCol = -1;
  for (let col = 0; col < colWidths.length; col += 1) {
    naturalLeftByCol[col] = accNatural;
    stickyLeftByCol[col] = accSticky;
    const w = colWidths[col]!;
    accNatural += w;
    if (stickyCols[col]) {
      accSticky += w;
      lastStickyCol = col;
    }
  }

  for (const { cell, startCol, endCol } of stickyCells) {
    cell.setAttribute(
      "data-sticky-col-natural-left",
      String(naturalLeftByCol[startCol] ?? 0),
    );
    cell.setAttribute(
      "data-sticky-col-left",
      String(stickyLeftByCol[startCol] ?? 0),
    );
    if (endCol === lastStickyCol) {
      cell.classList.add("wikihub-sticky-col-last");
    }
  }
}

function syncStickyOverlayColumns(
  tableEl: HTMLTableElement,
  scrollLeft: number,
) {
  tableEl
    .querySelectorAll<HTMLElement>("[data-sticky-col-left]")
    .forEach((cell) => {
      const naturalLeft = Number(
        cell.getAttribute("data-sticky-col-natural-left"),
      );
      const stickyLeft = Number(cell.getAttribute("data-sticky-col-left"));
      const offsetX = Math.max(0, scrollLeft - (naturalLeft - stickyLeft));
      cell.style.transform =
        offsetX > 0 ? `translate3d(${offsetX}px, 0, 0)` : "";
    });
}

function StickyTableOverlay({
  entry,
  editor,
  editable,
}: {
  entry: OverlayEntry;
  editor?: Editor | null;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const tableRef = useRef<HTMLTableElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const targetTable = tableRef.current;
    if (!targetTable) return;

    const allSourceRows = directTableRows(entry.table);
    const fragment = document.createDocumentFragment();

    if (entry.colWidths.length > 0) {
      const colgroup = document.createElement("colgroup");
      entry.colWidths.forEach((w) => {
        const col = document.createElement("col");
        col.style.width = `${w}px`;
        colgroup.appendChild(col);
      });
      fragment.appendChild(colgroup);
    }

    const tbody = document.createElement("tbody");
    const h1Count = entry.h1Height > 0 ? entry.rowIndices.filter((_, i) => i < entry.rowIndices.length).length : 0;
    void h1Count;

    let cursorY = 0;
    entry.rowIndices.forEach((origIdx, i) => {
      const src = allSourceRows[origIdx];
      if (!src) return;
      const inH1Block = entry.h1Height > 0 && cursorY < entry.h1Height - 0.5;
      const blockEnd = inH1Block
        ? entry.rowIndices.reduce((acc, idx, j) => {
            const hSum = entry.rowHeights
              .slice(0, j + 1)
              .reduce((a, b) => a + b, 0);
            return hSum <= entry.h1Height + 0.5 ? idx : acc;
          }, origIdx)
        : entry.rowIndices[entry.rowIndices.length - 1] ?? origIdx;

      const rowHeight = entry.rowHeights[i] ?? 0;
      cursorY += rowHeight;
      tbody.appendChild(buildClonedStickyRow(src, origIdx, blockEnd, rowHeight));
    });
    fragment.appendChild(tbody);
    targetTable.replaceChildren(fragment);
    annotateStickyOverlayColumns(targetTable, entry.colWidths);
    syncStickyOverlayColumns(targetTable, entry.wrapper.scrollLeft);
  }, [entry]);

  useEffect(() => {
    const syncHorizontal = () => {
      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${-entry.wrapper.scrollLeft}px, ${entry.translateY}px, 0)`;
      }
      if (tableRef.current) {
        syncStickyOverlayColumns(tableRef.current, entry.wrapper.scrollLeft);
      }
    };
    entry.wrapper.addEventListener("scroll", syncHorizontal, { passive: true });
    return () => entry.wrapper.removeEventListener("scroll", syncHorizontal);
  }, [entry.wrapper, entry.translateY]);

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const clickedCell = target?.closest(
      "[data-orig-row-index][data-orig-cell-index]",
    ) as HTMLElement | null;
    if (!clickedCell) return;

    const origRowIdx = Number(clickedCell.getAttribute("data-orig-row-index"));
    const origCellIdx = Number(clickedCell.getAttribute("data-orig-cell-index"));
    const allRows = directTableRows(entry.table);
    const realRow = allRows[origRowIdx];
    const realCell = realRow ? directRowCells(realRow)[origCellIdx] : null;
    if (!realRow || !realCell) return;

    if (!editable) {
      const clickedLink = target?.closest("a");
      if (clickedLink) {
        const clonedLinks = Array.from(clickedCell.querySelectorAll("a"));
        const linkIdx = clonedLinks.indexOf(clickedLink as HTMLAnchorElement);
        const realLink =
          linkIdx >= 0
            ? (realCell.querySelectorAll("a")[linkIdx] as
                | HTMLAnchorElement
                | undefined)
            : undefined;
        if (realLink) {
          event.preventDefault();
          realLink.click();
        }
      }
      return;
    }

    event.preventDefault();
    const rowRect = realRow.getBoundingClientRect();
    const delta = rowRect.top - (entry.stickyTop + 8);
    const scrollContainer = findScrollContainer(entry.table);
    if (scrollContainer && typeof scrollContainer.scrollBy === "function") {
      scrollContainer.scrollBy({ top: delta, behavior: "smooth" });
    } else if (typeof window.scrollBy === "function") {
      window.scrollBy({ top: delta, behavior: "smooth" });
    }

    if (editor) {
      try {
        const pos = editor.view.posAtDOM(realCell, 0);
        const $pos = editor.state.doc.resolve(
          Math.min(editor.state.doc.content.size, pos + 1),
        );
        const selection = TextSelection.near($pos, 1);
        editor.view.dispatch(editor.state.tr.setSelection(selection));
        editor.view.focus();
      } catch {
        editor.view.focus();
      }
    }
  };

  return (
    <div
      data-sticky-table-overlay="true"
      className={cn(
        "wikihub-sticky-header-overlay fixed z-[19] overflow-hidden",
        editable && "cursor-pointer",
      )}
      style={{
        top: entry.stickyTop,
        left: entry.wrapperLeft,
        width: entry.wrapperWidth,
      }}
      title={editable ? t("editor.stickyHeaderJumpHint") : undefined}
      onClick={handleClick}
    >
      <div
        ref={trackRef}
        style={{
          transform: `translate3d(${-entry.scrollLeft}px, ${entry.translateY}px, 0)`,
          willChange: "transform",
        }}
      >
        <table
          ref={tableRef}
          className={cn(
            "wikihub-sticky-header-table border-collapse",
            entry.tableClassName,
          )}
          style={{
            width: entry.tableWidth > 0 ? `${entry.tableWidth}px` : "100%",
            tableLayout: "fixed",
          }}
        />
      </div>
    </div>
  );
}

/**
 * Renders sticky 1- or 2-level table header overlays (`Header 1` + `Header 2`)
 * while scrolling vertically through tall tables.
 */
export function TableStickyHeaders({
  editor,
  containerRef,
  editable,
}: {
  editor?: Editor | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
  editable: boolean;
}) {
  const [overlays, setOverlays] = useState<OverlayEntry[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastPushedColWidthsRef = useRef<Map<number, string>>(new Map());

  const recompute = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      setOverlays((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const stickyTop = measureStickyChromeBottom(container);
    const tables = Array.from(
      container.querySelectorAll<HTMLTableElement>(".tableWrapper > table"),
    );

    const nextOverlays: OverlayEntry[] = [];

    tables.forEach((table, tableIdx) => {
      const wrapper = table.closest(".tableWrapper") as HTMLElement | null;
      if (!wrapper) return;

      const rows = directTableRows(table);
      if (rows.length === 0) return;

      const tableRect = table.getBoundingClientRect();
      const wrapperRect = wrapper.getBoundingClientRect();
      if (wrapperRect.width <= 0) return;

      const tableWidth = Math.round(
        tableRect.width ||
          Number.parseFloat(table.style.width) ||
          wrapperRect.width,
      );
      const colWidths = measureTableColumnWidths(table, tableWidth, rows);

      const hasStickyCols =
        table.querySelector('[data-header-col="true"]') !== null;
      if (
        hasStickyCols &&
        colWidths.length > 0 &&
        editor &&
        !editor.isDestroyed &&
        editor.view.dom.contains(table)
      ) {
        const domPos = editor.view.posAtDOM(table, 0);
        const $pos = editor.state.doc.resolve(domPos);
        let tablePos = -1;
        for (let d = $pos.depth; d >= 0; d -= 1) {
          if ($pos.node(d).type.name === "table") {
            tablePos = $pos.before(d);
            break;
          }
        }
        if (tablePos >= 0) {
          const sig = colWidths.join(",");
          if (lastPushedColWidthsRef.current.get(tablePos) !== sig) {
            lastPushedColWidthsRef.current.set(tablePos, sig);
            editor.view.dispatch(
              editor.state.tr.setMeta(TABLE_STICKY_COLUMNS_KEY, {
                tablePos,
                colWidths,
              }),
            );
          }
        }
      }

      const rowMetas: TableRowHeaderMeta[] = rows.map((row, index) => {
        const rect = row.getBoundingClientRect();
        const cells = directRowCells(row);
        const allHeaderCells =
          cells.length > 0 && cells.every((c) => c.tagName === "TH");
        const allColHeaders =
          cells.length > 0 &&
          cells.every((c) => c.getAttribute("data-header-col") === "true");
        const maxRowSpan = Math.max(
          1,
          ...cells.map((c) => Math.max(1, Number(c.rowSpan) || 1)),
        );
        return {
          index,
          explicitLevel: normaliseTableHeaderLevel(
            row.getAttribute("data-header-level"),
          ),
          allHeaderCells,
          allColHeaders,
          maxRowSpan,
          top: rect.top,
          bottom: rect.bottom,
          height: rect.height,
        };
      });

      const { blocks } = classifyTableHeaderBlocks(rowMetas);
      if (blocks.length === 0) return;

      const active = computeActiveStickyHeaders(tableRect, blocks, stickyTop);
      if (!active.h1 && !active.h2) return;

      const rowIndices: number[] = [];
      const rowHeights: number[] = [];
      if (active.h1) {
        for (let i = active.h1.startIndex; i <= active.h1.endIndex; i += 1) {
          rowIndices.push(i);
          rowHeights.push(rowMetas[i]!.height);
        }
      }
      if (active.h2) {
        for (let i = active.h2.startIndex; i <= active.h2.endIndex; i += 1) {
          rowIndices.push(i);
          rowHeights.push(rowMetas[i]!.height);
        }
      }

      const signature = `${tableIdx}:${rowIndices.join(",")}:${colWidths.join(",")}:${table.getAttribute("data-header-sig") ?? ""}`;

      nextOverlays.push({
        id: `sticky-table-${tableIdx}`,
        table,
        wrapper,
        stickyTop,
        wrapperLeft: Math.round(wrapperRect.left),
        wrapperWidth: Math.round(wrapperRect.width),
        scrollLeft: wrapper.scrollLeft,
        translateY: Math.round(active.translateY),
        tableWidth,
        tableClassName: table.className,
        rowIndices,
        rowHeights,
        h1Height: active.h1?.height ?? 0,
        h2Height: active.h2?.height ?? 0,
        colWidths,
        signature,
      });
    });

    setOverlays((prev) =>
      prev.length === 0 && nextOverlays.length === 0 ? prev : nextOverlays,
    );
  }, [containerRef, editor]);

  const scheduleRecompute = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      recompute();
    });
  }, [recompute]);

  useEffect(() => {
    const initialFrame = window.requestAnimationFrame(() => {
      recompute();
    });

    const onScrollOrResize = () => scheduleRecompute();
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.getMeta(TABLE_STICKY_COLUMNS_KEY)) return;
      scheduleRecompute();
    };
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);

    if (editor) {
      editor.on("update", onScrollOrResize);
      editor.on("transaction", onTransaction);
    }

    const container = containerRef.current;
    const observer =
      container && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(onScrollOrResize)
        : null;
    if (container && observer) observer.observe(container);

    return () => {
      window.cancelAnimationFrame(initialFrame);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      if (editor) {
        editor.off("update", onScrollOrResize);
        editor.off("transaction", onTransaction);
      }
      observer?.disconnect();
    };
  }, [containerRef, editor, recompute, scheduleRecompute]);

  if (overlays.length === 0) {
    return null;
  }

  return (
    <>
      {overlays.map((entry) => (
        <StickyTableOverlay
          key={entry.id}
          entry={entry}
          editor={editor}
          editable={editable}
        />
      ))}
    </>
  );
}
