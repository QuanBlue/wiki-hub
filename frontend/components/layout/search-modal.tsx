"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowRight,
  CornerDownLeft,
  FileText,
  Grid2X2,
  History,
  LifeBuoy,
  Loader2,
  Paperclip,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  guideHref,
  searchGuides,
  type GuideMatch,
} from "@/components/help/help-data";
import type { HelpSection } from "@/components/help/help-ui";
import { useNavigate } from "@/components/layout/navigation-progress";
import {
  SearchAnswer,
  type AnswerState,
} from "@/components/layout/search-answer";
import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SearchHighlightText } from "@/components/ui/search-highlight-text";
import { useThemeSettings } from "@/components/theme-color-provider";
import { AnswerTimeoutError, askWiki, sourceHref, type AnswerSource } from "@/lib/ai-answer";
import { openChat } from "@/lib/ai-chat";
import { openPagePresentation } from "@/lib/page-presentation";
import { openSpaceTrash } from "@/lib/space-trash";
import { aiStatus } from "@/lib/ai-summary";
import { ApiError } from "@/lib/api-client";
import { useTranslation } from "@/lib/i18n/context";
import { matchesShortcut } from "@/lib/keyboard-shortcuts";
import { isLocalFindActive } from "@/lib/local-find-registry";
import {
  openCheatSheet,
  SEARCH_OPEN_EVENT,
  type SearchOpenDetail,
} from "@/lib/cheat-sheet";
import {
  spaceKeyFromPath,
  matchCommands,
  matchNavigation,
  parseCommand,
  type NavigationMatch,
} from "@/lib/search-navigation";
import {
  historyOptions,
  listSearchHistory,
  recordSearch,
  runSearch,
  saveSearchOptions,
  searchErrorMessage,
  searchPageHref,
  useStoredSearchOptions,
  type SearchOptions,
} from "@/lib/search-api";
import {
  SearchModeControls,
  searchModeSummary,
} from "@/components/search/search-mode-controls";
import { cn } from "@/lib/utils";
import type {
  Me,
  SearchResultPage,
  SearchResultSpace,
  SearchHistoryItem,
  SearchResultUser,
  SearchResults,
} from "@/types/api";

type SearchItem =
  | { kind: "guide"; data: GuideMatch }
  | { kind: "nav"; data: NavigationMatch }
  | { kind: "space"; data: SearchResultSpace }
  | { kind: "user"; data: SearchResultUser }
  | { kind: "page"; data: SearchResultPage };

type GuideLibrary = { en: HelpSection[]; vi: HelpSection[] };

async function loadGuides(): Promise<GuideLibrary> {
  const [en, vi] = await Promise.all([
    import("@/components/help/help-content.en"),
    import("@/components/help/help-content.vi"),
  ]);
  return { en: en.sectionsEn, vi: vi.sectionsVi };
}

const SMART_TIPS = [
  "search.tipAttachment",
  "search.tipAi",
  "search.tipCheatSheet",
] as const;

export function SearchModal({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Who is searching: decides which app pages (admin ones, say) are offered as shortcuts. */
  user?: Me | null;
}) {
  const navigate = useNavigate();
  const pathname = usePathname();
  const themeSettings = useThemeSettings();
  const { t, locale } = useTranslation();
  const siteName = themeSettings?.siteName || "WikiHub";
  const [query, setQuery] = useState("");
  const [tipIndex, setTipIndex] = useState(0);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  // How the box reads what is typed (smart / exact / regex); kept between visits.
  const options = useStoredSearchOptions();
  const literal = options.mode !== "smart";
  // A search the server refused (an invalid regular expression, say).
  const [searchError, setSearchError] = useState<string | null>(null);
  // The latest few past searches, offered while the box is empty.
  const [recent, setRecent] = useState<SearchHistoryItem[]>([]);
  // Which search is the latest: answers can arrive out of order, because a question that
  // waits on the semantic model takes longer than the next one.
  const latestSearch = useRef(0);
  // The AI answer to the question asked from here, when there is one (or one is on its way).
  const [aiOn, setAiOn] = useState(false);
  const [answer, setAnswer] = useState<AnswerState | null>(null);
  const latestAnswer = useRef(0);
  // The row the keyboard or mouse moved to; null until one does (see `selectedIndex`).
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Global quick-search shortcut, whatever the user has bound it to.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Quick search shares Ctrl+F with "find within this content" in a few
      // local previews (a text attachment's raw contents, say). While one of
      // those owns the chord, defer instead of popping this over it.
      if (matchesShortcut("attachment.find", event) && isLocalFindActive())
        return;
      if (!matchesShortcut("search.open", event)) return;
      event.preventDefault();
      onOpenChange(!open);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  // Listen for external trigger to open search
  useEffect(() => {
    const handleOpen = (e: Event) => {
      const detail = (e as CustomEvent<SearchOpenDetail>).detail;
      if (detail?.query !== undefined) {
        setQuery(detail.query);
      }
      onOpenChange(true);
    };
    window.addEventListener(SEARCH_OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(SEARCH_OPEN_EVENT, handleOpen);
  }, [onOpenChange]);

  // Focus input on modal open
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setTipIndex((prev) => (prev + 1) % SMART_TIPS.length);
      // Whether the AI assistant is on decides if a question can be asked from here.
      void aiStatus().then((status) => setAiOn(status.enabled === true));
      void listSearchHistory({ limit: 5 })
        .then((list) => setRecent(Array.isArray(list?.items) ? list.items : []))
        .catch(() => setRecent([]));
    } else {
      setQuery("");
      setResults(null);
      setSearchError(null);
      setPickedIndex(null);
      latestAnswer.current += 1;
      setAnswer(null);
    }
  }, [open]);

  // Debounced search query
  useEffect(() => {
    if (!query.trim() || parseCommand(query)) {
      setResults(null);
      setSearchError(null);
      setLoading(false);
      return;
    }

    // An exact or regex search reads every page's text: wait for a pause in the typing.
    const timer = setTimeout(async () => {
      const mine = ++latestSearch.current;
      setLoading(true);
      try {
        const data = await runSearch(query.trim(), options);
        // A slower answer to an earlier question must not replace the answer to this one.
        if (mine !== latestSearch.current) return;
        setResults(data);
        setSearchError(null);
        setPickedIndex(null);
      } catch (error) {
        if (mine !== latestSearch.current) return;
        setResults({ query: query.trim(), spaces: [], pages: [] });
        setSearchError(
          error instanceof ApiError && error.status === 400 ? searchErrorMessage(error, t) : null,
        );
      } finally {
        if (mine === latestSearch.current) setLoading(false);
      }
    }, options.mode === "smart" ? 200 : 400);

    return () => {
      clearTimeout(timer);
      // Typing on (or clearing the box) makes any search still in flight out of date.
      latestSearch.current += 1;
    };
  }, [query, options, t]);

  const changeOptions = useCallback((next: SearchOptions) => {
    saveSearchOptions(next);
    setPickedIndex(null);
    inputRef.current?.focus();
  }, []);

  /** Keep this search in the history, with what it showed (an intended search, not a keystroke). */
  const remember = useCallback(() => {
    const text = query.trim();
    if (!text || parseCommand(query) || !results) return;
    void recordSearch(text, options, results);
  }, [query, options, results]);

  const openSearchPage = useCallback(() => {
    remember();
    onOpenChange(false);
    navigate(searchPageHref(query.trim(), options));
  }, [remember, onOpenChange, navigate, query, options]);

  // App pages that answer the query ("change password" -> Your account), known without the server.
  // ":help", ":users"... list commands instead of searching the wiki.
  const command = useMemo(() => parseCommand(query), [query]);
  const navMatches = useMemo(
    () =>
      command
        ? matchCommands(command.name, user, t, aiOn, spaceKeyFromPath(pathname), pathname)
        : literal
          ? [] // An exact or regex search is after the wiki's own text, not app pages.
          : matchNavigation(query, user, t, 5, pathname),
    [command, query, user, t, aiOn, pathname, literal],
  );
  // ":help <words>" looks the words up in the whole Help guides; a plain search lists only the
  // few guides whose title or keywords hold every word, next to the wiki's own pages.
  const isHelpCommand =
    command !== null && command.name !== "" && "help".startsWith(command.name);
  const helpQuestion = command
    ? isHelpCommand
      ? command.rest
      : ""
    : literal
      ? ""
      : query.trim();
  // The guides are large, so they are loaded by the first search, then kept.
  const [library, setLibrary] = useState<GuideLibrary | null>(null);
  const wantsGuides = open && helpQuestion.length >= 2;
  useEffect(() => {
    if (!wantsGuides || library) return;
    let live = true;
    void loadGuides().then((loaded) => {
      if (live) setLibrary(loaded);
    });
    return () => {
      live = false;
    };
  }, [wantsGuides, library]);
  const guides = useMemo(() => {
    if (!wantsGuides || !library) return null;
    const [own, other] =
      locale === "vi" ? [library.vi, library.en] : [library.en, library.vi];
    return searchGuides(own, helpQuestion, isHelpCommand ? 6 : 3, other, !isHelpCommand);
  }, [wantsGuides, library, locale, helpQuestion, isHelpCommand]);
  // ":help <words>" is after a guide: start on the first one, past the command itself.
  const selectedIndex =
    pickedIndex ?? (isHelpCommand && guides?.length ? navMatches.length : 0);

  // Scroll selected item into view
  useEffect(() => {
    if (itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex]?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [selectedIndex]);

  // What the AI is asked: the text after ":ask", or the whole box.
  const questionText = command ? command.rest : query.trim();

  // What is named by the query comes first - people, app pages, guides, spaces, then pages by
  // title - and pages that only mention it come last. The keyboard follows the same order.
  const people = useMemo(() => results?.users ?? [], [results]);
  const titlePages = useMemo(
    // Older servers do not say which pages matched by title: list them all together.
    () => results?.pages.filter((page) => page.title_match !== false) ?? [],
    [results],
  );
  const contentPages = useMemo(
    () => results?.pages.filter((page) => page.title_match === false) ?? [],
    [results],
  );
  const flatItems = useMemo<SearchItem[]>(
    () => [
      ...people.map((data) => ({ kind: "user" as const, data })),
      ...navMatches.map((data) => ({ kind: "nav" as const, data })),
      ...(guides ?? []).map((data) => ({ kind: "guide" as const, data })),
      ...(results?.spaces ?? []).map((data) => ({ kind: "space" as const, data })),
      ...titlePages.map((data) => ({ kind: "page" as const, data })),
      ...contentPages.map((data) => ({ kind: "page" as const, data })),
    ],
    [people, navMatches, guides, results, titlePages, contentPages],
  );

  const leaveAnswer = useCallback(() => {
    latestAnswer.current += 1; // whatever is still on its way is out of date
    setAnswer(null);
  }, []);

  const ask = useCallback(async () => {
    const question = questionText;
    if (!aiOn || question.length < 2) return;
    const mine = ++latestAnswer.current;
    setAnswer({ status: "loading" });
    try {
      const result = await askWiki(question);
      if (mine !== latestAnswer.current) return;
      setAnswer({ status: "done", result });
    } catch (error) {
      if (mine !== latestAnswer.current) return;
      const key =
        error instanceof AnswerTimeoutError
          ? "search.answerTimeout"
          : error instanceof ApiError && error.status === 429
            ? "search.answerRateLimited"
            : error instanceof ApiError && error.status === 503
              ? "search.answerUnavailable"
              : "search.answerError";
      setAnswer({ status: "error", message: t(key) });
    }
  }, [aiOn, questionText, t]);

  const selectItem = useCallback(
    (item: SearchItem) => {
      if (item.kind === "nav" && item.data.disabled) return;
      if (item.kind === "nav" && item.data.entry.id === "ask") {
        // The answer is shown here, so the box stays open.
        void ask();
        return;
      }
      // Opening something the search found is the search done: keep it in the history.
      if (item.kind === "page" || item.kind === "space" || item.kind === "user") remember();
      onOpenChange(false);
      if (item.kind === "guide") {
        navigate(guideHref(item.data.section));
      } else if (item.kind === "nav") {
        if (item.data.entry.id === "chat") openChat();
        else if (item.data.entry.id === "present") openPagePresentation();
        else if (item.data.entry.id === "trash") {
          const key = spaceKeyFromPath(pathname);
          if (key) openSpaceTrash(key);
        } else navigate(item.data.entry.href);
      } else if (item.kind === "space") {
        navigate(`/spaces/${encodeURIComponent(item.data.key)}`);
      } else if (item.kind === "user") {
        navigate(`/users/${encodeURIComponent(item.data.username)}`);
      } else {
        navigate(
          `/spaces/${encodeURIComponent(item.data.space_key)}/pages/${encodeURIComponent(item.data.slug)}`,
        );
      }
    },
    [onOpenChange, navigate, ask, pathname, remember],
  );

  const openSource = useCallback(
    (source: AnswerSource) => {
      onOpenChange(false);
      navigate(sourceHref(source));
    },
    [onOpenChange, navigate],
  );

  // Keyboard navigation inside search results
  const handleKeyDown = (event: React.KeyboardEvent) => {
    // The mode switches handle their own keys (Enter presses them, arrows move between modes).
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("[data-search-options]")
    )
      return;
    // Alt+Enter: every result, on the search page.
    if (event.key === "Enter" && event.altKey) {
      event.preventDefault();
      if (query.trim() && !command) openSearchPage();
      return;
    }
    // Ctrl+Enter asks the AI; plain Enter still opens the highlighted result.
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void ask();
      return;
    }
    // While an answer is shown, the keys belong to it (Enter presses the focused source).
    if (answer) return;
    if (!flatItems.length) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPickedIndex((selectedIndex + 1) % flatItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setPickedIndex(
        (selectedIndex - 1 + flatItems.length) % flatItems.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (flatItems[selectedIndex]) {
        selectItem(flatItems[selectedIndex]);
      }
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50 backdrop-blur-xs" />
        <DialogPrimitive.Content
          className={cn(
            "border-border bg-surface fixed top-[18%] left-[50%] z-50 flex max-h-[70vh] w-full -translate-x-1/2 flex-col overflow-hidden rounded-xl border shadow-2xl duration-150 outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            "data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95",
            // An answer can hold a table: give it room, the plain results keep the narrow box.
            answer ? "max-w-3xl" : "max-w-xl",
          )}
          onKeyDown={handleKeyDown}
          // Escape first leaves the answer for the results, then closes the search.
          onEscapeKeyDown={(event) => {
            if (answer) {
              event.preventDefault();
              leaveAnswer();
            }
          }}
        >
          {/* Header Search Input */}
          <div className="border-border flex items-center border-b px-4 py-3">
            <Search className="text-muted-foreground mr-3 size-5 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                // The list changes under what was highlighted (a mouse resting on it can
                // have moved the highlight): start from the first row again.
                setPickedIndex(null);
                // An answer belongs to the question it was asked for.
                if (answer) leaveAnswer();
              }}
              placeholder={
                literal
                  ? t(`searchPage.placeholder.${options.mode}`)
                  : t("search.inputPlaceholder", { siteName })
              }
              spellCheck={!literal}
              className={cn(
                "text-foreground placeholder:text-muted-foreground w-full bg-transparent text-base outline-none",
                options.mode === "regex" && "font-mono text-sm",
              )}
            />
            {loading && results ? (
              <Loader2
                className="text-primary mr-2 size-4 shrink-0 animate-spin"
                aria-label={t("search.searching", { siteName })}
              />
            ) : null}
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  leaveAnswer();
                }}
                className="text-muted-foreground hover:text-foreground mr-2 cursor-pointer rounded p-1"
                aria-label={t("search.clearQuery")}
              >
                <X className="size-4" />
              </button>
            ) : null}
            <kbd className="border-border text-muted-foreground bg-surface-sunken hidden rounded border px-1.5 py-0.5 font-mono text-xs sm:inline">
              ESC
            </kbd>
          </div>
          {/* How what is typed is read: smart, the exact phrase, or a regular expression. */}
          <div
            data-search-options
            className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5"
          >
            <SearchModeControls options={options} onChange={changeOptions} size="sm" />
            {query.trim() && !command ? (
              <button
                type="button"
                onClick={openSearchPage}
                className="text-primary hover:bg-primary/10 focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                title="Alt+Enter"
              >
                {t("search.openSearchPage")}
                <ArrowRight className="size-3" aria-hidden />
              </button>
            ) : null}
          </div>

          {/* Results List or Empty States */}
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {answer ? (
              <SearchAnswer
                question={questionText}
                state={answer}
                onBack={leaveAnswer}
                onRetry={() => void ask()}
                onOpen={openSource}
                onContinue={(result) => {
                  onOpenChange(false);
                  openChat({ question: questionText, result });
                }}
              />
            ) : (
              <>
                {searchError ? (
                  <div
                    role="alert"
                    className="border-danger/40 bg-danger/5 text-danger mb-2 rounded-lg border px-3 py-2 text-xs break-words"
                  >
                    {searchError}
                  </div>
                ) : null}
                {aiOn && !command && !literal && query.trim().length >= 2 ? (
                  <button
                    type="button"
                    onClick={() => void ask()}
                    className="border-border hover:bg-surface-hover focus-visible:ring-ring mb-2 flex w-full cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Sparkles
                      className="text-primary size-4 shrink-0"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {t("search.askAi", { query: query.trim() })}
                      </span>
                      <span className="text-muted-foreground block text-xs">
                        {t("search.askAiHint")}
                      </span>
                    </span>
                    <kbd className="border-border text-muted-foreground bg-surface-sunken hidden shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                      Ctrl ↵
                    </kbd>
                  </button>
                ) : null}
                {/* People Section */}
                {people.length > 0 ? (
                  <div className="mb-3">
                    <div className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">
                      {t("search.sectionPeople", {
                        count: people.length,
                      })}
                    </div>
                    <ul className="space-y-1">
                      {people.map((person) => {
                        const itemIndex = flatItems.findIndex(
                          (i) => i.kind === "user" && i.data.id === person.id,
                        );
                        const isSelected = itemIndex === selectedIndex;
                        return (
                          <li key={person.id}>
                            <button
                              ref={(el) => {
                                itemRefs.current[itemIndex] = el;
                              }}
                              type="button"
                              onClick={() =>
                                selectItem({ kind: "user", data: person })
                              }
                              onMouseEnter={() =>
                                setPickedIndex(itemIndex)
                              }
                              className={cn(
                                "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                isSelected
                                  ? "bg-surface-selected text-primary"
                                  : "hover:bg-surface-hover text-foreground",
                              )}
                            >
                              <Avatar
                                name={person.full_name}
                                username={person.username}
                                src={versionedAvatarUrl(
                                  person.avatar_url,
                                  person.avatar_updated_at,
                                )}
                                crop={person.avatar_crop}
                                contentType={person.avatar_content_type}
                                className="size-6 text-[10px]"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                <SearchHighlightText
                                  text={person.full_name || person.username}
                                  query={query}
                                  ranges={
                                    literal
                                      ? ((person.full_name
                                          ? person.name_ranges
                                          : person.username_ranges) ?? [])
                                      : undefined
                                  }
                                />
                              </span>
                              <span className="text-muted-foreground shrink-0 truncate font-mono text-[11px]">
                                @
                                <SearchHighlightText
                                  text={person.username}
                                  query={query}
                                  ranges={literal ? (person.username_ranges ?? []) : undefined}
                                />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
                {navMatches.length > 0 ? (
                  <div className="mb-3">
                    <div className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">
                      {t("searchNav.section")}
                    </div>
                    <ul className="space-y-1">
                      {navMatches.map((match, navIndex) => {
                        const itemIndex = people.length + navIndex;
                        const Icon = match.entry.icon;
                        const isSelected = itemIndex === selectedIndex;
                        return (
                          <li key={match.entry.id}>
                            <button
                              ref={(el) => {
                                itemRefs.current[itemIndex] = el;
                              }}
                              type="button"
                              onClick={() =>
                                selectItem({ kind: "nav", data: match })
                              }
                              onMouseEnter={() => setPickedIndex(itemIndex)}
                              aria-disabled={match.disabled || undefined}
                              className={cn(
                                "focus-visible:ring-ring flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                match.disabled && "cursor-not-allowed opacity-50",
                                isSelected
                                  ? "bg-surface-selected text-primary"
                                  : "hover:bg-surface-hover text-foreground",
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <Icon className="text-muted-foreground size-4 shrink-0" />
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-medium">
                                    <SearchHighlightText
                                      text={match.label}
                                      query={query}
                                    />
                                  </div>
                                  <div className="text-muted-foreground truncate text-xs">
                                    {match.hint}
                                  </div>
                                </div>
                              </div>
                              {match.entry.command ? (
                                <kbd className="border-border text-muted-foreground bg-surface-sunken shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px]">
                                  :{match.entry.command}
                                </kbd>
                              ) : (
                                <CornerDownLeft
                                  className="text-muted-foreground size-3.5 shrink-0"
                                  aria-hidden
                                />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
                {guides && (guides.length > 0 || isHelpCommand) ? (
                  <div className="mb-3">
                    <div className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">
                      {t("searchNav.guidesSection")}
                    </div>
                    {guides.length === 0 ? (
                      <p className="text-muted-foreground px-3 py-2 text-sm">
                        {t("searchNav.noGuides", { query: helpQuestion })}
                      </p>
                    ) : (
                      <ul className="space-y-1">
                        {guides.map((guide, guideIndex) => {
                          const itemIndex = people.length + navMatches.length + guideIndex;
                          return (
                            <li key={guide.section.id}>
                              <button
                                ref={(el) => {
                                  itemRefs.current[itemIndex] = el;
                                }}
                                type="button"
                                onClick={() =>
                                  selectItem({ kind: "guide", data: guide })
                                }
                                onMouseEnter={() => setPickedIndex(itemIndex)}
                                className={cn(
                                  "focus-visible:ring-ring flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none",
                                  itemIndex === selectedIndex
                                    ? "bg-surface-selected text-primary"
                                    : "hover:bg-surface-hover text-foreground",
                                )}
                              >
                                <LifeBuoy className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium">
                                    {guide.section.title}
                                  </div>
                                  <div className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-relaxed">
                                    {guide.snippet}
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : null}
                {/* The previous results stay up while the next ones load (no flash of a
                    spinner per keystroke); the spinner in the box says a search is on. */}
                {loading && !results ? (
                  <div className="text-muted-foreground flex items-center justify-center py-12 text-sm">
                    <Loader2 className="text-primary mr-2 size-5 animate-spin" />
                    {t("search.searching", { siteName })}
                  </div>
                ) : !query.trim() ? (
                  <div className="py-8 px-4 text-center text-sm">
                    <p className="text-foreground font-medium">
                      {t("search.quickSearchTitle", { siteName })}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {literal
                        ? t(`searchMode.${options.mode}Hint`)
                        : t("search.quickSearchHint")}
                    </p>

                    {recent.length > 0 ? (
                      <div className="mt-4 text-left">
                        <div className="text-muted-foreground flex items-center justify-between px-1 pb-1 text-[11px] font-semibold tracking-wider uppercase">
                          <span>{t("searchHistory.recentSearches")}</span>
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChange(false);
                              navigate("/search");
                            }}
                            className="text-primary hover:bg-primary/10 focus-visible:ring-ring cursor-pointer rounded px-1.5 py-0.5 font-medium tracking-normal normal-case transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                          >
                            {t("searchHistory.viewAll")}
                          </button>
                        </div>
                        <ul className="space-y-0.5">
                          {recent.map((item) => (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  saveSearchOptions({ ...historyOptions(item), spaceKey: null });
                                  setQuery(item.query);
                                  setPickedIndex(null);
                                  inputRef.current?.focus();
                                }}
                                className="hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none"
                              >
                                <History
                                  className="text-muted-foreground size-3.5 shrink-0"
                                  aria-hidden
                                />
                                <span
                                  className={cn(
                                    "text-foreground min-w-0 flex-1 truncate text-sm",
                                    item.mode === "regex" && "font-mono text-xs",
                                  )}
                                >
                                  {item.query}
                                </span>
                                {item.mode !== "smart" ? (
                                  <span className="text-muted-foreground shrink-0 text-[11px]">
                                    {searchModeSummary(t, {
                                      mode: item.mode,
                                      caseSensitive: item.case_sensitive,
                                      wholeWord: item.whole_word,
                                    })}
                                  </span>
                                ) : null}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {/* Clean, single-row pill suggestions */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 px-2">
                      <span className="text-muted-foreground text-[11px] font-medium mr-0.5">
                        {t("search.quickCommands")}:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(":ask ");
                          setPickedIndex(null);
                          inputRef.current?.focus();
                        }}
                        className="border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 hover:border-primary/50 focus-visible:ring-ring inline-flex cursor-pointer items-center rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        title={t("search.cmdAskAiHint")}
                      >
                        :ask
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(":help ");
                          setPickedIndex(null);
                          inputRef.current?.focus();
                        }}
                        className="border-border bg-surface hover:bg-surface-hover hover:border-primary/40 focus-visible:ring-ring text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center rounded-md border px-2 py-1 font-mono text-[11px] transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        title={t("search.cmdHelpHint")}
                      >
                        :help
                      </button>
                    </div>

                    {/* Subtle quiet hint with shortcuts link */}
                    <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>💡 {t(SMART_TIPS[tipIndex % SMART_TIPS.length])}</span>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          openCheatSheet({ initialTab: "search" });
                        }}
                        className="text-primary hover:underline cursor-pointer"
                      >
                        {t("search.openCheatSheet")}
                      </button>
                    </div>
                  </div>
                ) : (results || command) && flatItems.length === 0 && !loading ? (
                  <div className="text-muted-foreground py-12 text-center text-sm">
                    {t("search.noResults", { query })}
                  </div>
                ) : (
                  <div className="space-y-4 py-1">
                    {/* Spaces Section */}
                    {results?.spaces && results.spaces.length > 0 ? (
                      <div>
                        <div className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">
                          {t("search.sectionSpaces", {
                            count: results.spaces.length,
                          })}
                        </div>
                        <ul className="space-y-1">
                          {results.spaces.map((space) => {
                            const itemIndex = flatItems.findIndex(
                              (i) =>
                                i.kind === "space" && i.data.id === space.id,
                            );
                            const isSelected = itemIndex === selectedIndex;
                            return (
                              <li key={space.id}>
                                <button
                                  ref={(el) => {
                                    itemRefs.current[itemIndex] = el;
                                  }}
                                  type="button"
                                  onClick={() =>
                                    selectItem({ kind: "space", data: space })
                                  }
                                  onMouseEnter={() =>
                                    setPickedIndex(itemIndex)
                                  }
                                  className={cn(
                                    "flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors duration-150",
                                    isSelected
                                      ? "bg-surface-selected text-primary"
                                      : "hover:bg-surface-hover text-foreground",
                                  )}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <Grid2X2 className="text-muted-foreground size-4 shrink-0" />
                                    <span className="truncate text-sm font-medium">
                                      <SearchHighlightText
                                        text={space.name}
                                        query={query}
                                        terms={results?.terms}
                                        ranges={literal ? (space.name_ranges ?? []) : undefined}
                                      />
                                    </span>
                                    {space.description ? (
                                      <span className="text-muted-foreground max-w-xs truncate text-xs">
                                        —{" "}
                                        <SearchHighlightText
                                          text={space.description}
                                          query={query}
                                          terms={results?.terms}
                                          ranges={
                                            literal ? (space.description_ranges ?? []) : undefined
                                          }
                                        />
                                      </span>
                                    ) : null}
                                  </div>
                                  <Badge
                                    variant="subtle"
                                    className="shrink-0 font-mono text-[11px]"
                                  >
                                    {space.key}
                                  </Badge>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ) : null}

                    {/* Pages named by the query, then pages that only mention it */}
                    {[
                      { label: "search.sectionPages", pages: titlePages },
                      { label: "search.sectionContent", pages: contentPages },
                    ].map(({ label, pages }) =>
                      pages.length > 0 ? (
                        <div key={label}>
                          <div className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">
                            {t(label, { count: pages.length })}
                          </div>
                          <ul className="space-y-1">
                            {pages.map((page) => {
                              const itemIndex = flatItems.findIndex(
                                (i) => i.kind === "page" && i.data.id === page.id,
                              );
                              const isSelected = itemIndex === selectedIndex;
                              return (
                                <li key={page.id}>
                                  <button
                                    ref={(el) => {
                                      itemRefs.current[itemIndex] = el;
                                    }}
                                    type="button"
                                    onClick={() =>
                                      selectItem({ kind: "page", data: page })
                                    }
                                    onMouseEnter={() =>
                                      setPickedIndex(itemIndex)
                                    }
                                    className={cn(
                                      "flex w-full cursor-pointer items-start justify-between rounded-lg px-3 py-2.5 text-left transition-colors duration-150",
                                      isSelected
                                        ? "bg-surface-selected text-primary"
                                        : "hover:bg-surface-hover text-foreground",
                                    )}
                                  >
                                    <div className="flex min-w-0 flex-1 items-start gap-3 pr-3">
                                      <FileText className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                                      <div className="min-w-0 flex-1">
                                        <div className="truncate text-sm font-medium">
                                          <SearchHighlightText
                                            text={page.title}
                                            query={query}
                                            terms={results?.terms}
                                            ranges={literal ? (page.title_ranges ?? []) : undefined}
                                          />
                                        </div>
                                        {page.file_name ? (
                                          <div className="text-muted-foreground mt-0.5 flex min-w-0 items-center gap-1 text-[11px]">
                                            <Paperclip
                                              className="size-3 shrink-0"
                                              aria-hidden
                                            />
                                            <span className="truncate">
                                              {t("search.resultInFile", {
                                                file: page.file_name,
                                              })}
                                            </span>
                                          </div>
                                        ) : null}
                                        {page.snippet ? (
                                          <div className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-relaxed">
                                            <SearchHighlightText
                                              text={page.snippet}
                                              query={query}
                                              terms={results?.terms}
                                              ranges={
                                                literal ? (page.snippet_ranges ?? []) : undefined
                                              }
                                            />
                                          </div>
                                        ) : null}
                                      </div>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                      <Badge
                                        variant="subtle"
                                        className="font-mono text-[11px]"
                                      >
                                        {page.space_key}
                                      </Badge>
                                      {literal && page.match_count ? (
                                        <span className="text-muted-foreground text-[11px] tabular-nums">
                                          {t("searchPage.matchCount", {
                                            count: page.match_count,
                                          })}
                                        </span>
                                      ) : null}
                                    </div>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer keyboard hint */}
          <div className="border-border bg-surface-sunken text-muted-foreground flex items-center justify-between border-t px-4 py-2 text-[11px]">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="border-border bg-surface rounded border px-1 font-mono">
                  ↑
                </kbd>{" "}
                <kbd className="border-border bg-surface rounded border px-1 font-mono">
                  ↓
                </kbd>{" "}
                {t("search.hintNavigate")}
              </span>
              <span>
                <kbd className="border-border bg-surface rounded border px-1 font-mono">
                  ↵
                </kbd>{" "}
                {t("search.hintSelect")}
              </span>
              {aiOn ? (
                <span>
                  <kbd className="border-border bg-surface rounded border px-1 font-mono">
                    Ctrl
                  </kbd>{" "}
                  <kbd className="border-border bg-surface rounded border px-1 font-mono">
                    ↵
                  </kbd>{" "}
                  {t("search.hintAsk")}
                </span>
              ) : null}
            </div>
            <span>
              <kbd className="border-border bg-surface rounded border px-1 font-mono">
                ESC
              </kbd>{" "}
              {t("search.hintClose")}
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
