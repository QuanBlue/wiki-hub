"use client";

import { Download, EyeOff, HardDrive, Lock } from "lucide-react";
import Link from "next/link";

import { NasItemIcon } from "@/components/nas/nas-common";
import { formatBytes } from "@/components/ui/job-progress";
import { useTranslation } from "@/lib/i18n/context";
import { formatDate } from "@/lib/i18n/format";
import { nasContentUrl } from "@/lib/nas";
import { cn } from "@/lib/utils";
import type { ChatNasShare } from "@/types/api";

/**
 * A NAS file or folder sent into a chat. Access is checked live for each
 * reader, so the same message can be open for one member and closed for
 * another (or for everyone once the owner stops sharing).
 */
export function NasShareCard({ share }: { share: ChatNasShare }) {
  const { t, locale } = useTranslation();

  if (!share.accessible || !share.item_id || !share.name) {
    const key =
      share.state === "revoked" || share.state === "expired" ? share.state : "unavailable";
    return (
      <div className="border-border bg-surface-sunken text-muted-foreground flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs">
        <Lock className="size-3.5 shrink-0" aria-hidden />
        <span>
          {share.name ? <span className="font-medium">{share.name}: </span> : null}
          {t(`nas.chat.cardClosed.${key}`)}
        </span>
      </div>
    );
  }

  const href = `/nas/shared/${share.item_id}`;
  const canDownload = share.permission === "download" && !share.is_dir;

  return (
    <div className="border-border bg-surface hover:border-border-strong group relative rounded-2xl border transition-[border-color] duration-150">
      <Link
        href={href}
        className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex items-center gap-2.5 rounded-2xl p-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
      >
        <NasItemIcon name={share.name} isDir={share.is_dir} contentType={share.content_type} className="size-9" />
        <span className={cn("min-w-0 flex-1", canDownload && "pr-8")}>
          <span className="text-foreground block truncate text-xs font-semibold">{share.name}</span>
          <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <HardDrive className="size-3" aria-hidden />
              {share.is_dir
                ? t("nas.chat.cardFolder")
                : share.size_bytes !== null
                  ? formatBytes(share.size_bytes)
                  : "NAS"}
            </span>
            {share.permission === "view" ? (
              <span className="inline-flex items-center gap-1">
                <EyeOff className="size-3" aria-hidden />
                {t("nas.permViewShort")}
              </span>
            ) : null}
            {share.expires_at ? (
              <span>{t("nas.expires", { date: formatDate(share.expires_at, locale) })}</span>
            ) : null}
          </span>
        </span>
      </Link>
      {canDownload ? (
        <a
          href={nasContentUrl(share.item_id, "", { download: true })}
          download={share.name}
          className="text-muted-foreground hover:bg-surface-hover hover:text-foreground active:bg-surface-selected focus-visible:ring-ring absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          aria-label={`${t("nas.viewer.download")}: ${share.name}`}
          title={t("nas.viewer.download")}
        >
          <Download className="size-3.5" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
