"use client";

import enCompact from "emojibase-data/en/compact.json";
import {
  Cat,
  Clock,
  Coffee,
  Flag,
  Hand,
  Heart,
  Lightbulb,
  Plane,
  Search,
  Smile,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

const RECENT_EMOJIS_KEY = "wikihub:chat-recent-emojis";
const MAX_RECENT_EMOJIS = 24;

const DEFAULT_POPULAR_EMOJIS: readonly string[] = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "😡",
  "🙏",
  "🎉",
  "🔥",
  "👏",
  "✨",
  "💯",
];

interface RawCompactEmoji {
  unicode?: string;
  hexcode?: string;
  label?: string;
  tags?: string[];
  group?: number;
}

export interface EmojiCatalogEntry {
  unicode: string;
  hexcode: string;
  group: number;
  label: string;
  searchTextEn: string;
}

type ViLocaleEntry = {
  label: string;
  searchTextVi: string;
};

type CategoryId = "frequent" | 0 | 1 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

interface CategoryDef {
  id: CategoryId;
  labelKey: string;
  Icon: LucideIcon;
}

const CATEGORIES: readonly CategoryDef[] = [
  { id: "frequent", labelKey: "messages.emojiCategoryRecent", Icon: Clock },
  { id: 0, labelKey: "messages.emojiCategorySmileys", Icon: Smile },
  { id: 1, labelKey: "messages.emojiCategoryPeople", Icon: Hand },
  { id: 3, labelKey: "messages.emojiCategoryAnimals", Icon: Cat },
  { id: 4, labelKey: "messages.emojiCategoryFood", Icon: Coffee },
  { id: 5, labelKey: "messages.emojiCategoryTravel", Icon: Plane },
  { id: 6, labelKey: "messages.emojiCategoryActivities", Icon: Trophy },
  { id: 7, labelKey: "messages.emojiCategoryObjects", Icon: Lightbulb },
  { id: 8, labelKey: "messages.emojiCategorySymbols", Icon: Heart },
  { id: 9, labelKey: "messages.emojiCategoryFlags", Icon: Flag },
];

export const CHAT_EMOJI_CATALOG: readonly EmojiCatalogEntry[] = (
  enCompact as RawCompactEmoji[]
)
  .filter(
    (item): item is Required<Pick<RawCompactEmoji, "unicode" | "label" | "group">> & RawCompactEmoji =>
      Boolean(item.unicode) &&
      Boolean(item.label) &&
      item.group !== undefined &&
      item.group !== 2 &&
      item.unicode!.length <= 16,
  )
  .map((item) => ({
    unicode: item.unicode,
    hexcode: item.hexcode ?? item.unicode,
    group: item.group,
    label: item.label,
    searchTextEn: `${item.label.toLowerCase()} ${(item.tags ?? []).join(" ").toLowerCase()}`,
  }));

const CATALOG_BY_UNICODE = new Map<string, EmojiCatalogEntry>(
  CHAT_EMOJI_CATALOG.map((entry) => [entry.unicode, entry]),
);

let cachedViMap: Map<string, ViLocaleEntry> | null = null;
let viLoadPromise: Promise<Map<string, ViLocaleEntry>> | null = null;

async function loadViEmojiMap(): Promise<Map<string, ViLocaleEntry>> {
  if (cachedViMap) return cachedViMap;
  if (!viLoadPromise) {
    viLoadPromise = import("emojibase-data/vi/compact.json")
      .then((mod) => {
        const rows = (mod.default ?? mod) as RawCompactEmoji[];
        const map = new Map<string, ViLocaleEntry>();
        for (const row of rows) {
          if (!row.unicode || !row.label) continue;
          map.set(row.unicode, {
            label: row.label,
            searchTextVi: `${row.label.toLowerCase()} ${(row.tags ?? []).join(" ").toLowerCase()}`,
          });
        }
        cachedViMap = map;
        return map;
      })
      .catch(() => new Map<string, ViLocaleEntry>());
  }
  return viLoadPromise;
}

export function getRecentEmojis(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 16)
      .slice(0, MAX_RECENT_EMOJIS);
  } catch {
    return [];
  }
}

export function recordRecentEmoji(emoji: string): string[] {
  if (!emoji || typeof window === "undefined") return [];
  const next = [emoji, ...getRecentEmojis().filter((item) => item !== emoji)].slice(
    0,
    MAX_RECENT_EMOJIS,
  );
  try {
    window.localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function ChatEmojiPicker({
  onSelect,
  className,
}: {
  onSelect: (emoji: string) => void;
  className?: string;
}) {
  const { t, locale } = useTranslation();
  const [activeCategory, setActiveCategory] = useState<CategoryId>("frequent");
  const [searchQuery, setSearchQuery] = useState("");
  const [recentList, setRecentList] = useState<string[]>(() => getRecentEmojis());
  const [viMap, setViMap] = useState<Map<string, ViLocaleEntry> | null>(
    () => cachedViMap,
  );
  const [hoveredEntry, setHoveredEntry] = useState<EmojiCatalogEntry | null>(null);

  useEffect(() => {
    if (locale !== "vi" || viMap) return;
    let active = true;
    void loadViEmojiMap().then((map) => {
      if (active) setViMap(map);
    });
    return () => {
      active = false;
    };
  }, [locale, viMap]);

  const frequentEntries = useMemo(() => {
    const combined = Array.from(
      new Set([...recentList, ...DEFAULT_POPULAR_EMOJIS]),
    ).slice(0, MAX_RECENT_EMOJIS);
    return combined.map(
      (unicode) =>
        CATALOG_BY_UNICODE.get(unicode) ?? {
          unicode,
          hexcode: unicode,
          group: 0,
          label: unicode,
          searchTextEn: "",
        },
    );
  }, [recentList]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    return CHAT_EMOJI_CATALOG.filter((entry) => {
      if (entry.unicode === normalizedQuery) return true;
      if (entry.searchTextEn.includes(normalizedQuery)) return true;
      const vi = viMap?.get(entry.unicode);
      return vi ? vi.searchTextVi.includes(normalizedQuery) : false;
    });
  }, [normalizedQuery, viMap]);

  const smileysExcludingFrequent = useMemo(() => {
    const freqSet = new Set(frequentEntries.map((e) => e.unicode));
    return CHAT_EMOJI_CATALOG.filter(
      (entry) => entry.group === 0 && !freqSet.has(entry.unicode),
    );
  }, [frequentEntries]);

  const activeCategoryEntries = useMemo(() => {
    if (activeCategory === "frequent") return [];
    return CHAT_EMOJI_CATALOG.filter((entry) => entry.group === activeCategory);
  }, [activeCategory]);

  const activeCategoryDef =
    CATEGORIES.find((c) => c.id === activeCategory) ?? CATEGORIES[0]!;

  function handlePick(emoji: string) {
    setRecentList(recordRecentEmoji(emoji));
    onSelect(emoji);
  }

  function localizedLabel(entry: EmojiCatalogEntry): string {
    if (locale === "vi") {
      return viMap?.get(entry.unicode)?.label ?? entry.label;
    }
    return entry.label;
  }

  function renderEmojiButton(entry: EmojiCatalogEntry) {
    const label = localizedLabel(entry);
    return (
      <button
        key={entry.hexcode}
        type="button"
        aria-label={label}
        onClick={() => handlePick(entry.unicode)}
        onMouseEnter={() => setHoveredEntry(entry)}
        onMouseLeave={() => setHoveredEntry(null)}
        onFocus={() => setHoveredEntry(entry)}
        onBlur={() => setHoveredEntry(null)}
        className="focus-visible:ring-ring flex size-9 cursor-pointer items-center justify-center rounded-md text-xl leading-none transition-colors duration-150 hover:bg-foreground/[0.07] active:bg-foreground/[0.11] focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/[0.10] dark:active:bg-white/[0.14]"
      >
        <span className="transition-transform duration-150 motion-safe:hover:scale-115">
          {entry.unicode}
        </span>
      </button>
    );
  }

  return (
    <TooltipProvider delayDuration={250}>
      <div
        className={cn(
          "bg-surface text-foreground flex w-full flex-col overflow-hidden rounded-lg",
          className,
        )}
      >
        {/* Search bar */}
        <div className="p-2 pb-1.5">
          <div className="bg-surface-hover/85 focus-within:bg-surface-hover flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2.5 transition-colors duration-150">
            <Search
              className="text-muted-foreground size-3.5 shrink-0"
              aria-hidden
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("messages.emojiSearchPlaceholder")}
              aria-label={t("messages.emojiSearchPlaceholder")}
              className="placeholder:text-muted-foreground w-full bg-transparent text-xs focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label={t("messages.close")}
                onClick={() => setSearchQuery("")}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="size-3" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        {/* Category tabs */}
        <div
          role="tablist"
          aria-label={t("messages.insertEmoji")}
          className="border-border/60 flex items-center justify-between gap-0.5 border-b px-2 pb-1.5"
        >
          {CATEGORIES.map((cat) => {
            const isSelected = !normalizedQuery && activeCategory === cat.id;
            const catLabel = t(cat.labelKey);
            return (
              <Tooltip key={String(cat.id)}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={catLabel}
                    onClick={() => {
                      setSearchQuery("");
                      setActiveCategory(cat.id);
                    }}
                    className={cn(
                      "focus-visible:ring-ring flex size-7 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                      isSelected
                        ? "wh-chat-accent-text wh-chat-accent-tint"
                        : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.08]",
                    )}
                  >
                    <cat.Icon className="size-3.5" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{catLabel}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>

        {/* Scrollable emoji grid */}
        <div className="h-56 overflow-y-auto px-2 py-1.5">
          {normalizedQuery ? (
            searchResults.length === 0 ? (
              <p className="text-muted-foreground py-10 text-center text-xs">
                {t("messages.emojiNoResults")}
              </p>
            ) : (
              <div className="grid grid-cols-8 gap-0.5">
                {searchResults.map(renderEmojiButton)}
              </div>
            )
          ) : activeCategory === "frequent" ? (
            <div className="space-y-2.5">
              <div>
                <p className="text-muted-foreground px-1 pb-1 text-[11px] font-medium">
                  {t("messages.emojiCategoryRecent")}
                </p>
                <div className="grid grid-cols-8 gap-0.5">
                  {frequentEntries.map(renderEmojiButton)}
                </div>
              </div>
              <div>
                <p className="text-muted-foreground px-1 pb-1 text-[11px] font-medium">
                  {t("messages.emojiCategorySmileys")}
                </p>
                <div className="grid grid-cols-8 gap-0.5">
                  {smileysExcludingFrequent.map(renderEmojiButton)}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-muted-foreground px-1 pb-1 text-[11px] font-medium">
                {t(activeCategoryDef.labelKey)}
              </p>
              <div className="grid grid-cols-8 gap-0.5">
                {activeCategoryEntries.map(renderEmojiButton)}
              </div>
            </div>
          )}
        </div>

        {/* Bottom hovered label bar */}
        <div className="border-border/60 bg-surface-sunken/40 flex h-7 items-center gap-1.5 border-t px-2.5 text-[11px]">
          {hoveredEntry ? (
            <>
              <span className="text-sm leading-none" aria-hidden>
                {hoveredEntry.unicode}
              </span>
              <span className="text-muted-foreground truncate capitalize">
                {localizedLabel(hoveredEntry)}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground truncate">
              {normalizedQuery
                ? `${searchResults.length}`
                : t(activeCategoryDef.labelKey)}
            </span>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
