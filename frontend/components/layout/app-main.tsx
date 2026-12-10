"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { useSidebar } from "@/components/layout/sidebar-context";
import { cn } from "@/lib/utils";

/**
 * The content column. It is a client component solely because its left padding
 * has to track the sidebar width — the rest of the page stays server-rendered
 * and is passed straight through as `children`.
 */
export function AppMain({
  children,
  hasBanner = false,
  banner,
  contentClassName,
  disableSidebarOffset = false,
  fullWidth = false,
  lockViewport = false,
}: {
  children: React.ReactNode;
  /** Reserve room for the fixed impersonation bar so it covers no content. */
  hasBanner?: boolean;
  /** A strip shown across the top of the content, under the top bar. Part of
   * the flow, so it pushes the page down, and sticky so it stays in the same
   * place under the top bar on every page. */
  banner?: React.ReactNode;
  contentClassName?: string;
  disableSidebarOffset?: boolean;
  fullWidth?: boolean;
  lockViewport?: boolean;
}) {
  const { collapsed, sidebarWidth } = useSidebar();
  const bannerWrapRef = useRef<HTMLDivElement>(null);
  const [bannerHeight, setBannerHeight] = useState(0);

  useEffect(() => {
    const el = bannerWrapRef.current;
    if (!el) return;
    const measure = () =>
      setBannerHeight(Math.ceil(el.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [banner]);

  return (
    <main
      className={cn(
        "pt-topbar transition-[padding] duration-200 motion-reduce:transition-none",
        lockViewport && "flex h-full flex-col overflow-hidden",
        // No left padding below md: there the sidebar is an overlay, not a rail.
        !disableSidebarOffset &&
          (collapsed ? "md:pl-14" : "md:pl-(--app-sidebar-width)"),
      )}
      style={
        {
          "--app-sidebar-width": `${sidebarWidth}px`,
          "--wh-banner-height": `${bannerHeight}px`,
        } as CSSProperties
      }
    >
      {banner ? (
        // Sticky flush under the TopBar so it sits in the same place on every page.
        // z-29: just under the TopBar (z-30), so seasonal art hanging off the bar's
        // lower edge is drawn over the banner's top padding instead of being cut by it.
        <div
          ref={bannerWrapRef}
          className={
            lockViewport ? "relative z-[29] shrink-0" : "top-topbar sticky z-[29]"
          }
        >
          {banner}
        </div>
      ) : null}
      <div
        className={cn(
          fullWidth ? "w-full px-6 py-8 sm:px-10 sm:py-10" : "max-w-content mx-auto w-full px-5 py-8 sm:px-8 sm:py-10",
          hasBanner && !lockViewport && "pb-24",
          lockViewport && "flex min-h-0 flex-1 flex-col overflow-hidden",
          contentClassName,
        )}
      >
        {children}
      </div>
    </main>
  );
}
