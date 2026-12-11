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
    headerBgClass: "bg-orange-700 dark:bg-orange-950",
    decorClass: "",
    ringClass: "ring-orange-400/80 border-orange-300",
    motifVariant: "embers",
  },
  hacker: {
    headerBgClass: "bg-emerald-950 dark:bg-emerald-950",
    decorClass: "",
    ringClass: "ring-emerald-400/80 border-emerald-400",
    motifVariant: "matrix",
    mono: true,
  },
  admin: {
    headerBgClass: "bg-amber-700 dark:bg-amber-950",
    decorClass: "",
    ringClass: "ring-amber-300/85 border-amber-300",
    motifVariant: "rays",
  },
  aurora: {
    headerBgClass: "bg-indigo-900 dark:bg-indigo-950",
    decorClass: "",
    ringClass: "ring-sky-300/80 border-sky-300",
    motifVariant: "stars",
  },
  sakura: {
    headerBgClass: "bg-pink-700 dark:bg-pink-950",
    decorClass: "",
    ringClass: "ring-pink-300/85 border-pink-300",
    motifVariant: "petals",
  },
  fireworks: {
    headerBgClass: "bg-indigo-950 dark:bg-indigo-950",
    decorClass: "",
    ringClass: "ring-fuchsia-400/80 border-fuchsia-300",
    motifVariant: "stars",
  },
  ocean: {
    headerBgClass: "bg-sky-700 dark:bg-sky-950",
    decorClass: "",
    ringClass: "ring-cyan-300/85 border-cyan-300",
    motifVariant: "waves",
  },
  neon: {
    headerBgClass: "bg-purple-900 dark:bg-purple-950",
    decorClass: "",
    ringClass: "ring-fuchsia-400/85 border-cyan-300",
    motifVariant: "grid",
  },
  vice: {
    headerBgClass: "bg-fuchsia-700 dark:bg-fuchsia-950",
    decorClass: "",
    ringClass: "ring-pink-300/85 border-orange-300",
    motifVariant: "rays",
  },
  storm: {
    headerBgClass: "bg-slate-800 dark:bg-slate-950",
    decorClass: "",
    ringClass: "ring-violet-400/80 border-violet-300",
    motifVariant: "rays",
  },
  cosmos: {
    headerBgClass: "bg-indigo-950 dark:bg-indigo-950",
    decorClass: "",
    ringClass: "ring-indigo-300/85 border-indigo-300",
    motifVariant: "stars",
  },
  snow: {
    headerBgClass: "bg-sky-700 dark:bg-sky-950",
    decorClass: "",
    ringClass: "ring-sky-200/90 border-sky-200",
    motifVariant: "snow",
  },
  lantern: {
    headerBgClass: "bg-red-800 dark:bg-red-950",
    decorClass: "",
    ringClass: "ring-amber-300/85 border-amber-300",
    motifVariant: "lanterns",
  },
  arcade: {
    headerBgClass: "bg-violet-900 dark:bg-violet-950",
    decorClass: "",
    ringClass: "ring-violet-400/85 border-fuchsia-300",
    motifVariant: "grid",
    mono: true,
  },
  koi: {
    headerBgClass: "bg-teal-800 dark:bg-teal-950",
    decorClass: "",
    ringClass: "ring-teal-300/85 border-orange-300",
    motifVariant: "waves",
  },
  blockcraft: {
    headerBgClass: "bg-emerald-800 dark:bg-emerald-950",
    decorClass: "",
    ringClass: "ring-lime-400/80 border-lime-300",
    motifVariant: "grid",
    mono: true,
  },
  platformer: {
    headerBgClass: "bg-sky-600 dark:bg-sky-950",
    decorClass: "",
    ringClass: "ring-yellow-300/85 border-yellow-300",
    motifVariant: "stars",
    mono: true,
  },
  racing: {
    headerBgClass: "bg-red-700 dark:bg-red-950",
    decorClass: "",
    ringClass: "ring-red-400/85 border-red-300",
    motifVariant: "rays",
  },
  tet: {
    headerBgClass: "bg-red-700 dark:bg-red-950",
    decorClass: "",
    ringClass: "ring-yellow-400/85 border-yellow-300",
    motifVariant: "lanterns",
  },
  halloween: {
    headerBgClass: "bg-violet-900 dark:bg-violet-950",
    decorClass: "",
    ringClass: "ring-orange-400/85 border-orange-300",
    motifVariant: "stars",
  },
  christmas: {
    headerBgClass: "bg-emerald-800 dark:bg-emerald-950",
    decorClass: "",
    ringClass: "ring-emerald-300/85 border-red-300",
    motifVariant: "snow",
  },
  midautumn: {
    headerBgClass: "bg-amber-800 dark:bg-amber-950",
    decorClass: "",
    ringClass: "ring-amber-300/85 border-amber-300",
    motifVariant: "lanterns",
  },
  valentine: {
    headerBgClass: "bg-rose-700 dark:bg-rose-950",
    decorClass: "",
    ringClass: "ring-rose-300/85 border-rose-300",
    motifVariant: "hearts",
  },
  floral: {
    headerBgClass: "bg-pink-700 dark:bg-pink-950",
    decorClass: "",
    ringClass: "ring-pink-300/85 border-pink-300",
    motifVariant: "petals",
  },
  teachers: {
    headerBgClass: "bg-teal-800 dark:bg-teal-950",
    decorClass: "",
    ringClass: "ring-amber-300/85 border-teal-300",
    motifVariant: "stars",
  },
  mensday: {
    headerBgClass: "bg-sky-800 dark:bg-sky-950",
    decorClass: "",
    ringClass: "ring-cyan-300/85 border-cyan-300",
    motifVariant: "rays",
  },
  national: {
    headerBgClass: "bg-red-700 dark:bg-red-950",
    decorClass: "",
    ringClass: "ring-yellow-400/85 border-red-300",
    motifVariant: "stars",
  },
  heritage: {
    headerBgClass: "bg-amber-800 dark:bg-amber-950",
    decorClass: "",
    ringClass: "ring-amber-400/80 border-amber-300",
    motifVariant: "rays",
  },
  lotus: {
    headerBgClass: "bg-pink-700 dark:bg-pink-950",
    decorClass: "",
    ringClass: "ring-pink-300/85 border-pink-300",
    motifVariant: "petals",
  },
  kids: {
    headerBgClass: "bg-sky-600 dark:bg-sky-950",
    decorClass: "",
    ringClass: "ring-yellow-300/85 border-sky-300",
    motifVariant: "stars",
  },
  easter: {
    headerBgClass: "bg-purple-700 dark:bg-purple-950",
    decorClass: "",
    ringClass: "ring-violet-300/85 border-emerald-300",
    motifVariant: "stars",
  },
  spring: {
    headerBgClass: "bg-emerald-700 dark:bg-emerald-950",
    decorClass: "",
    ringClass: "ring-green-300/85 border-lime-300",
    motifVariant: "leaves",
  },
  harvest: {
    headerBgClass: "bg-orange-700 dark:bg-orange-950",
    decorClass: "",
    ringClass: "ring-orange-300/85 border-amber-300",
    motifVariant: "leaves",
  },
  memorial: {
    headerBgClass: "bg-stone-800 dark:bg-stone-950",
    decorClass: "",
    ringClass: "ring-amber-400/75 border-amber-300",
    motifVariant: "embers",
  },
  pirate: {
    headerBgClass: "bg-sky-800 dark:bg-sky-950",
    decorClass: "",
    ringClass: "ring-amber-300/85 border-sky-300",
    motifVariant: "waves",
  },
  ninja: {
    headerBgClass: "bg-slate-900 dark:bg-slate-950",
    decorClass: "",
    ringClass: "ring-red-400/85 border-slate-300",
    motifVariant: "embers",
  },
  rocket: {
    headerBgClass: "bg-indigo-800 dark:bg-indigo-950",
    decorClass: "",
    ringClass: "ring-indigo-300/85 border-orange-300",
    motifVariant: "stars",
  },
  jungle: {
    headerBgClass: "bg-green-800 dark:bg-green-950",
    decorClass: "",
    ringClass: "ring-green-300/85 border-lime-300",
    motifVariant: "leaves",
  },
  cyberpunk: {
    headerBgClass: "bg-fuchsia-900 dark:bg-fuchsia-950",
    decorClass: "",
    ringClass: "ring-cyan-300/85 border-pink-400",
    motifVariant: "grid",
    mono: true,
  },
  steampunk: {
    headerBgClass: "bg-amber-900 dark:bg-amber-950",
    decorClass: "",
    ringClass: "ring-amber-400/80 border-amber-300",
    motifVariant: "rays",
  },
  candy: {
    headerBgClass: "bg-pink-600 dark:bg-pink-950",
    decorClass: "",
    ringClass: "ring-pink-300/85 border-sky-300",
    motifVariant: "hearts",
  },
  kawaii: {
    headerBgClass: "bg-pink-200 dark:bg-pink-950",
    decorClass: "",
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
          className="pointer-events-none absolute inset-0 size-full opacity-15"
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
      className={
        theme.isLight
          ? "pointer-events-none absolute inset-0 overflow-hidden text-rose-900 [mask-image:linear-gradient(90deg,transparent_0%,black_32%,black_64%,transparent_100%)] dark:text-pink-200/75"
          : "pointer-events-none absolute inset-0 overflow-hidden text-white [mask-image:linear-gradient(90deg,transparent_0%,black_32%,black_64%,transparent_100%)]"
      }
    >
      <div className={`absolute inset-0 ${theme.decorClass}`} />
      <MotifSvg variant={theme.motifVariant} />
    </div>
  );
}
