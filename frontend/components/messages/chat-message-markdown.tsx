"use client";

import { Check, Copy } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import { UserProfileTrigger } from "@/components/users/user-profile-trigger";
import { useTranslation } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { ChatUser } from "@/types/api";

const MENTION_MATCH_RE = /(^|[^\w@.])(@[A-Za-z0-9][A-Za-z0-9_.-]{0,63})/g;
const INLINE_MARKDOWN_RE =
  /(`[^`\n]+`)|(\[[^\]\n]+\]\([^)\s\n]+\))|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|((?<![*\w])\*[^*\s](?:[^*\n]*[^*\s])?\*(?![*\w]))|((?<![A-Za-z0-9_])_[^_\s](?:[^_\n]*[^_\s])?_(?![A-Za-z0-9_]))|(https?:\/\/[^\s<>'"`]+)/gi;

/** Return a canonical http(s) URL string, or null for unsupported protocols/inputs. */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    // invalid url
  }
  return null;
}

function splitUrlAndTrailingPunct(raw: string): { url: string; trailing: string } {
  let url = raw.replace(/[.,;:!?]+$/, "");
  const pairs: readonly [string, string][] = [
    ["(", ")"],
    ["[", "]"],
    ["{", "}"],
  ];
  for (const [opener, closer] of pairs) {
    while (
      url.endsWith(closer) &&
      url.split(closer).length > url.split(opener).length
    ) {
      url = url.slice(0, -1).replace(/[.,;:!?]+$/, "");
    }
  }
  return { url, trailing: raw.slice(url.length) };
}

function renderMentionsSegment(
  segment: string,
  mentions: readonly string[] | undefined,
  currentUsername: string | undefined,
  participantsByUsername: ReadonlyMap<string, ChatUser> | undefined,
  isMine: boolean,
  keyPrefix: string,
): ReactNode {
  if (!mentions || mentions.length === 0 || !segment.includes("@")) {
    return segment;
  }
  const valid = new Set(mentions.map((name) => name.toLowerCase()));
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let idx = 0;

  for (const match of segment.matchAll(MENTION_MATCH_RE)) {
    const start = match.index ?? 0;
    const prefix = match[1] ?? "";
    const token = match[2] ?? "";
    const rawName = token.slice(1);
    const trimmedName = rawName.replace(/[.-]+$/, "");
    const trailingPunct = rawName.slice(trimmedName.length);
    const lower = trimmedName.toLowerCase();
    if (!trimmedName || !valid.has(lower)) {
      continue;
    }
    const tokenStart = start + prefix.length;
    if (tokenStart > lastIndex) {
      parts.push(segment.slice(lastIndex, tokenStart));
    }
    const isAllMention = lower === "all" || lower === "everyone";
    if (isAllMention) {
      parts.push(
        <span
          key={`${keyPrefix}-m-${idx}`}
          data-mention={lower}
          className={cn(
            "inline-block rounded px-1 font-bold",
            isMine
              ? "bg-white/20 text-inherit"
              : "wh-chat-accent-tint wh-chat-accent-text",
          )}
        >
          @{trimmedName}
        </span>,
      );
    } else {
      const isMe = Boolean(currentUsername && lower === currentUsername);
      const matchedUser = participantsByUsername?.get(lower);
      parts.push(
        <UserProfileTrigger
          key={`${keyPrefix}-m-${idx}`}
          variant="name"
          openOnHover={false}
          username={matchedUser?.username ?? trimmedName}
          fullName={matchedUser?.full_name}
          avatarUrl={matchedUser?.avatar_url}
          avatarCrop={matchedUser?.avatar_crop}
          avatarContentType={matchedUser?.avatar_content_type}
          popoverAlign={isMine ? "end" : "start"}
          className={cn(
            "inline cursor-pointer rounded-none text-inherit underline-offset-2 hover:text-inherit hover:underline focus-visible:rounded-sm",
            isMine ? "focus-visible:ring-white/80" : "focus-visible:ring-ring",
          )}
        >
          <span
            data-mention={lower}
            className={cn(
              isMine
                ? "font-bold text-inherit"
                : isMe
                  ? "wh-chat-accent-text font-bold"
                  : "wh-chat-accent-text font-semibold",
            )}
          >
            @{trimmedName}
          </span>
        </UserProfileTrigger>,
      );
    }
    idx += 1;
    lastIndex = tokenStart + 1 + trimmedName.length;
    if (trailingPunct) {
      parts.push(trailingPunct);
      lastIndex += trailingPunct.length;
    }
  }

  if (parts.length === 0) return segment;
  if (lastIndex < segment.length) {
    parts.push(segment.slice(lastIndex));
  }
  return parts;
}

interface InlineContext {
  mentions: readonly string[] | undefined;
  currentUsername: string | undefined;
  participantsByUsername: ReadonlyMap<string, ChatUser> | undefined;
  isMine: boolean;
}

function renderInline(
  text: string,
  ctx: InlineContext,
  keyPrefix: string,
  depth = 0,
): ReactNode {
  if (!text) return text;
  if (depth >= 2) {
    return renderMentionsSegment(
      text,
      ctx.mentions,
      ctx.currentUsername,
      ctx.participantsByUsername,
      ctx.isMine,
      keyPrefix,
    );
  }

  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let idx = 0;

  for (const match of text.matchAll(INLINE_MARKDOWN_RE)) {
    const start = match.index ?? 0;
    const token = match[0] ?? "";

    if (match[7]) {
      const { url, trailing } = splitUrlAndTrailingPunct(token);
      const safeHref = safeHttpUrl(url);
      if (!safeHref) continue;

      if (start > lastIndex) {
        parts.push(
          renderMentionsSegment(
            text.slice(lastIndex, start),
            ctx.mentions,
            ctx.currentUsername,
            ctx.participantsByUsername,
            ctx.isMine,
            `${keyPrefix}-seg-${idx}`,
          ),
        );
      }
      parts.push(
        <a
          key={`${keyPrefix}-url-${idx}`}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "underline underline-offset-2 break-all transition-opacity duration-150 hover:opacity-80",
            ctx.isMine ? "text-inherit" : "wh-chat-accent-text",
          )}
        >
          {url}
        </a>,
      );
      if (trailing) {
        parts.push(trailing);
      }
      idx += 1;
      lastIndex = start + token.length;
      continue;
    }

    if (start > lastIndex) {
      parts.push(
        renderMentionsSegment(
          text.slice(lastIndex, start),
          ctx.mentions,
          ctx.currentUsername,
          ctx.participantsByUsername,
          ctx.isMine,
          `${keyPrefix}-seg-${idx}`,
        ),
      );
    }

    const tokenKey = `${keyPrefix}-tok-${idx}`;
    if (match[1]) {
      parts.push(
        <code
          key={tokenKey}
          className={cn(
            "rounded px-1 py-0.5 font-mono text-[12px]",
            ctx.isMine
              ? "bg-black/20 text-inherit"
              : "bg-surface-sunken text-inline-code",
          )}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      const splitAt = token.indexOf("](");
      const label = token.slice(1, splitAt);
      const rawHref = token.slice(splitAt + 2, -1);
      const safeHref = safeHttpUrl(rawHref);
      if (safeHref) {
        parts.push(
          <a
            key={tokenKey}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "underline underline-offset-2 break-words transition-opacity duration-150 hover:opacity-80",
              ctx.isMine ? "text-inherit" : "wh-chat-accent-text",
            )}
          >
            {label}
          </a>,
        );
      } else {
        parts.push(
          renderMentionsSegment(
            token,
            ctx.mentions,
            ctx.currentUsername,
            ctx.participantsByUsername,
            ctx.isMine,
            `${tokenKey}-raw`,
          ),
        );
      }
    } else if (match[3]) {
      parts.push(
        <strong key={tokenKey} className="font-bold">
          {renderInline(token.slice(2, -2), ctx, `${tokenKey}-b`, depth + 1)}
        </strong>,
      );
    } else if (match[4]) {
      parts.push(
        <del key={tokenKey} className="opacity-85">
          {renderInline(token.slice(2, -2), ctx, `${tokenKey}-s`, depth + 1)}
        </del>,
      );
    } else {
      // match[5] (*italic*) or match[6] (_italic_)
      parts.push(
        <em key={tokenKey}>
          {renderInline(token.slice(1, -1), ctx, `${tokenKey}-i`, depth + 1)}
        </em>,
      );
    }

    idx += 1;
    lastIndex = start + token.length;
  }

  if (parts.length === 0) {
    return renderMentionsSegment(
      text,
      ctx.mentions,
      ctx.currentUsername,
      ctx.participantsByUsername,
      ctx.isMine,
      `${keyPrefix}-root`,
    );
  }
  if (lastIndex < text.length) {
    parts.push(
      renderMentionsSegment(
        text.slice(lastIndex),
        ctx.mentions,
        ctx.currentUsername,
        ctx.participantsByUsername,
        ctx.isMine,
        `${keyPrefix}-tail-${idx}`,
      ),
    );
  }
  return parts;
}

function renderLines(
  lines: readonly string[],
  ctx: InlineContext,
  keyPrefix: string,
): ReactNode {
  if (lines.length === 1) {
    return renderInline(lines[0]!, ctx, `${keyPrefix}-l0`);
  }
  return lines.map((line, i) => (
    <Fragment key={`${keyPrefix}-l${i}`}>
      {i > 0 ? <br /> : null}
      {renderInline(line, ctx, `${keyPrefix}-l${i}`)}
    </Fragment>
  ));
}

function ChatCodeBlock({
  code,
  language,
  standalone = false,
}: {
  code: string;
  language: string;
  standalone?: boolean;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className={cn(
        "wikihub-code border-code-border bg-code-bg text-code-fg min-w-[210px] max-w-full overflow-hidden border text-left shadow-xs sm:min-w-[260px]",
        standalone ? "rounded-2xl" : "rounded-xl",
      )}
    >
      <div className="border-code-border bg-code-inset text-code-muted flex items-center justify-between gap-4 border-b px-3 py-1.5 text-[11px]">
        <span className="truncate font-mono font-medium">
          {language || t("chat.code")}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handleCopy();
          }}
          className="focus-visible:ring-ring hover:text-code-fg inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors duration-150 hover:bg-white/10 focus-visible:ring-2 focus-visible:outline-none"
        >
          {copied ? (
            <Check className="size-3" aria-hidden />
          ) : (
            <Copy className="size-3" aria-hidden />
          )}
          {copied ? t("chat.copied") : t("chat.copy")}
        </button>
      </div>
      <pre className="text-code-fg overflow-x-auto px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

type MdBlock =
  | { kind: "code"; language: string; code: string }
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "blockquote"; lines: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "paragraph"; lines: string[] };

const FENCE_OPEN_RE = /^\s*```([A-Za-z0-9_.+-]*)\s*$/;
const FENCE_CLOSE_RE = /^\s*```\s*$/;
const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const QUOTE_RE = /^>\s+(.+)$/;
const UL_RE = /^[-*]\s+(.+)$/;
const OL_RE = /^\d+\.\s+(.+)$/;

function parseBlocks(body: string): MdBlock[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let para: string[] = [];

  const flushPara = () => {
    if (para.length > 0) {
      blocks.push({ kind: "paragraph", lines: para });
      para = [];
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;

    const fenceOpen = line.match(FENCE_OPEN_RE);
    if (fenceOpen) {
      let closeIdx = -1;
      for (let j = i + 1; j < lines.length; j += 1) {
        if (FENCE_CLOSE_RE.test(lines[j]!)) {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx !== -1) {
        flushPara();
        blocks.push({
          kind: "code",
          language: fenceOpen[1] ?? "",
          code: lines.slice(i + 1, closeIdx).join("\n"),
        });
        i = closeIdx + 1;
        continue;
      }
    }

    if (line.trim() === "") {
      flushPara();
      i += 1;
      continue;
    }

    const headingMatch = line.match(HEADING_RE);
    if (headingMatch) {
      flushPara();
      blocks.push({
        kind: "heading",
        level: headingMatch[1]!.length as 1 | 2 | 3,
        text: headingMatch[2]!,
      });
      i += 1;
      continue;
    }

    if (QUOTE_RE.test(line)) {
      flushPara();
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qm = lines[i]!.match(QUOTE_RE);
        if (!qm) break;
        quoteLines.push(qm[1]!);
        i += 1;
      }
      blocks.push({ kind: "blockquote", lines: quoteLines });
      continue;
    }

    if (UL_RE.test(line)) {
      flushPara();
      const items: string[] = [];
      while (i < lines.length) {
        const um = lines[i]!.match(UL_RE);
        if (!um) break;
        items.push(um[1]!);
        i += 1;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }

    if (OL_RE.test(line)) {
      flushPara();
      const items: string[] = [];
      while (i < lines.length) {
        const om = lines[i]!.match(OL_RE);
        if (!om) break;
        items.push(om[1]!);
        i += 1;
      }
      blocks.push({ kind: "ol", items });
      continue;
    }

    para.push(line);
    i += 1;
  }

  flushPara();
  return blocks;
}

/** Return true when every parsed Markdown block is a fenced code block. */
export function isCodeOnlyMarkdown(body: string): boolean {
  if (!body) return false;
  const blocks = parseBlocks(body);
  return blocks.length > 0 && blocks.every((block) => block.kind === "code");
}

/**
 * Safe React-only Markdown renderer for team chat messages.
 * Supports fenced code blocks (with copy button), inline code, bold, italic,
 * strikethrough, headings, blockquotes, lists, links, URLs, and @mentions.
 */
export function ChatMessageMarkdown({
  body,
  mentions,
  currentUsername,
  participantsByUsername,
  isMine,
  standalone = false,
}: {
  body: string;
  mentions?: readonly string[];
  currentUsername?: string;
  participantsByUsername?: ReadonlyMap<string, ChatUser>;
  isMine: boolean;
  standalone?: boolean;
}) {
  if (!body) return <>{body}</>;

  const ctx: InlineContext = {
    mentions,
    currentUsername,
    participantsByUsername,
    isMine,
  };
  const blocks = parseBlocks(body);

  if (blocks.length === 1 && blocks[0]!.kind === "paragraph") {
    return <>{renderLines(blocks[0]!.lines, ctx, "p0")}</>;
  }

  return (
    <div className="min-w-0 space-y-1.5">
      {blocks.map((block, bIdx) => {
        const key = `b-${bIdx}`;
        switch (block.kind) {
          case "code":
            return (
              <ChatCodeBlock
                key={key}
                code={block.code}
                language={block.language}
                standalone={standalone}
              />
            );
          case "heading":
            return (
              <p
                key={key}
                className={cn(
                  "leading-snug",
                  block.level === 1
                    ? "text-[15px] font-bold"
                    : block.level === 2
                      ? "text-sm font-bold"
                      : "text-[13.5px] font-semibold",
                )}
              >
                {renderInline(block.text, ctx, key)}
              </p>
            );
          case "blockquote":
            return (
              <blockquote
                key={key}
                className={cn(
                  "border-l-2 pl-2.5 whitespace-pre-wrap",
                  isMine
                    ? "border-white/55 text-white/95"
                    : "border-primary/50 text-foreground/85",
                )}
              >
                {renderLines(block.lines, ctx, key)}
              </blockquote>
            );
          case "ul":
            return (
              <ul key={key} className="list-disc space-y-0.5 pl-4">
                {block.items.map((item, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`}>
                    {renderInline(item, ctx, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={key} className="list-decimal space-y-0.5 pl-4">
                {block.items.map((item, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`}>
                    {renderInline(item, ctx, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ol>
            );
          case "paragraph":
            return <p key={key}>{renderLines(block.lines, ctx, key)}</p>;
        }
      })}
    </div>
  );
}
