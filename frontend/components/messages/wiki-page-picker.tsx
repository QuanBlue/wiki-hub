"use client";

import { FileText, Loader2, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { api } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import type { SearchResultPage, SearchResults } from "@/types/api";

export function WikiPagePickerPanel({
  open,
  onSelect,
}: {
  open: boolean;
  onSelect: (page: SearchResultPage) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [pages, setPages] = useState<SearchResultPage[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void api
        .get<SearchResults>("/api/v1/search", {
          query: { q: query.trim(), limit: 8 },
        })
        .then((res) => {
          if (active) setPages(res.pages ?? []);
        })
        .catch(() => {
          if (active) setPages([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  return (
    <>
      <div className="mb-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("messages.sharePagePlaceholder")}
          leadingIcon={<Search className="size-3.5" />}
          className="h-8 text-xs focus-visible:border-border focus-visible:ring-0"
          autoFocus
        />
      </div>
      <div className="max-h-56 overflow-y-auto">
        {loading ? (
          <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-xs">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            <span>{t("messages.loading")}</span>
          </div>
        ) : pages.length === 0 ? (
          <p className="text-muted-foreground py-5 text-center text-xs">
            {t("messages.noPagesFound")}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {pages.map((page) => (
              <li key={page.id}>
                <button
                  type="button"
                  onClick={() => onSelect(page)}
                  className="focus-visible:ring-ring flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors duration-150 hover:bg-foreground/[0.06] active:bg-foreground/[0.10] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.08] dark:active:bg-white/[0.13]"
                >
                  <FileText
                    className="wh-chat-accent-text mt-0.5 size-3.5 shrink-0"
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">
                      {page.title}
                    </span>
                    <span className="text-muted-foreground block truncate text-[11px]">
                      {page.space_name}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function WikiPagePicker({
  open,
  onOpenChange,
  onSelect,
  trigger,
  tooltip,
  anchorRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (page: SearchResultPage) => void;
  trigger?: React.ReactNode;
  tooltip?: string;
  anchorRef?: React.RefObject<HTMLElement | null>;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {trigger ? (
        tooltip ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>{trigger}</PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>{tooltip}</TooltipContent>
          </Tooltip>
        ) : (
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        )
      ) : anchorRef ? (
        <PopoverAnchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />
      ) : (
        <PopoverAnchor asChild>
          <span aria-hidden className="sr-only" />
        </PopoverAnchor>
      )}
      <PopoverContent align="start" side="top" className="w-72 p-2">
        <WikiPagePickerPanel
          open={open}
          onSelect={(page) => {
            onSelect(page);
            onOpenChange(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
