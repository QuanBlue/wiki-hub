"use client";

import { useId } from "react";

import type { HeaderMotifVariant } from "@/components/messages/chat-header-theme";
import {
  getChatTheme,
  type ChatThemePattern,
} from "@/lib/messages/chat-themes";

function mapWelcomeMotifToPattern(
  variant: HeaderMotifVariant | null | undefined,
): ChatThemePattern | null {
  switch (variant) {
    case "petals":
      return "cherry";
    case "hearts":
      return "rose";
    case "waves":
      return "ocean";
    case "snow":
    case "stars":
      return "midnight";
    case "leaves":
      return "emerald";
    case "embers":
    case "lanterns":
    case "rays":
      return "sunset";
    case "matrix":
    case "grid":
      return "monochrome";
    default:
      return null;
  }
}

function renderPatternTile(pattern: ChatThemePattern) {
  switch (pattern) {
    case "classic":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 32L52 18L40 48L33 35L18 32Z" />
          <path d="M52 18L33 35" />
          <path d="M74 68H102a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H86l-9 7v-7h-3a6 6 0 0 1-6-6V74a6 6 0 0 1 6-6Z" />
          <circle cx="96" cy="28" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="24" cy="92" r="2" fill="currentColor" stroke="none" />
        </g>
      );
    case "berry":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="26" cy="28" r="7" />
          <circle cx="38" cy="36" r="7" />
          <circle cx="24" cy="40" r="6" />
          <path d="M31 20C32 14 37 11 43 12C41 18 36 21 31 20Z" />
          <path d="M74 78Q86 64 98 78T114 96" />
          <circle cx="88" cy="84" r="5.5" />
          <circle cx="100" cy="90" r="5" />
          <circle cx="94" cy="24" r="2.2" fill="currentColor" stroke="none" />
        </g>
      );
    case "sunset":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="36" cy="30" r="10" />
          <path d="M36 14V10M36 50V46M20 30H16M56 30H52M24 19L21 16M51 44L48 41M48 19L51 16M21 44L24 41" />
          <path d="M12 96Q36 78 62 92T112 90" />
          <path d="M72 34a8 8 0 0 1 15-3a7 7 0 0 1 13 4a6 6 0 0 1-1 11H74a6 6 0 0 1-2-12Z" />
        </g>
      );
    case "ocean":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M0 28Q15 18 30 28T60 28T90 28T120 28" />
          <path d="M0 44Q15 34 30 44T60 44T90 44T120 44" />
          <path d="M0 86Q18 74 36 86T72 86T108 86" />
          <circle cx="88" cy="64" r="11" />
          <path d="M88 53V75M77 64H99" />
          <polygon points="88,57 91,64 88,71 85,64" fill="currentColor" opacity="0.45" stroke="none" />
        </g>
      );
    case "emerald":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 46C20 26 32 14 48 14C48 30 38 42 22 46Z" />
          <path d="M22 46L44 18" />
          <path d="M84 98C70 86 70 68 82 56C96 68 96 86 84 98Z" />
          <path d="M84 98V62" />
          <path d="M76 74L84 80M92 74L84 80" />
          <circle cx="96" cy="24" r="2.2" fill="currentColor" stroke="none" />
        </g>
      );
    case "rose":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M34 44C20 35 15 28 15 21a9 9 0 0 1 17-4a9 9 0 0 1 17 4c0 7-5 14-15 23Z" />
          <path d="M90 94C79 86 74 80 74 74a7 7 0 0 1 13-3a7 7 0 0 1 13 3c0 6-5 12-10 20Z" />
          <ellipse cx="94" cy="26" rx="6" ry="3.2" transform="rotate(-24 94 26)" />
          <circle cx="30" cy="88" r="2.2" fill="currentColor" stroke="none" />
        </g>
      );
    case "amber":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polygon points="30,12 44,20 44,36 30,44 16,36 16,20" />
          <polygon points="58,28 72,36 72,52 58,60 44,52 44,36" />
          <polygon points="86,68 100,76 100,92 86,100 72,92 72,76" />
          <path d="M26 84L29 91L36 94L29 97L26 104L23 97L16 94L23 91Z" />
        </g>
      );
    case "lavender":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M32 52V16" />
          <ellipse cx="26" cy="24" rx="4" ry="2.2" transform="rotate(-30 26 24)" />
          <ellipse cx="38" cy="24" rx="4" ry="2.2" transform="rotate(30 38 24)" />
          <ellipse cx="25" cy="34" rx="4.5" ry="2.4" transform="rotate(-30 25 34)" />
          <ellipse cx="39" cy="34" rx="4.5" ry="2.4" transform="rotate(30 39 34)" />
          <path d="M90 104V70" />
          <ellipse cx="84" cy="78" rx="4" ry="2.2" transform="rotate(-30 84 78)" />
          <ellipse cx="96" cy="78" rx="4" ry="2.2" transform="rotate(30 96 78)" />
          <circle cx="90" cy="65" r="2.2" fill="currentColor" stroke="none" />
        </g>
      );
    case "aurora":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 48L28 20L46 48Z" />
          <path d="M36 48L52 26L68 48Z" />
          <path d="M84 62L92 78H76Z" />
          <path d="M92 78V90" />
          <path d="M20 82L22 87L27 89L22 91L20 96L18 91L13 89L18 87Z" />
          <circle cx="94" cy="24" r="2" fill="currentColor" stroke="none" />
        </g>
      );
    case "midnight":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M36 16A14 14 0 1 0 46 38A11 11 0 1 1 36 16Z" />
          <path d="M86 64L88.5 70.5L95 73L88.5 75.5L86 82L83.5 75.5L77 73L83.5 70.5Z" />
          <path d="M24 78L25.8 82.2L30 84L25.8 85.8L24 90L22.2 85.8L18 84L22.2 82.2Z" />
          <circle cx="92" cy="22" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="62" cy="48" r="1.6" fill="currentColor" stroke="none" />
        </g>
      );
    case "cherry":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="32" cy="30" r="2.4" fill="currentColor" stroke="none" />
          <path d="M32 27C28 18 36 18 32 27M35 30C44 26 44 34 35 30M32 33C36 42 28 42 32 33M29 30C20 34 20 26 29 30" />
          <circle cx="88" cy="84" r="2" fill="currentColor" stroke="none" />
          <path d="M88 82C85 75 91 75 88 82M90 84C97 81 97 87 90 84M88 86C91 93 85 93 88 86M86 84C79 87 79 81 86 84" />
          <path d="M62 20Q82 28 106 16" />
        </g>
      );
    case "mint":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 46Q32 28 46 14" />
          <circle cx="24" cy="30" r="5" />
          <circle cx="38" cy="34" r="5" />
          <circle cx="32" cy="18" r="4.5" />
          <circle cx="88" cy="84" r="11" />
          <circle cx="88" cy="84" r="4.5" />
          <circle cx="96" cy="24" r="2" fill="currentColor" stroke="none" />
        </g>
      );
    case "peach":
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M34 44C21 44 16 33 21 23C25 16 31 19 34 22C37 19 43 16 47 23C52 33 47 44 34 44Z" />
          <path d="M34 22C34 15 39 11 45 13" />
          <path d="M72 86Q84 74 96 86T112 86" />
          <circle cx="88" cy="30" r="7" />
          <circle cx="24" cy="88" r="2.2" fill="currentColor" stroke="none" />
        </g>
      );
    case "monochrome":
    default:
      return (
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="18" y="18" width="22" height="22" rx="4" />
          <circle cx="86" cy="30" r="10" />
          <line x1="20" y1="88" x2="54" y2="88" />
          <line x1="20" y1="96" x2="42" y2="96" />
          <polygon points="88,72 102,96 74,96" />
        </g>
      );
  }
}

function renderCornerWatermark(pattern: ChatThemePattern) {
  switch (pattern) {
    case "ocean":
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M20 155Q65 115 110 155T200 155" />
          <path d="M40 185Q85 150 130 185T220 185" />
          <circle cx="155" cy="78" r="32" />
          <polygon points="155,54 163,78 155,102 147,78" fill="currentColor" opacity="0.35" stroke="none" />
        </g>
      );
    case "cherry":
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M18 190Q95 140 185 88" />
          <path d="M112 132Q132 106 146 72" />
          <circle cx="146" cy="64" r="5" fill="currentColor" stroke="none" />
          <path d="M146 58C136 38 156 38 146 58M152 64C172 54 172 74 152 64M146 70C156 90 136 90 146 70M140 64C120 74 120 54 140 64" />
        </g>
      );
    case "midnight":
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M148 54A42 42 0 1 0 184 114A34 34 0 1 1 148 54Z" />
          <path d="M78 72L83 84L95 89L83 94L78 106L73 94L61 89L73 84Z" />
          <circle cx="114" cy="148" r="4" fill="currentColor" stroke="none" />
        </g>
      );
    case "emerald":
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M88 195C62 152 68 95 126 54C166 96 164 154 88 195Z" />
          <path d="M88 195L124 72" />
          <path d="M106 135L82 118M112 115L142 104M98 158L134 150" />
        </g>
      );
    case "sunset":
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="136" cy="96" r="34" />
          <path d="M136 44V54M84 96H94M178 96H188M98 58L106 66M174 58L166 66" />
          <path d="M24 168Q86 122 146 154T220 148" />
          <path d="M24 196Q98 164 218 192" />
        </g>
      );
    case "aurora":
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 192L82 96L144 192Z" />
          <path d="M98 192L154 112L210 192Z" />
          <path d="M56 54L60 64L70 68L60 72L56 82L52 72L42 68L52 64Z" />
        </g>
      );
    default:
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="138" cy="138" r="56" strokeDasharray="8 8" />
          <circle cx="138" cy="138" r="34" />
          <path d="M138 70V92M138 184V206M70 138H92M184 138H206" />
        </g>
      );
  }
}

/**
 * Hand-drawn flat SVG vector watermark layer rendered behind chat messages.
 * Strictly zero gradients (`linear-gradient` / `radial-gradient` never used).
 */
export function ChatCanvasBackdrop({
  themeKey,
  welcomeMotif,
}: {
  themeKey?: string | null;
  welcomeMotif?: HeaderMotifVariant | null;
}) {
  const reactId = useId();
  const theme = getChatTheme(themeKey);
  const pattern: ChatThemePattern | null =
    theme?.pattern ?? mapWelcomeMotifToPattern(welcomeMotif);
  if (!pattern) return null;

  const patternId = `wh-chat-pat-${pattern}-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <div
      aria-hidden="true"
      data-chat-backdrop={pattern}
      className="wh-chat-backdrop-ink pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      <svg className="size-full opacity-[0.085] dark:opacity-[0.12]">
        <defs>
          <pattern
            id={patternId}
            width="120"
            height="120"
            patternUnits="userSpaceOnUse"
          >
            {renderPatternTile(pattern)}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      <svg
        viewBox="0 0 220 220"
        className="pointer-events-none absolute -right-4 -bottom-4 size-44 opacity-[0.07] sm:size-56 dark:opacity-[0.1]"
      >
        {renderCornerWatermark(pattern)}
      </svg>
    </div>
  );
}

/** Subtle flat vector motif drawn inside active conversation theme headers. */
export function ChatThemeHeaderDecor({
  themeKey,
  isLightHeader = false,
}: {
  themeKey?: string | null;
  isLightHeader?: boolean;
}) {
  const theme = getChatTheme(themeKey);
  if (!theme) return null;

  return (
    <div
      aria-hidden="true"
      className={
        isLightHeader
          ? "pointer-events-none absolute inset-0 overflow-hidden text-zinc-900/20 dark:text-zinc-100/20"
          : "pointer-events-none absolute inset-0 overflow-hidden text-white/25"
      }
    >
      <svg
        viewBox="0 0 240 120"
        className="h-full w-full"
        preserveAspectRatio="xMaxYMid slice"
      >
        <g transform="translate(115, 4)">{renderPatternTile(theme.pattern)}</g>
      </svg>
    </div>
  );
}

/** Crisp flat vector emblem shown inside theme picker swatch circles. */
export function ChatThemeSwatchArtwork({
  pattern,
}: {
  pattern: ChatThemePattern;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className="pointer-events-none size-5 text-white/90"
    >
      {renderPatternTile(pattern)}
    </svg>
  );
}
