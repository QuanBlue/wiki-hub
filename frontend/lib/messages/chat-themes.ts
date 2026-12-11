import type { CSSProperties } from "react";

export type ChatThemeCategory =
  | "core"
  | "pride_festive"
  | "nature_mood"
  | "tech_minimal";

export const CHAT_THEME_CATEGORIES: readonly ChatThemeCategory[] = [
  "core",
  "pride_festive",
  "nature_mood",
  "tech_minimal",
];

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
  | "monochrome"
  | "pride"
  | "tet"
  | "christmas"
  | "halloween"
  | "midautumn"
  | "cosmos"
  | "sakura"
  | "coral"
  | "matcha"
  | "coffee"
  | "gold"
  | "cyberpunk";

export interface ChatThemeSpec {
  key: ChatThemePattern;
  pattern: ChatThemePattern;
  category: ChatThemeCategory;
  labelKey: string;
  quickEmoji: string;
  swatchBackground: string;
  headerBgClass: string;
  headerTextLight: boolean;
  ringClass: string;
  accentColor: string;
  cssVars: CSSProperties;
}

function makeThemeVars(opts: {
  headerBg?: string;
  headerBgDark?: string;
  bubbleBg: string;
  bubbleFg?: string;
  bubbleBgDark: string;
  bubbleFgDark?: string;
  accent: string;
  accentDark: string;
  accentSubtle: string;
  canvasLight: string;
  canvasDark: string;
  composerBg?: string;
  composerBgDark?: string;
}): CSSProperties {
  return {
    ...(opts.headerBg ? { "--wh-chat-header-bg": opts.headerBg } : {}),
    ...(opts.headerBgDark
      ? { "--wh-chat-header-bg-dark": opts.headerBgDark }
      : {}),
    "--wh-chat-bubble-bg": opts.bubbleBg,
    "--wh-chat-bubble-fg": opts.bubbleFg ?? "#ffffff",
    "--wh-chat-bubble-bg-dark": opts.bubbleBgDark,
    "--wh-chat-bubble-fg-dark": opts.bubbleFgDark ?? opts.bubbleFg ?? "#ffffff",
    "--wh-chat-accent": opts.accent,
    "--wh-chat-accent-dark": opts.accentDark,
    "--wh-chat-accent-subtle": opts.accentSubtle,
    "--wh-chat-canvas-light": opts.canvasLight,
    "--wh-chat-canvas-dark": opts.canvasDark,
    ...(opts.composerBg ? { "--wh-chat-composer-bg": opts.composerBg } : {}),
    ...(opts.composerBgDark
      ? { "--wh-chat-composer-bg-dark": opts.composerBgDark }
      : {}),
  } as CSSProperties;
}

export const CHAT_THEMES: readonly ChatThemeSpec[] = [
  {
    key: "classic",
    pattern: "classic",
    category: "core",
    labelKey: "messages.theme_classic",
    quickEmoji: "👍",
    swatchBackground: "#2563eb",
    headerBgClass: "bg-blue-600 dark:bg-blue-950 text-white",
    headerTextLight: false,
    ringClass: "ring-blue-500/80 border-blue-400",
    accentColor: "#2563eb",
    cssVars: makeThemeVars({
      bubbleBg: "#2563eb",
      bubbleBgDark: "#1d4ed8",
      accent: "#2563eb",
      accentDark: "#60a5fa",
      accentSubtle: "rgba(37, 99, 235, 0.12)",
      canvasLight: "#f4f8ff",
      canvasDark: "rgba(30, 58, 138, 0.24)",
    }),
  },
  {
    key: "berry",
    pattern: "berry",
    category: "core",
    labelKey: "messages.theme_berry",
    quickEmoji: "🫐",
    swatchBackground: "#9333ea",
    headerBgClass: "bg-purple-700 dark:bg-purple-950 text-white",
    headerTextLight: false,
    ringClass: "ring-purple-500/80 border-purple-400",
    accentColor: "#9333ea",
    cssVars: makeThemeVars({
      bubbleBg: "#9333ea",
      bubbleBgDark: "#7e22ce",
      accent: "#9333ea",
      accentDark: "#d8b4fe",
      accentSubtle: "rgba(147, 51, 234, 0.12)",
      canvasLight: "#faf5ff",
      canvasDark: "rgba(88, 28, 135, 0.26)",
    }),
  },
  {
    key: "ocean",
    pattern: "ocean",
    category: "core",
    labelKey: "messages.theme_ocean",
    quickEmoji: "🌊",
    swatchBackground: "#0284c7",
    headerBgClass: "bg-sky-700 dark:bg-sky-950 text-white",
    headerTextLight: false,
    ringClass: "ring-sky-500/80 border-sky-400",
    accentColor: "#0284c7",
    cssVars: makeThemeVars({
      bubbleBg: "#0284c7",
      bubbleBgDark: "#0369a1",
      accent: "#0284c7",
      accentDark: "#38bdf8",
      accentSubtle: "rgba(2, 132, 199, 0.12)",
      canvasLight: "#f0f9ff",
      canvasDark: "rgba(12, 74, 110, 0.28)",
    }),
  },
  {
    key: "emerald",
    pattern: "emerald",
    category: "core",
    labelKey: "messages.theme_emerald",
    quickEmoji: "🌿",
    swatchBackground: "#059669",
    headerBgClass: "bg-emerald-700 dark:bg-emerald-950 text-white",
    headerTextLight: false,
    ringClass: "ring-emerald-500/80 border-emerald-400",
    accentColor: "#059669",
    cssVars: makeThemeVars({
      bubbleBg: "#059669",
      bubbleBgDark: "#047857",
      accent: "#059669",
      accentDark: "#34d399",
      accentSubtle: "rgba(5, 150, 105, 0.12)",
      canvasLight: "#f0fdf7",
      canvasDark: "rgba(6, 78, 59, 0.28)",
    }),
  },
  {
    key: "rose",
    pattern: "rose",
    category: "core",
    labelKey: "messages.theme_rose",
    quickEmoji: "❤️",
    swatchBackground: "#e11d48",
    headerBgClass: "bg-rose-600 dark:bg-rose-950 text-white",
    headerTextLight: false,
    ringClass: "ring-rose-500/80 border-rose-400",
    accentColor: "#e11d48",
    cssVars: makeThemeVars({
      bubbleBg: "#e11d48",
      bubbleBgDark: "#be123c",
      accent: "#e11d48",
      accentDark: "#fb7185",
      accentSubtle: "rgba(225, 29, 72, 0.12)",
      canvasLight: "#fff1f2",
      canvasDark: "rgba(136, 19, 55, 0.26)",
    }),
  },
  {
    key: "amber",
    pattern: "amber",
    category: "core",
    labelKey: "messages.theme_amber",
    quickEmoji: "🍯",
    swatchBackground: "#d97706",
    headerBgClass: "bg-amber-600 dark:bg-amber-950 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-500/80 border-amber-400",
    accentColor: "#b45309",
    cssVars: makeThemeVars({
      bubbleBg: "#d97706",
      bubbleBgDark: "#b45309",
      accent: "#b45309",
      accentDark: "#fbbf24",
      accentSubtle: "rgba(217, 119, 6, 0.12)",
      canvasLight: "#fffbeb",
      canvasDark: "rgba(120, 53, 15, 0.26)",
    }),
  },
  {
    key: "lavender",
    pattern: "lavender",
    category: "core",
    labelKey: "messages.theme_lavender",
    quickEmoji: "💜",
    swatchBackground: "#6366f1",
    headerBgClass: "bg-indigo-600 dark:bg-indigo-950 text-white",
    headerTextLight: false,
    ringClass: "ring-indigo-500/80 border-indigo-400",
    accentColor: "#6366f1",
    cssVars: makeThemeVars({
      bubbleBg: "#6366f1",
      bubbleBgDark: "#4f46e5",
      accent: "#6366f1",
      accentDark: "#a5b4fc",
      accentSubtle: "rgba(99, 102, 241, 0.12)",
      canvasLight: "#eef2ff",
      canvasDark: "rgba(49, 46, 129, 0.28)",
    }),
  },
  {
    key: "cherry",
    pattern: "cherry",
    category: "core",
    labelKey: "messages.theme_cherry",
    quickEmoji: "🍒",
    swatchBackground: "#b91c1c",
    headerBgClass: "bg-red-800 dark:bg-red-950 text-white",
    headerTextLight: false,
    ringClass: "ring-red-600/80 border-red-400",
    accentColor: "#b91c1c",
    cssVars: makeThemeVars({
      bubbleBg: "#b91c1c",
      bubbleBgDark: "#991b1b",
      accent: "#b91c1c",
      accentDark: "#f87171",
      accentSubtle: "rgba(185, 28, 28, 0.12)",
      canvasLight: "#fef2f2",
      canvasDark: "rgba(127, 29, 29, 0.28)",
    }),
  },
  {
    key: "pride",
    pattern: "pride",
    category: "pride_festive",
    labelKey: "messages.theme_pride",
    quickEmoji: "🏳️‍🌈",
    swatchBackground:
      "linear-gradient(135deg, #e40303 0%, #ff8c00 20%, #ffd400 40%, #008026 60%, #24408e 80%, #732982 100%)",
    headerBgClass:
      "wh-chat-header bg-purple-800 dark:bg-purple-950 text-white",
    headerTextLight: false,
    ringClass: "ring-fuchsia-500/80 border-pink-400",
    accentColor: "#7c3aed",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(90deg, #b91c1c 0%, #c2410c 22%, #a16207 40%, #15803d 58%, #1d4ed8 78%, #6d28d9 100%)",
      headerBgDark:
        "linear-gradient(90deg, #7f1d1d 0%, #7c2d12 22%, #713f12 40%, #14532d 58%, #1e3a8a 78%, #4c1d95 100%)",
      bubbleBg:
        "linear-gradient(135deg, #db2777 0%, #7c3aed 52%, #2563eb 100%)",
      bubbleBgDark:
        "linear-gradient(135deg, #be185d 0%, #6d28d9 52%, #1d4ed8 100%)",
      accent: "#7c3aed",
      accentDark: "#e879f9",
      accentSubtle: "rgba(124, 58, 237, 0.13)",
      canvasLight:
        "linear-gradient(155deg, #fff1f2 0%, #fffbeb 28%, #f0fdf4 56%, #eff6ff 80%, #faf5ff 100%)",
      canvasDark:
        "linear-gradient(155deg, rgba(131, 24, 67, 0.28) 0%, rgba(120, 53, 15, 0.22) 28%, rgba(6, 78, 59, 0.24) 56%, rgba(30, 58, 138, 0.28) 80%, rgba(88, 28, 135, 0.30) 100%)",
      composerBg:
        "linear-gradient(90deg, rgba(255, 241, 242, 0.72) 0%, rgba(255, 251, 235, 0.72) 33%, rgba(240, 253, 244, 0.72) 66%, rgba(250, 245, 255, 0.76) 100%)",
      composerBgDark:
        "linear-gradient(90deg, rgba(131, 24, 67, 0.22) 0%, rgba(30, 58, 138, 0.22) 50%, rgba(88, 28, 135, 0.26) 100%)",
    }),
  },
  {
    key: "tet",
    pattern: "tet",
    category: "pride_festive",
    labelKey: "messages.theme_tet",
    quickEmoji: "🧧",
    swatchBackground: "linear-gradient(135deg, #dc2626 0%, #d97706 100%)",
    headerBgClass: "wh-chat-header bg-red-700 dark:bg-red-950 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-400/85 border-red-400",
    accentColor: "#b91c1c",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #991b1b 0%, #b91c1c 62%, #b45309 100%)",
      headerBgDark:
        "linear-gradient(95deg, #450a0a 0%, #7f1d1d 65%, #78350f 100%)",
      bubbleBg: "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)",
      bubbleBgDark: "linear-gradient(135deg, #991b1b 0%, #b45309 100%)",
      accent: "#b91c1c",
      accentDark: "#fbbf24",
      accentSubtle: "rgba(185, 28, 28, 0.12)",
      canvasLight: "linear-gradient(180deg, #fff5f5 0%, #fffbeb 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(127, 29, 29, 0.30) 0%, rgba(120, 53, 15, 0.24) 100%)",
    }),
  },
  {
    key: "christmas",
    pattern: "christmas",
    category: "pride_festive",
    labelKey: "messages.theme_christmas",
    quickEmoji: "🎄",
    swatchBackground: "linear-gradient(135deg, #15803d 0%, #b91c1c 100%)",
    headerBgClass:
      "wh-chat-header bg-emerald-800 dark:bg-emerald-950 text-white",
    headerTextLight: false,
    ringClass: "ring-emerald-400/85 border-red-300",
    accentColor: "#15803d",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #14532d 0%, #166534 68%, #991b1b 100%)",
      headerBgDark:
        "linear-gradient(95deg, #052e16 0%, #14532d 68%, #7f1d1d 100%)",
      bubbleBg: "#15803d",
      bubbleBgDark: "#166534",
      accent: "#15803d",
      accentDark: "#4ade80",
      accentSubtle: "rgba(21, 128, 61, 0.12)",
      canvasLight: "linear-gradient(180deg, #f0fdf4 0%, #fef2f2 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(6, 78, 59, 0.30) 0%, rgba(127, 29, 29, 0.22) 100%)",
    }),
  },
  {
    key: "halloween",
    pattern: "halloween",
    category: "pride_festive",
    labelKey: "messages.theme_halloween",
    quickEmoji: "🎃",
    swatchBackground: "linear-gradient(135deg, #4c1d95 0%, #ea580c 100%)",
    headerBgClass:
      "wh-chat-header bg-violet-950 dark:bg-violet-950 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-400/85 border-violet-400",
    accentColor: "#7c3aed",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #2e1065 0%, #4c1d95 62%, #c2410c 100%)",
      headerBgDark:
        "linear-gradient(95deg, #1e1b4b 0%, #3b0764 65%, #9a3412 100%)",
      bubbleBg: "linear-gradient(135deg, #6d28d9 0%, #c2410c 100%)",
      bubbleBgDark: "linear-gradient(135deg, #5b21b6 0%, #9a3412 100%)",
      accent: "#7c3aed",
      accentDark: "#fb923c",
      accentSubtle: "rgba(124, 58, 237, 0.13)",
      canvasLight: "linear-gradient(180deg, #f5f3ff 0%, #fff7ed 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(59, 7, 100, 0.32) 0%, rgba(124, 45, 18, 0.24) 100%)",
    }),
  },
  {
    key: "midautumn",
    pattern: "midautumn",
    category: "pride_festive",
    labelKey: "messages.theme_midautumn",
    quickEmoji: "🏮",
    swatchBackground: "linear-gradient(135deg, #1e3a8a 0%, #d97706 100%)",
    headerBgClass:
      "wh-chat-header bg-indigo-900 dark:bg-indigo-950 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-300/85 border-indigo-400",
    accentColor: "#b45309",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #1e1b4b 0%, #312e81 62%, #b45309 100%)",
      headerBgDark:
        "linear-gradient(95deg, #0f172a 0%, #1e1b4b 65%, #78350f 100%)",
      bubbleBg: "#b45309",
      bubbleBgDark: "#a16207",
      accent: "#b45309",
      accentDark: "#fcd34d",
      accentSubtle: "rgba(180, 83, 9, 0.12)",
      canvasLight: "linear-gradient(180deg, #eef2ff 0%, #fffbeb 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(30, 27, 75, 0.34) 0%, rgba(120, 53, 15, 0.24) 100%)",
    }),
  },
  {
    key: "sunset",
    pattern: "sunset",
    category: "nature_mood",
    labelKey: "messages.theme_sunset",
    quickEmoji: "🌅",
    swatchBackground: "#ea580c",
    headerBgClass: "bg-orange-600 dark:bg-orange-950 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-500/80 border-orange-400",
    accentColor: "#ea580c",
    cssVars: makeThemeVars({
      bubbleBg: "#ea580c",
      bubbleBgDark: "#c2410c",
      accent: "#ea580c",
      accentDark: "#fb923c",
      accentSubtle: "rgba(234, 88, 12, 0.12)",
      canvasLight: "#fff7ed",
      canvasDark: "rgba(124, 45, 18, 0.26)",
    }),
  },
  {
    key: "aurora",
    pattern: "aurora",
    category: "nature_mood",
    labelKey: "messages.theme_aurora",
    quickEmoji: "🏔️",
    swatchBackground: "#0f766e",
    headerBgClass: "bg-teal-700 dark:bg-teal-950 text-white",
    headerTextLight: false,
    ringClass: "ring-teal-500/80 border-teal-400",
    accentColor: "#0f766e",
    cssVars: makeThemeVars({
      bubbleBg: "#0f766e",
      bubbleBgDark: "#0f766e",
      accent: "#0f766e",
      accentDark: "#2dd4bf",
      accentSubtle: "rgba(13, 148, 136, 0.12)",
      canvasLight: "#f0fdfa",
      canvasDark: "rgba(19, 78, 74, 0.28)",
    }),
  },
  {
    key: "mint",
    pattern: "mint",
    category: "nature_mood",
    labelKey: "messages.theme_mint",
    quickEmoji: "🍃",
    swatchBackground: "#16a34a",
    headerBgClass: "bg-green-600 dark:bg-green-950 text-white",
    headerTextLight: false,
    ringClass: "ring-green-500/80 border-green-400",
    accentColor: "#15803d",
    cssVars: makeThemeVars({
      bubbleBg: "#16a34a",
      bubbleBgDark: "#15803d",
      accent: "#15803d",
      accentDark: "#4ade80",
      accentSubtle: "rgba(22, 163, 74, 0.12)",
      canvasLight: "#f0fdf4",
      canvasDark: "rgba(20, 83, 45, 0.26)",
    }),
  },
  {
    key: "peach",
    pattern: "peach",
    category: "nature_mood",
    labelKey: "messages.theme_peach",
    quickEmoji: "🍑",
    swatchBackground: "#f97316",
    headerBgClass: "bg-orange-500 dark:bg-orange-950 text-white",
    headerTextLight: false,
    ringClass: "ring-orange-400/80 border-orange-300",
    accentColor: "#e11d48",
    cssVars: makeThemeVars({
      bubbleBg: "#f97316",
      bubbleBgDark: "#c2410c",
      accent: "#ea580c",
      accentDark: "#fdba74",
      accentSubtle: "rgba(249, 115, 22, 0.12)",
      canvasLight: "#fff5f2",
      canvasDark: "rgba(154, 52, 18, 0.25)",
    }),
  },
  {
    key: "cosmos",
    pattern: "cosmos",
    category: "nature_mood",
    labelKey: "messages.theme_cosmos",
    quickEmoji: "🌌",
    swatchBackground: "linear-gradient(135deg, #1e1b4b 0%, #7c3aed 100%)",
    headerBgClass:
      "wh-chat-header bg-indigo-950 dark:bg-indigo-950 text-white",
    headerTextLight: false,
    ringClass: "ring-violet-400/80 border-indigo-400",
    accentColor: "#4f46e5",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #1e1b4b 0%, #312e81 55%, #581c87 100%)",
      headerBgDark:
        "linear-gradient(95deg, #0f172a 0%, #1e1b4b 58%, #3b0764 100%)",
      bubbleBg: "linear-gradient(135deg, #4338ca 0%, #7c3aed 100%)",
      bubbleBgDark: "linear-gradient(135deg, #3730a3 0%, #6d28d9 100%)",
      accent: "#4f46e5",
      accentDark: "#a78bfa",
      accentSubtle: "rgba(79, 70, 229, 0.13)",
      canvasLight: "linear-gradient(180deg, #eef2ff 0%, #f5f3ff 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(30, 27, 75, 0.38) 0%, rgba(59, 7, 100, 0.32) 100%)",
    }),
  },
  {
    key: "sakura",
    pattern: "sakura",
    category: "nature_mood",
    labelKey: "messages.theme_sakura",
    quickEmoji: "🌸",
    swatchBackground: "linear-gradient(135deg, #db2777 0%, #f472b6 100%)",
    headerBgClass: "wh-chat-header bg-pink-700 dark:bg-pink-950 text-white",
    headerTextLight: false,
    ringClass: "ring-pink-400/80 border-pink-300",
    accentColor: "#db2777",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #be185d 0%, #db2777 62%, #e11d48 100%)",
      headerBgDark:
        "linear-gradient(95deg, #500724 0%, #831843 62%, #881337 100%)",
      bubbleBg: "linear-gradient(135deg, #db2777 0%, #e11d48 100%)",
      bubbleBgDark: "linear-gradient(135deg, #be185d 0%, #9f1239 100%)",
      accent: "#db2777",
      accentDark: "#f472b6",
      accentSubtle: "rgba(219, 39, 119, 0.12)",
      canvasLight: "linear-gradient(180deg, #fdf2f8 0%, #fff1f2 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(131, 24, 67, 0.28) 0%, rgba(136, 19, 55, 0.22) 100%)",
    }),
  },
  {
    key: "coral",
    pattern: "coral",
    category: "nature_mood",
    labelKey: "messages.theme_coral",
    quickEmoji: "🪸",
    swatchBackground: "linear-gradient(135deg, #e11d48 0%, #0d9488 100%)",
    headerBgClass: "wh-chat-header bg-rose-700 dark:bg-rose-950 text-white",
    headerTextLight: false,
    ringClass: "ring-rose-400/80 border-teal-300",
    accentColor: "#e11d48",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #be123c 0%, #e11d48 54%, #0f766e 100%)",
      headerBgDark:
        "linear-gradient(95deg, #881337 0%, #9f1239 54%, #115e59 100%)",
      bubbleBg: "linear-gradient(135deg, #e11d48 0%, #ea580c 100%)",
      bubbleBgDark: "linear-gradient(135deg, #be123c 0%, #c2410c 100%)",
      accent: "#e11d48",
      accentDark: "#fda4af",
      accentSubtle: "rgba(225, 29, 72, 0.12)",
      canvasLight: "linear-gradient(180deg, #fff1f2 0%, #f0fdfa 100%)",
      canvasDark:
        "linear-gradient(180deg, rgba(136, 19, 55, 0.26) 0%, rgba(19, 78, 74, 0.24) 100%)",
    }),
  },
  {
    key: "matcha",
    pattern: "matcha",
    category: "nature_mood",
    labelKey: "messages.theme_matcha",
    quickEmoji: "🍵",
    swatchBackground: "linear-gradient(135deg, #4d7c0f 0%, #15803d 100%)",
    headerBgClass: "wh-chat-header bg-lime-800 dark:bg-lime-950 text-white",
    headerTextLight: false,
    ringClass: "ring-lime-500/80 border-lime-400",
    accentColor: "#4d7c0f",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #365314 0%, #4d7c0f 65%, #15803d 100%)",
      headerBgDark:
        "linear-gradient(95deg, #1a2e05 0%, #365314 65%, #14532d 100%)",
      bubbleBg: "#4d7c0f",
      bubbleBgDark: "#3f6212",
      accent: "#4d7c0f",
      accentDark: "#a3e635",
      accentSubtle: "rgba(77, 124, 15, 0.12)",
      canvasLight: "#f7fee7",
      canvasDark: "rgba(54, 83, 20, 0.28)",
    }),
  },
  {
    key: "coffee",
    pattern: "coffee",
    category: "nature_mood",
    labelKey: "messages.theme_coffee",
    quickEmoji: "☕",
    swatchBackground: "linear-gradient(135deg, #78350f 0%, #b45309 100%)",
    headerBgClass: "wh-chat-header bg-amber-900 dark:bg-stone-950 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-600/80 border-amber-400",
    accentColor: "#78350f",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #451a03 0%, #78350f 70%, #92400e 100%)",
      headerBgDark:
        "linear-gradient(95deg, #1c1917 0%, #451a03 70%, #78350f 100%)",
      bubbleBg: "#78350f",
      bubbleBgDark: "#92400e",
      accent: "#78350f",
      accentDark: "#f59e0b",
      accentSubtle: "rgba(120, 53, 15, 0.12)",
      canvasLight: "#fdf8f3",
      canvasDark: "rgba(69, 26, 3, 0.30)",
    }),
  },
  {
    key: "midnight",
    pattern: "midnight",
    category: "tech_minimal",
    labelKey: "messages.theme_midnight",
    quickEmoji: "🌙",
    swatchBackground: "#1e293b",
    headerBgClass: "bg-slate-900 dark:bg-slate-950 text-white",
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
    key: "monochrome",
    pattern: "monochrome",
    category: "tech_minimal",
    labelKey: "messages.theme_monochrome",
    quickEmoji: "🖤",
    swatchBackground: "#27272a",
    headerBgClass:
      "bg-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100",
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
      canvasDark: "rgba(39, 39, 42, 0.35)",
    }),
  },
  {
    key: "gold",
    pattern: "gold",
    category: "tech_minimal",
    labelKey: "messages.theme_gold",
    quickEmoji: "✨",
    swatchBackground: "linear-gradient(135deg, #92400e 0%, #eab308 100%)",
    headerBgClass: "wh-chat-header bg-amber-800 dark:bg-amber-950 text-white",
    headerTextLight: false,
    ringClass: "ring-amber-400/85 border-yellow-300",
    accentColor: "#a16207",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #78350f 0%, #a16207 60%, #b45309 100%)",
      headerBgDark:
        "linear-gradient(95deg, #451a03 0%, #713f12 60%, #78350f 100%)",
      bubbleBg: "linear-gradient(135deg, #92400e 0%, #b45309 100%)",
      bubbleBgDark: "linear-gradient(135deg, #854d0e 0%, #a16207 100%)",
      accent: "#a16207",
      accentDark: "#facc15",
      accentSubtle: "rgba(161, 98, 7, 0.12)",
      canvasLight: "#fefce8",
      canvasDark: "rgba(113, 63, 18, 0.28)",
    }),
  },
  {
    key: "cyberpunk",
    pattern: "cyberpunk",
    category: "tech_minimal",
    labelKey: "messages.theme_cyberpunk",
    quickEmoji: "⚡",
    swatchBackground: "linear-gradient(135deg, #6d28d9 0%, #06b6d4 100%)",
    headerBgClass:
      "wh-chat-header bg-violet-900 dark:bg-violet-950 text-white",
    headerTextLight: false,
    ringClass: "ring-cyan-400/85 border-fuchsia-400",
    accentColor: "#6d28d9",
    cssVars: makeThemeVars({
      headerBg:
        "linear-gradient(95deg, #3b0764 0%, #6d28d9 52%, #0e7490 100%)",
      headerBgDark:
        "linear-gradient(95deg, #1e1b4b 0%, #4c1d95 52%, #155e75 100%)",
      bubbleBg: "linear-gradient(135deg, #7c3aed 0%, #0891b2 100%)",
      bubbleBgDark: "linear-gradient(135deg, #6d28d9 0%, #0e7490 100%)",
      accent: "#6d28d9",
      accentDark: "#22d3ee",
      accentSubtle: "rgba(109, 40, 217, 0.13)",
      canvasLight: "linear-gradient(155deg, #faf5ff 0%, #ecfeff 100%)",
      canvasDark:
        "linear-gradient(155deg, rgba(59, 7, 100, 0.34) 0%, rgba(14, 116, 144, 0.28) 100%)",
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
