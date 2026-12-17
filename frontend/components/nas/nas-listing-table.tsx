"use client";

import { Download, FolderOpen } from "lucide-react";
import type { ReactNode } from "react";

import { NasItemIcon } from "@/components/nas/nas-common";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/components/ui/job-progress";
import { useTranslation } from "@/lib/i18n/context";
import { formatDateTime } from "@/lib/i18n/format";
import type { NasEntry, NasListing } from "@/lib/nas";
import { cn } from "@/lib/utils";

/**
 * A NAS folder's contents. Folders first, then files - the backend already
 * sorts them. Clicking a row opens it; per-row actions come from the caller.
 */
export function NasListingTable({
  listing,
  onOpenFolder,
  onOpenFile,
  downloadUrlFor,
  actions,
  selectedPath,
  onSelect,
  compact = false,
}: {
  listing: NasListing;
  onOpenFolder: (path: string) => void;
  onOpenFile?: (path: string) => void;
  /** Download links per file; omitted for view-only access. */
  downloadUrlFor?: (path: string) => string;
  actions?: (entry: NasEntry) => ReactNode;
  /** Picker mode: the highlighted entry and how to change it. */
  selectedPath?: string | null;
  onSelect?: (entry: NasEntry) => void;
  compact?: boolean;
}) {
  const { t, locale } = useTranslation();

  if (listing.entries.length === 0) {
    return (
      <div className="border-border text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
        <FolderOpen className="mx-auto mb-2 size-5" aria-hidden />
        {t("nas.emptyFolder")}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="border-border overflow-hidden rounded-lg border">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-surface-sunken text-muted-foreground text-left text-xs">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                {t("nas.colName")}
              </th>
              {!compact ? (
                <>
                  <th scope="col" className="hidden w-28 px-3 py-2 font-medium sm:table-cell">
                    {t("nas.colSize")}
                  </th>
                  <th scope="col" className="hidden w-44 px-3 py-2 font-medium md:table-cell">
                    {t("nas.colModified")}
                  </th>
                </>
              ) : null}
              {actions || downloadUrlFor ? (
                <th scope="col" className="w-32 px-3 py-2">
                  <span className="sr-only">{t("nas.moreActions")}</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {listing.entries.map((entry) => {
              const selected = selectedPath === entry.path;
              const open = () => {
                if (onSelect) onSelect(entry);
                else if (entry.is_dir) onOpenFolder(entry.path);
                else onOpenFile?.(entry.path);
              };
              return (
                <tr
                  key={entry.path}
                  className={cn(
                    "group transition-colors duration-150",
                    selected ? "bg-surface-selected" : "hover:bg-surface-hover",
                  )}
                  onDoubleClick={() => entry.is_dir && onOpenFolder(entry.path)}
                >
                  <td className="px-3 py-1.5">
                    <button
                      type="button"
                      onClick={open}
                      aria-pressed={onSelect ? selected : undefined}
                      className="focus-visible:ring-ring flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded text-left focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <NasItemIcon
                        name={entry.name}
                        isDir={entry.is_dir}
                        contentType={entry.content_type}
                        className="size-7"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium group-hover:underline">
                          {entry.name}
                        </span>
                        {compact && !entry.is_dir ? (
                          <span className="text-muted-foreground block text-xs">
                            {formatBytes(entry.size)}
                          </span>
                        ) : null}
                      </span>
                      {entry.shared_item_id ? (
                        <span className="border-primary/30 bg-primary-subtle text-primary shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium">
                          {t("nas.shared")}
                        </span>
                      ) : null}
                    </button>
                  </td>
                  {!compact ? (
                    <>
                      <td className="text-muted-foreground hidden px-3 py-1.5 text-xs sm:table-cell">
                        {entry.is_dir ? t("nas.folder") : formatBytes(entry.size)}
                      </td>
                      <td className="text-muted-foreground hidden px-3 py-1.5 text-xs md:table-cell">
                        {entry.modified_at ? formatDateTime(entry.modified_at, locale) : "—"}
                      </td>
                    </>
                  ) : null}
                  {actions || downloadUrlFor ? (
                    <td className="px-3 py-1.5">
                      <div className="flex items-center justify-end gap-1">
                        {actions?.(entry)}
                        {downloadUrlFor && !entry.is_dir ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            asChild
                            title={t("nas.viewer.download")}
                          >
                            <a
                              href={downloadUrlFor(entry.path)}
                              download={entry.name}
                              aria-label={`${t("nas.viewer.download")}: ${entry.name}`}
                            >
                              <Download />
                            </a>
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {listing.truncated ? (
        <p className="text-muted-foreground text-xs">
          {t("nas.truncated", { count: listing.entries.length })}
        </p>
      ) : null}
    </div>
  );
}
