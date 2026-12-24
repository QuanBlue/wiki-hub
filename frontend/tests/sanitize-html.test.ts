import { describe, expect, it } from "vitest";

import { sanitizeContentHtml } from "@/lib/sanitize-html";

describe("sanitizeContentHtml", () => {
  it.each([
    '<img src="x" onerror="alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="java\nscript:alert(1)">x</a>',
    "<svg><script>alert(1)</script></svg>",
    '<svg onload="alert(1)"></svg>',
    '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    '<form action="https://evil.example"><button>x</button></form>',
  ])("removes what could run from %s", (html) => {
    const box = document.createElement("div");
    box.innerHTML = sanitizeContentHtml(html);
    expect(box.querySelector("script, iframe, form, svg, math, style")).toBeNull();
    for (const element of box.querySelectorAll("*")) {
      for (const { name, value } of element.attributes) {
        expect(name).not.toMatch(/^on/);
        expect(value.replace(/\s/g, "")).not.toMatch(/^javascript:/i);
      }
    }
  });

  it("keeps the markup the editor writes", () => {
    const html =
      '<div data-type="diagramBlock" data-code="A --> B"></div>' +
      '<p style="text-align: center"><a href="/spaces/ENG" target="_blank">Link</a></p>' +
      '<img src="/api/v1/attachments/1/content" alt="Chart" data-align="left">' +
      '<table><tbody><tr><td colspan="2">Cell</td></tr></tbody></table>';
    const box = document.createElement("div");
    box.innerHTML = sanitizeContentHtml(html);
    expect(box.querySelector("[data-code]")?.getAttribute("data-code")).toBe("A --> B");
    expect(box.querySelector("p")?.style.textAlign).toBe("center");
    expect(box.querySelector("a")?.getAttribute("target")).toBe("_blank");
    expect(box.querySelector("img")?.getAttribute("data-align")).toBe("left");
    expect(box.querySelector("td")?.getAttribute("colspan")).toBe("2");
  });

  it("returns nothing for nothing", () => {
    expect(sanitizeContentHtml("")).toBe("");
  });
});
