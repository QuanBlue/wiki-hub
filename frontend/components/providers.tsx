"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState } from "react";

import { ApiError } from "@/lib/api-client";
import { LocaleProvider, type Locale } from "@/lib/i18n/context";
import { NavigationLoading } from "@/components/navigation-loading";
import { ThemeColorProvider } from "@/components/theme-color-provider";
import { ScrollToTop } from "@/components/ui/scroll-to-top";
import { Toaster } from "@/components/ui/toaster";
import type { ActiveSeasonalTheme } from "@/types/api";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          // Never retry a permission or validation failure - it will not change.
          if (error instanceof ApiError && !error.isRetryable) return false;
          return failureCount < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

export function Providers({
  children,
  nonce,
  initialSiteName,
  initialThemeColor,
  initialDefaultFont,
  initialLogoIcon,
  initialCustomLogoUrl,
  initialSeasonalTheme,
  initialLocale,
}: {
  children: React.ReactNode;
  /** Lets the inline theme script run under the Content-Security-Policy. */
  nonce?: string;
  initialSiteName?: string;
  initialThemeColor?: string;
  initialDefaultFont?: string;
  initialLogoIcon?: string;
  initialCustomLogoUrl?: string | null;
  initialSeasonalTheme?: ActiveSeasonalTheme;
  initialLocale?: Locale;
}) {
  // Held in state so each browser session gets exactly one client, and so a
  // server render never shares a cache between two users' requests.
  const [queryClient] = useState(makeQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        nonce={nonce}
        attribute="class"
        defaultTheme="light"
        enableSystem={false}
        themes={["light", "dark"]}
        disableTransitionOnChange
      >
        <LocaleProvider initialLocale={initialLocale}>
          <ThemeColorProvider
            initialSiteName={initialSiteName}
            initialThemeColor={initialThemeColor}
            initialDefaultFont={initialDefaultFont}
            initialLogoIcon={initialLogoIcon}
            initialCustomLogoUrl={initialCustomLogoUrl}
            initialSeasonalTheme={initialSeasonalTheme}
          >
            {children}
            <NavigationLoading />
            {/* Layout, timers and styling: components/ui/toaster.tsx and
                globals.css ("Toasts"). Ten seconds each; hovering a toast
                pauses that toast and lays the stack out in a column. */}
            <Toaster />
            <ScrollToTop />
          </ThemeColorProvider>
        </LocaleProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
