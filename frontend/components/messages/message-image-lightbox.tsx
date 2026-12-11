"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { ChatAttachment } from "@/types/api";

const LIGHTBOX_MIN_SCALE = 1;
const LIGHTBOX_MAX_SCALE = 4;
const LIGHTBOX_DOUBLE_CLICK_SCALE = 2;
const SMALL_IMAGE_MIN_WIDTH = 560;
const SMALL_IMAGE_MIN_HEIGHT = 420;
const SMALL_IMAGE_MAX_UPSCALE = 2;

type LightboxViewState = {
  key: string | null;
  scale: number;
  offset: { x: number; y: number };
  displayWidth: number | null;
};

function clampScale(value: number): number {
  return Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, value));
}

function resolveImageViewState(
  prev: LightboxViewState,
  key: string | null,
): LightboxViewState {
  if (prev.key === key) return prev;
  return {
    key,
    scale: LIGHTBOX_MIN_SCALE,
    offset: { x: 0, y: 0 },
    displayWidth: null,
  };
}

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
  const imageKey = isOpen && current ? current.id : null;

  const [viewState, setViewState] = useState<LightboxViewState>({
    key: null,
    scale: LIGHTBOX_MIN_SCALE,
    offset: { x: 0, y: 0 },
    displayWidth: null,
  });

  const activeView = resolveImageViewState(viewState, imageKey);
  const { scale, offset, displayWidth } = activeView;

  const [dragKey, setDragKey] = useState<string | null>(null);
  const isDragging = dragKey !== null && dragKey === imageKey;
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);

  const applyScale = useCallback(
    (updater: (prev: number) => number) => {
      setViewState((prev) => {
        const base = resolveImageViewState(prev, imageKey);
        const nextScale = clampScale(updater(base.scale));
        return {
          ...base,
          scale: nextScale,
          offset: nextScale <= LIGHTBOX_MIN_SCALE ? { x: 0, y: 0 } : base.offset,
        };
      });
    },
    [imageKey],
  );

  useEffect(() => {
    if (!viewport) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      applyScale((prev) => prev - event.deltaY * 0.0015);
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [viewport, applyScale]);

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

  const resetZoom = () => {
    setViewState({
      key: imageKey,
      scale: LIGHTBOX_MIN_SCALE,
      offset: { x: 0, y: 0 },
      displayWidth,
    });
  };

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (
      naturalWidth > 0 &&
      naturalHeight > 0 &&
      naturalWidth < SMALL_IMAGE_MIN_WIDTH &&
      naturalHeight < SMALL_IMAGE_MIN_HEIGHT
    ) {
      const scaleUp = Math.min(
        SMALL_IMAGE_MAX_UPSCALE,
        SMALL_IMAGE_MIN_WIDTH / naturalWidth,
        SMALL_IMAGE_MIN_HEIGHT / naturalHeight,
      );
      const nextWidth = Math.round(naturalWidth * scaleUp);
      setViewState((prev) => ({
        ...resolveImageViewState(prev, imageKey),
        displayWidth: nextWidth,
      }));
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLImageElement>) => {
    if (scale <= LIGHTBOX_MIN_SCALE) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
    setDragKey(imageKey);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLImageElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const nextX = drag.startOffsetX + (event.clientX - drag.startX);
    const nextY = drag.startOffsetY + (event.clientY - drag.startY);
    setViewState((prev) => ({
      ...resolveImageViewState(prev, imageKey),
      offset: { x: nextX, y: nextY },
    }));
  };

  const endDrag = (event: React.PointerEvent<HTMLImageElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragKey(null);
  };

  const closeOnBackdrop = (event: React.MouseEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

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
          onClick={closeOnBackdrop}
          className="fixed inset-0 z-50 flex flex-col items-center justify-between p-4 focus:outline-none"
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">
            {current?.filename ?? t("messages.imagePreview")}
          </DialogPrimitive.Title>

          <div
            onClick={closeOnBackdrop}
            className="flex w-full shrink-0 items-center justify-between gap-3 text-white"
          >
            <span className="truncate text-sm font-medium">
              {current?.filename}
              {images.length > 1 && activeIndex !== null
                ? ` (${activeIndex + 1}/${images.length})`
                : ""}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => applyScale((prev) => prev - 0.5)}
                disabled={scale <= LIGHTBOX_MIN_SCALE}
                aria-label={t("editor.zoomOut")}
                className="text-white/80 hover:bg-white/15 hover:text-white"
              >
                <ZoomOut className="size-4" />
              </Button>
              <span className="w-10 text-center text-xs font-medium text-white/80 tabular-nums">
                {Math.round(scale * 100)}%
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => applyScale((prev) => prev + 0.5)}
                disabled={scale >= LIGHTBOX_MAX_SCALE}
                aria-label={t("editor.zoomIn")}
                className="text-white/80 hover:bg-white/15 hover:text-white"
              >
                <ZoomIn className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={resetZoom}
                disabled={
                  scale === LIGHTBOX_MIN_SCALE &&
                  offset.x === 0 &&
                  offset.y === 0
                }
                aria-label={t("editor.resetZoom")}
                className="text-white/80 hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="size-4" />
              </Button>
              {current ? (
                <Button
                  variant="secondary"
                  size="sm"
                  asChild
                  className="ml-1 border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <a href={current.content_url} download={current.filename}>
                    <Download className="size-4" aria-hidden />
                    {t("messages.download")}
                  </a>
                </Button>
              ) : null}
              <DialogPrimitive.Close
                aria-label={t("messages.close")}
                className="focus-visible:ring-ring cursor-pointer rounded-md p-2 text-white transition-colors duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-5" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div
            data-testid="lightbox-backdrop"
            ref={setViewport}
            onClick={closeOnBackdrop}
            className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden px-4 py-4 sm:px-14"
          >
            {activeIndex !== null && activeIndex > 0 ? (
              <button
                type="button"
                aria-label={t("messages.previousImage")}
                onClick={() => onChangeIndex(activeIndex - 1)}
                className="focus-visible:ring-ring absolute left-3 z-10 cursor-pointer rounded-full bg-black/50 p-2 text-white transition-colors duration-150 hover:bg-white/20 focus-visible:ring-2 focus-visible:outline-none"
              >
                <ChevronLeft className="size-6" />
              </button>
            ) : null}

            {current ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.content_url}
                alt={current.filename}
                draggable={false}
                onLoad={handleImageLoad}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onDoubleClick={() => {
                  setViewState((prev) => {
                    const base = resolveImageViewState(prev, imageKey);
                    return {
                      ...base,
                      scale:
                        base.scale > LIGHTBOX_MIN_SCALE
                          ? LIGHTBOX_MIN_SCALE
                          : LIGHTBOX_DOUBLE_CLICK_SCALE,
                      offset: { x: 0, y: 0 },
                    };
                  });
                }}
                style={{
                  ...(displayWidth
                    ? { width: `${displayWidth}px`, height: "auto" }
                    : {}),
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                }}
                className={cn(
                  "max-h-[82vh] max-w-[84vw] touch-none rounded-xl object-contain shadow-2xl select-none",
                  !isDragging && "transition-transform duration-100",
                  scale > LIGHTBOX_MIN_SCALE
                    ? isDragging
                      ? "cursor-grabbing"
                      : "cursor-grab"
                    : "cursor-zoom-in",
                )}
              />
            ) : null}

            {activeIndex !== null && activeIndex < images.length - 1 ? (
              <button
                type="button"
                aria-label={t("messages.nextImage")}
                onClick={() => onChangeIndex(activeIndex + 1)}
                className="focus-visible:ring-ring absolute right-3 z-10 cursor-pointer rounded-full bg-black/50 p-2 text-white transition-colors duration-150 hover:bg-white/20 focus-visible:ring-2 focus-visible:outline-none"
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
