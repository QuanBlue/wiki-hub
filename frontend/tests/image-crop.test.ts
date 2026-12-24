import { describe, expect, it, vi } from "vitest";

import { cropGeometry, cropImageFile } from "@/lib/image-crop";

describe("cropGeometry", () => {
  it("centers and crops a wide image into a square avatar", () => {
    const crop = cropGeometry(
      { width: 1200, height: 600 },
      { width: 240, height: 240 },
      1,
      { x: 0, y: 0 },
    );
    expect(crop.sourceX).toBe(300);
    expect(crop.sourceY).toBe(0);
    expect(crop.sourceWidth).toBe(600);
    expect(crop.sourceHeight).toBe(600);
  });

  it("keeps a dragged, zoomed cover inside the source image", () => {
    const crop = cropGeometry(
      { width: 1000, height: 500 },
      { width: 400, height: 100 },
      2,
      { x: 999, y: -999 },
    );
    expect(crop.sourceX).toBe(0);
    expect(crop.sourceY).toBe(375);
    expect(crop.sourceWidth).toBe(500);
    expect(crop.sourceHeight).toBe(125);
  });
});

describe("cropImageFile", () => {
  const image = { naturalWidth: 800, naturalHeight: 800 } as HTMLImageElement;
  const crop = (name: string, type: string, kind: "avatar" | "cover") =>
    cropImageFile(
      new File(["x"], name, { type }),
      image,
      { width: 200, height: 200 },
      1,
      { x: 0, y: 0 },
      kind,
    );

  /** A canvas that gives ``blob`` back, and tells which type it was asked for. */
  function canvas(blob: Blob | null) {
    const types: (string | undefined)[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done, type) => {
      types.push(type);
      done(blob);
    });
    return types;
  }

  it("keeps a JPEG a JPEG and makes anything else a PNG", async () => {
    const types = canvas(new Blob(["cropped"]));

    const photo = await crop("beach.photo.jpeg", "image/jpeg", "cover");
    expect([photo.name, photo.type]).toEqual(["beach.photo.jpg", "image/jpeg"]);
    const drawing = await crop("me.webp", "image/webp", "avatar");
    expect([drawing.name, drawing.type]).toEqual(["me.png", "image/png"]);
    expect(types).toEqual(["image/jpeg", "image/png"]);
  });

  it("names a file that has only an extension after what it is for", async () => {
    canvas(new Blob(["cropped"]));
    expect((await crop(".png", "image/png", "avatar")).name).toBe("avatar.png");
  });

  it("says so when the browser cannot write the cropped image", async () => {
    canvas(null);
    await expect(crop("me.png", "image/png", "avatar")).rejects.toThrow(
      "Could not crop the image.",
    );
  });
});
