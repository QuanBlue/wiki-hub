import type * as Y from "yjs";

/**
 * Apply a string update to a `Y.Text` using minimal common-prefix/suffix diffing
 * so concurrent edits to other parts of the page title are preserved cleanly.
 */
export function applyTitleToYText(
  yText: Y.Text,
  nextValue: string,
  origin: unknown,
): void {
  const current = yText.toString();
  if (current === nextValue) return;

  let prefix = 0;
  const minLen = Math.min(current.length, nextValue.length);
  while (prefix < minLen && current[prefix] === nextValue[prefix]) {
    prefix++;
  }

  let currentEnd = current.length;
  let nextEnd = nextValue.length;
  while (
    currentEnd > prefix &&
    nextEnd > prefix &&
    current[currentEnd - 1] === nextValue[nextEnd - 1]
  ) {
    currentEnd--;
    nextEnd--;
  }

  const deleteLen = currentEnd - prefix;
  const insertText = nextValue.slice(prefix, nextEnd);

  const run = () => {
    if (deleteLen > 0) {
      yText.delete(prefix, deleteLen);
    }
    if (insertText) {
      yText.insert(prefix, insertText);
    }
  };

  if (yText.doc) {
    yText.doc.transact(run, origin);
  } else {
    run();
  }
}
