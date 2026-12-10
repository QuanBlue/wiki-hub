"use client";

import { BookOpen, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Wordmark } from "@/components/brand/logo";
import { ChatTopBarButton } from "@/components/chat/chat-top-bar-button";
import { NotificationBell } from "@/components/layout/notification-bell";
import { MessengerTopBarButton } from "@/components/messages/messenger-top-bar-button";
import { QuickShortcutsModal } from "@/components/layout/quick-shortcuts-modal";
import { SearchModal } from "@/components/layout/search-modal";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { useThemeSettings } from "@/components/theme-color-provider";
import { UserMenu } from "@/components/layout/user-menu";
import {
  SeasonalTopBarGreeting,
  SeasonalTopBarOverlay,
} from "@/components/seasonal/seasonal-topbar-overlay";
import { formatBinding, matchesShortcut, useShortcutBindings } from "@/lib/keyboard-shortcuts";
import { useTranslation } from "@/lib/i18n/context";
import { notifyHomeRevisit } from "@/lib/welcome-session";
import { Button } from "@/components/ui/button";
import type { Me } from "@/types/api";

/**
 * Fixed application header: brand, global search entry point and user actions.
 */
export function TopBar({
  siteName: propSiteName,
  user,
}: {
  siteName?: string;
  user: Me;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const themeSettings = useThemeSettings();
  const { t } = useTranslation();
  const effectiveSiteName =
    themeSettings?.siteName || propSiteName || "WikiHub";
  // Follows whatever the user has bound, so the hint cannot promise a chord
  // that no longer opens anything. Empty when they have unbound it entirely.
  const searchBindings = useShortcutBindings("search.open");
  const searchHint = searchBindings[0]
    ? formatBinding(searchBindings[0])
    : null;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (matchesShortcut("help.open", event)) {
        event.preventDefault();
        router.push("/help");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  // z-[41]: above the AI assistant panel (z-40) so seasonal art hanging off the
  // bar's lower edge is never covered by it. Dialogs (z-50) stay above.
  return (
    <header className="h-topbar topbar-on-primary fixed inset-x-0 top-0 z-[41]">
      <div className="topbar-inner flex h-full items-center gap-3 px-4 max-sm:gap-1.5">
        <SidebarToggle />

        <Link
          href="/"
          onClick={() => {
            if (pathname === "/") notifyHomeRevisit();
          }}
          className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring rounded-md px-1 py-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          aria-label={t("topbar.homeAria", { siteName: effectiveSiteName })}
        >
          <Wordmark siteName={effectiveSiteName} nameClassName="max-sm:sr-only" />
        </Link>

        <SeasonalTopBarGreeting />

        {/* A phone has no room for the search field: it becomes one icon button. */}
        <div className="mx-auto w-full max-w-md min-w-0 max-sm:mr-0 max-sm:ml-auto max-sm:w-auto">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="border-border bg-surface-hover text-muted-foreground hover:bg-surface-selected hover:border-border-strong active:bg-surface-selected flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 text-left transition-colors duration-150 max-sm:w-8 max-sm:justify-center max-sm:px-0"
          >
            <Search className="size-4 shrink-0" />
            <span className="truncate text-xs max-sm:sr-only">
              {t("topbar.searchPlaceholder", { siteName: effectiveSiteName })}
            </span>
            {searchHint ? (
              <kbd className="border-border ml-auto hidden rounded border px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                {searchHint}
              </kbd>
            ) : null}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            asChild
            aria-label={t("topbar.help")}
            title={t("topbar.help")}
            className="max-[400px]:hidden"
          >
            <Link href="/help">
              <BookOpen className="size-4" aria-hidden />
            </Link>
          </Button>
          <ChatTopBarButton />
          <MessengerTopBarButton />
          <NotificationBell />
          <ThemeToggle />
          <LanguageToggle />
          <UserMenu user={user} />
        </div>
      </div>

      <SearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        user={user}
      />
      <QuickShortcutsModal />
      <SeasonalTopBarOverlay />
    </header>
  );
}
