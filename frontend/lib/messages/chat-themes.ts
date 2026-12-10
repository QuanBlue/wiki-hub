import type { CSSProperties } from "react";

export type ChatThemePattern =
  | "classic"
  | "berry"
  | "sunset"
  | "ocean"
  | "emerald"
  | "rose"
  | "amber"
  | "lavender"
  | "aurora"
  | "midnight"
  | "cherry"
  | "mint"
  | "peach"
  | "monochrome";

export interface ChatThemeSpec {
  key: ChatThemePattern;
  pattern: ChatThemePattern;
  labelKey: string;
  swatchBackground: string;
  headerBgClass: string;
  headerTextLight: boolean;
  ringClass: string;
  accentColor: string;
  cssVars: CSSProperties;
}

function makeThemeVars(opts: {
  bubbleBg: string;
  bubbleFg?: string;
  bubbleBgDark?: string;
  bubbleFgDark?: string;
  accent: string;
  accentDark?: string;
  accentSubtle: string;
  canvasLight: string;
  canvasDark: string;
}): CSSProperties {
  return {
    "--wh-chat-bubble-bg": opts.bubbleBg,
    "--wh-chat-bubble-fg": opts.bubbleFg ?? "#ffffff",
    "--wh-chat-bubble-bg-dark": opts.bubbleBgDark ?? opts.bubbleBg,
    "--wh-chat-bubble-fg-dark": opts.bubbleFgDark ?? opts.bubbleFg ?? "#ffffff",
    "--wh-chat-accent": opts.accent,
    "--wh-chat-accent-dark": opts.accentDark ?? opts.accent,
    "--wh-chat-accent-subtle": opts.accentSubtle,
    "--wh-chat-canvas-light": opts.canvasLight,
    "--wh-chat-canvas-dark": opts.canvasDark,
  } as CSSProperties;
}

export const CHAT_THEMES: readonly ChatThemeSpec[] = [
  {
    key: "classic",
    pattern: "classic",
    labelKey: "messages.theme_classic",
    swatchBackground: "#2563eb",
    headerBgClass: "bg-blue-600 text-white",
    headerTextLight: false,
    ringClass: "ring-blue-500/80 border-blue-400",
    accentColor: "#2563eb",
    cssVars: makeThemeVars({
      bubbleBg: "#2563eb",
      accent: "#2563eb",
      accentDark: "#60a5fa",
      accentSubtle: "rgba(37, 99, 235, 0.12)",
      canvasLight: "#f4f8ff",
      canvasDark: "rgba(30, 58, 138, 0.14)",
    }),
  },
  {
    key: "berry",
    pattern: "berry",
    labelKey: "messages.theme_berry",
    swatchBackground: "#9333ea",
    headerBgClass: "bg-purple-700 text-white",
    headerTextLight: false,
    ringClass: "ring-purple-500/80 border-purple-400",
    accentColor: "#9333ea",
    cssVars: makeThemeVars({
      bubbleBg: "#9333ea",
      accent: "#9333ea",
      accentDark: "#d8b4fe",
      accentSubtle: "rgba(147, 51, 234, 0.12)",
      canvasLight: "#faf5ff",
      canvasDark: "rgba(88, 28, 135, 0.16)",
    }),
  },
  {
    key: "sunset",
    pattern: "sunset",
    labelKey: "messages.theme_sunset",
    swatchBackground: "#ea580c",
    headerBgClass: "bg-orange-600 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-500/80 border-orange-400",
    accentColor: "#ea580c",
    cssVars: makeThemeVars({
      bubbleBg: "#ea580c",
      accent: "#ea580c",
      accentDark: "#fb923c",
      accentSubtle: "rgba(234, 88, 12, 0.12)",
      canvasLight: "#fff7ed",
      canvasDark: "rgba(124, 45, 18, 0.16)",
    }),
  },
  {
    key: "ocean",
    pattern: "ocean",
    labelKey: "messages.theme_ocean",
    swatchBackground: "#0284c7",
    headerBgClass: "bg-sky-700 text-white",
    headerTextLight: false,
    ringClass: "ring-sky-500/80 border-sky-400",
    accentColor: "#0284c7",
    cssVars: makeThemeVars({
      bubbleBg: "#0284c7",
      accent: "#0284c7",
      accentDark: "#38bdf8",
      accentSubtle: "rgba(2, 132, 199, 0.12)",
      canvasLight: "#f0f9ff",
      canvasDark: "rgba(22, 78, 99, 0.18)",
    }),
  },
  {
    key: "emerald",
    pattern: "emerald",
    labelKey: "messages.theme_emerald",
    swatchBackground: "#059669",
    headerBgClass: "bg-emerald-700 text-white",
    headerTextLight: false,
    ringClass: "ring-emerald-500/80 border-emerald-400",
    accentColor: "#059669",
    cssVars: makeThemeVars({
      bubbleBg: "#059669",
      accent: "#059669",
      accentDark: "#34d399",
      accentSubtle: "rgba(5, 150, 105, 0.12)",
      canvasLight: "#f0fdf7",
      canvasDark: "rgba(6, 78, 59, 0.18)",
    }),
  },
  {
    key: "rose",
    pattern: "rose",
    labelKey: "messages.theme_rose",
    swatchBackground: "#e11d48",
    headerBgClass: "bg-rose-600 text-white",
    headerTextLight: false,
    ringClass: "ring-rose-500/80 border-rose-400",
    accentColor: "#e11d48",
    cssVars: makeThemeVars({
      bubbleBg: "#e11d48",
      accent: "#e11d48",
      accentDark: "#fb7185",
      accentSubtle: "rgba(225, 29, 72, 0.12)",
      canvasLight: "#fff1f2",
      canvasDark: "rgba(136, 19, 55, 0.16)",
    }),
  },
  {
    key: "amber",
    pattern: "amber",
    labelKey: "messages.theme_amber",
    swatchBackground: "#d97706",
    headerBgClass: "bg-amber-600 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-500/80 border-amber-400",
    accentColor: "#b45309",
    cssVars: makeThemeVars({
      bubbleBg: "#d97706",
      accent: "#b45309",
      accentDark: "#fbbf24",
      accentSubtle: "rgba(217, 119, 6, 0.12)",
      canvasLight: "#fffbeb",
      canvasDark: "rgba(120, 53, 15, 0.16)",
    }),
  },
  {
    key: "lavender",
    pattern: "lavender",
    labelKey: "messages.theme_lavender",
    swatchBackground: "#6366f1",
    headerBgClass: "bg-indigo-600 text-white",
    headerTextLight: false,
    ringClass: "ring-indigo-500/80 border-indigo-400",
    accentColor: "#6366f1",
    cssVars: makeThemeVars({
      bubbleBg: "#6366f1",
      accent: "#6366f1",
      accentDark: "#a5b4fc",
      accentSubtle: "rgba(99, 102, 241, 0.12)",
      canvasLight: "#eef2ff",
      canvasDark: "rgba(49, 46, 129, 0.18)",
    }),
  },
  {
    key: "aurora",
    pattern: "aurora",
    labelKey: "messages.theme_aurora",
    swatchBackground: "#0f766e",
    headerBgClass: "bg-teal-700 text-white",
    headerTextLight: false,
    ringClass: "ring-teal-500/80 border-teal-400",
    accentColor: "#0f766e",
    cssVars: makeThemeVars({
      bubbleBg: "#0f766e",
      accent: "#0f766e",
      accentDark: "#2dd4bf",
      accentSubtle: "rgba(13, 148, 136, 0.12)",
      canvasLight: "#f0fdfa",
      canvasDark: "rgba(19, 78, 74, 0.18)",
    }),
  },
  {
    key: "midnight",
    pattern: "midnight",
    labelKey: "messages.theme_midnight",
    swatchBackground: "#1e293b",
    headerBgClass: "bg-slate-900 text-white",
    headerTextLight: false,
    ringClass: "ring-slate-500/80 border-slate-400",
    accentColor: "#334155",
    cssVars: makeThemeVars({
      bubbleBg: "#1e293b",
      bubbleBgDark: "#334155",
      accent: "#334155",
      accentDark: "#94a3b8",
      accentSubtle: "rgba(51, 65, 85, 0.12)",
      canvasLight: "#f1f5f9",
      canvasDark: "rgba(15, 23, 42, 0.35)",
    }),
  },
  {
    key: "cherry",
    pattern: "cherry",
    labelKey: "messages.theme_cherry",
    swatchBackground: "#b91c1c",
    headerBgClass: "bg-red-800 text-white",
    headerTextLight: false,
    ringClass: "ring-red-600/80 border-red-400",
    accentColor: "#b91c1c",
    cssVars: makeThemeVars({
      bubbleBg: "#b91c1c",
      accent: "#b91c1c",
      accentDark: "#f87171",
      accentSubtle: "rgba(185, 28, 28, 0.12)",
      canvasLight: "#fef2f2",
      canvasDark: "rgba(127, 29, 29, 0.18)",
    }),
  },
  {
    key: "mint",
    pattern: "mint",
    labelKey: "messages.theme_mint",
    swatchBackground: "#16a34a",
    headerBgClass: "bg-green-600 text-white",
    headerTextLight: false,
    ringClass: "ring-green-500/80 border-green-400",
    accentColor: "#15803d",
    cssVars: makeThemeVars({
      bubbleBg: "#16a34a",
      accent: "#15803d",
      accentDark: "#4ade80",
      accentSubtle: "rgba(22, 163, 74, 0.12)",
      canvasLight: "#f0fdf4",
      canvasDark: "rgba(20, 83, 45, 0.16)",
    }),
  },
  {
    key: "peach",
    pattern: "peach",
    labelKey: "messages.theme_peach",
    swatchBackground: "#f97316",
    headerBgClass: "bg-orange-500 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-400/80 border-orange-300",
    accentColor: "#e11d48",
    cssVars: makeThemeVars({
      bubbleBg: "#f97316",
      accent: "#ea580c",
      accentDark: "#fdba74",
      accentSubtle: "rgba(249, 115, 22, 0.12)",
      canvasLight: "#fff5f2",
      canvasDark: "rgba(154, 52, 18, 0.15)",
    }),
  },
  {
    key: "monochrome",
    pattern: "monochrome",
    labelKey: "messages.theme_monochrome",
    swatchBackground: "#27272a",
    headerBgClass: "bg-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100",
    headerTextLight: true,
    ringClass: "ring-zinc-400/80 border-zinc-400",
    accentColor: "#3f3f46",
    cssVars: makeThemeVars({
      bubbleBg: "#27272a",
      bubbleFg: "#fafafa",
      bubbleBgDark: "#e4e4e7",
      bubbleFgDark: "#18181b",
      accent: "#3f3f46",
      accentDark: "#d4d4d8",
      accentSubtle: "rgba(113, 113, 122, 0.14)",
      canvasLight: "#f4f4f5",
      canvasDark: "rgba(39, 39, 42, 0.28)",
    }),
  },
];

const THEME_BY_KEY = new Map<string, ChatThemeSpec>(
  CHAT_THEMES.map((t) => [t.key, t]),
);

export function getChatTheme(
  themeKey: string | null | undefined,
): ChatThemeSpec | null {
  if (!themeKey) return null;
  return THEME_BY_KEY.get(themeKey) ?? null;
}
