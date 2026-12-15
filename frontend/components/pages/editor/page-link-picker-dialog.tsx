"use client";

import { FileText, Loader2, Paperclip, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { inputClassName } from "@/components/ui/input";
import { SearchHighlightText } from "@/components/ui/search-highlight-text";
import { api } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { SearchResults, WikiPage } from "@/types/api";

export type PageLinkSelection = {
  id: string;
  title: string;
  slug: string;
  spaceKey: string;
};

/**
 * Modal picker for `/page` ("Link to page"): lists current-space pages at
 * first, then switches to cross-space hybrid keyword + semantic search via
 * `/api/v1/search?scope=pages` as the author types.
 */
export function PageLinkPickerDialog({
  open,
  onOpenChange,
  spaceKey,
  currentPageId,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceKey: string;
  currentPageId: string | null;
  onSelect: (page: PageLinkSelection) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [spacePages, setSpacePages] = useState<WikiPage[]>([]);
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResults | null>(
    null,
  );
  const [searchLoading, setSearchLoading] = useState(false);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const latestSearchRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) {
      latestSearchRef.current += 1;
      return;
    }
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset search state and load current-space pages when the picker opens
    setQuery("");
    setSearchResults(null);
    setSearchLoading(false);
    setPickedIndex(null);
    setSpaceLoading(true);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    void api
      .get<WikiPage[]>(
        `/api/v1/spaces/${encodeURIComponent(spaceKey)}/pages`,
      )
      .then((loaded) => {
        if (active) setSpacePages(loaded);
      })
      .catch(() => {
        if (!active) return;
        toast.error(t("editor.loadPagesError"));
        setSpacePages([]);
      })
      .finally(() => {
        if (active) setSpaceLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(focusTimer);
      latestSearchRef.current += 1;
    };
  }, [open, spaceKey, t]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !trimmed) {
      latestSearchRef.current += 1;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear stale cross-space hits when query is emptied
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      const mine = ++latestSearchRef.current;
      setSearchLoading(true);
      try {
        const data = await api.get<SearchResults>(
          `/api/v1/search?q=${encodeURIComponent(trimmed)}&limit=20&scope=pages`,
        );
        if (mine !== latestSearchRef.current) return;
        setSearchResults(data);
        setPickedIndex(null);
      } catch {
        if (mine !== latestSearchRef.current) return;
        setSearchResults({
          query: trimmed,
          pages: [],
          spaces: [],
          terms: [],
        });
      } finally {
        if (mine === latestSearchRef.current) setSearchLoading(false);
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      latestSearchRef.current += 1;
    };
  }, [open, query]);

  const hasQuery = query.trim().length > 0;

  const visibleSpacePages = useMemo(
    () => spacePages.filter((page) => page.id !== currentPageId),
    [spacePages, currentPageId],
  );

  const searchPages = useMemo(
    () =>
      (searchResults?.pages ?? []).filter(
        (page) => page.id !== currentPageId,
      ),
    [searchResults, currentPageId],
  );

  const titlePages = useMemo(
    () => searchPages.filter((page) => page.title_match !== false),
    [searchPages],
  );

  const contentPages = useMemo(
    () => searchPages.filter((page) => page.title_match === false),
    [searchPages],
  );

  const flatItems = useMemo<PageLinkSelection[]>(() => {
    if (!hasQuery) {
      return visibleSpacePages.map((page) => ({
        id: page.id,
        title: page.title,
        slug: page.slug,
        spaceKey,
      }));
    }
    return [...titlePages, ...contentPages].map((page) => ({
      id: page.id,
      title: page.title,
      slug: page.slug,
      spaceKey: page.space_key,
    }));
  }, [hasQuery, visibleSpacePages, spaceKey, titlePages, contentPages]);

  const selectedIndex =
    pickedIndex !== null && pickedIndex < flatItems.length ? pickedIndex : 0;
  const activeOption = flatItems[selectedIndex];

  useEffect(() => {
    if (!open || flatItems.length === 0) return;
    optionRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, selectedIndex, flatItems.length]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (flatItems.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPickedIndex((selectedIndex + 1) % flatItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setPickedIndex(
        (selectedIndex - 1 + flatItems.length) % flatItems.length,
      );
    } else if (event.key === "Enter" && activeOption) {
      event.preventDefault();
      onSelect(activeOption);
    }
  }

  const waitingForResults = hasQuery ? searchResults === null : spaceLoading;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("slash.linkToPageLabel")} className="max-w-xl">
        <div className="space-y-3">
          <div className="relative">
            <Search
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2"
            />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded
              aria-controls="slash-page-picker-options"
              aria-activedescendant={
                activeOption
                  ? `slash-page-option-${activeOption.id}`
                  : undefined
              }
              aria-label={t("editor.searchPagesAria")}
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPickedIndex(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder={t("editor.searchPagesCrossSpace")}
              className={cn(inputClassName, "pr-14 pl-9")}
            />
            {searchLoading && searchResults !== null ? (
              <Loader2
                aria-label={t("editor.loadingPages")}
                className="text-primary pointer-events-none absolute top-1/2 right-9 size-4 -translate-y-1/2 animate-spin"
              />
            ) : null}
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPickedIndex(null);
                  inputRef.current?.focus();
                }}
                aria-label={t("search.clearQuery")}
                className="text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>

          <div
            id="slash-page-picker-options"
            role="listbox"
            aria-label={t("editor.pagesAria")}
            className="border-border bg-surface max-h-72 overflow-y-auto rounded-md border p-1.5"
          >
            {waitingForResults ? (
              <p className="text-muted-foreground flex items-center gap-2 px-2 py-2 text-sm">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {t("editor.loadingPages")}
              </p>
            ) : flatItems.length === 0 ? (
              <p className="text-muted-foreground px-2 py-2 text-sm">
                {t("movePage.noMatchingPages")}
              </p>
            ) : !hasQuery ? (
              <div>
                <div className="text-muted-foreground px-2 py-1 text-[11px] font-semibold tracking-wider uppercase">
                  {t("editor.currentSpacePages")}
                </div>
                <div className="space-y-0.5">
                  {visibleSpacePages.map((page, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={page.id}
                        id={`slash-page-option-${page.id}`}
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setPickedIndex(idx)}
                        onClick={() =>
                          onSelect({
                            id: page.id,
                            title: page.title,
                            slug: page.slug,
                            spaceKey,
                          })
                        }
                        className={cn(
                          "focus-visible:ring-ring flex min-h-8 w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                          isSelected
                            ? "bg-surface-selected text-primary"
                            : "text-foreground hover:bg-surface-hover",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <FileText
                            className="text-muted-foreground size-4 shrink-0"
                            aria-hidden
                          />
                          <span className="truncate font-medium">
                            {page.title}
                          </span>
                        </span>
                        <Badge
                          variant="subtle"
                          className="shrink-0 font-mono text-[11px]"
                        >
                          {spaceKey}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {[
                  {
                    label: "search.sectionPages",
                    pages: titlePages,
                    offset: 0,
                  },
                  {
                    label: "search.sectionContent",
                    pages: contentPages,
                    offset: titlePages.length,
                  },
                ].map(({ label, pages, offset }) =>
                  pages.length > 0 ? (
                    <div key={label}>
                      <div className="text-muted-foreground px-2 py-1 text-[11px] font-semibold tracking-wider uppercase">
                        {t(label, { count: pages.length })}
                      </div>
                      <div className="space-y-0.5">
                        {pages.map((page, idx) => {
                          const itemIndex = offset + idx;
                          const isSelected = itemIndex === selectedIndex;
                          return (
                            <button
                              key={page.id}
                              id={`slash-page-option-${page.id}`}
                              ref={(el) => {
                                optionRefs.current[itemIndex] = el;
                              }}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onMouseEnter={() => setPickedIndex(itemIndex)}
                              onClick={() =>
                                onSelect({
                                  id: page.id,
                                  title: page.title,
                                  slug: page.slug,
                                  spaceKey: page.space_key,
                                })
                              }
                              className={cn(
                                "focus-visible:ring-ring flex w-full cursor-pointer items-start justify-between gap-2 rounded px-2 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                isSelected
                                  ? "bg-surface-selected text-primary"
                                  : "text-foreground hover:bg-surface-hover",
                              )}
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <FileText
                                  className="text-muted-foreground mt-0.5 size-4 shrink-0"
                                  aria-hidden
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium">
                                    <SearchHighlightText
                                      text={page.title}
                                      query={query}
                                      terms={searchResults?.terms}
                                    />
                                  </div>
                                  {page.file_name ? (
                                    <div className="text-muted-foreground mt-0.5 flex min-w-0 items-center gap-1 text-[11px]">
                                      <Paperclip
                                        className="size-3 shrink-0"
                                        aria-hidden
                                      />
                                      <span className="truncate">
                                        {t("search.resultInFile", {
                                          file: page.file_name,
                                        })}
                                      </span>
                                    </div>
                                  ) : null}
                                  {page.snippet ? (
                                    <div className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-relaxed">
                                      <SearchHighlightText
                                        text={page.snippet}
                                        query={query}
                                        terms={searchResults?.terms}
                                      />
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                              <Badge
                                variant="subtle"
                                title={page.space_name}
                                className="shrink-0 font-mono text-[11px]"
                              >
                                {page.space_key}
                              </Badge>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            )}
          </div>

          <div className="text-muted-foreground flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="border-border bg-surface-sunken rounded border px-1 font-mono">
                  ↑
                </kbd>{" "}
                <kbd className="border-border bg-surface-sunken rounded border px-1 font-mono">
                  ↓
                </kbd>{" "}
                {t("search.hintNavigate")}
              </span>
              <span>
                <kbd className="border-border bg-surface-sunken rounded border px-1 font-mono">
                  ↵
                </kbd>{" "}
                {t("search.hintSelect")}
              </span>
            </div>
            <span>
              <kbd className="border-border bg-surface-sunken rounded border px-1 font-mono">
                ESC
              </kbd>{" "}
              {t("search.hintClose")}
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
