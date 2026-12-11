"use client";

import { ExternalLink, FileText, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { RichTextContent } from "@/components/pages/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { formatDateTime } from "@/lib/i18n/format";
import { markdownToHtml } from "@/lib/markdown-html";
import type { ChatSharedPage, WikiPage } from "@/types/api";

export function WikiPageQuickViewDialog({
  open,
  onOpenChange,
  page,
  href,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  page: ChatSharedPage;
  href: string;
}) {
  const { t, locale } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState<WikiPage | null>(null);
  const [errorKind, setErrorKind] = useState<"none" | "restricted" | "error">("none");

  useEffect(() => {
    if (!open || !page.space_key || !page.slug) return;
    let active = true;
    const resetTimer = window.setTimeout(() => {
      if (!active) return;
      setLoading(true);
      setErrorKind("none");
      void api
        .get<WikiPage>(
          `/api/v1/spaces/${encodeURIComponent(page.space_key!)}/pages/${encodeURIComponent(page.slug!)}`,
        )
        .then((res) => {
          if (!active) return;
          setLoaded(res);
          setLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          setLoaded(null);
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            setErrorKind("restricted");
          } else {
            setErrorKind("error");
          }
          setLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(resetTimer);
    };
  }, [open, page.slug, page.space_key]);

  const title = loaded?.title || page.title || t("messages.quickViewPage");
  const updatedBy = loaded?.updated_by_username || loaded?.created_by_username;
  const metaParts: string[] = [];
  if (updatedBy) {
    metaParts.push(t("messages.quickViewUpdatedBy", { user: updatedBy }));
  }
  if (loaded?.updated_at) {
    metaParts.push(formatDateTime(loaded.updated_at, locale));
  }
  const description = metaParts.length > 0 ? metaParts.join(" · ") : undefined;

  const renderedHtml = loaded?.content
    ? loaded.content_format === "markdown"
      ? markdownToHtml(loaded.content)
      : loaded.content
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        description={description}
        titleAddon={
          <span className="bg-primary-subtle text-primary inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold">
            <FileText className="size-3" aria-hidden />
            {page.space_name || page.space_key}
          </span>
        }
        className="flex max-h-[85vh] max-w-3xl flex-col overflow-hidden"
      >
        <div className="border-border -mx-5 min-h-[14rem] flex-1 overflow-y-auto border-y px-5 py-4">
          {loading ? (
            <div className="space-y-3 py-4">
              <div className="text-muted-foreground flex items-center gap-2 text-xs">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                <span>{t("messages.quickViewLoading")}</span>
              </div>
              <div className="bg-surface-sunken h-4 w-3/4 animate-pulse rounded-md" />
              <div className="bg-surface-sunken h-4 w-full animate-pulse rounded-md" />
              <div className="bg-surface-sunken h-4 w-5/6 animate-pulse rounded-md" />
            </div>
          ) : errorKind === "restricted" ? (
            <div className="border-border bg-surface-sunken text-muted-foreground flex items-center gap-2.5 rounded-lg border p-4 text-sm">
              <Lock className="size-4 shrink-0" aria-hidden />
              <span>{t("messages.restrictedPageNotice")}</span>
            </div>
          ) : errorKind === "error" ? (
            <div className="border-border bg-surface-sunken text-muted-foreground rounded-lg border p-4 text-sm">
              {t("messages.quickViewLoadError")}
            </div>
          ) : renderedHtml ? (
            <RichTextContent content={renderedHtml} />
          ) : loaded ? (
            <div className="border-border bg-surface-sunken text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
              {t("messages.quickViewEmptyContent")}
            </div>
          ) : null}
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
          >
            {t("messages.close")}
          </Button>
          <Button asChild variant="primary">
            <Link href={href} onClick={() => onOpenChange(false)}>
              <ExternalLink className="size-3.5" aria-hidden />
              {t("messages.openOriginalPage")}
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
