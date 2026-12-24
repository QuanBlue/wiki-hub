import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ImageCropDialog } from "@/components/account/image-crop-dialog";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

const drawImage = vi.fn();

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:source");
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = 1200;
      naturalHeight = 600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 600,
    height: 100,
  } as DOMRect);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
    (callback) => {
      callback(new Blob(["cropped"], { type: "image/png" }));
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  drawImage.mockClear();
  toastError.mockClear();
});

it.each([
  { kind: "cover" as const, width: 600, height: 160, output: [1500, 400] },
  { kind: "avatar" as const, width: 240, height: 240, output: [512, 512] },
])("uses the same positioned crop for the $kind preview and upload", async ({ kind, width, height, output }) => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width,
    height,
  } as DOMRect);
  const onApply = vi.fn();
  const file = new File(["original"], `${kind}.webp`, { type: "image/webp" });
  render(
    <ImageCropDialog
      file={file}
      kind={kind}
      onApply={onApply}
      onClose={vi.fn()}
    />,
  );

  const position = screen.getByRole("group", {
    name: "Image position. Use arrow keys to move.",
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
  );
  fireEvent.change(screen.getByRole("slider", { name: "Zoom" }), {
    target: { value: "2" },
  });
  fireEvent.keyDown(position, { key: "ArrowLeft" });
  fireEvent.click(screen.getByRole("button", { name: "Use image" }));

  await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
  const cropped = onApply.mock.calls[0]![0] as File;
  expect(cropped.name).toBe(`${kind}.png`);
  expect(cropped.type).toBe("image/png");
  const preview = drawImage.mock.calls.filter((call) =>
    call.slice(-2).every((value, index) => value === [width, height][index]),
  ).at(-1);
  const upload = drawImage.mock.calls.find((call) =>
    call.slice(-2).every((value, index) => value === output[index]),
  );
  expect(preview).toBeDefined();
  expect(upload).toBeDefined();
  expect(upload!.slice(1, 5)).toEqual(preview!.slice(1, 5));
  expect((upload![1] as number)).toBeGreaterThan(0);
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
});

it("preserves animated GIF avatars instead of flattening them onto a canvas", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 240,
    height: 240,
  } as DOMRect);
  const onApply = vi.fn();
  const file = new File(["GIF89a"], "wave.gif", { type: "image/gif" });
  render(
    <ImageCropDialog
      file={file}
      kind="avatar"
      onApply={onApply}
      onClose={vi.fn()}
    />,
  );

  const position = screen.getByRole("group", {
    name: "Image position. Use arrow keys to move.",
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
  );
  expect(document.querySelector("canvas")).not.toBeInTheDocument();
  const preview = document.querySelector<HTMLImageElement>("img[src='blob:source']");
  expect(preview).toBeInTheDocument();

  fireEvent.change(screen.getByRole("slider", { name: "Zoom" }), {
    target: { value: "2" },
  });
  fireEvent.keyDown(position, { key: "ArrowRight" });
  fireEvent.click(screen.getByRole("button", { name: "Use image" }));

  await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
  const [appliedFile, crop] = onApply.mock.calls[0]!;
  expect(appliedFile).toBe(file);
  expect((appliedFile as File).type).toBe("image/gif");
  expect(crop.zoom).toBe(2);
  expect(crop.x).toBeGreaterThan(0);
  expect(drawImage).not.toHaveBeenCalled();
});

it("clamps GIF positioning so dragging cannot expose an empty gap", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 240,
    height: 240,
  } as DOMRect);
  const onApply = vi.fn();
  const file = new File(["GIF89a"], "wide.gif", { type: "image/gif" });
  render(
    <ImageCropDialog
      file={file}
      kind="avatar"
      onApply={onApply}
      onClose={vi.fn()}
    />,
  );

  const position = screen.getByRole("group", {
    name: "Image position. Use arrow keys to move.",
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
  );

  // Move far past the right/up bounds (image is 1200x600 => 2:1, so at zoom=1 max x=0.5, max y=0).
  for (let i = 0; i < 30; i += 1) {
    fireEvent.keyDown(position, { key: "ArrowRight" });
    fireEvent.keyDown(position, { key: "ArrowUp" });
  }
  const preview = document.querySelector<HTMLImageElement>("img[src='blob:source']")!;
  expect(preview.style.width).toBe("200%");
  expect(preview.style.height).toBe("100%");
  expect(preview.style.left).toBe("100%");
  expect(preview.style.top).toBe("50%");

  fireEvent.click(screen.getByRole("button", { name: "Use image" }));
  await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
  expect(onApply.mock.calls[0]![1]).toEqual({ zoom: 1, x: 0.5, y: 0 });
});

it("preserves animated GIF covers with 15:4 positioning instead of flattening onto a canvas", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 600,
    height: 160,
  } as DOMRect);
  const onApply = vi.fn();
  const file = new File(["GIF89a"], "banner.gif", { type: "image/gif" });
  render(
    <ImageCropDialog
      file={file}
      kind="cover"
      onApply={onApply}
      onClose={vi.fn()}
    />,
  );

  const position = screen.getByRole("group", {
    name: "Image position. Use arrow keys to move.",
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
  );
  expect(document.querySelector("canvas")).not.toBeInTheDocument();
  const preview = document.querySelector<HTMLImageElement>("img[src='blob:source']")!;
  // 1200x600 (2:1) inside 600x160 (15:4): width=100%, height=187.5%.
  expect(preview.style.width).toBe("100%");
  expect(preview.style.height).toBe("187.5%");

  fireEvent.keyDown(position, { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("button", { name: "Use image" }));

  await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
  const [appliedFile, crop] = onApply.mock.calls[0]!;
  expect(appliedFile).toBe(file);
  expect((appliedFile as File).type).toBe("image/gif");
  expect(crop.y).toBeGreaterThan(0);
  expect(drawImage).not.toHaveBeenCalled();
});

it("allows 6 MB animated GIF avatars and notifies on 11 MB oversized avatars", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 240,
    height: 240,
  } as DOMRect);

  const onApply = vi.fn();
  const sixMbGif = new File(["GIF89a"], "six.gif", { type: "image/gif" });
  Object.defineProperty(sixMbGif, "size", { value: 6 * 1024 * 1024 });

  const view = render(
    <ImageCropDialog
      file={sixMbGif}
      kind="avatar"
      onApply={onApply}
      onClose={vi.fn()}
    />,
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Use image" }));
  await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
  view.unmount();

  const elevenMbGif = new File(["GIF89a"], "eleven.gif", { type: "image/gif" });
  Object.defineProperty(elevenMbGif, "size", { value: 11 * 1024 * 1024 });
  render(
    <ImageCropDialog
      file={elevenMbGif}
      kind="avatar"
      onApply={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Use image" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Use image" }));
  expect(await screen.findByText("Profile pictures must be 10 MB or smaller.")).toBeInTheDocument();
  expect(toastError).toHaveBeenCalledWith("Profile pictures must be 10 MB or smaller.");
});

it("draws at the frame's own size when the browser does not say how dense its pixels are", async () => {
  vi.stubGlobal("devicePixelRatio", 0);
  render(
    <ImageCropDialog
      file={new File(["x"], "a.png", { type: "image/png" })}
      kind="cover"
      onApply={vi.fn()}
      onClose={vi.fn()}
    />,
  );

  await waitFor(() => expect(drawImage).toHaveBeenCalled());
  const canvas = document.querySelector("canvas")!;
  expect([canvas.width, canvas.height]).toEqual([600, 100]);
});

it("cannot be dragged before the picture has loaded, and follows the pointer after", async () => {
  let load!: () => void;
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = 1200;
      naturalHeight = 600;
      onload: (() => void) | null = null;
      set src(_value: string) {
        load = () => this.onload?.();
      }
    },
  );
  const capture = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "setPointerCapture", { configurable: true, value: capture });
  const onApply = vi.fn();
  render(
    <ImageCropDialog
      file={new File(["GIF89a"], "wide.gif", { type: "image/gif" })}
      kind="cover"
      onApply={onApply}
      onClose={vi.fn()}
    />,
  );
  const position = screen.getByRole("group", { name: "Image position. Use arrow keys to move." });
  // jsdom has no PointerEvent: a mouse event of that type carries the position.
  const drag = (to: number) => {
    fireEvent(position, new MouseEvent("pointerdown", { bubbles: true, clientY: 0 }));
    fireEvent(position, new MouseEvent("pointermove", { bubbles: true, clientY: to }));
    fireEvent(position, new MouseEvent("pointerup", { bubbles: true, clientY: to }));
  };

  drag(20);
  expect(capture).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Use image" })).toBeDisabled();

  await act(async () => load());
  drag(20);
  expect(capture).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Use image" }));
  await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
  // 20 of the frame's 100 pixels: the drag that came too early left no trace.
  expect(onApply.mock.calls[0]![1]).toEqual({ zoom: 1, x: 0, y: 0.2 });
  Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
});
