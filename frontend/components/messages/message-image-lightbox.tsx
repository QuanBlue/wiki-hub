"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/context";
import type { ChatAttachment } from "@/types/api";

export function MessageImageLightbox({
  images,
  activeIndex,
  onChangeIndex,
  onClose,
}: {
  images: ChatAttachment[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const isOpen = activeIndex !== null && images[activeIndex] !== undefined;
  const current = activeIndex !== null ? images[activeIndex] : undefined;

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && activeIndex > 0) {
        event.preventDefault();
        onChangeIndex(activeIndex - 1);
      } else if (
        event.key === "ArrowRight" &&
        activeIndex < images.length - 1
      ) {
        event.preventDefault();
        onChangeIndex(activeIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, images.length, isOpen, onChangeIndex]);

  return (
    <DialogPrimitive.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col items-center justify-between p-4 focus:outline-none"
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">
            {current?.filename ?? t("messages.imagePreview")}
          </DialogPrimitive.Title>

          <div className="flex w-full items-center justify-between gap-3 text-white">
            <span className="truncate text-sm font-medium">
              {current?.filename}
              {images.length > 1 && activeIndex !== null
                ? ` (${activeIndex + 1}/${images.length})`
                : ""}
            </span>
            <div className="flex items-center gap-2">
              {current ? (
                <Button
                  variant="secondary"
                  size="sm"
                  asChild
                  className="bg-white/10 text-white border-white/20 hover:bg-white/20"
                >
                  <a href={current.content_url} download={current.filename}>
                    <Download className="size-4" aria-hidden />
                    {t("messages.download")}
                  </a>
                </Button>
              ) : null}
              <DialogPrimitive.Close
                aria-label={t("messages.close")}
                className="hover:bg-white/15 focus-visible:ring-ring cursor-pointer rounded-md p-2 text-white transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-5" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center py-4">
            {activeIndex !== null && activeIndex > 0 ? (
              <button
                type="button"
                aria-label={t("messages.previousImage")}
                onClick={() => onChangeIndex(activeIndex - 1)}
                className="hover:bg-white/20 focus-visible:ring-ring absolute left-2 z-10 cursor-pointer rounded-full bg-black/50 p-2 text-white transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <ChevronLeft className="size-6" />
              </button>
            ) : null}

            {current ? (
              <img
                src={current.content_url}
                alt={current.filename}
                className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
              />
            ) : null}

            {activeIndex !== null && activeIndex < images.length - 1 ? (
              <button
                type="button"
                aria-label={t("messages.nextImage")}
                onClick={() => onChangeIndex(activeIndex + 1)}
                className="hover:bg-white/20 focus-visible:ring-ring absolute right-2 z-10 cursor-pointer rounded-full bg-black/50 p-2 text-white transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <ChevronRight className="size-6" />
              </button>
            ) : null}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
