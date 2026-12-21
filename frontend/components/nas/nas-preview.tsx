"use client";

import { Download, ExternalLink, EyeOff, Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { NasItemIcon } from "@/components/nas/nas-common";
import { VideoAttachmentPreview } from "@/components/pages/video-attachment-preview";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/components/ui/job-progress";
import { useTranslation } from "@/lib/i18n/context";
import {
  nasNeedsCompatVideo,
  nasPreviewKind,
  nasWithCompatUrl,
  type NasPermission,
} from "@/lib/nas";
import { isOfficeAttachment } from "@/lib/office-attachments";

// Word, Excel and PowerPoint render in the browser from the file's bytes, the
// same viewer as page attachments - so only for readers who may download.
const OfficeAttachmentPreview = dynamic(
  () =>
    import("@/components/pages/office-attachment-preview").then(
      (module) => module.OfficeAttachmentPreview,
    ),
  { ssr: false },
);

/** Text previews read only the start of a file, so a huge log cannot stall the page. */
const TEXT_PREVIEW_BYTES = 256 * 1024;

/**
 * Preview of one NAS file. URLs come from the caller, so the same component
 * serves signed-in shares, WikiHub-wide links and public links.
 */
export function NasFilePreview({
  name,
  size,
  contentType,
  permission,
  contentUrl,
  downloadUrl,
  mediaTracksUrl,
  onEnterPictureInPicture,
}: {
  name: string;
  size: number;
  contentType: string | null;
  permission: NasPermission;
  /** Inline URL, streamed through WikiHub after its access check. */
  contentUrl: string;
  /** `null` hides the download button (view-only grants). */
  downloadUrl: string | null;
  /** Endpoint listing embedded and sibling subtitle/audio tracks for videos. */
  mediaTracksUrl?: string | null;
  /** Optional hook when the video hands off to Picture-in-Picture (e.g. close preview modal). */
  onEnterPictureInPicture?: () => void;
}) {
  const { t } = useTranslation();
  const kind = nasPreviewKind(name, contentType);
  const office = !kind && downloadUrl !== null && isOfficeAttachment(name);
  const [officeExpanded, setOfficeExpanded] = useState(false);
  const [videoToolbar, setVideoToolbar] = useState<HTMLDivElement | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {permission === "view" ? (
          <span
            className="border-border bg-surface-sunken text-muted-foreground inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs"
            title={t("nas.viewer.viewOnlyHint")}
          >
            <EyeOff className="size-3.5" aria-hidden />
            {t("nas.viewer.viewOnly")}
          </span>
        ) : null}
        <span className="text-muted-foreground text-xs">{formatBytes(size)}</span>
        <span className="flex-1" />
        {kind === "video" ? (
          <div ref={setVideoToolbar} className="flex flex-wrap items-center gap-1.5" />
        ) : null}
        {kind ? (
          <Button variant="ghost" size="sm" asChild>
            <a href={contentUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              {t("nas.viewer.openFull")}
            </a>
          </Button>
        ) : null}
        {downloadUrl ? (
          <Button size="sm" asChild>
            <a href={downloadUrl} download={name}>
              <Download />
              {t("nas.viewer.download")}
            </a>
          </Button>
        ) : null}
      </div>

      <div className="border-border bg-surface-sunken overflow-hidden rounded-lg border">
        {kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element -- streamed through the API, not optimisable
          <img
            src={contentUrl}
            alt={name}
            className="mx-auto max-h-[75vh] w-auto max-w-full object-contain"
          />
        ) : kind === "video" ? (
          <VideoAttachmentPreview
            key={contentUrl}
            contentUrl={contentUrl}
            contentType={contentType ?? undefined}
            filename={name}
            mediaTracksUrl={mediaTracksUrl ?? null}
            compatUrl={nasWithCompatUrl(contentUrl)}
            startInCompat={nasNeedsCompatVideo(name)}
            downloadUrl={downloadUrl}
            disableDownload={permission === "view"}
            videoClassName="mx-auto max-h-[75vh] w-full bg-black object-contain"
            toolbarContainer={videoToolbar}
            onEnterPictureInPicture={onEnterPictureInPicture}
          />
        ) : kind === "audio" ? (
          <div className="p-6">
            <audio
              src={contentUrl}
              controls
              preload="metadata"
              className="w-full"
              controlsList={permission === "view" ? "nodownload" : undefined}
            />
          </div>
        ) : kind === "pdf" ? (
          <iframe
            src={contentUrl}
            title={name}
            className="h-[75vh] w-full border-0 bg-white"
          />
        ) : kind === "text" ? (
          <TextPreview url={contentUrl} size={size} />
        ) : office ? (
          <div className="bg-surface min-h-[60vh]">
            <OfficeAttachmentPreview
              contentUrl={contentUrl}
              filename={name}
              contentType={contentType ?? "application/octet-stream"}
              expanded={officeExpanded}
              onExpandedChange={setOfficeExpanded}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <NasItemIcon name={name} isDir={false} contentType={contentType} className="size-12" />
            <p className="font-medium">{t("nas.viewer.noPreview")}</p>
            {downloadUrl ? (
              <p className="text-muted-foreground text-sm">{t("nas.viewer.noPreviewDownload")}</p>
            ) : (
              <p className="text-muted-foreground text-sm">{t("nas.viewer.viewOnlyHint")}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TextPreview({ url, size }: { url: string; size: number }) {
  const { t } = useTranslation();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, {
      credentials: "include",
      signal: controller.signal,
      headers: size > TEXT_PREVIEW_BYTES ? { Range: `bytes=0-${TEXT_PREVIEW_BYTES - 1}` } : undefined,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        setText(await response.text());
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== "AbortError") setFailed(true);
      });
    return () => controller.abort();
  }, [url, size]);

  if (failed) {
    return <p className="text-muted-foreground p-6 text-sm">{t("nas.viewer.unavailable")}</p>;
  }
  if (text === null) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 p-6 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("nas.viewer.loadingText")}
      </p>
    );
  }
  return (
    <pre className="bg-surface max-h-[75vh] overflow-auto p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
      {text}
      {size > TEXT_PREVIEW_BYTES ? "\n…" : ""}
    </pre>
  );
}
