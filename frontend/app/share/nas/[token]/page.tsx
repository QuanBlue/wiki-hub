"use client";

import { AlertCircle, Calendar, ChevronRight, HardDrive, Loader2, Lock, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";

import { Wordmark } from "@/components/brand/logo";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NasItemIcon, useNasReasonText } from "@/components/nas/nas-common";
import { NasListingTable } from "@/components/nas/nas-listing-table";
import { NasFilePreview } from "@/components/nas/nas-preview";
import { useThemeSettings } from "@/components/theme-color-provider";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { useTranslation } from "@/lib/i18n/context";
import { formatDate } from "@/lib/i18n/format";
import {
  nasApi,
  nasCrumbs,
  publicNasContentUrl,
  publicNasMediaTracksPath,
  type PublicNasView,
} from "@/lib/nas";

type PageProps = { params: Promise<{ token: string }> };

/** Session-scoped, so a reload keeps the unlocked state but closing the tab forgets it. */
const keyStorage = (token: string) => `wikihub:nas-key:${token}`;

/** "Anyone with the link": a NAS file or folder opened without a WikiHub account. */
export default function PublicNasSharePage({ params }: PageProps) {
  const { t, locale } = useTranslation();
  const reasonText = useNasReasonText();
  const themeSettings = useThemeSettings();
  const siteName = themeSettings?.siteName || "WikiHub";

  const [token, setToken] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [path, setPath] = useState("");
  const [view, setView] = useState<PublicNasView | null>(null);
  const [loading, setLoading] = useState(true);
  const [gone, setGone] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve(params).then((resolved) => {
      if (!active) return;
      setToken(resolved.token);
      try {
        setKey(window.sessionStorage.getItem(keyStorage(resolved.token)));
      } catch {
        // Storage can be blocked; the reader just enters the password again.
      }
    });
    return () => {
      active = false;
    };
  }, [params]);

  const load = useCallback(
    async (nextPath: string, accessKey: string | null) => {
      if (!token) return;
      setLoading(true);
      try {
        const next = await nasApi.publicView(token, nextPath, accessKey);
        if (next.has_password && !next.is_password_verified && accessKey) {
          // The saved key expired or the password changed.
          setKey(null);
          try {
            window.sessionStorage.removeItem(keyStorage(token));
          } catch {
            // Storage blocked: nothing to forget.
          }
        }
        setView(next);
        setPath(nextPath);
      } catch {
        setGone(true);
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!token) return;
    const id = window.setTimeout(() => void load("", key), 0);
    return () => window.clearTimeout(id);
    // Only on first resolve - navigation calls `load` itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !password) return;
    setUnlocking(true);
    setPasswordError(null);
    try {
      const next = await nasApi.publicUnlock(token, password);
      const accessKey = next.access_key;
      setKey(accessKey);
      if (accessKey) {
        try {
          window.sessionStorage.setItem(keyStorage(token), accessKey);
        } catch {
          // Storage blocked: the key lives only in memory.
        }
      }
      setView(next);
      setPath("");
      setPassword("");
    } catch {
      setPasswordError(t("nas.public.wrongPassword"));
    } finally {
      setUnlocking(false);
    }
  }

  const locked = Boolean(view?.has_password && !view.is_password_verified);

  const header = (
    <header className="border-border bg-surface sticky top-0 z-30 h-[var(--wh-topbar-height)] border-b">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex items-center rounded-md px-1.5 py-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
            aria-label={t("topbar.homeAria", { siteName })}
          >
            <Wordmark siteName={siteName} nameClassName="max-sm:sr-only" />
          </Link>
          <span className="text-muted-foreground opacity-60">•</span>
          <span className="border-border bg-surface-hover text-foreground inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium">
            <HardDrive className="size-3" aria-hidden />
            {t("nas.public.eyebrow")}
          </span>
          {view?.expires_at && !locked ? (
            <span className="text-muted-foreground hidden items-center gap-1.5 text-xs sm:flex">
              <Calendar className="size-3.5" aria-hidden />
              {t("nas.public.expiresOn", { date: formatDate(view.expires_at, locale) })}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </div>
    </header>
  );

  let body: ReactNode;
  if (gone) {
    body = (
      <div className="border-border bg-surface mx-auto mt-16 w-full max-w-md space-y-3 rounded-xl border p-6 text-center shadow-sm">
        <div className="bg-danger-bg text-danger mx-auto flex size-12 items-center justify-center rounded-full">
          <AlertCircle className="size-6" aria-hidden />
        </div>
        <h1 className="text-lg font-semibold">{t("nas.public.goneTitle")}</h1>
        <p className="text-muted-foreground text-sm">{t("nas.public.goneHint")}</p>
      </div>
    );
  } else if (!view) {
    body = (
      <div className="text-muted-foreground mt-16 flex items-center justify-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("nas.loading")}
      </div>
    );
  } else if (locked) {
    body = (
      <form
        onSubmit={(event) => void unlock(event)}
        className="border-border bg-surface mx-auto mt-16 w-full max-w-sm space-y-4 rounded-xl border p-6 shadow-sm"
      >
        <div className="bg-primary-subtle text-primary mx-auto flex size-12 items-center justify-center rounded-full">
          <Lock className="size-6" aria-hidden />
        </div>
        <div className="space-y-1 text-center">
          <h1 className="text-lg font-semibold">{t("nas.public.passwordTitle")}</h1>
          <p className="text-muted-foreground truncate text-sm">{view.name}</p>
        </div>
        <PasswordInput
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={t("nas.public.passwordPlaceholder")}
          aria-label={t("nas.public.passwordPlaceholder")}
          aria-invalid={passwordError ? true : undefined}
          autoComplete="off"
          autoFocus
        />
        {passwordError ? (
          <p role="alert" className="text-danger text-sm">
            {passwordError}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={!password || unlocking}>
          {unlocking ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {t("nas.public.unlock")}
        </Button>
      </form>
    );
  } else {
    const crumbs = view.is_dir ? nasCrumbs(path) : [];
    const contentUrl = (entryPath: string, download = false) =>
      publicNasContentUrl(token ?? "", entryPath, key, { download });
    body = (
      <div className="space-y-5 py-8">
        <header className="border-border flex items-start gap-4 border-b pb-5">
          <NasItemIcon name={view.name} isDir={view.is_dir} className="size-10" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{view.name}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("nas.public.sharedBy", { name: view.owner_name })}
            </p>
          </div>
        </header>

        {view.is_dir ? (
          <nav aria-label={view.name} className="flex flex-wrap items-center gap-1 text-sm">
            <button
              type="button"
              onClick={() => void load("", key)}
              className="hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring text-muted-foreground cursor-pointer rounded px-1.5 py-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
            >
              {view.name}
            </button>
            {crumbs.map((crumb, index) => (
              <span key={crumb.path} className="flex items-center gap-1">
                <ChevronRight className="text-muted-foreground size-3.5" aria-hidden />
                <button
                  type="button"
                  onClick={() => void load(crumb.path, key)}
                  aria-current={index === crumbs.length - 1 ? "page" : undefined}
                  className="hover:bg-surface-hover hover:text-foreground focus-visible:ring-ring aria-[current=page]:text-foreground aria-[current=page]:font-medium text-muted-foreground cursor-pointer rounded px-1.5 py-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                >
                  {crumb.name}
                </button>
              </span>
            ))}
            {loading ? (
              <Loader2 className="text-muted-foreground ml-2 size-3.5 animate-spin" aria-hidden />
            ) : null}
          </nav>
        ) : null}

        {!view.available ? (
          <div className="border-border bg-surface-sunken rounded-lg border p-6 text-center">
            <TriangleAlert className="text-warning mx-auto size-6" aria-hidden />
            <p className="mt-3 font-semibold">{t("nas.viewer.unavailable")}</p>
            <p className="text-muted-foreground mt-1 text-sm">{reasonText(view.unavailable_reason)}</p>
          </div>
        ) : view.listing ? (
          <NasListingTable
            listing={view.listing}
            onOpenFolder={(entryPath) => void load(entryPath, key)}
            onOpenFile={(entryPath) => void load(entryPath, key)}
            downloadUrlFor={view.permission === "download" ? (entryPath) => contentUrl(entryPath, true) : undefined}
          />
        ) : view.entry ? (
          <NasFilePreview
            name={view.entry.name}
            size={view.entry.size}
            contentType={view.entry.content_type}
            permission={view.permission}
            contentUrl={contentUrl(path)}
            downloadUrl={view.permission === "download" ? contentUrl(path, true) : null}
            mediaTracksUrl={publicNasMediaTracksPath(token ?? "", path, key)}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      {header}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4">{body}</main>
    </div>
  );
}
