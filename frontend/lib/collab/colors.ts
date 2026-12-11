export const COLLAB_COLOR_SLOTS = 8;

/** Deterministically map a user ID to a semantic token slot (1..8). */
export function collabSlotForUser(userId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < userId.length; i++) {
    hash ^= userId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % COLLAB_COLOR_SLOTS) + 1;
}

export function collabColorToken(slot: number): string {
  return `var(--wh-collab-${slot})`;
}

export function collabBgToken(slot: number): string {
  return `var(--wh-collab-${slot}-bg)`;
}

/**
 * Resolve the active theme's hex value for a `--wh-collab-N` token when running
 * in a browser so Tiptap's y-tiptap cursor plugin sees a valid `#rrggbb` color.
 */
export function resolveCollabCaretColor(slot: number): string {
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const raw = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue(`--wh-collab-${slot}`)
      .trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
      return raw;
    }
  }
  return collabColorToken(slot);
}
