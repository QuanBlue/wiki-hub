"use client";

import { ArrowLeft, ChevronRight, Loader2, Share2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { NasItemIcon, useNasReasonText } from "@/components/nas/nas-common";
import { NasListingTable } from "@/components/nas/nas-listing-table";
import { NasFilePreview } from "@/components/nas/nas-preview";
import { NasShareDialog } from "@/components/nas/nas-share-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/context";
import { formatDateTime } from "@/lib/i18n/format";
import {
  nasApi,
  nasContentUrl,
  nasCrumbs,
  nasMediaTracksPath,
  type NasStatus,
  type NasView,
} from "@/lib/nas";

/**
 * A shared NAS file or folder as a signed-in reader sees it: preview for a
 * file, a listing for a folder (with its sub-folders and files), and the
 * owner's share controls when the reader is the owner.
 *
 * `linkToken` opens it through a "people in WikiHub with the link" link rather
 * than a direct share.
 */
export function NasItemViewer({
  itemId,
  linkToken,
}: {
  itemId?: string;
  linkToken?: string;
}) {
  const { t, locale, apiErrorText } = useTranslation();
  const reasonText = useNasReasonText();
  const [path, setPath] = useState("");
  const [view, setView] = useState<NasView | null>(null);
  const [status, setStatus] = useState<NasStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [connectionId, setConnectionId] = useState<string | null>(null);

  const load = useCallback(
    async (nextPath: string) => {
      setLoading(true);
      setError(null);
      try {
        const next = linkToken
          ? await nasApi.viewLink(linkToken, nextPath)
          : await nasApi.view(itemId ?? "", nextPath);
        setView(next);
        setPath(nextPath);
      } catch (err) {
        setView(null);
        setError(apiErrorText(err, "nas.viewer.notFoundHint"));
      } finally {
        setLoading(false);
      }
    },
    [apiErrorText, itemId, linkToken],
  );

  useEffect(() => {
    const id = window.setTimeout(() => void load(""), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  // Only the owner manages access; the share dialog needs the item's connection.
  const ownedItemId = view?.is_owner ? view.item.id : null;
  useEffect(() => {
    if (!ownedItemId) return;
    let active = true;
    Promise.all([nasApi.status(), nasApi.access(ownedItemId)])
      .then(([nextStatus, access]) => {
        if (!active) return;
        setStatus(nextStatus);
        setConnectionId(access.connection_id);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ownedItemId]);

  if (loading && !view) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 py-10 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("nas.loading")}
      </div>
    );
  }

  if (!view) {
    return (
      <div className="border-border mx-auto mt-10 max-w-md rounded-lg border p-6 text-center">
        <TriangleAlert className="text-muted-foreground mx-auto size-6" aria-hidden />
        <h1 className="mt-3 text-lg font-semibold">{t("nas.viewer.notFoundTitle")}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{error ?? t("nas.viewer.notFoundHint")}</p>
        <Button variant="secondary" className="mt-4" asChild>
          <Link href="/nas">{t("nas.viewer.back")}</Link>
        </Button>
      </div>
    );
  }

  const { item } = view;
  const link = linkToken ?? null;
  const crumbs = item.is_dir ? nasCrumbs(path) : [];
  const owner = item.owner.full_name || item.owner.username;
  const entry = view.entry;

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link href="/nas">
          <ArrowLeft />
          {t("nas.viewer.back")}
        </Link>
      </Button>

      <header className="border-border flex flex-wrap items-start gap-4 border-b pb-5">
        <NasItemIcon
          name={item.name}
          isDir={item.is_dir}
          contentType={item.content_type}
          className="size-10"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{item.name}</h1>
          <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Avatar
              name={owner}
              username={item.owner.username}
              src={item.owner.avatar_url}
              className="size-5 text-[10px]"
            />
            <span>{t("nas.viewer.sharedBy", { name: owner })}</span>
            {item.modified_at ? (
              <>
                <span aria-hidden>·</span>
                <span>{formatDateTime(item.modified_at, locale)}</span>
              </>
            ) : null}
          </p>
        </div>
        {view.is_owner ? (
          <Button variant="secondary" onClick={() => setShareOpen(true)} disabled={!status || !connectionId}>
            <Share2 />
            {t("nas.viewer.manageAccess")}
          </Button>
        ) : null}
      </header>

      {item.is_dir ? (
        <nav aria-label={t("nas.colName")} className="flex flex-wrap items-center gap-1 text-sm">
          <button
            type="button"
            onClick={() => void load("")}
            className="hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring text-muted-foreground cursor-pointer rounded px-1.5 py-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            {item.name}
          </button>
          {crumbs.map((crumb, index) => (
            <span key={crumb.path} className="flex items-center gap-1">
              <ChevronRight className="text-muted-foreground size-3.5" aria-hidden />
              <button
                type="button"
                onClick={() => void load(crumb.path)}
                aria-current={index === crumbs.length - 1 ? "page" : undefined}
                className="hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring aria-[current=page]:text-foreground aria-[current=page]:font-medium text-muted-foreground cursor-pointer rounded px-1.5 py-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                {crumb.name}
              </button>
            </span>
          ))}
          {loading ? <Loader2 className="text-muted-foreground ml-2 size-3.5 animate-spin" aria-hidden /> : null}
        </nav>
      ) : null}

      {view.changed_since_shared ? (
        <p className="border-warning/30 bg-warning-bg text-warning flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("nas.viewer.changed")}
        </p>
      ) : null}

      {!view.available ? (
        <div className="border-border bg-surface-sunken rounded-lg border p-6 text-center">
          <TriangleAlert className="text-warning mx-auto size-6" aria-hidden />
          <p className="mt-3 font-semibold">{t("nas.viewer.unavailable")}</p>
          <p className="text-muted-foreground mt-1 text-sm">{reasonText(view.unavailable_reason)}</p>
          <Button variant="secondary" size="sm" className="mt-4" onClick={() => void load(path)}>
            {t("nas.retry")}
          </Button>
        </div>
      ) : view.listing ? (
        <NasListingTable
          listing={view.listing}
          onOpenFolder={(entryPath) => void load(entryPath)}
          onOpenFile={(entryPath) => void load(entryPath)}
          downloadUrlFor={
            view.permission === "download"
              ? (entryPath) => nasContentUrl(item.id, entryPath, { download: true, link })
              : undefined
          }
        />
      ) : entry ? (
        <div className="space-y-3">
          {item.is_dir && path ? (
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <NasItemIcon name={entry.name} isDir={false} contentType={entry.content_type} className="size-6" />
              {entry.name}
            </h2>
          ) : null}
          <NasFilePreview
            name={entry.name}
            size={entry.size}
            contentType={entry.content_type}
            permission={view.permission}
            contentUrl={nasContentUrl(item.id, path, { link })}
            downloadUrl={
              view.permission === "download"
                ? nasContentUrl(item.id, path, { download: true, link })
                : null
            }
            mediaTracksUrl={nasMediaTracksPath(item.id, path, { link })}
          />
        </div>
      ) : null}

      {view.is_owner && status && connectionId ? (
        <NasShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          status={status}
          target={{
            connectionId,
            path: item.path,
            name: item.name,
            isDir: item.is_dir,
            contentType: item.content_type,
          }}
        />
      ) : null}
    </div>
  );
}
