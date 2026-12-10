import type { CSSProperties } from "react";

export interface ChatThemeSpec {
  key: string;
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
    labelKey: "messages.theme_classic",
    swatchBackground: "linear-gradient(135deg, #2563eb, #0284c7)",
    headerBgClass:
      "bg-gradient-to-r from-blue-700 via-blue-600 to-sky-600 text-white",
    headerTextLight: false,
    ringClass: "ring-blue-500/80 border-blue-400",
    accentColor: "#2563eb",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #3b82f6, #1d4ed8)",
      accent: "#2563eb",
      accentDark: "#60a5fa",
      accentSubtle: "rgba(37, 99, 235, 0.12)",
      canvasLight: "rgba(239, 246, 255, 0.55)",
      canvasDark: "rgba(30, 58, 138, 0.14)",
    }),
  },
  {
    key: "berry",
    labelKey: "messages.theme_berry",
    swatchBackground: "linear-gradient(135deg, #7c3aed, #db2777)",
    headerBgClass:
      "bg-gradient-to-r from-violet-700 via-fuchsia-600 to-pink-600 text-white",
    headerTextLight: false,
    ringClass: "ring-fuchsia-500/80 border-fuchsia-400",
    accentColor: "#9333ea",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #a855f7, #db2777)",
      accent: "#9333ea",
      accentDark: "#e879f9",
      accentSubtle: "rgba(147, 51, 234, 0.12)",
      canvasLight: "rgba(250, 245, 255, 0.65)",
      canvasDark: "rgba(88, 28, 135, 0.16)",
    }),
  },
  {
    key: "sunset",
    labelKey: "messages.theme_sunset",
    swatchBackground: "linear-gradient(135deg, #ea580c, #e11d48)",
    headerBgClass:
      "bg-gradient-to-r from-orange-600 via-rose-600 to-pink-600 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-500/80 border-orange-400",
    accentColor: "#ea580c",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #f97316, #e11d48)",
      accent: "#ea580c",
      accentDark: "#fb923c",
      accentSubtle: "rgba(234, 88, 12, 0.12)",
      canvasLight: "rgba(255, 247, 237, 0.65)",
      canvasDark: "rgba(124, 45, 18, 0.16)",
    }),
  },
  {
    key: "ocean",
    labelKey: "messages.theme_ocean",
    swatchBackground: "linear-gradient(135deg, #0284c7, #0d9488)",
    headerBgClass:
      "bg-gradient-to-r from-sky-700 via-cyan-600 to-teal-600 text-white",
    headerTextLight: false,
    ringClass: "ring-cyan-500/80 border-cyan-400",
    accentColor: "#0284c7",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #0ea5e9, #0f766e)",
      accent: "#0284c7",
      accentDark: "#38bdf8",
      accentSubtle: "rgba(2, 132, 199, 0.12)",
      canvasLight: "rgba(236, 254, 255, 0.65)",
      canvasDark: "rgba(22, 78, 99, 0.18)",
    }),
  },
  {
    key: "emerald",
    labelKey: "messages.theme_emerald",
    swatchBackground: "linear-gradient(135deg, #059669, #15803d)",
    headerBgClass:
      "bg-gradient-to-r from-emerald-700 via-emerald-600 to-green-600 text-white",
    headerTextLight: false,
    ringClass: "ring-emerald-500/80 border-emerald-400",
    accentColor: "#059669",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #10b981, #047857)",
      accent: "#059669",
      accentDark: "#34d399",
      accentSubtle: "rgba(5, 150, 105, 0.12)",
      canvasLight: "rgba(236, 253, 245, 0.65)",
      canvasDark: "rgba(6, 78, 59, 0.18)",
    }),
  },
  {
    key: "rose",
    labelKey: "messages.theme_rose",
    swatchBackground: "linear-gradient(135deg, #e11d48, #f43f5e)",
    headerBgClass:
      "bg-gradient-to-r from-rose-700 via-rose-600 to-pink-500 text-white",
    headerTextLight: false,
    ringClass: "ring-rose-500/80 border-rose-400",
    accentColor: "#e11d48",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #f43f5e, #be123c)",
      accent: "#e11d48",
      accentDark: "#fb7185",
      accentSubtle: "rgba(225, 29, 72, 0.12)",
      canvasLight: "rgba(255, 241, 242, 0.65)",
      canvasDark: "rgba(136, 19, 55, 0.16)",
    }),
  },
  {
    key: "amber",
    labelKey: "messages.theme_amber",
    swatchBackground: "linear-gradient(135deg, #d97706, #b45309)",
    headerBgClass:
      "bg-gradient-to-r from-amber-700 via-amber-600 to-orange-500 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-500/80 border-amber-400",
    accentColor: "#b45309",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #d97706, #b45309)",
      accent: "#b45309",
      accentDark: "#fbbf24",
      accentSubtle: "rgba(217, 119, 6, 0.12)",
      canvasLight: "rgba(255, 251, 235, 0.7)",
      canvasDark: "rgba(120, 53, 15, 0.16)",
    }),
  },
  {
    key: "lavender",
    labelKey: "messages.theme_lavender",
    swatchBackground: "linear-gradient(135deg, #6366f1, #8b5cf6)",
    headerBgClass:
      "bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-500 text-white",
    headerTextLight: false,
    ringClass: "ring-indigo-500/80 border-indigo-400",
    accentColor: "#6366f1",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #818cf8, #6d28d9)",
      accent: "#6366f1",
      accentDark: "#a5b4fc",
      accentSubtle: "rgba(99, 102, 241, 0.12)",
      canvasLight: "rgba(238, 242, 255, 0.65)",
      canvasDark: "rgba(49, 46, 129, 0.18)",
    }),
  },
  {
    key: "aurora",
    labelKey: "messages.theme_aurora",
    swatchBackground: "linear-gradient(135deg, #0d9488, #4f46e5)",
    headerBgClass:
      "bg-gradient-to-r from-teal-700 via-cyan-700 to-indigo-700 text-white",
    headerTextLight: false,
    ringClass: "ring-teal-400/80 border-indigo-400",
    accentColor: "#0d9488",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #14b8a6, #4338ca)",
      accent: "#0f766e",
      accentDark: "#2dd4bf",
      accentSubtle: "rgba(13, 148, 136, 0.12)",
      canvasLight: "rgba(240, 253, 250, 0.65)",
      canvasDark: "rgba(19, 78, 74, 0.18)",
    }),
  },
  {
    key: "midnight",
    labelKey: "messages.theme_midnight",
    swatchBackground: "linear-gradient(135deg, #0f172a, #334155)",
    headerBgClass:
      "bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white",
    headerTextLight: false,
    ringClass: "ring-slate-500/80 border-slate-400",
    accentColor: "#334155",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #334155, #0f172a)",
      bubbleBgDark: "linear-gradient(180deg, #475569, #1e293b)",
      accent: "#334155",
      accentDark: "#94a3b8",
      accentSubtle: "rgba(51, 65, 85, 0.12)",
      canvasLight: "rgba(241, 245, 249, 0.7)",
      canvasDark: "rgba(15, 23, 42, 0.35)",
    }),
  },
  {
    key: "cherry",
    labelKey: "messages.theme_cherry",
    swatchBackground: "linear-gradient(135deg, #be123c, #7f1d1d)",
    headerBgClass:
      "bg-gradient-to-r from-red-900 via-rose-800 to-red-700 text-white",
    headerTextLight: false,
    ringClass: "ring-red-600/80 border-red-400",
    accentColor: "#b91c1c",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #dc2626, #991b1b)",
      accent: "#b91c1c",
      accentDark: "#f87171",
      accentSubtle: "rgba(185, 28, 28, 0.12)",
      canvasLight: "rgba(254, 242, 242, 0.65)",
      canvasDark: "rgba(127, 29, 29, 0.18)",
    }),
  },
  {
    key: "mint",
    labelKey: "messages.theme_mint",
    swatchBackground: "linear-gradient(135deg, #16a34a, #0d9488)",
    headerBgClass:
      "bg-gradient-to-r from-green-600 via-emerald-600 to-teal-600 text-white",
    headerTextLight: false,
    ringClass: "ring-green-500/80 border-teal-400",
    accentColor: "#15803d",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #22c55e, #0d9488)",
      accent: "#15803d",
      accentDark: "#4ade80",
      accentSubtle: "rgba(22, 163, 74, 0.12)",
      canvasLight: "rgba(240, 253, 244, 0.65)",
      canvasDark: "rgba(20, 83, 45, 0.16)",
    }),
  },
  {
    key: "peach",
    labelKey: "messages.theme_peach",
    swatchBackground: "linear-gradient(135deg, #f97316, #ec4899)",
    headerBgClass:
      "bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-400/80 border-pink-300",
    accentColor: "#ea580c",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #fb923c, #ec4899)",
      accent: "#e11d48",
      accentDark: "#fda4af",
      accentSubtle: "rgba(244, 63, 94, 0.12)",
      canvasLight: "rgba(255, 245, 242, 0.7)",
      canvasDark: "rgba(136, 19, 55, 0.15)",
    }),
  },
  {
    key: "monochrome",
    labelKey: "messages.theme_monochrome",
    swatchBackground: "linear-gradient(135deg, #3f3f46, #18181b)",
    headerBgClass:
      "bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-200 text-zinc-900 dark:from-zinc-900 dark:via-zinc-800 dark:to-zinc-900 dark:text-zinc-100",
    headerTextLight: true,
    ringClass: "ring-zinc-400/80 border-zinc-400",
    accentColor: "#3f3f46",
    cssVars: makeThemeVars({
      bubbleBg: "linear-gradient(180deg, #3f3f46, #18181b)",
      bubbleFg: "#fafafa",
      bubbleBgDark: "linear-gradient(180deg, #e4e4e7, #d4d4d8)",
      bubbleFgDark: "#18181b",
      accent: "#3f3f46",
      accentDark: "#d4d4d8",
      accentSubtle: "rgba(113, 113, 122, 0.14)",
      canvasLight: "rgba(244, 244, 245, 0.65)",
      canvasDark: "rgba(39, 39, 42, 0.28)",
    }),
  },
];

const THEME_BY_KEY = new Map(CHAT_THEMES.map((t) => [t.key, t]));

export function getChatTheme(
  themeKey: string | null | undefined,
): ChatThemeSpec | null {
  if (!themeKey) return null;
  return THEME_BY_KEY.get(themeKey) ?? null;
}
