import { afterEach, describe, expect, it, vi } from "vitest";

import {
  changedBlocks,
  highlightedRevisionHtml,
} from "@/components/pages/page-history-modal";
import type { PageRevisionDiff } from "@/types/api";

const attachment = (id: string, filename: string) =>
  `<a href="/api/v1/attachments/${id}/content">${filename}</a>`;

const emptyDiff: PageRevisionDiff = {
  from_version: 1,
  to_version: 2,
  title_changed: false,
  from_title: "Page",
  to_title: "Page",
  chunks: [],
  added_count: 0,
  deleted_count: 0,
  lines: [],
};

describe("highlightedRevisionHtml attachment diff", () => {
  it("marks only attachments added in the newer revision", () => {
    const previous = `<p>${attachment("11111111-1111-1111-1111-111111111111", "existing.pdf")}</p>`;
    const current = `<p>${attachment("11111111-1111-1111-1111-111111111111", "existing.pdf")}${attachment("22222222-2222-2222-2222-222222222222", "added.pdf")}</p>`;

    const html = highlightedRevisionHtml(current, emptyDiff, "new", previous);

    expect(html).toContain('href="/api/v1/attachments/11111111-1111-1111-1111-111111111111/content"');
    expect(html).not.toMatch(/existing\.pdf[^>]*data-diff-kind="add"/);
    expect(html).toMatch(/added\.pdf[^>]*data-diff-kind="add"|data-diff-kind="add"[^>]*>added\.pdf/);
  });

  it("marks only attachments removed from the newer revision", () => {
    const removed = attachment("33333333-3333-3333-3333-333333333333", "removed.pdf");
    const previous = `<p>${attachment("11111111-1111-1111-1111-111111111111", "existing.pdf")}${removed}</p>`;
    const current = `<p>${attachment("11111111-1111-1111-1111-111111111111", "existing.pdf")}</p>`;

    const html = highlightedRevisionHtml(previous, emptyDiff, "old", current);

    expect(html).not.toMatch(/existing\.pdf[^>]*data-diff-kind="delete"/);
    expect(html).toMatch(/removed\.pdf[^>]*data-diff-kind="delete"|data-diff-kind="delete"[^>]*>removed\.pdf/);
  });

  it("marks the cells of an added table row", () => {
    const diff: PageRevisionDiff = {
      ...emptyDiff,
      lines: [
        {
          operation: "add",
          old_line_number: null,
          new_line_number: 1,
          old_text: null,
          new_text: "new heading new value",
          new_segments: [{ operation: "add", text: "new heading new value" }],
          old_segments: [],
        },
      ],
    };

    const html = highlightedRevisionHtml(
      "<table><tbody><tr><td>new heading</td><td>new value</td></tr></tbody></table>",
      diff,
      "new",
      "",
    );

    expect(html).toContain('class="wh-diff-line-add"');
  });

  it("marks an attachment that is only known by its file name", () => {
    const html = highlightedRevisionHtml(
      '<p><a data-attachment="notes.txt">notes.txt</a><a data-attachment="kept.txt">kept.txt</a></p>',
      emptyDiff,
      "new",
      '<p><a data-attachment="kept.txt">kept.txt</a></p>',
    );
    const links = new DOMParser()
      .parseFromString(html, "text/html")
      .querySelectorAll("a");
    expect(links[0].getAttribute("data-diff-kind")).toBe("add");
    expect(links[1].hasAttribute("data-diff-kind")).toBe(false);
  });

  it("marks every changed term in reading order and leaves the rest alone", () => {
    const html = highlightedRevisionHtml(
      "<p>alpha then a longer beta</p>\n<p>untouched</p>",
      {
        ...emptyDiff,
        lines: [
          {
            operation: "add",
            old_line_number: null,
            new_line_number: 1,
            old_text: null,
            // The server had no text for this side: the words are still marked.
            new_text: null,
            old_segments: [],
            new_segments: [
              { operation: "add", text: "longer beta" },
              { operation: "add", text: "alpha" },
            ],
          },
        ],
      },
      "new",
      "",
    );
    const body = new DOMParser().parseFromString(html, "text/html").body;
    expect(
      Array.from(body.querySelectorAll("mark")).map((mark) => mark.textContent),
    ).toEqual(["alpha", "longer beta"]);
    expect(body.textContent).toBe("alpha then a longer beta\nuntouched");
    expect(body.querySelectorAll("p")[1].hasAttribute("class")).toBe(false);
  });
});

describe("comparing versions where there is no DOM", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("leaves the page unmarked instead of failing", () => {
    vi.stubGlobal("DOMParser", undefined);
    expect(
      highlightedRevisionHtml("<p>new</p>", emptyDiff, "new", "<p>old</p>"),
    ).toBe("<p>new</p>");
    expect(changedBlocks("<pre>new</pre>", "<pre>old</pre>")).toEqual({
      total: 0,
      blocks: [],
    });
  });
});
