import DOMPurify from "dompurify";

/**
 * Make stored page HTML safe to insert as markup.
 *
 * Page content is saved exactly as the client sent it. The reader and the editor
 * rebuild it through the Tiptap schema, which drops anything it does not know; a
 * view that inserts the HTML itself has to come through here first, or a page
 * could run script as whoever opens it.
 */
export function sanitizeContentHtml(html: string): string {
  if (!html || !DOMPurify.isSupported) return "";
  return DOMPurify.sanitize(html, {
    // HTML only: page content stores drawings and formulas as data attributes, and
    // SVG/MathML markup is where most ways around a sanitizer come from.
    USE_PROFILES: { html: true },
    // On, this drops any attribute containing "-->", which is every Mermaid arrow.
    // It guards output parsed as XML or raw text; ours is only parsed as HTML.
    SAFE_FOR_XML: false,
    ADD_ATTR: ["target"],
    FORBID_TAGS: ["style", "form", "iframe", "object", "embed"],
  });
}
