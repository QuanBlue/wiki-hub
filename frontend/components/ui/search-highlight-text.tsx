import { compactRanges, highlightRanges } from "@/lib/search-highlight";

/** Every place `text` holds `query` as typed, capitals aside. */
export function literalRanges(text: string, query: string): [number, number][] {
  const ranges: [number, number][] = [];
  if (!query) return ranges;
  const haystack = text.toLowerCase();
  const needle = query.toLowerCase();
  // Lower-casing can change a string's length (rare letters): then only the squashed match.
  if (haystack.length !== text.length) return ranges;
  let start = haystack.indexOf(needle);
  while (start >= 0) {
    ranges.push([start, start + needle.length]);
    start = haystack.indexOf(needle, start + needle.length);
  }
  return ranges;
}

export function SearchHighlightText({
  text,
  query,
  terms,
}: {
  text: string;
  query: string;
  /** What the server searched for, folded; without it the typed query is marked as is. */
  terms?: string[];
}) {
  if (!query.trim() || !text) return <>{text}</>;

  const mark = (part: string, index: number) => (
    <mark
      key={index}
      className="bg-primary/25 text-primary py-0.2 rounded-xs px-0.5 font-bold"
    >
      {part}
    </mark>
  );

  // The server's words (or the query as typed); failing those, the query squashed ("dms_1"
  // marks "dms1.0"), since a name is found however its breaks, accents and capitals were typed.
  let ranges = terms?.length
    ? highlightRanges(text, terms)
    : literalRanges(text, query.trim());
  if (ranges.length === 0) ranges = compactRanges(text, query);
  if (ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end], index) => {
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(mark(text.slice(start, end), index));
    cursor = end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}
