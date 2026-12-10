"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";

import { HolidayLoader, useHolidayPreset } from "@/components/layout/holiday-loader";

type NavigationProgressValue = {
  /** Navigate and show the page-transition bar until the route has rendered. */
  navigate: (href: string) => void;
};

const NavigationProgressContext = createContext<NavigationProgressValue | null>(null);

/**
 * Wraps programmatic navigations in a transition so the shell can show a
 * top progress bar while the destination page loads. Links clicked directly
 * don't need this; it exists for router.push callers such as quick search.
 */
export function NavigationProgressProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [transitioning, startTransition] = useTransition();
  // The transition can settle before the URL actually changes, so keep the bar
  // up until the destination path is current (with a failsafe timeout).
  const [nav, setNav] = useState<{ target: string | null; runId: number }>({
    target: null,
    runId: 0,
  });
  const { target, runId } = nav;
  const pending = transitioning || (target !== null && target !== pathname);

  useEffect(() => {
    if (target === null) return;
    if (target === pathname) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- route completion clears the pending target
      setNav((prev) => ({ ...prev, target: null }));
      return;
    }
    const timer = setTimeout(
      () => setNav((prev) => ({ ...prev, target: null })),
      15000,
    );
    return () => clearTimeout(timer);
  }, [target, pathname]);

  const navigate = useCallback(
    (href: string) => {
      const nextTarget = href.split(/[?#]/)[0];
      setNav((prev) => ({
        target: nextTarget,
        runId: prev.target === null ? prev.runId + 1 : prev.runId,
      }));
      startTransition(() => {
        router.push(href);
      });
    },
    [router],
  );

  const value = useMemo(() => ({ navigate }), [navigate]);
  const holiday = useHolidayPreset();

  return (
    <NavigationProgressContext.Provider value={value}>
      {holiday ? (
        <HolidayLoader preset={holiday} pending={pending} runId={runId} />
      ) : (
        <div
          role="progressbar"
          aria-label="Loading page"
          aria-hidden={!pending}
          data-pending={pending ? "true" : "false"}
          className="nav-progress-track pointer-events-none fixed inset-x-0 top-[calc(var(--wh-topbar-height)-3px)] z-[70] h-[3px] overflow-hidden bg-[color-mix(in_oklab,var(--wh-neutral-0)_16%,transparent)]"
        >
          <div
            key={runId}
            className="nav-progress-bar absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[var(--wh-neutral-0)] to-transparent"
          />
        </div>
      )}
      {/* Soften the outgoing page so the switch reads as a page transition. */}
      <div
        aria-hidden
        data-pending={pending ? "true" : "false"}
        className="nav-progress-track bg-background/50 pointer-events-none fixed inset-x-0 top-(--wh-topbar-height) bottom-0 z-[25]"
      />
      {children}
    </NavigationProgressContext.Provider>
  );
}

export function useNavigate(): (href: string) => void {
  const ctx = useContext(NavigationProgressContext);
  const router = useRouter();
  return useCallback(
    (href: string) => {
      if (ctx) ctx.navigate(href);
      else router.push(href);
    },
    [ctx, router],
  );
}
