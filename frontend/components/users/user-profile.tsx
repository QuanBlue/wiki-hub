"use client";

import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  FileText,
  Bookmark,
  FolderOpen,
  Globe,
  Link2,
  Mail,
  MessageCircle,
  PanelLeft,
  Palette,
  Pencil,
  Pin,
  Play,
  RotateCcw,
  Search,
  Star,
  ThumbsUp,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PageChangeDialog } from "@/components/pages/page-change-dialog";
import { PageHistoryModal } from "@/components/pages/page-history-modal";
import { FeatureDiscovery } from "@/components/home/feature-discovery";
import { UpcomingHolidaysCard } from "@/components/home/upcoming-holidays-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserProfileTrigger } from "@/components/users/user-profile-trigger";
import { ProfileImageViewer } from "@/components/users/profile-image-viewer";
import { EFFECT_BADGE } from "@/components/users/welcome-effect-badge";
import { useMessages } from "@/components/messages/messages-provider";
import { useThemeSettings } from "@/components/theme-color-provider";
import {
  getSeasonalEventGreeting,
  getSeasonalPresetMeta,
} from "@/components/seasonal/seasonal-presets";
import { seasonalWelcomeEffect } from "@/components/users/welcome-effects/seasonal";
import {
  UserStatusBubble,
  UserStatusDialog,
  isUserStatusActive,
} from "@/components/account/status-dialog";
import { CroppedAvatarImage, getUserAvatarColor, useGifPairSync, versionedAvatarUrl } from "@/components/ui/avatar";
import { api, ApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { formatDate, formatTime } from "@/lib/i18n/format";
import {
  SIDEBAR_SHORTCUT_LIMIT,
  useSidebarShortcuts,
} from "@/lib/sidebar-shortcuts";
import { cn } from "@/lib/utils";
import {
  HOME_REVISIT_EVENT,
  clearWelcomeSkip,
  isWelcomeSkipped,
  markWelcomeSkipped,
  personalSkipKey,
  seasonalSkipKey,
} from "@/lib/welcome-session";
import type {
  PublicUser,
  RecentPageItem,
  UserActivityPage,
  UserDraftItem,
  UserProfileStats,
  UserPinnedPageItem,
  UserPageLabelItem,
  Space,
  PlayableWelcomeEffect,
  WelcomeEffect,
  WikiPage,
} from "@/types/api";

// The welcome effects (every canvas renderer, a few hundred KB) are only needed once an
// effect actually plays or the picker opens, so they load on demand instead of with Home.
const WelcomeEffectOverlay = dynamic(
  () => import("@/components/users/welcome-effect-overlay").then((m) => m.WelcomeEffectOverlay),
  { ssr: false },
);
const WelcomeEffectDialog = dynamic(
  () => import("@/components/users/welcome-effect-dialog").then((m) => m.WelcomeEffectDialog),
  { ssr: false },
);

type ActivityTab = "all" | "mine" | "drafts" | "knowledge";
type KnowledgeSection = "favourites" | "pinned" | "liked" | "saved";

const KNOWLEDGE_PAGE_SIZES = [10, 25, 50, 100] as const;
// Matches the `/api/v1/pages/recent` endpoint's `le=100` cap.
const ALL_ACTIVITY_LIMITS = [20, 50, 100] as const;
// Mirrors SAVED_PAGE_KEYS_STORAGE / SAVED_PAGE_KEYS_EVENT in
// components/pages/space-workspace.tsx and STORAGE_KEY / CHANGE_EVENT in
// components/recent/saved-pages-list.tsx - duplicated for the same reason
// those two are: keeping this large file independent of that one.
const SAVED_PAGE_KEYS_STORAGE = "wikihub:saved-page-keys";
const SAVED_PAGE_KEYS_EVENT = "wikihub:saved-pages-changed";

function treeConnectorClass(position: "middle" | "last" | undefined) {
  if (position === "middle") {
    return "before:bg-border after:bg-border relative pl-5 before:absolute before:top-3.5 before:left-0 before:h-px before:w-4 after:absolute after:top-0 after:-bottom-0.5 after:left-0 after:w-px";
  }
  if (position === "last") {
    return "before:bg-border after:bg-border relative pl-5 before:absolute before:top-3.5 before:left-0 before:h-px before:w-4 after:absolute after:top-0 after:left-0 after:h-3.5 after:w-px";
  }
  return undefined;
}

function toExternalUrl(href: string): string {
  return href.startsWith("http://") || href.startsWith("https://")
    ? href
    : `https://${href}`;
}

function initials(user: PublicUser) {
  return (user.full_name.trim() || user.username)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function relativeDate(
  value: string,
  t: (key: string, vars?: Record<string, string | number>) => string,
) {
  const elapsedMinutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60_000),
  );
  if (elapsedMinutes < 1) return t("userProfile.justNow");
  if (elapsedMinutes < 60)
    return t("userProfile.minutesAgo", { count: elapsedMinutes });
  const hours = Math.floor(elapsedMinutes / 60);
  if (hours < 24) return t("userProfile.hoursAgo", { count: hours });
  if (hours < 48) return t("userProfile.yesterday");
  return t("userProfile.daysAgo", { count: Math.floor(hours / 24) });
}

function presenceOf(
  lastActiveAt: string | null,
  now: number,
  t: (key: string, vars?: Record<string, string | number>) => string,
) {
  if (!lastActiveAt)
    return {
      isOnline: false,
      label: t("userProfile.offline"),
      minutesAgo: undefined,
    };

  const lastActiveTime = new Date(lastActiveAt).getTime();
  if (Number.isNaN(lastActiveTime)) {
    return {
      isOnline: false,
      label: t("userProfile.offline"),
      minutesAgo: undefined,
    };
  }
  const elapsedMinutes = Math.max(
    0,
    Math.floor((now - lastActiveTime) / 60_000),
  );
  if (elapsedMinutes < 5) {
    return {
      isOnline: true,
      label: t("userProfile.activeNow"),
      minutesAgo: undefined,
    };
  }
  if (elapsedMinutes < 60) {
    return {
      isOnline: false,
      label: t("userProfile.activeMinutesAgo", { count: elapsedMinutes }),
      minutesAgo: elapsedMinutes < 60 ? elapsedMinutes : undefined,
    };
  }
  return {
    isOnline: false,
    label: t("userProfile.activeRelative", {
      relative: relativeDate(lastActiveAt, t),
    }),
    minutesAgo: undefined,
  };
}

function SideCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="border-border bg-surface rounded-lg border p-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function EmptyCard({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs leading-5">{children}</p>;
}

function KnowledgeCard({
  icon,
  title,
  count,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={`${title}: ${count}`}>
      <span className="hidden" aria-hidden>
        {icon}
      </span>
      {children}
    </section>
  );
}

function KnowledgeEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-muted-foreground flex min-h-24 flex-col items-center justify-center px-4 py-3 text-center text-xs">
      {children}
    </div>
  );
}

/**
 * A compact filter dropdown with a search box built in - the plain `Select`
 * primitive has no way to narrow a long option list, and the knowledge
 * filters (every space, every label) can easily outgrow one screenful.
 */
/**
 * A checkbox-style dropdown: the search box narrows a long option list, and
 * more than one option can be picked at once - the trigger's own label just
 * summarises how many are selected. Selecting "all" is the one action that
 * both clears the selection and closes the panel; every other option toggles
 * in place so several can be picked without reopening.
 */
function SearchableFilterSelect({
  ariaLabel,
  value,
  allLabel,
  pluralNoun,
  options,
  onChange,
  searchPlaceholder,
  className,
  align = "start",
}: {
  ariaLabel: string;
  value: string[];
  /** Label for the reset ("all") option, always pinned above the search results. */
  allLabel: string;
  /** Noun used once more than one option is picked, e.g. "2 spaces". */
  pluralNoun: string;
  options: { value: string; label: string }[];
  onChange: (value: string[]) => void;
  searchPlaceholder: string;
  className?: string;
  /**
   * Which edge the panel (wider than the trigger) hangs from. "start" opens
   * rightward from the trigger's left edge; "end" opens leftward from its
   * right edge - needed for a trigger sitting near the card's right edge, or
   * the panel overflows past the card and gets clipped by its rounded-corner
   * `overflow-hidden`.
   */
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  // Autofocus via the HTML attribute makes the browser scroll the nearest
  // scrollable ancestor to bring the input into view - visible here as the
  // whole knowledge panel jerking when the dropdown opens, since it sits
  // inside its own scroll region. Focusing manually with `preventScroll`
  // keeps the "start typing immediately" behaviour without that jump.
  useEffect(() => {
    if (!open) return;
    searchInputRef.current?.focus({ preventScroll: true });
  }, [open]);

  const labelOf = (key: string) =>
    options.find((o) => o.value === key)?.label ?? key;
  const selectedLabel =
    value.length === 0
      ? allLabel
      : value.length === 1
        ? labelOf(value[0]!)
        : `${value.length} ${pluralNoun}`;
  const needle = query.trim().toLowerCase();
  const filteredOptions = needle
    ? options.filter((option) => option.label.toLowerCase().includes(needle))
    : options;
  const { t } = useTranslation();

  const toggle = (optionValue: string) => {
    onChange(
      value.includes(optionValue)
        ? value.filter((current) => current !== optionValue)
        : [...value, optionValue],
    );
  };
  const chooseAll = () => {
    onChange([]);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="border-border bg-surface hover:border-border-strong focus-visible:ring-ring flex h-8 w-full cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2.5 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className="text-muted-foreground size-3.5 shrink-0"
          aria-hidden
        />
      </button>
      {open ? (
        <div
          className={cn(
            "border-border bg-surface absolute z-20 mt-1 w-52 overflow-hidden rounded-lg border shadow-lg",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          <div className="border-border relative border-b p-1.5">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-3.5 -translate-y-1/2"
              aria-hidden
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="border-border bg-surface placeholder:text-muted-foreground focus-visible:ring-ring h-7 w-full rounded-md border py-1 pr-2 pl-6 text-xs outline-none focus-visible:ring-1"
            />
          </div>
          <ul
            role="listbox"
            aria-multiselectable="true"
            className="max-h-48 overflow-y-auto p-1"
          >
            <li>
              <button
                type="button"
                role="option"
                aria-selected={value.length === 0}
                onClick={chooseAll}
                className="hover:bg-surface-hover focus-visible:ring-ring flex min-h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="truncate">{allLabel}</span>
                {value.length === 0 ? (
                  <Check
                    className="text-primary size-3.5 shrink-0"
                    aria-hidden
                  />
                ) : null}
              </button>
            </li>
            {filteredOptions.map((option) => {
              const checked = value.includes(option.value);
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggle(option.value)}
                    className="hover:bg-surface-hover focus-visible:ring-ring flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span
                      className={cn(
                        "border-border flex size-3.5 shrink-0 items-center justify-center rounded-sm border",
                        checked && "border-primary bg-primary",
                      )}
                      aria-hidden
                    >
                      {checked ? (
                        <Check className="text-primary-foreground size-3" />
                      ) : null}
                    </span>
                    <span className="truncate">{option.label}</span>
                  </button>
                </li>
              );
            })}
            {needle && filteredOptions.length === 0 ? (
              <li className="text-muted-foreground px-2.5 py-2 text-xs">
                {t("userProfile.noMatches")}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Whether an activity entry is the page being created: no earlier version to compare with.
 * The version count says so; the dates only as a fallback, since an imported page keeps the
 * creation date it had in the system it came from.
 */
export function isCreation(item: RecentPageItem): boolean {
  if (item.revision_count != null) return item.revision_count <= 1;
  return (
    Math.abs(
      new Date(item.updated_at).getTime() - new Date(item.created_at).getTime(),
    ) < 60_000
  );
}

/**
 * When an entry happened and what to do about it: "Updated ... (view change)", or for the
 * entry that created the page "Created ..." with a label - there is no earlier version.
 */
function ChangeWhen({
  item,
  onViewChange,
}: {
  item: RecentPageItem;
  onViewChange: (item: RecentPageItem) => void;
}) {
  const { t, locale } = useTranslation();
  const when = {
    date: formatDate(item.updated_at, locale),
    time: formatTime(item.updated_at, locale),
  };
  if (isCreation(item)) {
    return (
      <>
        {t("userProfile.createdRow", when)}{" "}
        <span className="bg-success-bg text-success rounded-full px-1.5 py-px text-xs font-medium">
          {t("userProfile.createdBadge")}
        </span>
      </>
    );
  }
  return (
    <>
      {t("userProfile.updatedRow", when)}{" "}
      <button
        type="button"
        onClick={() => onViewChange(item)}
        className="text-primary hover:bg-primary-subtle hover:text-primary-hover active:bg-surface-selected focus-visible:ring-ring cursor-pointer rounded-sm px-0.5 transition-colors duration-150 hover:underline focus-visible:ring-2 focus-visible:outline-none"
      >
        {t("userProfile.viewChange")}
      </button>
    </>
  );
}

function ActivityRow({
  item,
  onViewChange,
  treePosition,
}: {
  item: RecentPageItem;
  onViewChange: (item: RecentPageItem) => void;
  treePosition?: "middle" | "last";
}) {
  const treeClassName = treeConnectorClass(treePosition);

  return (
    <li className={treeClassName}>
      <div className="hover:bg-surface-hover group flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors duration-150">
        <FileText className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <Link
            href={`/spaces/${encodeURIComponent(item.space_key)}/pages/${encodeURIComponent(item.slug)}`}
            className="text-foreground hover:text-primary focus-visible:ring-ring block truncate text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            {item.title}
          </Link>
          <p className="text-muted-foreground mt-0.5 text-xs">
            <ChangeWhen item={item} onViewChange={onViewChange} />{" "}
            ·{" "}
            <Link
              href={`/spaces/${encodeURIComponent(item.space_key)}`}
              className="hover:text-primary focus-visible:ring-ring transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
            >
              {item.space_name}
            </Link>
          </p>
        </div>
      </div>
    </li>
  );
}

/** Edits of one page by the same person, newest first, in order of the page's latest edit. */
function groupByPage(items: RecentPageItem[]) {
  const pages = new Map<string, RecentPageItem[]>();
  for (const item of items) {
    const key = `${item.space_key}/${item.slug}`;
    pages.set(key, [...(pages.get(key) ?? []), item]);
  }
  return Array.from(pages.entries());
}

function RepeatedActivityRow({
  items,
  onViewChange,
  treePosition,
}: {
  items: RecentPageItem[];
  onViewChange: (item: RecentPageItem) => void;
  treePosition?: "middle" | "last";
}) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const latest = items[0]!;

  return (
    <li className={treeConnectorClass(treePosition)}>
      <div className="hover:bg-surface-hover rounded-md px-2 py-1.5 transition-colors duration-150">
        <div className="flex items-start gap-2">
          <FileText
            className="text-primary mt-0.5 size-4 shrink-0"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <Link
              href={`/spaces/${encodeURIComponent(latest.space_key)}/pages/${encodeURIComponent(latest.slug)}`}
              className="text-foreground hover:text-primary focus-visible:ring-ring block truncate text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
            >
              {latest.title}
            </Link>
            <p className="text-muted-foreground mt-0.5 text-xs">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className="text-primary hover:bg-primary-subtle hover:text-primary-hover active:bg-surface-selected focus-visible:ring-ring inline-flex cursor-pointer items-center gap-0.5 rounded-sm px-0.5 font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                <ChevronRight
                  className={`size-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
                  aria-hidden
                />
                {t("userProfile.updatedManyRow", { count: items.length })}
              </button>{" "}
              ·{" "}
              {t("userProfile.latestRow", {
                date: formatDate(latest.updated_at, locale),
                time: formatTime(latest.updated_at, locale),
              })}{" "}
              ·{" "}
              <Link
                href={`/spaces/${encodeURIComponent(latest.space_key)}`}
                className="hover:text-primary focus-visible:ring-ring transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
              >
                {latest.space_name}
              </Link>
            </p>
          </div>
        </div>
        {open ? (
          <ul className="border-border mt-1 ml-6 space-y-0.5 border-l pl-3">
            {items.map((item) => (
              <li key={item.id} className="text-muted-foreground text-xs">
                <ChangeWhen item={item} onViewChange={onViewChange} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

/** One row per page: a page edited several times collapses into "Updated N times". */
function ActivityRows({
  items,
  onViewChange,
  tree = false,
}: {
  items: RecentPageItem[];
  onViewChange: (item: RecentPageItem) => void;
  tree?: boolean;
}) {
  const pages = groupByPage(items);
  return pages.map(([key, edits], index) => {
    const treePosition = tree
      ? index === pages.length - 1
        ? "last"
        : "middle"
      : undefined;
    return edits.length === 1 ? (
      <ActivityRow
        key={key}
        item={edits[0]!}
        onViewChange={onViewChange}
        treePosition={treePosition}
      />
    ) : (
      <RepeatedActivityRow
        key={key}
        items={edits}
        onViewChange={onViewChange}
        treePosition={treePosition}
      />
    );
  });
}

function DraftRow({ draft }: { draft: UserDraftItem }) {
  const { t, locale } = useTranslation();
  return (
    <li>
      <div className="hover:bg-surface-hover group flex items-start gap-2 rounded-md px-2 py-2 transition-colors duration-150">
        <FileText className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <Link
            href={`/spaces/${encodeURIComponent(draft.space_key)}/pages/${encodeURIComponent(draft.slug)}`}
            className="text-foreground hover:text-primary focus-visible:ring-ring block truncate text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
          >
            {draft.title}
          </Link>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {t("userProfile.draftSavedRow", {
              date: formatDate(draft.updated_at, locale),
              time: formatTime(draft.updated_at, locale),
            })}{" "}
            · {draft.space_name}
          </p>
        </div>
      </div>
    </li>
  );
}

function CompactActivityFeed({
  items,
  onViewChange,
  showActors = true,
}: {
  items: RecentPageItem[];
  onViewChange: (item: RecentPageItem) => void;
  showActors?: boolean;
}) {
  const groups = useMemo(() => {
    // Items arrive sorted newest-first. Merge an item into the previous group
    // only when it's the same person; as soon as someone else's activity sits
    // in between, a new group starts, so the newest-to-oldest order holds.
    const result: {
      key: string;
      username: string;
      name: string;
      avatarUrl?: string | null;
      items: RecentPageItem[];
    }[] = [];
    for (const item of items) {
      const username = item.user_username || "system";
      const current = result[result.length - 1];

      if (current && current.username === username) {
        current.items.push(item);
        if (!current.avatarUrl && item.user_avatar_url) {
          current.avatarUrl = item.user_avatar_url;
        }
      } else {
        result.push({
          key: `${username}-${item.id}`,
          username,
          name: item.user_full_name || username,
          avatarUrl: item.user_avatar_url ?? null,
          items: [item],
        });
      }
    }
    return result;
  }, [items]);
  const { t } = useTranslation();
  if (!showActors) {
    return items.length ? (
      <ul className="space-y-0.5 p-4">
        <ActivityRows items={items} onViewChange={onViewChange} />
      </ul>
    ) : (
      <div className="p-12 text-center">
        <FileText className="text-muted-foreground mx-auto size-6" />
        <p className="mt-3 text-sm font-medium">
          {t("userProfile.noVisibleActivity")}
        </p>
      </div>
    );
  }

  return groups.length ? (
    <div className="space-y-2 p-4">
      {groups.map((group) => {
        const username = group.username;
        return (
          <section key={group.key}>
            <div className="flex items-center gap-3 py-1.5">
              {username === "system" ? (
                <span className="bg-primary-subtle text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                  W
                </span>
              ) : (
                <UserProfileTrigger
                  username={username}
                  fullName={group.name}
                  avatarUrl={group.avatarUrl}
                  variant="avatar"
                  className="size-8 text-xs"
                />
              )}
              <p className="min-w-0 text-sm font-semibold">
                {username === "system" ? (
                  group.name
                ) : (
                  <UserProfileTrigger
                    username={username}
                    fullName={group.name}
                  />
                )}
              </p>
            </div>
            <ul className="mt-0.5 ml-4 space-y-0.5">
              <ActivityRows
                items={group.items}
                onViewChange={onViewChange}
                tree
              />
            </ul>
          </section>
        );
      })}
    </div>
  ) : (
    <div className="p-12 text-center">
      <FileText className="text-muted-foreground mx-auto size-6" />
      <p className="mt-3 text-sm font-medium">
        {t("userProfile.noVisibleActivity")}
      </p>
    </div>
  );
}

// Round-ish icon buttons floating on the cover. The hover state must stand out from
// the translucent resting surface, so it turns opaque, lifts and gets a hairline ring.
const COVER_ACTION_CLASS =
  "text-muted-foreground bg-surface/75 ring-border/0 focus-visible:ring-ring flex size-8 cursor-pointer items-center justify-center rounded-md shadow-xs backdrop-blur-xs transition-all duration-150 hover:bg-surface hover:text-foreground hover:ring-1 hover:ring-border hover:shadow-md hover:-translate-y-px active:translate-y-0 active:scale-95 active:shadow-xs focus-visible:ring-2 focus-visible:outline-none";

export function UserProfile({
  user,
  initialActivity,
  initialAllActivity,
  stats,
  drafts,
  isOwner,
  isAdmin,
  canCustomizeWelcome = false,
  favoriteSpaces,
  pinnedPages,
  likedPages,
  seasonalCalendar = [],
  isHome = false,
}: {
  user: PublicUser;
  initialActivity: UserActivityPage;
  initialAllActivity: RecentPageItem[];
  stats: UserProfileStats;
  drafts: UserDraftItem[];
  isOwner: boolean;
  isAdmin: boolean;
  canCustomizeWelcome?: boolean;
  favoriteSpaces: Space[];
  pinnedPages: UserPinnedPageItem[];
  likedPages: UserPinnedPageItem[];
  seasonalCalendar?: import("@/types/api").SeasonalCalendarEntry[];
  /** The signed-in member's Home page: the festival effect plays here and wins over their own. */
  isHome?: boolean;
}) {
  const { chatEnabled, currentUser, openDirectChat } = useMessages();
  const [items, setItems] = useState(initialActivity.items);
  const [nextCursor, setNextCursor] = useState(initialActivity.next_cursor);
  const [activeTab, setActiveTab] = useState<ActivityTab>("all");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allActivityItems, setAllActivityItems] = useState(initialAllActivity);
  const [allActivityLimit, setAllActivityLimit] =
    useState<(typeof ALL_ACTIVITY_LIMITS)[number]>(50);
  const [allActivityLoading, setAllActivityLoading] = useState(false);
  const [allActivityError, setAllActivityError] = useState<string | null>(null);
  const [historyItem, setHistoryItem] = useState<RecentPageItem | null>(null);
  const [fullHistoryItem, setFullHistoryItem] = useState<RecentPageItem | null>(null);
  const [welcomeOverride, setWelcomeOverride] = useState<{
    source: PublicUser;
    effect: WelcomeEffect;
    message: string;
  } | null>(null);
  const [welcomeDialogOpen, setWelcomeDialogOpen] = useState(false);
  const welcomeAvatarRef = useRef<HTMLDivElement | null>(null);
  const gifSync = useGifPairSync(
    user.avatar_content_type === "image/gif" && user.cover_content_type === "image/gif",
    `${user.avatar_url}|${user.avatar_updated_at}|${user.cover_url}|${user.cover_updated_at}`,
  );
  const [activeWelcome, setActiveWelcome] = useState<{
    effect: PlayableWelcomeEffect;
    message: string;
    isSeasonal: boolean;
    /** Bumped on every play so a replay mounts a fresh overlay (restarts the 5 s run). */
    run: number;
  } | null>(null);

  const playWelcomeEffect = useCallback(
    (effect: PlayableWelcomeEffect, message: string, isSeasonal: boolean) => {
      if (!effect) return;
      setActiveWelcome((prev) => ({
        effect,
        message,
        isSeasonal,
        run: (prev?.run ?? 0) + 1,
      }));
    },
    [],
  );

  const effectiveWelcomeEffect: WelcomeEffect =
    welcomeOverride && welcomeOverride.source === user
      ? welcomeOverride.effect
      : (user.welcome_effect ?? "");
  const effectiveWelcomeMessage =
    welcomeOverride && welcomeOverride.source === user
      ? welcomeOverride.message
      : (user.welcome_message ?? "");
  const canEditWelcome = (isOwner && canCustomizeWelcome) || isAdmin;

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const activityScrollRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const { t, locale, apiErrorText } = useTranslation();
  const { seasonalTheme } = useThemeSettings();

  // On Home a running festival (Tết, Halloween, Valentine, Teachers' Day...) plays its own
  // scene with a festive greeting and wins over the member's effect. Anywhere else
  // (another member's profile) the owner's own effect plays.
  const seasonalEffect = isHome ? seasonalWelcomeEffect(seasonalTheme.preset) : "";
  const seasonalMessage = seasonalEffect
    ? (getSeasonalEventGreeting(seasonalTheme.event_id, locale) ??
      t(`welcomeEffect.seasonalGreeting.${seasonalTheme.preset}`))
    : "";
  const seasonalPresetMeta = seasonalEffect
    ? getSeasonalPresetMeta(seasonalTheme.preset)
    : undefined;
  const seasonalLabel = seasonalEffect
    ? ((locale === "vi"
        ? seasonalTheme.event_name_vi || seasonalTheme.event_name_en
        : seasonalTheme.event_name_en || seasonalTheme.event_name_vi) ||
      (seasonalPresetMeta
        ? locale === "vi"
          ? seasonalPresetMeta.labelVi
          : seasonalPresetMeta.labelEn
        : t(`welcomeEffect.presets.${seasonalEffect}.label`)))
    : "";
  const hasBothWelcomeEffects = Boolean(seasonalEffect && effectiveWelcomeEffect);
  const homeWelcomeEffect: PlayableWelcomeEffect = seasonalEffect || effectiveWelcomeEffect;
  const homeWelcomeMessage = seasonalEffect ? seasonalMessage : effectiveWelcomeMessage;

  // Pressing Skip silences the currently playing effect (festival or personal)
  // for the rest of the session, keeping festival and personal skip state separate.
  const activeAutoSkipKey = seasonalEffect
    ? seasonalSkipKey(user.username, seasonalEffect)
    : effectiveWelcomeEffect
      ? personalSkipKey(user.username, effectiveWelcomeEffect)
      : "";

  useEffect(() => {
    if (!homeWelcomeEffect || isWelcomeSkipped(activeAutoSkipKey)) return;
    playWelcomeEffect(homeWelcomeEffect, homeWelcomeMessage, Boolean(seasonalEffect));
  }, [homeWelcomeEffect, homeWelcomeMessage, seasonalEffect, activeAutoSkipKey, playWelcomeEffect]);

  useEffect(() => {
    if (!isHome) return;
    const onRevisit = () => {
      if (!homeWelcomeEffect || isWelcomeSkipped(activeAutoSkipKey)) return;
      playWelcomeEffect(homeWelcomeEffect, homeWelcomeMessage, Boolean(seasonalEffect));
    };
    window.addEventListener(HOME_REVISIT_EVENT, onRevisit);
    return () => window.removeEventListener(HOME_REVISIT_EVENT, onRevisit);
  }, [isHome, homeWelcomeEffect, homeWelcomeMessage, seasonalEffect, activeAutoSkipKey, playWelcomeEffect]);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusOverride, setStatusOverride] = useState<{
    source: PublicUser;
    emoji: string;
    text: string;
    expiresAt: string | null;
  } | null>(null);
  const effectiveStatusUser =
    statusOverride && statusOverride.source === user
      ? {
          status_emoji: statusOverride.emoji,
          status_text: statusOverride.text,
          status_expires_at: statusOverride.expiresAt,
        }
      : user;
  const hasStatus = isUserStatusActive(effectiveStatusUser);
  const [savedPageKeys, setSavedPageKeys] = useState<string[]>([]);
  // "Saved for later" only stores "spaceKey/slug" strings client-side, so the
  // list needs its own lookups for a title and a friendly space name -
  // undefined = not fetched yet, null = the page is gone or no longer
  // reachable (mirrors components/recent/saved-pages-list.tsx).
  const [savedPages, setSavedPages] = useState<Record<string, WikiPage | null>>(
    {},
  );
  const [savedSpaceNames, setSavedSpaceNames] = useState<
    Record<string, string>
  >({});
  const [pageLabelItems, setPageLabelItems] = useState<UserPageLabelItem[]>([]);
  // Empty array = no filter ("all"). A page/space only needs to match one of
  // the selected spaces, and one of the selected labels, so picking several
  // narrows down *which* of them you're looking at rather than requiring all
  // of them at once.
  const [knowledgeSpace, setKnowledgeSpace] = useState<string[]>([]);
  const [knowledgeLabel, setKnowledgeLabel] = useState<string[]>([]);
  // Favourite spaces lists spaces, not pages - a search box suits picking one
  // of many by name better than an exact-match dropdown, and there is no
  // per-page label to filter by there at all.
  const [knowledgeSpaceSearch, setKnowledgeSpaceSearch] = useState("");
  const [knowledgeSection, setKnowledgeSection] =
    useState<KnowledgeSection>("favourites");
  const [knowledgePage, setKnowledgePage] = useState(0);
  const [knowledgePageSize, setKnowledgePageSize] =
    useState<(typeof KNOWLEDGE_PAGE_SIZES)[number]>(10);
  const { sidebarFavoriteIds, sidebarPinnedIds, toggleSidebarShortcut } =
    useSidebarShortcuts(
      isOwner ? favoriteSpaces : [],
      isOwner ? pinnedPages : [],
    );

  useEffect(() => {
    setItems(initialActivity.items);
    setNextCursor(initialActivity.next_cursor);
  }, [initialActivity]);

  useEffect(() => {
    setAllActivityItems(initialAllActivity);
    setAllActivityLimit(50);
  }, [initialAllActivity]);

  async function changeAllActivityLimit(
    limit: (typeof ALL_ACTIVITY_LIMITS)[number],
  ) {
    setAllActivityLimit(limit);
    setAllActivityLoading(true);
    setAllActivityError(null);
    try {
      const result = await api.get<RecentPageItem[]>(
        `/api/v1/pages/recent?limit=${limit}`,
      );
      setAllActivityItems(result);
    } catch (err) {
      setAllActivityError(
        apiErrorText(err, "userProfile.couldNotLoadMoreActivity"),
      );
    } finally {
      setAllActivityLoading(false);
    }
  }

  useEffect(() => {
    const interval = window.setInterval(
      () => setPresenceNow(Date.now()),
      30_000,
    );
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isOwner) return;
    const read = () => {
      try {
        const value = JSON.parse(
          window.localStorage.getItem(SAVED_PAGE_KEYS_STORAGE) ?? "[]",
        );
        setSavedPageKeys(
          Array.isArray(value)
            ? value.filter((item): item is string => typeof item === "string")
            : [],
        );
      } catch {
        setSavedPageKeys([]);
      }
    };
    const initial = window.setTimeout(read, 0);
    window.addEventListener("storage", read);
    window.addEventListener(SAVED_PAGE_KEYS_EVENT, read);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("storage", read);
      window.removeEventListener(SAVED_PAGE_KEYS_EVENT, read);
    };
  }, [isOwner]);

  /** Drops a key that no longer resolves to a real page - a deleted or
   * moved-out-from-under-it page otherwise sits in "Saved for later"
   * forever as a dead link, since nothing else prunes this client-only
   * list. Writes through localStorage (not just this component's state) so
   * the sidebar's own "Saved for later" page and any other open tab drop it
   * too. */
  function removeSavedPageKey(key: string) {
    try {
      const raw = JSON.parse(
        window.localStorage.getItem(SAVED_PAGE_KEYS_STORAGE) ?? "[]",
      );
      const current: string[] = Array.isArray(raw)
        ? raw.filter((item): item is string => typeof item === "string")
        : [];
      window.localStorage.setItem(
        SAVED_PAGE_KEYS_STORAGE,
        JSON.stringify(current.filter((existing) => existing !== key)),
      );
    } catch {
      // Best-effort: the in-memory list below still drops it for this session.
    }
    setSavedPageKeys((current) =>
      current.filter((existing) => existing !== key),
    );
    window.dispatchEvent(new Event(SAVED_PAGE_KEYS_EVENT));
  }

  useEffect(() => {
    if (!isOwner || savedPageKeys.length === 0) return;
    const missingPages = savedPageKeys.filter((key) => !(key in savedPages));
    const missingSpaceKeys = Array.from(
      new Set(
        savedPageKeys
          .map((key) => key.split("/")[0])
          .filter(
            (spaceKey): spaceKey is string =>
              Boolean(spaceKey) && !(spaceKey in savedSpaceNames),
          ),
      ),
    );
    if (missingPages.length === 0 && missingSpaceKeys.length === 0) return;

    let cancelled = false;
    void Promise.all([
      ...missingPages.map(async (key) => {
        const slashIndex = key.indexOf("/");
        const spaceKey = slashIndex < 0 ? key : key.slice(0, slashIndex);
        const slug = slashIndex < 0 ? "" : key.slice(slashIndex + 1);
        try {
          const page = await api.get<WikiPage>(
            `/api/v1/spaces/${encodeURIComponent(spaceKey)}/pages/${encodeURIComponent(slug)}`,
          );
          if (!cancelled)
            setSavedPages((current) => ({ ...current, [key]: page }));
        } catch (error) {
          if (!cancelled) {
            setSavedPages((current) => ({ ...current, [key]: null }));
            // Only a definitive 404 means the page itself is gone - a
            // transient network error or a permissions hiccup should not
            // silently drop it from the saved list.
            if (error instanceof ApiError && error.status === 404)
              removeSavedPageKey(key);
          }
        }
      }),
      ...missingSpaceKeys.map(async (spaceKey) => {
        try {
          const space = await api.get<Space>(
            `/api/v1/spaces/${encodeURIComponent(spaceKey)}`,
          );
          if (!cancelled)
            setSavedSpaceNames((current) => ({
              ...current,
              [spaceKey]: space.name,
            }));
        } catch {
          // Falls back to the raw space key at render time; nothing to store.
        }
      }),
    ]);
    return () => {
      cancelled = true;
    };
    // savedPages/savedSpaceNames are read only to find what's still missing,
    // not reacted to - including them would re-run this on every fetch result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, savedPageKeys]);

  useEffect(() => {
    if (!isOwner) return;
    void api
      .get<UserPageLabelItem[]>("/api/v1/users/me/page-labels")
      .then(setPageLabelItems)
      .catch(() => setPageLabelItems([]));
  }, [isOwner]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({ limit: "20", cursor: nextCursor });
      const page = await api.get<UserActivityPage>(
        `/api/v1/users/${encodeURIComponent(user.username)}/activity?${params.toString()}`,
      );
      setItems((current) => [
        ...current,
        ...page.items.filter(
          (entry) => !current.some((known) => known.id === entry.id),
        ),
      ]);
      setNextCursor(page.next_cursor);
    } catch (error) {
      setLoadError(apiErrorText(error, "userProfile.couldNotLoadMoreActivity"));
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [nextCursor, user.username]);

  // The person's own paginated feed is on screen under "My activity", and -
  // on someone else's profile - under the "all" tab, which shows only theirs
  // (see `visibleItems` below). Infinite scroll has to follow whichever tab
  // that is, re-attaching when it comes into view.
  const showsPagedFeed =
    activeTab === "mine" || (!isOwner && activeTab === "all");

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !nextCursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, nextCursor, showsPagedFeed]);

  const displayName = user.full_name || user.username;
  const activityTabs: ActivityTab[] = isOwner
    ? ["all", "mine", "knowledge", "drafts"]
    : isAdmin
      ? ["all", "drafts"]
      : ["all"];
  // On another member's profile, the only activity feed is that member's
  // public activity. The workspace-wide feed belongs to the signed-in user's
  // Home, where "My activity" is also meaningful.
  const visibleItems =
    isOwner && activeTab === "all" ? allActivityItems : items;
  const presence = presenceOf(user.last_active_at, presenceNow, t);
  const presenceIndicatorClass =
    presence.minutesAgo !== undefined
      ? "border-success/40 bg-success-bg text-success ring-surface absolute -right-1 bottom-0 flex h-5 min-w-7 items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold leading-none ring-2"
      : `ring-surface absolute right-0 bottom-0 flex size-4 items-center justify-center rounded-full text-[9px] leading-none font-semibold ring-2 ${presence.isOnline ? "bg-success" : "bg-muted-foreground"}`;
  // Filter options are scoped to whichever section is open, not a union
  // across all four - a space or label with nothing in the current section
  // is noise, not a useful filter.
  const knowledgeSectionPageKeys =
    knowledgeSection === "pinned"
      ? new Set(pinnedPages.map((page) => `${page.space_key}/${page.slug}`))
      : knowledgeSection === "liked"
        ? new Set(likedPages.map((page) => `${page.space_key}/${page.slug}`))
        : knowledgeSection === "saved"
          ? new Set(savedPageKeys)
          : null; // "favourites" lists spaces, not pages - no per-page labels apply.
  // Each dropdown's options are further narrowed by whatever is already
  // picked in the *other* dropdown - picking a space first should leave only
  // labels that appear in it, and picking a label first should leave only
  // spaces that carry it, so the two stay in sync with each other.
  const knowledgeLabels = Array.from(
    new Set(
      knowledgeSectionPageKeys
        ? pageLabelItems
            .filter(
              (item) =>
                knowledgeSectionPageKeys.has(
                  `${item.space_key}/${item.slug}`,
                ) &&
                (knowledgeSpace.length === 0 ||
                  knowledgeSpace.includes(item.space_key)),
            )
            .map((item) => item.name)
        : [],
    ),
  ).sort();
  const labeledPageKeys = new Set(
    pageLabelItems
      .filter(
        (item) =>
          knowledgeLabel.length === 0 || knowledgeLabel.includes(item.name),
      )
      .map((item) => `${item.space_key}/${item.slug}`),
  );
  const knowledgeSpaces = Array.from(
    new Map(
      knowledgeSection === "favourites"
        ? favoriteSpaces.map((space) => [space.key, space.name] as const)
        : knowledgeSection === "pinned"
          ? pinnedPages
              .filter(
                (page) =>
                  knowledgeLabel.length === 0 ||
                  labeledPageKeys.has(`${page.space_key}/${page.slug}`),
              )
              .map((page) => [page.space_key, page.space_name] as const)
          : knowledgeSection === "liked"
            ? likedPages
                .filter(
                  (page) =>
                    knowledgeLabel.length === 0 ||
                    labeledPageKeys.has(`${page.space_key}/${page.slug}`),
                )
                .map((page) => [page.space_key, page.space_name] as const)
            : savedPageKeys
                .filter(
                  (key) =>
                    knowledgeLabel.length === 0 || labeledPageKeys.has(key),
                )
                .map((key) => {
                  const spaceKey = key.split("/")[0] ?? "";
                  return [
                    spaceKey,
                    savedSpaceNames[spaceKey] ?? spaceKey,
                  ] as const;
                }),
    ),
  );
  const matchesKnowledge = (spaceKey: string, slug?: string) =>
    (knowledgeSpace.length === 0 || knowledgeSpace.includes(spaceKey)) &&
    (knowledgeLabel.length === 0 ||
      (slug ? labeledPageKeys.has(`${spaceKey}/${slug}`) : false));
  // Items already shown in the sidebar float to the top - that's the whole
  // point of picking a shortcut, so it should not then hide at the bottom of
  // a paginated list. `Array#sort` is stable, so ties (both shown, or both
  // not) keep their original order.
  const favoriteSpaceQuery = knowledgeSpaceSearch.trim().toLowerCase();
  const hasActiveKnowledgeFilter =
    knowledgeSection === "favourites"
      ? favoriteSpaceQuery !== ""
      : knowledgeSpace.length > 0 || knowledgeLabel.length > 0;
  const clearKnowledgeFilters = () => {
    setKnowledgeSpace([]);
    setKnowledgeLabel([]);
    setKnowledgeSpaceSearch("");
  };
  const filteredFavoriteSpaces = favoriteSpaces
    .filter(
      (space) =>
        !favoriteSpaceQuery ||
        space.name.toLowerCase().includes(favoriteSpaceQuery) ||
        space.key.toLowerCase().includes(favoriteSpaceQuery),
    )
    .sort(
      (a, b) =>
        Number(sidebarFavoriteIds.includes(b.id)) -
        Number(sidebarFavoriteIds.includes(a.id)),
    );
  const filteredPinnedPages = pinnedPages
    .filter((page) => matchesKnowledge(page.space_key, page.slug))
    .sort(
      (a, b) =>
        Number(sidebarPinnedIds.includes(b.id)) -
        Number(sidebarPinnedIds.includes(a.id)),
    );
  const filteredLikedPages = likedPages.filter((page) =>
    matchesKnowledge(page.space_key, page.slug),
  );
  const filteredSavedPageKeys = savedPageKeys.filter((key) => {
    const [spaceKey, ...parts] = key.split("/");
    return matchesKnowledge(spaceKey ?? "", parts.join("/"));
  });
  const knowledgeItemCount =
    knowledgeSection === "favourites"
      ? filteredFavoriteSpaces.length
      : knowledgeSection === "pinned"
        ? filteredPinnedPages.length
        : knowledgeSection === "liked"
          ? filteredLikedPages.length
          : filteredSavedPageKeys.length;
  const knowledgePageCount = Math.max(
    1,
    Math.ceil(knowledgeItemCount / knowledgePageSize),
  );
  // Switching sections/filters or shrinking the page size can leave
  // `knowledgePage` past the new last page - clamp rather than show a blank slice.
  const knowledgeSafePage = Math.min(knowledgePage, knowledgePageCount - 1);
  const knowledgeStart = knowledgeSafePage * knowledgePageSize;

  const knowledgeSectionDetails: Record<
    KnowledgeSection,
    { title: string; description: string; icon: React.ReactNode }
  > = {
    favourites: {
      title: t("userProfile.sectionFavourites"),
      description: t("userProfile.sectionFavouritesDescription"),
      icon: <Star className="size-4" aria-hidden />,
    },
    pinned: {
      title: t("userProfile.sectionPinned"),
      description: t("userProfile.sectionPinnedDescription"),
      icon: <Pin className="size-4" aria-hidden />,
    },
    liked: {
      title: t("userProfile.sectionLiked"),
      description: t("userProfile.sectionLikedDescription"),
      icon: <ThumbsUp className="size-4" aria-hidden />,
    },
    saved: {
      title: t("userProfile.sectionSaved"),
      description: t("userProfile.sectionSavedDescription"),
      icon: <Bookmark className="size-4" aria-hidden />,
    },
  };
  const activeKnowledgeSection = knowledgeSectionDetails[knowledgeSection];

  // On wide screens the page itself does not scroll: the grid takes exactly the
  // space left under the top bar (and any announcement banner), the activity
  // list scrolls inside it, and the side column scrolls on its own if it is
  // taller than the window.
  const layoutRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layoutRef.current;
    if (!el) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const root = document.documentElement;
    const fit = () => {
      if (!desktop.matches) {
        el.style.height = "";
        root.style.overflow = "";
        return;
      }
      root.style.overflow = "hidden";
      // Measure from the top of the document (not the viewport) and leave room
      // for the content column's own bottom padding, so the page is never taller
      // than the window. Otherwise it can end up scrolled a few pixels with no
      // way back (overflow is hidden), sliding the header under the banner.
      const parent = el.parentElement;
      const padBottom = parent ? parseFloat(getComputedStyle(parent).paddingBottom) || 0 : 0;
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.height = `${Math.max(320, window.innerHeight - top - padBottom)}px`;
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    fit();
    window.addEventListener("resize", fit);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(document.body);
    return () => {
      window.removeEventListener("resize", fit);
      observer?.disconnect();
      root.style.overflow = "";
      el.style.height = "";
    };
  }, []);

  return (
    <div
      ref={layoutRef}
      className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-1 lg:items-stretch"
    >
      <main className="min-w-0 lg:flex lg:h-full lg:flex-col lg:overflow-hidden">
        <div className="shrink-0 px-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">
              {t("userProfile.activity")}
            </h2>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex gap-5"
              role="tablist"
              aria-label={t("userProfile.activityAria")}
            >
              {activityTabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`focus-visible:ring-ring cursor-pointer border-b-2 px-0.5 pb-2.5 text-xs font-medium capitalize transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none ${activeTab === tab ? "border-primary text-primary" : "text-muted-foreground hover:text-foreground border-transparent"}`}
                >
                  {tab === "all"
                    ? isOwner
                      ? t("userProfile.tabAllActivity")
                      : t("userProfile.tabUserActivity", {
                          username: user.username,
                        })
                    : tab === "mine"
                      ? t("userProfile.tabMyActivity")
                      : tab === "knowledge"
                        ? t("userProfile.tabMyKnowledge")
                        : isOwner
                          ? t("userProfile.tabDrafts")
                          : t("userProfile.tabUserDraft", {
                              username: user.username,
                            })}
                </button>
              ))}
            </div>
            {isOwner && activeTab === "all" ? (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-xs">
                  {t("userProfile.showRecentCount")}
                </span>
                <Select
                  value={String(allActivityLimit)}
                  disabled={allActivityLoading}
                  onValueChange={(value) =>
                    void changeAllActivityLimit(
                      Number(value) as (typeof ALL_ACTIVITY_LIMITS)[number],
                    )
                  }
                >
                  <SelectTrigger
                    aria-label={t("userProfile.showRecentCount")}
                    className="h-7 w-18 px-2 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_ACTIVITY_LIMITS.map((limit) => (
                      <SelectItem key={limit} value={String(limit)}>
                        {limit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>
        </div>

        <div
          ref={activityScrollRef}
          className="lg:wh-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        >
          {activeTab === "knowledge" ? (
            <div className="p-4 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
              <div className="grid gap-5 lg:flex lg:min-h-0 lg:flex-1 lg:flex-row lg:items-start lg:gap-7">
                <nav
                  aria-label={t("userProfile.knowledgeNavAria")}
                  className="border-border lg:w-48 lg:shrink-0 lg:border-r lg:pr-5"
                >
                  <p className="text-muted-foreground px-2 text-[10px] font-semibold tracking-[0.08em] uppercase">
                    {t("userProfile.knowledgeSections")}
                  </p>
                  <div className="mt-3 space-y-1">
                    {(
                      [
                        [
                          "favourites",
                          t("userProfile.sectionFavourites"),
                          <Star
                            key="favourites"
                            className="size-4 shrink-0"
                            aria-hidden
                          />,
                        ],
                        [
                          "pinned",
                          t("userProfile.sectionPinned"),
                          <Pin
                            key="pinned"
                            className="size-4 shrink-0"
                            aria-hidden
                          />,
                        ],
                        [
                          "liked",
                          t("userProfile.sectionLiked"),
                          <ThumbsUp
                            key="liked"
                            className="size-4 shrink-0"
                            aria-hidden
                          />,
                        ],
                        [
                          "saved",
                          t("userProfile.sectionSaved"),
                          <Bookmark
                            key="saved"
                            className="size-4 shrink-0"
                            aria-hidden
                          />,
                        ],
                      ] as const
                    ).map(([section, label, icon]) => (
                      <button
                        key={section}
                        type="button"
                        aria-current={
                          knowledgeSection === section ? "page" : undefined
                        }
                        onClick={() => {
                          setKnowledgeSection(section);
                          setKnowledgePage(0);
                          // The filters are scoped to the section being left;
                          // carrying one over could leave it pointing at an
                          // option (or search match) that no longer applies.
                          clearKnowledgeFilters();
                        }}
                        className={`focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none ${knowledgeSection === section ? "bg-primary-subtle text-primary font-semibold" : "text-muted-foreground hover:bg-surface-sunken hover:text-foreground active:bg-surface-selected font-normal"}`}
                      >
                        {icon}
                        <span className="truncate">{label}</span>
                      </button>
                    ))}
                  </div>
                </nav>
                <section className="border-border bg-surface overflow-hidden rounded-lg border lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col lg:self-stretch">
                  <header className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="bg-primary-subtle text-primary flex size-7 shrink-0 items-center justify-center rounded-md">
                        {activeKnowledgeSection.icon}
                      </span>
                      <h3
                        className="truncate text-sm font-semibold tracking-tight"
                        title={activeKnowledgeSection.description}
                      >
                        {activeKnowledgeSection.title}
                      </h3>
                      {knowledgeSection === "favourites" ||
                      knowledgeSection === "pinned" ? (
                        <span
                          className="bg-primary-subtle text-primary inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                          title={t("userProfile.sidebarShortcutsTitle", {
                            limit: SIDEBAR_SHORTCUT_LIMIT,
                          })}
                        >
                          <PanelLeft className="size-3.5" aria-hidden />
                          {knowledgeSection === "favourites"
                            ? sidebarFavoriteIds.length
                            : sidebarPinnedIds.length}
                          /{SIDEBAR_SHORTCUT_LIMIT}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {knowledgeSection === "favourites" ? (
                        <div className="relative w-36 sm:w-44">
                          <Search
                            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                            aria-hidden
                          />
                          <input
                            type="search"
                            value={knowledgeSpaceSearch}
                            onChange={(event) =>
                              setKnowledgeSpaceSearch(event.target.value)
                            }
                            placeholder={t("userProfile.searchSpaces")}
                            aria-label={t(
                              "userProfile.searchFavouriteSpacesAria",
                            )}
                            className="border-border bg-surface placeholder:text-muted-foreground hover:border-border-strong focus-visible:ring-ring h-8 w-full rounded-md border py-1.5 pr-7 pl-8 text-xs transition-colors duration-150 outline-none focus-visible:ring-2"
                          />
                          {knowledgeSpaceSearch ? (
                            <button
                              type="button"
                              onClick={() => setKnowledgeSpaceSearch("")}
                              aria-label={t("userProfile.clearSpaceSearch")}
                              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                            >
                              <X className="size-3" aria-hidden />
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <>
                          <SearchableFilterSelect
                            ariaLabel={t("userProfile.filterBySpace")}
                            value={knowledgeSpace}
                            allLabel={t("userProfile.allSpaces")}
                            pluralNoun={t("userProfile.spacesNoun")}
                            options={knowledgeSpaces.map(([key, name]) => ({
                              value: key,
                              label: name,
                            }))}
                            onChange={setKnowledgeSpace}
                            searchPlaceholder={t("userProfile.searchSpaces")}
                            className="w-32"
                          />
                          <SearchableFilterSelect
                            ariaLabel={t("userProfile.filterByLabel")}
                            value={knowledgeLabel}
                            allLabel={t("userProfile.allLabels")}
                            pluralNoun={t("userProfile.labelsNoun")}
                            options={knowledgeLabels.map((label) => ({
                              value: label,
                              label,
                            }))}
                            onChange={setKnowledgeLabel}
                            searchPlaceholder={t("userProfile.searchLabels")}
                            className="w-28"
                            align="end"
                          />
                        </>
                      )}
                      {hasActiveKnowledgeFilter ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("userProfile.clearFilters")}
                          title={t("userProfile.clearFilters")}
                          className="size-8"
                          onClick={clearKnowledgeFilters}
                        >
                          <RotateCcw className="size-3.5" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  </header>
                  <div className="space-y-3 p-5 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                    <div className="lg:wh-scroll space-y-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                      {knowledgeSection === "favourites" ? (
                        <KnowledgeCard
                          icon={<Star className="size-4" aria-hidden />}
                          title={t("userProfile.sectionFavourites")}
                          count={filteredFavoriteSpaces.length}
                        >
                          {filteredFavoriteSpaces.length ? (
                            <ul className="space-y-0.5">
                              {filteredFavoriteSpaces
                                .slice(
                                  knowledgeStart,
                                  knowledgeStart + knowledgePageSize,
                                )
                                .map((space) => {
                                  const shownInSidebar =
                                    sidebarFavoriteIds.includes(space.id);
                                  return (
                                    <li
                                      key={space.id}
                                      className="flex items-center gap-1"
                                    >
                                      <Link
                                        href={`/spaces/${encodeURIComponent(space.key)}`}
                                        className="hover:bg-surface-hover focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-3 rounded-md px-2.5 py-2 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                                      >
                                        <span className="text-primary flex size-4 shrink-0 items-center justify-center">
                                          <FolderOpen
                                            className="size-3.5"
                                            aria-hidden
                                          />
                                        </span>
                                        <span className="text-foreground min-w-0 flex-1 truncate text-sm">
                                          {space.name}
                                        </span>
                                      </Link>
                                      <Button
                                        type="button"
                                        variant={
                                          shownInSidebar ? "subtle" : "ghost"
                                        }
                                        size="icon"
                                        aria-label={
                                          shownInSidebar
                                            ? t("nav.removeFromSidebar", {
                                                name: space.name,
                                              })
                                            : t("nav.showInSidebar", {
                                                name: space.name,
                                              })
                                        }
                                        title={
                                          shownInSidebar
                                            ? t("nav.shownInSidebar")
                                            : t("nav.showInSidebarShort")
                                        }
                                        disabled={
                                          !shownInSidebar &&
                                          sidebarFavoriteIds.length >=
                                            SIDEBAR_SHORTCUT_LIMIT
                                        }
                                        onClick={() =>
                                          toggleSidebarShortcut(
                                            "favorites",
                                            space.id,
                                          )
                                        }
                                      >
                                        {shownInSidebar ? (
                                          <Check aria-hidden />
                                        ) : (
                                          <PanelLeft aria-hidden />
                                        )}
                                      </Button>
                                    </li>
                                  );
                                })}
                            </ul>
                          ) : (
                            <KnowledgeEmpty>
                              {t("userProfile.noFavouriteSpacesFiltered")}
                            </KnowledgeEmpty>
                          )}
                        </KnowledgeCard>
                      ) : null}
                      {knowledgeSection === "pinned" ? (
                        <KnowledgeCard
                          icon={<Pin className="size-4" aria-hidden />}
                          title={t("userProfile.sectionPinned")}
                          count={filteredPinnedPages.length}
                        >
                          {filteredPinnedPages.length ? (
                            <ul className="space-y-0.5">
                              {filteredPinnedPages
                                .slice(
                                  knowledgeStart,
                                  knowledgeStart + knowledgePageSize,
                                )
                                .map((page) => {
                                  const shownInSidebar =
                                    sidebarPinnedIds.includes(page.id);
                                  return (
                                    <li
                                      key={page.id}
                                      className="flex items-center gap-1"
                                    >
                                      <Link
                                        href={`/spaces/${encodeURIComponent(page.space_key)}/pages/${encodeURIComponent(page.slug)}`}
                                        className="hover:bg-surface-hover focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-3 rounded-md px-2.5 py-2 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                                      >
                                        <span className="text-primary flex size-4 shrink-0 items-center justify-center">
                                          <FileText
                                            className="size-3.5"
                                            aria-hidden
                                          />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                          <span className="text-foreground block truncate text-sm">
                                            {page.title}
                                          </span>
                                          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
                                            {page.space_name}
                                          </span>
                                        </span>
                                      </Link>
                                      <Button
                                        type="button"
                                        variant={
                                          shownInSidebar ? "subtle" : "ghost"
                                        }
                                        size="icon"
                                        aria-label={
                                          shownInSidebar
                                            ? t("nav.removeFromSidebar", {
                                                name: page.title,
                                              })
                                            : t("nav.showInSidebar", {
                                                name: page.title,
                                              })
                                        }
                                        title={
                                          shownInSidebar
                                            ? t("nav.shownInSidebar")
                                            : t("nav.showInSidebarShort")
                                        }
                                        disabled={
                                          !shownInSidebar &&
                                          sidebarPinnedIds.length >=
                                            SIDEBAR_SHORTCUT_LIMIT
                                        }
                                        onClick={() =>
                                          toggleSidebarShortcut(
                                            "pinned",
                                            page.id,
                                          )
                                        }
                                      >
                                        {shownInSidebar ? (
                                          <Check aria-hidden />
                                        ) : (
                                          <PanelLeft aria-hidden />
                                        )}
                                      </Button>
                                    </li>
                                  );
                                })}
                            </ul>
                          ) : (
                            <KnowledgeEmpty>
                              {t("userProfile.noPinnedPagesFiltered")}
                            </KnowledgeEmpty>
                          )}
                        </KnowledgeCard>
                      ) : null}
                      {knowledgeSection === "liked" ? (
                        <KnowledgeCard
                          icon={<ThumbsUp className="size-4" aria-hidden />}
                          title={t("userProfile.sectionLiked")}
                          count={
                            likedPages.filter((page) =>
                              matchesKnowledge(page.space_key, page.slug),
                            ).length
                          }
                        >
                          {likedPages.filter((page) =>
                            matchesKnowledge(page.space_key, page.slug),
                          ).length ? (
                            <ul className="space-y-0.5">
                              {likedPages
                                .filter((page) =>
                                  matchesKnowledge(page.space_key, page.slug),
                                )
                                .slice(
                                  knowledgeStart,
                                  knowledgeStart + knowledgePageSize,
                                )
                                .map((page) => (
                                  <li key={page.id}>
                                    <Link
                                      href={`/spaces/${encodeURIComponent(page.space_key)}/pages/${encodeURIComponent(page.slug)}`}
                                      className="hover:bg-surface-hover focus-visible:ring-ring flex items-center gap-3 rounded-md px-2.5 py-2 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                                    >
                                      <span className="text-primary flex size-4 shrink-0 items-center justify-center">
                                        <ThumbsUp
                                          className="size-3.5"
                                          aria-hidden
                                        />
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="text-foreground block truncate text-sm">
                                          {page.title}
                                        </span>
                                        <span className="text-muted-foreground mt-0.5 block truncate text-xs">
                                          {page.space_name}
                                        </span>
                                      </span>
                                    </Link>
                                  </li>
                                ))}
                            </ul>
                          ) : (
                            <KnowledgeEmpty>
                              {t("userProfile.noLikedPagesFiltered")}
                            </KnowledgeEmpty>
                          )}
                        </KnowledgeCard>
                      ) : null}
                      {knowledgeSection === "saved" ? (
                        <KnowledgeCard
                          icon={<Bookmark className="size-4" aria-hidden />}
                          title={t("userProfile.sectionSaved")}
                          count={filteredSavedPageKeys.length}
                        >
                          {filteredSavedPageKeys.length ? (
                            <ul className="space-y-0.5">
                              {filteredSavedPageKeys
                                .slice(
                                  knowledgeStart,
                                  knowledgeStart + knowledgePageSize,
                                )
                                .map((key) => {
                                  const [spaceKey, ...slugParts] =
                                    key.split("/");
                                  const slug = slugParts.join("/");
                                  const page = savedPages[key];
                                  return (
                                    <li key={key}>
                                      <Link
                                        href={`/spaces/${encodeURIComponent(spaceKey ?? "")}/pages/${encodeURIComponent(slug)}`}
                                        className="hover:bg-surface-hover focus-visible:ring-ring flex items-center gap-3 rounded-md px-2.5 py-2 transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                                      >
                                        <span className="text-primary flex size-4 shrink-0 items-center justify-center">
                                          <Bookmark
                                            className="size-3.5"
                                            aria-hidden
                                          />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                          <span className="text-foreground block truncate text-sm">
                                            {page?.title ?? slug}
                                          </span>
                                          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
                                            {page === null
                                              ? t(
                                                  "userProfile.noLongerAvailable",
                                                )
                                              : (savedSpaceNames[
                                                  spaceKey ?? ""
                                                ] ?? spaceKey)}
                                          </span>
                                        </span>
                                      </Link>
                                    </li>
                                  );
                                })}
                            </ul>
                          ) : (
                            <KnowledgeEmpty>
                              <span>
                                {t("userProfile.noSavedPagesFiltered")}
                              </span>
                              <Link
                                href="/saved"
                                className="text-primary hover:text-primary-hover focus-visible:ring-ring mt-1 rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                              >
                                {t("userProfile.openSavedForLater")}
                              </Link>
                            </KnowledgeEmpty>
                          )}
                        </KnowledgeCard>
                      ) : null}
                    </div>
                    {knowledgeItemCount > 0 ? (
                      <div className="border-border flex items-center justify-between border-t pt-3">
                        <p className="text-muted-foreground text-xs">
                          {t("common.showingRange", {
                            from: knowledgeStart + 1,
                            to: Math.min(
                              knowledgeStart + knowledgePageSize,
                              knowledgeItemCount,
                            ),
                            total: knowledgeItemCount,
                          })}
                        </p>
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="knowledge-page-size"
                            className="text-muted-foreground text-xs"
                          >
                            {t("common.rows")}
                          </label>
                          <select
                            id="knowledge-page-size"
                            value={knowledgePageSize}
                            onChange={(event) => {
                              setKnowledgePageSize(
                                Number(
                                  event.target.value,
                                ) as (typeof KNOWLEDGE_PAGE_SIZES)[number],
                              );
                              setKnowledgePage(0);
                            }}
                            className="border-border bg-surface text-foreground hover:border-border-strong focus-visible:ring-ring h-8 rounded-md border px-1.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            {KNOWLEDGE_PAGE_SIZES.map((size) => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                          <span className="text-muted-foreground hidden text-xs sm:inline">
                            {t("common.pageIndicator", {
                              current: knowledgeSafePage + 1,
                              total: knowledgePageCount,
                            })}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon"
                              aria-label={t("common.previousPage")}
                              title={t("common.previousPage")}
                              disabled={knowledgeSafePage === 0}
                              onClick={() =>
                                setKnowledgePage(knowledgeSafePage - 1)
                              }
                            >
                              <ChevronLeft aria-hidden />
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="icon"
                              aria-label={t("common.nextPage")}
                              title={t("common.nextPage")}
                              disabled={
                                knowledgeSafePage >= knowledgePageCount - 1
                              }
                              onClick={() =>
                                setKnowledgePage(knowledgeSafePage + 1)
                              }
                            >
                              <ChevronRight aria-hidden />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </section>
              </div>
            </div>
          ) : activeTab === "drafts" ? (
            <div className="p-5">
              {drafts.length ? (
                <ul className="space-y-0.5">
                  {drafts.map((draft) => (
                    <DraftRow key={draft.id} draft={draft} />
                  ))}
                </ul>
              ) : (
                <EmptyCard>{t("userProfile.noDraftsAvailable")}</EmptyCard>
              )}
            </div>
          ) : (
            <CompactActivityFeed
              items={visibleItems}
              onViewChange={setHistoryItem}
              showActors={isOwner && activeTab === "all"}
            />
          )}
          {nextCursor && showsPagedFeed ? (
            <div ref={sentinelRef} className="h-px" aria-hidden />
          ) : null}
          {loading || (allActivityLoading && activeTab === "all") ? (
            <p className="text-muted-foreground p-4 text-center text-sm">
              {t("userProfile.loadingMoreActivity")}
            </p>
          ) : null}
          {loadError ? (
            <div className="border-danger/30 bg-danger-bg m-4 flex items-center justify-between gap-3 rounded-lg border p-3">
              <p className="text-danger text-sm">{loadError}</p>
              <Button size="sm" onClick={() => void loadMore()}>
                {t("userProfile.tryAgain")}
              </Button>
            </div>
          ) : null}
          {allActivityError && activeTab === "all" ? (
            <div className="border-danger/30 bg-danger-bg m-4 flex items-center justify-between gap-3 rounded-lg border p-3">
              <p className="text-danger text-sm">{allActivityError}</p>
              <Button
                size="sm"
                onClick={() => void changeAllActivityLimit(allActivityLimit)}
              >
                {t("userProfile.tryAgain")}
              </Button>
            </div>
          ) : null}
        </div>
      </main>

      <aside className="space-y-5 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:space-y-0 lg:gap-5">
        <section className="border-border bg-surface relative shrink-0 rounded-lg border">
          <div className="bg-primary-subtle aspect-[15/4] overflow-hidden rounded-t-lg">
            {user.cover_url ? (
              <ProfileImageViewer src={versionedAvatarUrl(user.cover_url, user.cover_updated_at) ?? user.cover_url} kind="cover" ownerName={user.full_name} ownerUsername={user.username} updatedAt={user.cover_updated_at} crop={user.cover_crop} contentType={user.cover_content_type} className="relative size-full overflow-hidden">
                <CroppedAvatarImage
                  src={versionedAvatarUrl(user.cover_url, user.cover_updated_at) ?? user.cover_url}
                  crop={user.cover_crop}
                  contentType={user.cover_content_type}
                  viewportRatio={15 / 4}
                  syncKey={gifSync.syncKey}
                  onImageLoad={gifSync.onCoverLoad}
                />
              </ProfileImageViewer>
            ) : null}
          </div>
          <div className="absolute top-2 right-2 z-30 flex items-center gap-1.5">
            {hasBothWelcomeEffects ? (
              (() => {
                const seasonalBadge = EFFECT_BADGE[seasonalEffect];
                const SeasonalIcon = seasonalBadge?.Icon ?? Play;
                const personalBadge = EFFECT_BADGE[effectiveWelcomeEffect];
                const PersonalIcon = personalBadge?.Icon ?? Play;
                return (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("welcomeEffect.replay")}
                        title={t("welcomeEffect.replay")}
                        className={COVER_ACTION_CLASS}
                      >
                        <Play className="size-3.5" aria-hidden />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-52">
                      <DropdownMenuLabel className="text-muted-foreground py-1.5 text-xs font-medium">
                        {t("welcomeEffect.replayChoose")}
                      </DropdownMenuLabel>
                      <DropdownMenuItem
                        onSelect={() =>
                          playWelcomeEffect(seasonalEffect, seasonalMessage, true)
                        }
                        className="items-start py-2"
                      >
                        <SeasonalIcon
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            seasonalBadge?.badgeIconClass,
                          )}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="text-foreground block text-xs font-medium">
                            {t("welcomeEffect.replayFestival")}
                          </span>
                          <span className="text-muted-foreground block truncate text-[11px]">
                            {seasonalLabel}
                          </span>
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          playWelcomeEffect(
                            effectiveWelcomeEffect,
                            effectiveWelcomeMessage,
                            false,
                          )
                        }
                        className="items-start py-2"
                      >
                        <PersonalIcon
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            personalBadge?.badgeIconClass,
                          )}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="text-foreground block text-xs font-medium">
                            {t("welcomeEffect.replayPersonal")}
                          </span>
                          <span className="text-muted-foreground block truncate text-[11px]">
                            {t(`welcomeEffect.presets.${effectiveWelcomeEffect}.label`)}
                          </span>
                        </span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              })()
            ) : homeWelcomeEffect ? (
              <button
                type="button"
                onClick={() =>
                  playWelcomeEffect(
                    homeWelcomeEffect,
                    homeWelcomeMessage,
                    Boolean(seasonalEffect),
                  )
                }
                aria-label={t("welcomeEffect.replay")}
                title={t("welcomeEffect.replay")}
                className={COVER_ACTION_CLASS}
              >
                <Play className="size-3.5" aria-hidden />
              </button>
            ) : null}
            {canEditWelcome ? (
              <button
                type="button"
                onClick={() => setWelcomeDialogOpen(true)}
                aria-label={t("welcomeEffect.configure")}
                title={t("welcomeEffect.configure")}
                className={COVER_ACTION_CLASS}
              >
                <Palette className="size-4" aria-hidden />
              </button>
            ) : null}
            {isOwner ? (
              <Link
                href="/account"
                aria-label={t("profile.editProfile")}
                title={t("profile.editProfile")}
                className={COVER_ACTION_CLASS}
              >
                <Pencil className="size-4" aria-hidden />
              </Link>
            ) : null}
          </div>
          <div className="px-4 pb-4">
            {/* Avatar overlaps the cover, name beside it, actions on the right. */}
            <div className="flex items-end gap-3">
              <div ref={welcomeAvatarRef} className="relative -mt-10 size-20 shrink-0">
                {/* WhatsApp-style Thought Bubble above Avatar */}
                <div className="absolute bottom-[calc(100%+16px)] left-0 z-20 pointer-events-auto">
                  <UserStatusBubble
                    user={effectiveStatusUser}
                    isOwner={isOwner}
                    onClick={isOwner ? () => setStatusOpen(true) : undefined}
                  />
                </div>
                <ProfileImageViewer src={versionedAvatarUrl(user.avatar_url, user.avatar_updated_at)} kind="avatar" ownerName={user.full_name} ownerUsername={user.username} updatedAt={user.avatar_updated_at} crop={user.avatar_crop} contentType={user.avatar_content_type} className="size-full rounded-full focus-visible:rounded-full">
                  <span
                    className={cn(
                      "ring-surface relative flex size-20 items-center justify-center overflow-hidden rounded-full text-2xl font-semibold ring-4 select-none",
                      user.avatar_url
                        ? ""
                        : getUserAvatarColor(user.username || user.full_name || ""),
                    )}
                  >
                    {user.avatar_url ? (
                      <CroppedAvatarImage
                        src={versionedAvatarUrl(user.avatar_url, user.avatar_updated_at) ?? user.avatar_url}
                        crop={user.avatar_crop}
                        contentType={user.avatar_content_type}
                        syncKey={gifSync.syncKey}
                        onImageLoad={gifSync.onAvatarLoad}
                      />
                    ) : (
                      initials(user) || (
                        <UserRound className="size-10" aria-hidden />
                      )
                    )}
                  </span>
                </ProfileImageViewer>
                <span
                  className={presenceIndicatorClass}
                  role="img"
                  aria-label={presence.label}
                  title={presence.label}
                >
                  {presence.minutesAgo !== undefined
                    ? `${presence.minutesAgo}m`
                    : null}
                </span>
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <h1 className="line-clamp-2 text-xl leading-tight font-semibold tracking-tight">
                  {displayName}
                </h1>
                <p className="text-muted-foreground truncate text-sm">
                  @{user.username}
                </p>
              </div>
            </div>
            {user.bio ? (
              <p className="text-muted-foreground mt-2 text-xs leading-5">
                {user.bio}
              </p>
            ) : null}
            {!isOwner &&
            chatEnabled &&
            user.id &&
            (!currentUser || currentUser.id !== user.id) ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                className="mt-3 w-full gap-1.5"
                onClick={() => {
                  void openDirectChat(user.id!);
                }}
              >
                <MessageCircle className="size-3.5" aria-hidden />
                {t("messages.messageAction")}
              </Button>
            ) : null}
          </div>
          <dl className="border-border space-y-2.5 border-t px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <UsersRound className="text-muted-foreground size-4 shrink-0" />
              <dt className="text-muted-foreground">
                {t("profile.workspaceRole")}
              </dt>
              <dd className="ml-auto">
                {user.is_workspace_admin
                  ? t("profile.administrator")
                  : t("profile.member")}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="text-muted-foreground size-4 shrink-0" />
              <dt className="text-muted-foreground">
                {t("userProfile.joined")}
              </dt>
              <dd className="ml-auto">
                {user.created_at
                  ? formatDate(user.created_at, locale)
                  : t("userProfile.noRecentActivity")}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="text-muted-foreground size-4 shrink-0" />
              <dt className="text-muted-foreground">{t("profile.email")}</dt>
              <dd className="ml-auto max-w-36 truncate" title={user.email}>
                {user.email}
              </dd>
            </div>
            {user.company ? (
              <div className="flex items-center gap-2">
                <Building2 className="text-muted-foreground size-4 shrink-0" />
                <dt className="text-muted-foreground shrink-0">
                  {t("profile.company")}
                </dt>
                <dd
                  className="ml-auto max-w-44 truncate text-right"
                  title={user.company}
                >
                  {user.company}
                </dd>
              </div>
            ) : null}
            {user.pronouns ? (
              <div className="flex items-center gap-2">
                <UserRound className="text-muted-foreground size-4 shrink-0" />
                <dt className="text-muted-foreground shrink-0">
                  {t("profile.pronouns")}
                </dt>
                <dd
                  className="ml-auto max-w-44 truncate text-right"
                  title={user.pronouns}
                >
                  {user.pronouns}
                </dd>
              </div>
            ) : null}
            {user.profile_url ? (
              <div className="flex items-center gap-2">
                <Globe className="text-muted-foreground size-4 shrink-0" />
                <dt className="text-muted-foreground shrink-0">
                  {t("profile.website")}
                </dt>
                <dd className="ml-auto max-w-44 min-w-0">
                  <a
                    href={toExternalUrl(user.profile_url)}
                    target="_blank"
                    rel="noreferrer"
                    title={user.profile_url}
                    className="text-primary hover:text-primary-hover focus-visible:ring-ring inline-flex max-w-full items-center gap-1 truncate font-medium transition-colors duration-150 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className="truncate">{user.profile_url}</span>
                    <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden />
                  </a>
                </dd>
              </div>
            ) : null}
            {user.social_links?.length ? (
              <div className="flex items-start gap-2">
                <Link2 className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <dt className="text-muted-foreground shrink-0 pt-0.5">
                  {t("profile.socialLinks")}
                </dt>
                <dd className="ml-auto flex max-w-44 min-w-0 flex-col items-end gap-1">
                  {user.social_links.map((link) => (
                    <a
                      key={link}
                      href={toExternalUrl(link)}
                      target="_blank"
                      rel="noreferrer"
                      title={link}
                      className="text-primary hover:text-primary-hover focus-visible:ring-ring inline-flex max-w-full items-center gap-1 truncate font-medium transition-colors duration-150 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <span className="truncate">{link}</span>
                      <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden />
                    </a>
                  ))}
                </dd>
              </div>
            ) : null}
            {/* You are online by definition on your own profile. */}
            {isOwner ? null : (
              <div className="flex items-center gap-2">
                <Clock3 className="text-muted-foreground size-4 shrink-0" />
                <dt className="text-muted-foreground">
                  {t("userProfile.lastActive")}
                </dt>
                <dd className="ml-auto">
                  {user.last_active_at
                    ? relativeDate(user.last_active_at, t)
                    : "—"}
                </dd>
              </div>
            )}
          </dl>
          <dl
            aria-label={t("userProfile.statsTitle")}
            className="border-border grid grid-cols-3 divide-x border-t text-center"
          >
            {[
              [t("userProfile.statsPagesUpdated"), stats.pages_updated],
              [t("userProfile.statsPagesCreated"), stats.pages_created],
              [t("userProfile.statsSpacesContributed"), stats.spaces_contributed],
            ].map(([label, value]) => (
              <div key={label} className="divide-border px-1 py-1.5">
                <dd className="text-sm leading-tight font-semibold tabular-nums">{value}</dd>
                <dt className="text-muted-foreground text-[10px] leading-tight whitespace-nowrap">
                  {label}
                </dt>
              </div>
            ))}
          </dl>
        </section>
        {/* Only what sits under the profile card scrolls when it does not fit. */}
        <div className="wh-scroll space-y-5 lg:-mr-2.5 lg:pr-2.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {isOwner && seasonalCalendar.length > 0 ? (
            <UpcomingHolidaysCard entries={seasonalCalendar} isAdmin={isAdmin} />
          ) : null}
          {isOwner && <FeatureDiscovery />}
          {!isOwner && isAdmin ? (
            <SideCard title={t("userProfile.draftAccess")}>
              <EmptyCard>{t("userProfile.draftAccessHint")}</EmptyCard>
            </SideCard>
          ) : null}
        </div>
      </aside>

      {historyItem ? (
        <PageChangeDialog
          open
          onOpenChange={(open) => {
            if (!open) setHistoryItem(null);
          }}
          spaceKey={historyItem.space_key}
          slug={historyItem.slug}
          pageTitle={historyItem.title}
          at={historyItem.updated_at}
          onOpenHistory={() => {
            setFullHistoryItem(historyItem);
            setHistoryItem(null);
          }}
        />
      ) : null}
      {fullHistoryItem ? (
        <PageHistoryModal
          open
          onOpenChange={(open) => {
            if (!open) setFullHistoryItem(null);
          }}
          spaceKey={fullHistoryItem.space_key}
          slug={fullHistoryItem.slug}
          pageTitle={fullHistoryItem.title}
        />
      ) : null}
      {isOwner && statusOpen ? (
        <UserStatusDialog
          open={statusOpen}
          onOpenChange={setStatusOpen}
          user={effectiveStatusUser}
          onUpdated={(updated) =>
            setStatusOverride({
              source: user,
              emoji: updated.status_emoji ?? "",
              text: updated.status_text ?? "",
              expiresAt: updated.status_expires_at ?? null,
            })
          }
        />
      ) : null}
      {canEditWelcome && welcomeDialogOpen ? (
        <WelcomeEffectDialog
          open={welcomeDialogOpen}
          onOpenChange={setWelcomeDialogOpen}
          targetUserId={user.id}
          targetName={displayName}
          targetUsername={user.username}
          targetAvatarUrl={versionedAvatarUrl(user.avatar_url, user.avatar_updated_at)}
          targetCoverUrl={versionedAvatarUrl(user.cover_url, user.cover_updated_at)}
          isOwner={isOwner}
          initialEffect={effectiveWelcomeEffect}
          initialMessage={effectiveWelcomeMessage}
          onSaved={(effect, message) => {
            clearWelcomeSkip(effect ? personalSkipKey(user.username, effect) : "");
            setWelcomeOverride({
              source: user,
              effect,
              message,
            });
          }}
        />
      ) : null}
      {activeWelcome && activeWelcome.effect ? (
        <WelcomeEffectOverlay
          key={activeWelcome.run}
          focusRef={welcomeAvatarRef}
          effect={activeWelcome.effect}
          ownerName={displayName}
          message={activeWelcome.message}
          onComplete={() =>
            setActiveWelcome((current) =>
              current?.run === activeWelcome.run ? null : current,
            )
          }
          onSkip={() => {
            const skipKey = activeWelcome.isSeasonal
              ? seasonalSkipKey(user.username, activeWelcome.effect)
              : personalSkipKey(user.username, activeWelcome.effect);
            markWelcomeSkipped(skipKey);
          }}
        />
      ) : null}
    </div>
  );
}
