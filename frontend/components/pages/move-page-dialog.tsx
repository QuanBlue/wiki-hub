"use client";

import {
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderTree,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { inputClassName } from "@/components/ui/input";
import { SearchHighlightText } from "@/components/ui/search-highlight-text";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, ApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { foldText } from "@/lib/search-highlight";
import { cn } from "@/lib/utils";
import type { Space, WikiPage } from "@/types/api";

function pageHref(spaceKey: string, slug: string): string {
  return `/spaces/${encodeURIComponent(spaceKey)}/pages/${encodeURIComponent(slug)}`;
}

function descendantIds(pages: WikiPage[], rootId: string): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const page of pages) {
    if (!page.parent_id) continue;
    const children = childrenByParent.get(page.parent_id) ?? [];
    children.push(page.id);
    childrenByParent.set(page.parent_id, children);
  }

  const descendants = new Set<string>([rootId]);
  const pending = [rootId];
  while (pending.length > 0) {
    const pageId = pending.pop();
    if (!pageId) continue;
    for (const childId of childrenByParent.get(pageId) ?? []) {
      if (descendants.has(childId)) continue;
      descendants.add(childId);
      pending.push(childId);
    }
  }
  return descendants;
}

type ParentTreeOption = {
  id: string;
  title: string;
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
  expanded: boolean;
  isMatch: boolean;
  isTopLevel?: boolean;
};

function optionDomId(item: ParentTreeOption): string {
  return item.isTopLevel
    ? "move-page-parent-option-__top__"
    : `move-page-parent-option-${item.id}`;
}

export function MovePageDialog({
  space,
  page,
  pages,
  open: controlledOpen,
  onOpenChange,
}: {
  space: Space;
  page: WikiPage;
  pages: WikiPage[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [destinationKey, setDestinationKey] = useState(space.key);
  const [destinationPages, setDestinationPages] = useState<WikiPage[]>(pages);
  const [parentId, setParentId] = useState(page.parent_id ?? "");
  const [parentSearch, setParentSearch] = useState("");
  const [parentOpen, setParentOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const excludedIds = useMemo(
    () => descendantIds(pages, page.id),
    [page.id, pages],
  );
  const parentPickerRef = useRef<HTMLDivElement>(null);
  const parentInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialize the form from the page when the dialog opens
    setDestinationKey(space.key);
    setDestinationPages(pages);
    setParentId(page.parent_id ?? "");
    setParentSearch("");
    setParentOpen(false);
    setCollapsedIds(new Set());
    setLoading(true);
    void api
      .get<Space[]>("/api/v1/spaces")
      .then(setSpaces)
      .catch(() => toast.error(t("movePage.loadSpacesError")))
      .finally(() => setLoading(false));
  }, [open, page.parent_id, pages, space.key, t]);

  async function selectDestination(nextKey: string) {
    setDestinationKey(nextKey);
    setParentId("");
    setParentSearch("");
    setParentOpen(false);
    setCollapsedIds(new Set());
    if (nextKey === space.key) {
      setDestinationPages(pages);
      return;
    }

    setLoading(true);
    try {
      setDestinationPages(
        await api.get<WikiPage[]>(
          `/api/v1/spaces/${encodeURIComponent(nextKey)}/pages`,
        ),
      );
    } catch {
      setDestinationPages([]);
      toast.error(t("movePage.loadPagesError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!parentOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!parentPickerRef.current?.contains(event.target as Node)) {
        setParentOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [parentOpen]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const moved = await api.post<WikiPage>(
        `/api/v1/spaces/${encodeURIComponent(space.key)}/pages/${encodeURIComponent(page.slug)}/move`,
        {
          destination_space_key: destinationKey,
          parent_id: parentId || null,
        },
      );
      const destination = spaces.find((item) => item.key === destinationKey);
      toast.success(
        t("movePage.movedToast", {
          title: moved.title,
          destination: destination
            ? ` ${t("movePage.destinationTo", { name: destination.name })}`
            : "",
        }),
      );
      setOpen(false);
      router.push(pageHref(destinationKey, moved.slug));
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : t("movePage.moveError"),
      );
    } finally {
      setPending(false);
    }
  }

  const eligiblePages = useMemo(
    () =>
      destinationPages.filter(
        (candidate) =>
          destinationKey !== space.key || !excludedIds.has(candidate.id),
      ),
    [destinationKey, destinationPages, excludedIds, space.key],
  );

  const { childrenByParent, parentOf } = useMemo(() => {
    const eligibleSet = new Set(eligiblePages.map((item) => item.id));
    const byParent = new Map<string | null, WikiPage[]>();
    const parentMap = new Map<string, string | null>();
    for (const candidate of eligiblePages) {
      const pid =
        candidate.parent_id && eligibleSet.has(candidate.parent_id)
          ? candidate.parent_id
          : null;
      parentMap.set(candidate.id, pid);
      const siblings = byParent.get(pid) ?? [];
      siblings.push(candidate);
      byParent.set(pid, siblings);
    }
    return { childrenByParent: byParent, parentOf: parentMap };
  }, [eligiblePages]);

  const foldedQuery = foldText(parentSearch.trim());
  const hasQuery = foldedQuery.length > 0;
  const topLevelTitle = t("movePage.topLevelPage");

  const visibleItems = useMemo<ParentTreeOption[]>(() => {
    const directMatches = new Set<string>();
    const includedIds = new Set<string>();
    if (hasQuery) {
      for (const candidate of eligiblePages) {
        if (foldText(candidate.title).includes(foldedQuery)) {
          directMatches.add(candidate.id);
        }
      }
      for (const id of directMatches) {
        let cursor: string | null | undefined = id;
        while (cursor && !includedIds.has(cursor)) {
          includedIds.add(cursor);
          cursor = parentOf.get(cursor);
        }
      }
    }

    const flat: ParentTreeOption[] = [];
    if (!hasQuery || foldText(topLevelTitle).includes(foldedQuery)) {
      flat.push({
        id: "",
        title: topLevelTitle,
        depth: 0,
        parentId: null,
        hasChildren: false,
        expanded: false,
        isMatch: true,
        isTopLevel: true,
      });
    }

    const visit = (parentNodeId: string | null, depth: number) => {
      for (const child of childrenByParent.get(parentNodeId) ?? []) {
        if (hasQuery && !includedIds.has(child.id)) continue;
        const rawChildren = childrenByParent.get(child.id) ?? [];
        const visibleChildren = hasQuery
          ? rawChildren.filter((c) => includedIds.has(c.id))
          : rawChildren;
        const hasChildren = visibleChildren.length > 0;
        const expanded =
          hasChildren && (hasQuery || !collapsedIds.has(child.id));
        flat.push({
          id: child.id,
          title: child.title,
          depth,
          parentId: parentOf.get(child.id) ?? null,
          hasChildren,
          expanded,
          isMatch: !hasQuery || directMatches.has(child.id),
        });
        if (expanded) visit(child.id, depth + 1);
      }
    };

    visit(null, 0);
    return flat;
  }, [
    childrenByParent,
    collapsedIds,
    eligiblePages,
    foldedQuery,
    hasQuery,
    parentOf,
    topLevelTitle,
  ]);

  // Reset highlight when opening or typing so Enter immediately confirms either
  // the first matching page (while searching) or the current parent.
  useEffect(() => {
    if (!parentOpen) return;
    if (hasQuery) {
      const firstMatch = visibleItems.findIndex((item) => item.isMatch);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync active keyboard cursor when search query changes
      setHighlightedIndex(firstMatch >= 0 ? firstMatch : 0);
    } else {
      const currentIdx = visibleItems.findIndex((item) => item.id === parentId);
      setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    }
  }, [parentOpen, parentSearch, hasQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeIndex =
    visibleItems.length > 0
      ? Math.min(highlightedIndex, visibleItems.length - 1)
      : -1;
  const activeOption = activeIndex >= 0 ? visibleItems[activeIndex] : undefined;

  useEffect(() => {
    if (!parentOpen || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [parentOpen, activeIndex]);

  function toggleCollapse(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectParentOption(id: string) {
    setParentId(id);
    setParentSearch("");
    setParentOpen(false);
  }

  function handleParentKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!parentOpen) {
        setParentSearch("");
        setParentOpen(true);
        return;
      }
      if (visibleItems.length > 0) {
        setHighlightedIndex((activeIndex + 1) % visibleItems.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!parentOpen) {
        setParentSearch("");
        setParentOpen(true);
        return;
      }
      if (visibleItems.length > 0) {
        setHighlightedIndex(
          (activeIndex - 1 + visibleItems.length) % visibleItems.length,
        );
      }
    } else if (event.key === "ArrowRight") {
      if (!parentOpen || hasQuery || !activeOption?.hasChildren) return;
      event.preventDefault();
      if (!activeOption.expanded) {
        toggleCollapse(activeOption.id);
      } else if (activeIndex + 1 < visibleItems.length) {
        setHighlightedIndex(activeIndex + 1);
      }
    } else if (event.key === "ArrowLeft") {
      if (
        !parentOpen ||
        hasQuery ||
        !activeOption ||
        activeOption.isTopLevel
      ) {
        return;
      }
      event.preventDefault();
      if (activeOption.hasChildren && activeOption.expanded) {
        toggleCollapse(activeOption.id);
      } else if (activeOption.parentId) {
        const parentIdx = visibleItems.findIndex(
          (item) => item.id === activeOption.parentId,
        );
        if (parentIdx >= 0) setHighlightedIndex(parentIdx);
      }
    } else if (event.key === "Home") {
      if (!parentOpen || hasQuery || visibleItems.length === 0) return;
      event.preventDefault();
      setHighlightedIndex(0);
    } else if (event.key === "End") {
      if (!parentOpen || hasQuery || visibleItems.length === 0) return;
      event.preventDefault();
      setHighlightedIndex(visibleItems.length - 1);
    } else if (event.key === "Enter") {
      if (!parentOpen) return;
      event.preventDefault();
      if (activeOption) selectParentOption(activeOption.id);
    }
  }

  const selectedParent = destinationPages.find(
    (candidate) => candidate.id === parentId,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {controlledOpen === undefined ? (
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm">
            <FolderInput />
            {t("movePage.trigger")}
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent
        title={t("movePage.title")}
        description={t("movePage.description")}
        className="overflow-visible"
        onEscapeKeyDown={(event) => {
          if (parentOpen) {
            event.preventDefault();
            setParentOpen(false);
          }
        }}
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="move-page-space">
              {t("movePage.destinationLabel")}
            </Label>
            <Select
              value={destinationKey}
              onValueChange={(value) => void selectDestination(value)}
              disabled={loading || pending}
            >
              <SelectTrigger
                id="move-page-space"
                aria-label={t("movePage.destinationLabel")}
              >
                <SelectValue>
                  {spaces.find((candidate) => candidate.key === destinationKey)
                    ?.name ?? space.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {spaces.length === 0 ? (
                  <SelectItem value={space.key}>{space.name}</SelectItem>
                ) : null}
                {spaces.map((candidate) => (
                  <SelectItem key={candidate.id} value={candidate.key}>
                    {candidate.name} ({candidate.key})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="move-page-parent">
              {t("movePage.parentLabel")}
            </Label>
            <div ref={parentPickerRef} className="relative">
              <Search
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2"
              />
              <input
                ref={parentInputRef}
                id="move-page-parent"
                type="text"
                role="combobox"
                aria-expanded={parentOpen}
                aria-controls="move-page-parent-options"
                aria-activedescendant={
                  parentOpen && activeOption
                    ? optionDomId(activeOption)
                    : undefined
                }
                value={
                  parentOpen ? parentSearch : (selectedParent?.title ?? "")
                }
                onFocus={() => {
                  setParentSearch("");
                  setParentOpen(true);
                }}
                onChange={(event) => {
                  setParentSearch(event.target.value);
                  setParentOpen(true);
                }}
                onKeyDown={handleParentKeyDown}
                placeholder={
                  parentOpen
                    ? t("movePage.searchParentPlaceholder")
                    : t("movePage.topLevelPage")
                }
                className={cn(
                  inputClassName,
                  parentOpen && parentSearch ? "pr-14 pl-9" : "pr-9 pl-9",
                )}
                disabled={loading || pending}
              />
              {parentOpen && parentSearch ? (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setParentSearch("");
                    parentInputRef.current?.focus();
                  }}
                  aria-label={t("search.clearQuery")}
                  className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-8 -translate-y-1/2 cursor-pointer rounded p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
              <ChevronDown
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
              />
              {parentOpen ? (
                <div className="border-border bg-surface-raised absolute z-20 mt-1 w-full overflow-hidden rounded-md border shadow-lg">
                  <div
                    id="move-page-parent-options"
                    role="listbox"
                    className="max-h-[min(14rem,calc(100vh-19rem))] overflow-y-auto p-1"
                  >
                    {visibleItems.length === 0 ? (
                      <p className="text-muted-foreground px-2 py-2 text-sm">
                        {t("movePage.noMatchingPages")}
                      </p>
                    ) : (
                      visibleItems.map((item, index) => {
                        const isHighlighted = index === activeIndex;
                        const isCurrentParent = parentId === item.id;
                        return (
                          <div
                            key={item.isTopLevel ? "__top__" : item.id}
                            ref={(el) => {
                              optionRefs.current[index] = el;
                            }}
                            onMouseEnter={() => setHighlightedIndex(index)}
                            style={{
                              paddingLeft: `${item.depth * 16 + 4}px`,
                            }}
                            className={cn(
                              "flex min-h-8 items-center rounded transition-colors duration-150",
                              isHighlighted
                                ? "bg-surface-selected text-primary"
                                : "hover:bg-surface-hover text-foreground",
                            )}
                          >
                            {item.hasChildren ? (
                              <button
                                type="button"
                                tabIndex={-1}
                                data-tree-toggle="true"
                                aria-expanded={item.expanded}
                                aria-label={t(
                                  item.expanded
                                    ? "workspace.collapseFolderAria"
                                    : "workspace.expandFolderAria",
                                  { title: item.title },
                                )}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleCollapse(item.id);
                                }}
                                className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring flex size-6 shrink-0 cursor-pointer items-center justify-center rounded transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                              >
                                <ChevronRight
                                  aria-hidden
                                  className={cn(
                                    "size-3.5 transition-transform duration-150",
                                    item.expanded && "rotate-90",
                                  )}
                                />
                              </button>
                            ) : (
                              <span aria-hidden className="w-6 shrink-0" />
                            )}
                            <button
                              id={optionDomId(item)}
                              type="button"
                              role="option"
                              aria-label={item.title}
                              aria-selected={isCurrentParent}
                              onClick={() => selectParentOption(item.id)}
                              className={cn(
                                "focus-visible:ring-ring flex min-h-8 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded pr-2 pl-1 text-left text-sm focus-visible:ring-2 focus-visible:outline-none",
                                !item.isMatch &&
                                  !isHighlighted &&
                                  "text-muted-foreground",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                {item.isTopLevel ? (
                                  <FolderTree
                                    aria-hidden
                                    className="size-4 shrink-0"
                                  />
                                ) : item.hasChildren ? (
                                  item.expanded ? (
                                    <FolderOpen
                                      aria-hidden
                                      className="size-4 shrink-0"
                                    />
                                  ) : (
                                    <Folder
                                      aria-hidden
                                      className="size-4 shrink-0"
                                    />
                                  )
                                ) : (
                                  <FileText
                                    aria-hidden
                                    className="size-4 shrink-0"
                                  />
                                )}
                                <span className="truncate">
                                  <SearchHighlightText
                                    text={item.title}
                                    query={parentSearch}
                                  />
                                </span>
                              </span>
                              {isCurrentParent ? (
                                <Check
                                  aria-hidden
                                  className="text-primary size-3.5 shrink-0"
                                />
                              ) : null}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="border-border bg-surface-sunken text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t px-2.5 py-1.5 text-[11px]">
                    <div className="flex items-center gap-2.5">
                      <span>
                        <kbd className="border-border bg-surface rounded border px-1 font-mono">
                          ↑
                        </kbd>{" "}
                        <kbd className="border-border bg-surface rounded border px-1 font-mono">
                          ↓
                        </kbd>{" "}
                        {t("search.hintNavigate")}
                      </span>
                      <span>
                        <kbd className="border-border bg-surface rounded border px-1 font-mono">
                          ←
                        </kbd>{" "}
                        <kbd className="border-border bg-surface rounded border px-1 font-mono">
                          →
                        </kbd>{" "}
                        {t("movePage.hintFold")}
                      </span>
                    </div>
                    <span>
                      <kbd className="border-border bg-surface rounded border px-1 font-mono">
                        ↵
                      </kbd>{" "}
                      {t("search.hintSelect")}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="submit"
              variant="primary"
              disabled={loading || pending}
            >
              {pending ? <Loader2 className="animate-spin" /> : <FolderInput />}
              {pending ? t("movePage.moving") : t("movePage.title")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
