/**
 * Turns an uploaded logo file into the data URL stored in site settings.
 *
 * The backend caps `custom_logo_url` at 1,000,000 characters
 * (`SiteSettingsUpdate.custom_logo_url` in `backend/app/schemas/site_settings.py`),
 * which a base64 data URL passes at roughly 730 KB of image. The logo is only
 * ever drawn at icon size, so a larger raster image is scaled down in the
 * browser instead of being rejected by the server as an invalid payload.
 */
export const LOGO_DATA_URL_MAX_CHARS = 1_000_000;

/** Longest side of a scaled-down logo. Plenty for a 36px mark on HiDPI screens. */
const LOGO_MAX_SIDE_PX = 512;

export class LogoTooLargeError extends Error {
  constructor() {
    super("logo_too_large");
    this.name = "LogoTooLargeError";
  }
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image_decode_failed"));
    image.src = src;
  });
}

async function downscale(dataUrl: string): Promise<string> {
  const image = await loadImage(dataUrl);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new LogoTooLargeError();
  const scale = Math.min(1, LOGO_MAX_SIDE_PX / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new LogoTooLargeError();
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // PNG keeps transparency; WebP is the smaller fallback for photographic logos.
  for (const type of ["image/png", "image/webp"]) {
    const result = canvas.toDataURL(type, 0.92);
    if (result.startsWith(`data:${type}`) && result.length <= LOGO_DATA_URL_MAX_CHARS) {
      return result;
    }
  }
  throw new LogoTooLargeError();
}

export async function prepareLogoDataUrl(file: File): Promise<string> {
  const dataUrl = await readAsDataUrl(file);
  if (dataUrl.length <= LOGO_DATA_URL_MAX_CHARS) return dataUrl;
  // A vector logo cannot be shrunk by resampling without losing what makes it SVG.
  if (file.type === "image/svg+xml") throw new LogoTooLargeError();
  return downscale(dataUrl);
}
