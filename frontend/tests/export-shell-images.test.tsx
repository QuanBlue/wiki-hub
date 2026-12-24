import { act, render, waitFor } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ExportShell } from "@/components/print/export-shell";
import type { ExportBundle } from "@/types/api";

let pendingDiagram = false;
let emptyRenderer = false;
let reportReady: (() => void) | undefined;

// The real editor draws images asynchronously; a stand-in that has them in the
// DOM when it reports ready lets the shell's wait-for-images path be exercised.
vi.mock("@/components/pages/rich-text-editor", () => ({
  RichTextContent: ({ onReady }: { onReady?: () => void }) => {
    useEffect(() => {
      reportReady = onReady;
      onReady?.();
    }, [onReady]);
    return (
      <div>
        {emptyRenderer ? <div className="react-renderer" /> : null}
        {pendingDiagram ? <div data-diagram-pending="true" /> : null}
        <img alt="a" src="/a.png" />
        <img alt="b" src="/b.png" />
        <img alt="c" src="/c.png" />
      </div>
    );
  },
}));

const bundle = {
  page: { id: "1", title: "Runbook", slug: "runbook", content: "" },
  space: { key: "ENG", name: "Engineering", font_family: null },
  site: { site_name: "WikiHub", theme_color: "blue", default_font: "inter" },
  theme: "light",
  fmt: "pdf",
} as unknown as ExportBundle;

// The shell signals on <body>, which outlives each test. Left set, it would let the next test
// finish at once and its own late signal then land in the test after that.
beforeEach(() => {
  delete document.body.dataset.exportReady;
});

describe("ExportShell images", () => {
  it("waits until diagrams finish rendering", async () => {
    pendingDiagram = true;
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    try {
      const { container } = render(
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <ExportShell bundle={bundle} />
        </ThemeProvider>,
      );
      await waitFor(() => expect(container.querySelector('[data-diagram-pending="true"]')).not.toBeNull());
      expect(document.body.dataset.exportReady).not.toBe("true");
      container.querySelector('[data-diagram-pending="true"]')?.removeAttribute("data-diagram-pending");
      await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"));
    } finally {
      pendingDiagram = false;
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
    }
  });

  it("releases an export when a diagram never clears its pending flag", async () => {
    pendingDiagram = true;
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    try {
      render(
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <ExportShell bundle={bundle} />
        </ThemeProvider>,
      );
      await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"), { timeout: 8_000 });
    } finally {
      pendingDiagram = false;
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
    }
  }, 10_000);

  it("waits for images that have not finished loading, even if one is broken", async () => {
    const decode = vi.fn().mockResolvedValue(undefined);
    const broken = vi.fn().mockRejectedValue(new Error("broken"));
    const queue = [decode, broken];
    let n = 0;
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      // The first two are still loading; the last one already finished.
      get: () => n++ >= 2,
    });
    Object.defineProperty(HTMLImageElement.prototype, "decode", {
      configurable: true,
      value() {
        return queue.shift()!();
      },
    });
    try {
      render(
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <ExportShell bundle={bundle} />
        </ThemeProvider>,
      );
      await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"));
      expect(decode).toHaveBeenCalledTimes(1);
      expect(broken).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
      Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
    }
  });

  it("waits for empty react-renderer node view portals to mount and decodes late images", async () => {
    emptyRenderer = true;
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    try {
      const { container } = render(
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <ExportShell bundle={bundle} />
        </ThemeProvider>,
      );
      const host = container.querySelector<HTMLElement>(".react-renderer")!;
      expect(host).not.toBeNull();
      const lateImg = document.createElement("img");
      lateImg.src = "/late.png";
      Object.defineProperty(lateImg, "complete", { configurable: true, get: () => false });
      const lateDecode = vi.fn().mockRejectedValue(new Error("late broken"));
      Object.defineProperty(lateImg, "decode", { configurable: true, value: lateDecode });
      host.appendChild(lateImg);

      await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"));
      expect(lateDecode).toHaveBeenCalledTimes(1);
    } finally {
      emptyRenderer = false;
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
    }
  });

  it("releases an export when an empty react-renderer never populates", async () => {
    emptyRenderer = true;
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    try {
      render(
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <ExportShell bundle={bundle} />
        </ThemeProvider>,
      );
      await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"), {
        timeout: 4_000,
      });
    } finally {
      emptyRenderer = false;
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
    }
  }, 6_000);
});

describe("ExportShell readiness signal", () => {
  const frames = () =>
    act(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
        }),
    );

  function show() {
    return render(
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <ExportShell bundle={bundle} />
      </ThemeProvider>,
    );
  }

  beforeEach(() => {
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    return () => {
      Reflect.deleteProperty(HTMLImageElement.prototype, "complete");
    };
  });

  it("signals once, however often the content reports ready", async () => {
    show();
    // A second report before the first one has settled, and one after.
    reportReady!();
    await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"));
    delete document.body.dataset.exportReady;
    await frames();
    reportReady!();
    await frames();
    expect(document.body.dataset.exportReady).toBeUndefined();
  });

  it("waits for the web fonts", async () => {
    let loaded!: () => void;
    const ready = new Promise<void>((resolve) => {
      loaded = resolve;
    });
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready } });
    try {
      show();
      await frames();
      expect(document.body.dataset.exportReady).toBeUndefined();
      loaded();
      await waitFor(() => expect(document.body.dataset.exportReady).toBe("true"));
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("stops watching a diagram, and takes a late report, once the shell is gone", async () => {
    pendingDiagram = true;
    const watching = vi.spyOn(window, "setInterval");
    const stopped = vi.spyOn(window, "clearInterval");
    try {
      const view = show();
      await frames();
      // jsdom draws its animation frames from an interval too.
      const watch = watching.mock.results[watching.mock.calls.findIndex(([, ms]) => ms === 50)];
      expect(watch).toBeDefined();
      expect(stopped).not.toHaveBeenCalledWith(watch!.value);
      view.unmount();
      expect(() => reportReady!()).not.toThrow();
      // Well before the six seconds a stuck diagram is given.
      await waitFor(() => expect(stopped).toHaveBeenCalledWith(watch!.value));
    } finally {
      pendingDiagram = false;
    }
  });
});
