const SOUND_PREF_KEY = "wikihub:chat-sound";
const DEBOUNCE_MS = 1500;

let lastPlayedAt = 0;

export function getChatSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw !== "false";
  } catch {
    return true;
  }
}

export function setChatSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? "true" : "false");
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Plays a gentle two-note chime via the Web Audio API (no external audio assets,
 * so it works in air-gapped networks) with a 1.5s debounce.
 */
export function playMessageSound(): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastPlayedAt < DEBOUNCE_MS) return;

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  lastPlayedAt = now;
  try {
    const ctx = new AudioCtx();
    const start = ctx.currentTime;

    const note = (freq: number, offset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start + offset);
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.06, start + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        start + offset + duration,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + offset);
      osc.stop(start + offset + duration + 0.01);
    };

    note(880, 0, 0.09);
    note(1174.66, 0.07, 0.11);

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 300);
  } catch {
    // Autoplay policy or missing audio device - ignore silently.
  }
}
