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
  ranges: exactRanges,
}: {
  text: string;
  query: string;
  /** What the server searched for, folded; without it the typed query is marked as is. */
  terms?: string[];
  /**
   * Exact / regex search: where the server found the matches. When given (even empty) they
   * are marked as they are, and nothing is guessed from the query - a regular expression
   * typed into the box means nothing as plain text.
   */
  ranges?: [number, number][] | null;
}) {
  if (!text) return <>{text}</>;
  if (exactRanges) return <>{markRanges(text, exactRanges)}</>;
  if (!query.trim()) return <>{text}</>;

  // The server's words (or the query as typed); failing those, the query squashed ("dms_1"
  // marks "dms1.0"), since a name is found however its breaks, accents and capitals were typed.
  let ranges = terms?.length
    ? highlightRanges(text, terms)
    : literalRanges(text, query.trim());
  if (ranges.length === 0) ranges = compactRanges(text, query);
  return <>{markRanges(text, ranges)}</>;
}

function mark(part: string, index: number) {
  return (
    <mark
      key={index}
      className="bg-primary/25 text-primary py-0.2 rounded-xs px-0.5 font-bold"
    >
      {part}
    </mark>
  );
}

/** `text` with each of `ranges` marked; ranges out of order, overlapping or past the end are tidied. */
export function markRanges(
  text: string,
  ranges: [number, number][],
): React.ReactNode[] | string {
  const tidy = ranges
    .map(([start, end]) => [Math.max(0, start), Math.min(text.length, end)] as const)
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  if (tidy.length === 0) return text;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  tidy.forEach(([start, end], index) => {
    if (end <= cursor) return;
    const from = Math.max(start, cursor);
    if (from > cursor) parts.push(text.slice(cursor, from));
    parts.push(mark(text.slice(from, end), index));
    cursor = end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}
