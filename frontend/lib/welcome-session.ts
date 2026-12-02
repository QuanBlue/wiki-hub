export const HOME_REVISIT_EVENT = "wikihub:home-revisit";

const WELCOME_SKIP_PREFIX = "wikihub:welcome-skipped:";
const SEASONAL_SKIP_PREFIX = "wikihub:seasonal-skipped:";
const LEGACY_PLAYED_PREFIX = "wikihub:welcome-played:";

export function seasonalSkipKey(username: string, effect: string): string {
  return `${SEASONAL_SKIP_PREFIX}${username.toLowerCase()}:${effect}`;
}

export function personalSkipKey(username: string, effect: string): string {
  return `${WELCOME_SKIP_PREFIX}${username.toLowerCase()}:${effect}`;
}

export function isWelcomeSkipped(key: string): boolean {
  if (!key) return false;
  try {
    return Boolean(window.sessionStorage.getItem(key));
  } catch {
    return false;
  }
}

export function markWelcomeSkipped(key: string): void {
  if (!key) return;
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function clearWelcomeSkip(key: string): void {
  if (!key) return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function clearWelcomeSessionState(): void {
  try {
    const storage = window.sessionStorage;
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (
        key &&
        (key.startsWith(WELCOME_SKIP_PREFIX) ||
          key.startsWith(SEASONAL_SKIP_PREFIX) ||
          key.startsWith(LEGACY_PLAYED_PREFIX))
      ) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function notifyHomeRevisit(): void {
  window.dispatchEvent(new Event(HOME_REVISIT_EVENT));
}
