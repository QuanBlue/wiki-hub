"use client";

import { ExternalLink, FileText, Lock } from "lucide-react";
import Link from "next/link";
import { useState, type MouseEvent } from "react";

import { WikiPageQuickViewDialog } from "@/components/messages/wiki-page-quick-view-dialog";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { ChatSharedPage } from "@/types/api";

export function WikiPageCard({
  page,
  isMine = false,
}: {
  page: ChatSharedPage;
  isMine?: boolean;
}) {
  const { t } = useTranslation();
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  if (!page.accessible || !page.space_key || !page.slug) {
    return (
      <div
        className={cn(
          "border-border bg-surface-sunken text-muted-foreground flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs",
        )}
      >
        <Lock className="size-3.5 shrink-0" aria-hidden />
        <span>{t("messages.restrictedPageNotice")}</span>
      </div>
    );
  }

  const href = `/spaces/${encodeURIComponent(page.space_key)}/pages/${encodeURIComponent(page.slug)}`;

  function handleCardClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    setQuickViewOpen(true);
  }

  return (
    <>
      <Link
        href={href}
        onClick={handleCardClick}
        className={cn(
          "border-border bg-surface hover:bg-surface-hover hover:border-border-strong active:bg-surface-selected focus-visible:ring-ring group block rounded-2xl border p-2.5 text-left transition-[color,background-color,border-color] duration-150 focus-visible:ring-2 focus-visible:outline-none",
          isMine ? "text-foreground" : "",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="bg-primary-subtle text-primary inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold">
            <FileText className="size-3" aria-hidden />
            {page.space_name || page.space_key}
          </span>
          <ExternalLink
            className="text-muted-foreground group-hover:text-foreground size-3.5 shrink-0 transition-colors duration-150"
            aria-hidden
          />
        </div>
        <p className="text-foreground mt-1.5 line-clamp-2 text-xs font-semibold">
          {page.title}
        </p>
        {page.excerpt ? (
          <p className="text-muted-foreground mt-1 line-clamp-2 text-[11px] leading-relaxed">
            {page.excerpt}
          </p>
        ) : null}
      </Link>

      {quickViewOpen ? (
        <WikiPageQuickViewDialog
          open={quickViewOpen}
          onOpenChange={setQuickViewOpen}
          page={page}
          href={href}
        />
      ) : null}
    </>
  );
}
