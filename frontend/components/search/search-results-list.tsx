"use client";

import { FileText, Grid2X2, Paperclip } from "lucide-react";
import Link from "next/link";

import { Avatar, versionedAvatarUrl } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SearchHighlightText } from "@/components/ui/search-highlight-text";
import { formatDateOrTime } from "@/lib/i18n/format";
import { useTranslation } from "@/lib/i18n/context";
import type {
  SearchResultPage,
  SearchResultSpace,
  SearchResultUser,
} from "@/types/api";

export interface ResultsView {
  pages: SearchResultPage[];
  spaces: SearchResultSpace[];
  users: SearchResultUser[];
  terms?: string[];
  /** Exact / regex: highlight where the server found the matches, not the typed text. */
  literal: boolean;
}

export function pageHref(page: SearchResultPage): string {
  return `/spaces/${encodeURIComponent(page.space_key)}/pages/${encodeURIComponent(page.slug)}`;
}

const rowClass =
  "focus-visible:ring-ring flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 hover:bg-surface-hover active:bg-surface-selected focus-visible:ring-2 focus-visible:outline-none";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-muted-foreground px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase">
      {children}
    </h2>
  );
}

/** People, spaces and pages a search found, each a link; `onOpen` hears which was opened. */
export function SearchResultsList({
  view,
  query,
  onOpen,
}: {
  view: ResultsView;
  query: string;
  onOpen?: () => void;
}) {
  const { t, locale } = useTranslation();
  const { pages, spaces, users, terms, literal } = view;
  const titlePages = pages.filter((page) => page.title_match !== false);
  const contentPages = pages.filter((page) => page.title_match === false);
  const ranges = <T,>(value: T | null | undefined) => (literal ? (value ?? []) : undefined);

  return (
    <div className="space-y-5">
      {users.length > 0 ? (
        <section>
          <SectionTitle>{t("search.sectionPeople", { count: users.length })}</SectionTitle>
          <ul className="space-y-0.5">
            {users.map((person) => (
              <li key={person.id}>
                <Link
                  href={`/users/${encodeURIComponent(person.username)}`}
                  onClick={onOpen}
                  className={rowClass}
                >
                  <Avatar
                    name={person.full_name}
                    username={person.username}
                    src={versionedAvatarUrl(person.avatar_url, person.avatar_updated_at)}
                    crop={person.avatar_crop}
                    contentType={person.avatar_content_type}
                    className="size-6 text-[10px]"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    <SearchHighlightText
                      text={person.full_name || person.username}
                      query={query}
                      ranges={ranges(person.full_name ? person.name_ranges : person.username_ranges)}
                    />
                  </span>
                  <span className="text-muted-foreground shrink-0 truncate font-mono text-[11px]">
                    @
                    <SearchHighlightText
                      text={person.username}
                      query={query}
                      ranges={ranges(person.username_ranges)}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {spaces.length > 0 ? (
        <section>
          <SectionTitle>{t("search.sectionSpaces", { count: spaces.length })}</SectionTitle>
          <ul className="space-y-0.5">
            {spaces.map((space) => (
              <li key={space.id}>
                <Link
                  href={`/spaces/${encodeURIComponent(space.key)}`}
                  onClick={onOpen}
                  className={rowClass}
                >
                  <Grid2X2 className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      <SearchHighlightText
                        text={space.name}
                        query={query}
                        terms={terms}
                        ranges={ranges(space.name_ranges)}
                      />
                    </span>
                    {space.description ? (
                      <span className="text-muted-foreground mt-0.5 line-clamp-2 block text-xs">
                        <SearchHighlightText
                          text={space.description}
                          query={query}
                          terms={terms}
                          ranges={ranges(space.description_ranges)}
                        />
                      </span>
                    ) : null}
                  </span>
                  <Badge variant="subtle" className="shrink-0 font-mono text-[11px]">
                    {space.key}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {[
        { label: "search.sectionPages", list: titlePages },
        { label: "search.sectionContent", list: contentPages },
      ].map(({ label, list }) =>
        list.length > 0 ? (
          <section key={label}>
            <SectionTitle>{t(label, { count: list.length })}</SectionTitle>
            <ul className="space-y-0.5">
              {list.map((page) => (
                <li key={page.id}>
                  <Link href={pageHref(page)} onClick={onOpen} className={rowClass}>
                    <FileText className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        <SearchHighlightText
                          text={page.title}
                          query={query}
                          terms={terms}
                          ranges={ranges(page.title_ranges)}
                        />
                      </span>
                      {page.file_name ? (
                        <span className="text-muted-foreground mt-0.5 flex min-w-0 items-center gap-1 text-[11px]">
                          <Paperclip className="size-3 shrink-0" aria-hidden />
                          <span className="truncate">
                            {t("search.resultInFile", { file: page.file_name })}
                          </span>
                        </span>
                      ) : null}
                      {page.snippet ? (
                        <span className="text-muted-foreground mt-0.5 line-clamp-3 block text-xs leading-relaxed">
                          <SearchHighlightText
                            text={page.snippet}
                            query={query}
                            terms={terms}
                            ranges={ranges(page.snippet_ranges)}
                          />
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant="subtle" className="font-mono text-[11px]">
                        {page.space_key}
                      </Badge>
                      {literal && page.match_count ? (
                        <span className="text-muted-foreground text-[11px] tabular-nums">
                          {t("searchPage.matchCount", { count: page.match_count })}
                        </span>
                      ) : null}
                      {page.updated_at ? (
                        <span className="text-muted-foreground hidden text-[11px] sm:block">
                          {formatDateOrTime(page.updated_at, locale)}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}
