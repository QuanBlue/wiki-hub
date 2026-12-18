import { afterEach, describe, expect, it, vi } from "vitest";

import {
  LOGO_DATA_URL_MAX_CHARS,
  LogoTooLargeError,
  prepareLogoDataUrl,
} from "@/lib/logo-image";

const bigPng = () =>
  new File([new Uint8Array(1024 * 1024)], "big.png", { type: "image/png" });

/** jsdom never decodes images, so stand in for one with the given size. */
function stubImage(width: number, height: number, fail = false) {
  class FakeImage {
    naturalWidth = width;
    naturalHeight = height;
    width = width;
    height = height;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => (fail ? this.onerror?.() : this.onload?.()));
    }
  }
  vi.stubGlobal("Image", FakeImage);
}

function stubCanvas(outputs: Record<string, string>, withContext = true) {
  const drawImage = vi.fn();
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => (withContext ? { drawImage, imageSmoothingQuality: "low" } : null),
    toDataURL: (type: string) => outputs[type] ?? "data:image/png;base64,",
  };
  const realCreate = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((tag: string) =>
    tag === "canvas" ? (canvas as unknown as HTMLCanvasElement) : realCreate(tag),
  );
  return { canvas, drawImage };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("prepareLogoDataUrl", () => {
  it("keeps a small file as it is", async () => {
    const result = await prepareLogoDataUrl(new File(["png"], "logo.png", { type: "image/png" }));
    expect(result.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("scales a large raster logo down to 512px as PNG", async () => {
    stubImage(2048, 1024);
    const { canvas, drawImage } = stubCanvas({ "image/png": "data:image/png;base64,AAAA" });

    await expect(prepareLogoDataUrl(bigPng())).resolves.toBe("data:image/png;base64,AAAA");
    expect(canvas.width).toBe(512);
    expect(canvas.height).toBe(256);
    expect(drawImage).toHaveBeenCalled();
  });

  it("falls back to WebP when the PNG is still too large", async () => {
    stubImage(300, 300);
    const { canvas } = stubCanvas({
      "image/png": `data:image/png;base64,${"A".repeat(LOGO_DATA_URL_MAX_CHARS)}`,
      "image/webp": "data:image/webp;base64,BBBB",
    });

    await expect(prepareLogoDataUrl(bigPng())).resolves.toBe("data:image/webp;base64,BBBB");
    // Already small enough: never enlarged.
    expect(canvas.width).toBe(300);
  });

  it("gives up when no encoding fits, or the browser cannot draw it", async () => {
    stubImage(300, 300);
    stubCanvas({
      "image/png": `data:image/png;base64,${"A".repeat(LOGO_DATA_URL_MAX_CHARS)}`,
      // A browser without WebP encoding hands back PNG instead.
      "image/webp": "data:image/png;base64,CCCC",
    });
    await expect(prepareLogoDataUrl(bigPng())).rejects.toBeInstanceOf(LogoTooLargeError);

    vi.restoreAllMocks();
    stubCanvas({}, false);
    await expect(prepareLogoDataUrl(bigPng())).rejects.toBeInstanceOf(LogoTooLargeError);
  });

  it("refuses an image with no size, and one that cannot be decoded", async () => {
    stubImage(0, 0);
    await expect(prepareLogoDataUrl(bigPng())).rejects.toBeInstanceOf(LogoTooLargeError);

    stubImage(10, 10, true);
    await expect(prepareLogoDataUrl(bigPng())).rejects.toThrow("image_decode_failed");
  });

  it("never resamples an SVG", async () => {
    const svg = new File([new Uint8Array(1024 * 1024)], "logo.svg", { type: "image/svg+xml" });
    await expect(prepareLogoDataUrl(svg)).rejects.toBeInstanceOf(LogoTooLargeError);
  });

  it("reports a file the browser cannot read", async () => {
    class BrokenReader {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      result: string | null = null;
      error = new Error("read_failed");
      readAsDataURL() {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("FileReader", BrokenReader);
    await expect(prepareLogoDataUrl(bigPng())).rejects.toThrow("read_failed");
  });
});
