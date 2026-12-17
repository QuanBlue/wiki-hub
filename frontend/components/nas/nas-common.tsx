"use client";

import {
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  Presentation,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/lib/i18n/context";
import { cachedNasStatus, type NasPermission, type NasStatus } from "@/lib/nas";
import { cn } from "@/lib/utils";

const EXTENSION_ICONS: Record<string, LucideIcon> = {
  pdf: FileText,
  doc: FileText,
  docx: FileText,
  odt: FileText,
  rtf: FileText,
  txt: FileText,
  md: FileText,
  xls: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  ods: FileSpreadsheet,
  csv: FileSpreadsheet,
  ppt: Presentation,
  pptx: Presentation,
  odp: Presentation,
  zip: FileArchive,
  rar: FileArchive,
  "7z": FileArchive,
  tar: FileArchive,
  gz: FileArchive,
};

export function nasIconFor(name: string, isDir: boolean, contentType?: string | null): LucideIcon {
  if (isDir) return Folder;
  const type = (contentType ?? "").toLowerCase();
  if (type.startsWith("image/")) return FileImage;
  if (type.startsWith("video/")) return FileVideo;
  if (type.startsWith("audio/")) return FileAudio;
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return EXTENSION_ICONS[ext] ?? File;
}

// Rendered through a plain call, not `<Icon />`, so the component identity
// is a module-level icon rather than one "created" during render.
function nasIconElement(Icon: LucideIcon) {
  return <Icon className="size-4" />;
}

/** A file/folder glyph in a tinted square, sized for list rows and cards. */
export function NasItemIcon({
  name,
  isDir,
  contentType,
  className,
}: {
  name: string;
  isDir: boolean;
  contentType?: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-md",
        isDir ? "bg-primary-subtle text-primary" : "bg-surface-sunken text-muted-foreground",
        className,
      )}
    >
      {nasIconElement(nasIconFor(name, isDir, contentType))}
    </span>
  );
}

export function NasPermissionSelect({
  value,
  onChange,
  disabled,
  className,
  compact = false,
  ariaLabel,
}: {
  value: NasPermission;
  onChange: (value: NasPermission) => void;
  disabled?: boolean;
  className?: string;
  /** Short labels, for rows in the access list. */
  compact?: boolean;
  ariaLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <Select value={value} onValueChange={(next) => onChange(next as NasPermission)} disabled={disabled}>
      <SelectTrigger className={className} aria-label={ariaLabel ?? t("nas.dialog.permission")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="view">{compact ? t("nas.permViewShort") : t("nas.permView")}</SelectItem>
        <SelectItem value="download">
          {compact ? t("nas.permDownloadShort") : t("nas.permDownload")}
        </SelectItem>
      </SelectContent>
    </Select>
  );
}

export const NAS_EXPIRY_CHOICES = [1, 7, 30, 90, 365] as const;

/**
 * Expiry in days. `null` means never; `maxDays` hides choices beyond the
 * administrator's limit (public links), and drops "never" when there is one.
 */
export function NasExpirySelect({
  value,
  onChange,
  maxDays = null,
  disabled,
  className,
  ariaLabel,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  maxDays?: number | null;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const { t } = useTranslation();
  const choices = NAS_EXPIRY_CHOICES.filter((days) => maxDays === null || days <= maxDays);
  const values: number[] =
    maxDays !== null && !choices.includes(maxDays as (typeof NAS_EXPIRY_CHOICES)[number])
      ? [...choices, maxDays]
      : [...choices];
  return (
    <Select
      value={value === null ? "never" : String(value)}
      onValueChange={(next) => onChange(next === "never" ? null : Number(next))}
      disabled={disabled}
    >
      <SelectTrigger className={className} aria-label={ariaLabel ?? t("nas.dialog.expiry")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {maxDays === null ? <SelectItem value="never">{t("nas.dialog.expiryNever")}</SelectItem> : null}
        {values.map((days) => (
          <SelectItem key={days} value={String(days)}>
            {t("nas.dialog.expiryDays", { days })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Default expiry for a new share: never, or the longest allowed. */
export function defaultExpiry(maxDays: number | null): number | null {
  if (maxDays === null) return null;
  return Math.min(30, maxDays);
}

/** Text for an `unavailable_reason` code from the backend. */
export function useNasReasonText() {
  const { t } = useTranslation();
  return (reason: string | null | undefined) => {
    const key = (reason ?? "").replace(/^nas_/, "");
    switch (key) {
      case "unreachable":
      case "timeout":
      case "host_not_allowed":
        return t("nas.viewer.reason.unreachable");
      case "not_found":
      case "share_not_found":
        return t("nas.viewer.reason.not_found");
      case "access_denied":
        return t("nas.viewer.reason.access_denied");
      case "auth_failed":
        return t("nas.viewer.reason.auth_failed");
      default:
        return t("nas.viewer.reason.default");
    }
  };
}

/** The signed-in person's NAS status (cached for a minute); `null` until known or on error. */
export function useNasStatus(): NasStatus | null {
  const [status, setStatus] = useState<NasStatus | null>(null);
  useEffect(() => {
    let active = true;
    cachedNasStatus()
      .then((next) => active && setStatus(next))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return status;
}
