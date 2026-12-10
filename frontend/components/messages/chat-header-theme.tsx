"use client";

import type { LucideIcon } from "lucide-react";

import { EFFECT_BADGE } from "@/components/users/welcome-effect-badge";

export type HeaderMotifVariant =
  | "embers"
  | "matrix"
  | "rays"
  | "stars"
  | "petals"
  | "waves"
  | "snow"
  | "lanterns"
  | "hearts"
  | "leaves"
  | "grid";

export interface ChatHeaderTheme {
  effect: string;
  headerBgClass: string;
  decorClass: string;
  ringClass: string;
  motifVariant: HeaderMotifVariant;
  isLight?: boolean;
  mono?: boolean;
  Icon: LucideIcon;
  effectLabelKey: string;
}

interface PresetStyle {
  headerBgClass: string;
  decorClass: string;
  ringClass: string;
  motifVariant: HeaderMotifVariant;
  isLight?: boolean;
  mono?: boolean;
}

const PRESET_STYLES: Record<string, PresetStyle> = {
  phoenix: {
    headerBgClass: "bg-gradient-to-r from-red-950 via-orange-600 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_15%,rgba(254,240,138,0.4),transparent_55%)]",
    ringClass: "ring-orange-400/80 border-orange-300",
    motifVariant: "embers",
  },
  hacker: {
    headerBgClass: "bg-gradient-to-r from-zinc-950 via-emerald-950 to-zinc-900",
    decorClass:
      "bg-[radial-gradient(rgba(16,185,129,0.28)_1px,transparent_1px)] bg-[size:10px_10px]",
    ringClass: "ring-emerald-400/80 border-emerald-400",
    motifVariant: "matrix",
    mono: true,
  },
  admin: {
    headerBgClass: "bg-gradient-to-r from-amber-950 via-amber-700 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_80%_20%,rgba(253,230,138,0.4),transparent_55%)]",
    ringClass: "ring-amber-300/85 border-amber-300",
    motifVariant: "rays",
  },
  aurora: {
    headerBgClass: "bg-gradient-to-r from-slate-950 via-indigo-900 to-sky-700",
    decorClass:
      "bg-[radial-gradient(circle_at_78%_22%,rgba(56,189,248,0.35),transparent_55%)]",
    ringClass: "ring-sky-300/80 border-sky-300",
    motifVariant: "stars",
  },
  sakura: {
    headerBgClass: "bg-gradient-to-r from-rose-900 via-pink-600 to-pink-400",
    decorClass:
      "bg-[radial-gradient(circle_at_82%_20%,rgba(251,207,232,0.45),transparent_55%)]",
    ringClass: "ring-pink-300/85 border-pink-300",
    motifVariant: "petals",
  },
  fireworks: {
    headerBgClass:
      "bg-gradient-to-r from-slate-950 via-indigo-900 to-fuchsia-700",
    decorClass:
      "bg-[radial-gradient(circle_at_80%_25%,rgba(232,121,249,0.35),transparent_55%)]",
    ringClass: "ring-fuchsia-400/80 border-fuchsia-300",
    motifVariant: "stars",
  },
  ocean: {
    headerBgClass: "bg-gradient-to-r from-blue-950 via-sky-700 to-cyan-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_85%,rgba(103,232,249,0.35),transparent_55%)]",
    ringClass: "ring-cyan-300/85 border-cyan-300",
    motifVariant: "waves",
  },
  neon: {
    headerBgClass:
      "bg-gradient-to-r from-zinc-950 via-purple-900 to-fuchsia-600",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(34,211,238,0.35),transparent_50%)]",
    ringClass: "ring-fuchsia-400/85 border-cyan-300",
    motifVariant: "grid",
  },
  vice: {
    headerBgClass:
      "bg-gradient-to-r from-fuchsia-700 via-pink-500 to-orange-400",
    decorClass:
      "bg-[radial-gradient(circle_at_80%_20%,rgba(253,186,116,0.4),transparent_55%)]",
    ringClass: "ring-pink-300/85 border-orange-300",
    motifVariant: "rays",
  },
  storm: {
    headerBgClass: "bg-gradient-to-r from-slate-900 via-slate-700 to-indigo-900",
    decorClass:
      "bg-[radial-gradient(circle_at_75%_20%,rgba(167,139,250,0.35),transparent_55%)]",
    ringClass: "ring-violet-400/80 border-violet-300",
    motifVariant: "rays",
  },
  cosmos: {
    headerBgClass: "bg-gradient-to-r from-slate-950 via-indigo-900 to-purple-700",
    decorClass:
      "bg-[radial-gradient(circle_at_80%_25%,rgba(192,132,252,0.35),transparent_55%)]",
    ringClass: "ring-indigo-300/85 border-indigo-300",
    motifVariant: "stars",
  },
  snow: {
    headerBgClass: "bg-gradient-to-r from-blue-900 via-sky-600 to-sky-400",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(224,242,254,0.45),transparent_55%)]",
    ringClass: "ring-sky-200/90 border-sky-200",
    motifVariant: "snow",
  },
  lantern: {
    headerBgClass: "bg-gradient-to-r from-indigo-950 via-red-800 to-amber-600",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(252,211,77,0.4),transparent_55%)]",
    ringClass: "ring-amber-300/85 border-amber-300",
    motifVariant: "lanterns",
  },
  arcade: {
    headerBgClass: "bg-gradient-to-r from-indigo-950 via-violet-800 to-fuchsia-700",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(232,121,249,0.35),transparent_50%)]",
    ringClass: "ring-violet-400/85 border-fuchsia-300",
    motifVariant: "grid",
    mono: true,
  },
  koi: {
    headerBgClass: "bg-gradient-to-r from-teal-950 via-teal-700 to-cyan-600",
    decorClass:
      "bg-[radial-gradient(circle_at_82%_20%,rgba(251,146,60,0.35),transparent_55%)]",
    ringClass: "ring-teal-300/85 border-orange-300",
    motifVariant: "waves",
  },
  blockcraft: {
    headerBgClass: "bg-gradient-to-r from-stone-900 via-emerald-800 to-lime-600",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(190,242,100,0.3),transparent_55%)]",
    ringClass: "ring-lime-400/80 border-lime-300",
    motifVariant: "grid",
    mono: true,
  },
  platformer: {
    headerBgClass: "bg-gradient-to-r from-sky-800 via-sky-500 to-orange-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(253,224,71,0.4),transparent_55%)]",
    ringClass: "ring-yellow-300/85 border-yellow-300",
    motifVariant: "stars",
    mono: true,
  },
  racing: {
    headerBgClass: "bg-gradient-to-r from-zinc-900 via-red-700 to-red-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(254,202,202,0.3),transparent_55%)]",
    ringClass: "ring-red-400/85 border-red-300",
    motifVariant: "rays",
  },
  tet: {
    headerBgClass: "bg-gradient-to-r from-red-950 via-red-700 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_82%_20%,rgba(253,224,71,0.42),transparent_55%)]",
    ringClass: "ring-yellow-400/85 border-yellow-300",
    motifVariant: "lanterns",
  },
  halloween: {
    headerBgClass: "bg-gradient-to-r from-purple-950 via-violet-800 to-orange-600",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(251,146,60,0.38),transparent_55%)]",
    ringClass: "ring-orange-400/85 border-orange-300",
    motifVariant: "stars",
  },
  christmas: {
    headerBgClass: "bg-gradient-to-r from-green-950 via-emerald-800 to-red-700",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(254,202,202,0.32),transparent_55%)]",
    ringClass: "ring-emerald-300/85 border-red-300",
    motifVariant: "snow",
  },
  midautumn: {
    headerBgClass: "bg-gradient-to-r from-indigo-950 via-amber-800 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_82%_20%,rgba(254,240,138,0.42),transparent_55%)]",
    ringClass: "ring-amber-300/85 border-amber-300",
    motifVariant: "lanterns",
  },
  valentine: {
    headerBgClass: "bg-gradient-to-r from-rose-950 via-rose-700 to-pink-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(253,164,175,0.4),transparent_55%)]",
    ringClass: "ring-rose-300/85 border-rose-300",
    motifVariant: "hearts",
  },
  floral: {
    headerBgClass: "bg-gradient-to-r from-rose-900 via-pink-600 to-rose-400",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(251,207,232,0.42),transparent_55%)]",
    ringClass: "ring-pink-300/85 border-pink-300",
    motifVariant: "petals",
  },
  teachers: {
    headerBgClass: "bg-gradient-to-r from-teal-950 via-teal-700 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(252,211,77,0.35),transparent_55%)]",
    ringClass: "ring-amber-300/85 border-teal-300",
    motifVariant: "stars",
  },
  mensday: {
    headerBgClass: "bg-gradient-to-r from-slate-950 via-sky-800 to-cyan-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(103,232,249,0.35),transparent_55%)]",
    ringClass: "ring-cyan-300/85 border-cyan-300",
    motifVariant: "rays",
  },
  national: {
    headerBgClass: "bg-gradient-to-r from-red-950 via-red-700 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_82%_20%,rgba(253,224,71,0.42),transparent_55%)]",
    ringClass: "ring-yellow-400/85 border-red-300",
    motifVariant: "stars",
  },
  heritage: {
    headerBgClass: "bg-gradient-to-r from-stone-950 via-amber-800 to-amber-600",
    decorClass:
      "bg-[radial-gradient(circle_at_82%_20%,rgba(251,191,36,0.35),transparent_55%)]",
    ringClass: "ring-amber-400/80 border-amber-300",
    motifVariant: "rays",
  },
  lotus: {
    headerBgClass: "bg-gradient-to-r from-teal-950 via-pink-700 to-pink-400",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(251,207,232,0.4),transparent_55%)]",
    ringClass: "ring-pink-300/85 border-pink-300",
    motifVariant: "petals",
  },
  kids: {
    headerBgClass: "bg-gradient-to-r from-indigo-900 via-sky-500 to-orange-400",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(253,224,71,0.45),transparent_55%)]",
    ringClass: "ring-yellow-300/85 border-sky-300",
    motifVariant: "stars",
  },
  easter: {
    headerBgClass: "bg-gradient-to-r from-violet-950 via-purple-600 to-emerald-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(167,243,208,0.4),transparent_55%)]",
    ringClass: "ring-violet-300/85 border-emerald-300",
    motifVariant: "stars",
  },
  spring: {
    headerBgClass: "bg-gradient-to-r from-green-950 via-emerald-700 to-lime-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(217,249,157,0.4),transparent_55%)]",
    ringClass: "ring-green-300/85 border-lime-300",
    motifVariant: "leaves",
  },
  harvest: {
    headerBgClass: "bg-gradient-to-r from-amber-950 via-orange-700 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_20%,rgba(253,186,116,0.4),transparent_55%)]",
    ringClass: "ring-orange-300/85 border-amber-300",
    motifVariant: "leaves",
  },
  memorial: {
    headerBgClass: "bg-gradient-to-r from-stone-950 via-stone-800 to-amber-800",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(251,191,36,0.28),transparent_55%)]",
    ringClass: "ring-amber-400/75 border-amber-300",
    motifVariant: "embers",
  },
  pirate: {
    headerBgClass: "bg-gradient-to-r from-slate-900 via-sky-700 to-cyan-600",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(252,211,77,0.3),transparent_55%)]",
    ringClass: "ring-amber-300/85 border-sky-300",
    motifVariant: "waves",
  },
  ninja: {
    headerBgClass: "bg-gradient-to-r from-slate-950 via-slate-800 to-red-700",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(248,113,113,0.35),transparent_55%)]",
    ringClass: "ring-red-400/85 border-slate-300",
    motifVariant: "embers",
  },
  rocket: {
    headerBgClass: "bg-gradient-to-r from-indigo-950 via-indigo-700 to-orange-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(253,186,116,0.38),transparent_55%)]",
    ringClass: "ring-indigo-300/85 border-orange-300",
    motifVariant: "stars",
  },
  jungle: {
    headerBgClass: "bg-gradient-to-r from-green-950 via-green-700 to-lime-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(190,242,100,0.38),transparent_55%)]",
    ringClass: "ring-green-300/85 border-lime-300",
    motifVariant: "leaves",
  },
  cyberpunk: {
    headerBgClass: "bg-gradient-to-r from-slate-950 via-fuchsia-800 to-cyan-600",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(34,211,238,0.38),transparent_50%)]",
    ringClass: "ring-cyan-300/85 border-pink-400",
    motifVariant: "grid",
    mono: true,
  },
  steampunk: {
    headerBgClass: "bg-gradient-to-r from-stone-950 via-amber-800 to-amber-500",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(252,211,77,0.35),transparent_55%)]",
    ringClass: "ring-amber-400/80 border-amber-300",
    motifVariant: "rays",
  },
  candy: {
    headerBgClass: "bg-gradient-to-r from-pink-500 via-fuchsia-500 to-sky-400",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(255,255,255,0.35),transparent_55%)]",
    ringClass: "ring-pink-300/85 border-sky-300",
    motifVariant: "hearts",
  },
  kawaii: {
    headerBgClass: "bg-gradient-to-r from-pink-200 via-rose-200 to-violet-200",
    decorClass:
      "bg-[radial-gradient(circle_at_85%_25%,rgba(255,255,255,0.6),transparent_55%)]",
    ringClass: "ring-pink-300/90 border-pink-300",
    motifVariant: "hearts",
    isLight: true,
  },
};

export function getChatHeaderTheme(
  effect?: string | null,
): ChatHeaderTheme | null {
  if (!effect) return null;
  const style = PRESET_STYLES[effect];
  const badge = EFFECT_BADGE[effect];
  if (!style || !badge) return null;
  return {
    effect,
    ...style,
    Icon: badge.Icon,
    effectLabelKey: `welcomeEffect.presets.${effect}.label`,
  };
}

function MotifSvg({ variant }: { variant: HeaderMotifVariant }) {
  switch (variant) {
    case "petals":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-35"
          preserveAspectRatio="xMaxYMid slice"
        >
          <g fill="currentColor">
            <ellipse cx="215" cy="14" rx="5" ry="2.6" transform="rotate(-24 215 14)" />
            <ellipse cx="242" cy="36" rx="4.5" ry="2.4" transform="rotate(32 242 36)" />
            <ellipse cx="264" cy="16" rx="3.8" ry="2" transform="rotate(-15 264 16)" />
            <circle cx="192" cy="40" r="1.6" />
          </g>
        </svg>
      );
    case "hearts":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-30"
          preserveAspectRatio="xMaxYMid slice"
        >
          <g fill="currentColor">
            <path d="M235 28c-6-5-10-8-10-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 4-4 7-8 12z" />
            <path d="M262 18c-4-3-6-5-6-8a3.2 3.2 0 0 1 6-2 3.2 3.2 0 0 1 6 2c0 3-2 5-6 8z" />
            <circle cx="206" cy="16" r="1.5" />
          </g>
        </svg>
      );
    case "waves":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-30"
          preserveAspectRatio="none"
        >
          <path
            d="M0 44 Q40 34 80 44 T160 44 T240 44 T320 44"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M20 52 Q60 44 100 52 T180 52 T260 52"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.7"
          />
        </svg>
      );
    case "snow":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-35"
          preserveAspectRatio="xMaxYMid slice"
        >
          <g stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" fill="none">
            <path d="M236 10v14M230 13.5l12 7M242 13.5l-12 7" />
            <path d="M262 32v10M257.5 34.5l9 5M266.5 34.5l-9 5" />
          </g>
          <circle cx="208" cy="36" r="1.6" fill="currentColor" />
        </svg>
      );
    case "matrix":
    case "grid":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-25"
          preserveAspectRatio="none"
        >
          <path
            d="M160 0v56M190 0v56M220 0v56M250 0v56M0 18h280M0 38h280"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.7"
          />
        </svg>
      );
    case "leaves":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-30"
          preserveAspectRatio="xMaxYMid slice"
        >
          <g fill="currentColor">
            <path d="M238 14c6 0 11 4 11 10-6 0-11-4-11-10z" />
            <path d="M214 36c5-2 10 1 11 6-5 2-10-1-11-6z" />
            <circle cx="264" cy="40" r="1.6" />
          </g>
        </svg>
      );
    case "embers":
    case "lanterns":
    case "rays":
    case "stars":
    default:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 280 56"
          className="pointer-events-none absolute inset-0 size-full opacity-35"
          preserveAspectRatio="xMaxYMid slice"
        >
          <g fill="currentColor">
            <path d="M236 9l1.6 4.2 4.2 1.6-4.2 1.6-1.6 4.2-1.6-4.2-4.2-1.6 4.2-1.6z" />
            <path d="M262 29l1.1 2.9 2.9 1.1-2.9 1.1-1.1 2.9-1.1-2.9-2.9-1.1 2.9-1.1z" />
            <circle cx="204" cy="18" r="1.6" />
            <circle cx="216" cy="42" r="1.4" />
          </g>
        </svg>
      );
  }
}

export function ChatHeaderWelcomeDecor({
  theme,
}: {
  theme: ChatHeaderTheme;
}) {
  return (
    <div
      aria-hidden="true"
      className={theme.isLight ? "pointer-events-none absolute inset-0 overflow-hidden text-rose-900" : "pointer-events-none absolute inset-0 overflow-hidden text-white"}
    >
      <div className={`absolute inset-0 ${theme.decorClass}`} />
      <MotifSvg variant={theme.motifVariant} />
    </div>
  );
}
