/**
 * Content-Security-Policy for every page the app serves.
 *
 * The point is `script-src`: only scripts carrying this response's one-time nonce
 * run, plus whatever those scripts load themselves (`strict-dynamic`: bundle
 * chunks, the ONLYOFFICE API). If markup ever slips past the sanitizer, its inline
 * `<script>`, `onerror=` and `javascript:` links are dead on arrival.
 *
 * Images, media and fetches stay open to other hosts on purpose: pages embed
 * remote images, and Object Storage previews read presigned URLs on a host only
 * the backend knows.
 */

/** Where the ONLYOFFICE editor frame may come from. */
export function officeFrameSource(rawUrl: string | undefined): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl ?? "");
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  // The editor swaps a loopback address for whatever host the browser is on
  // (see office-attachment-editor.tsx), so any host on that port has to pass.
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    const port = url.port || (url.protocol === "https:" ? "443" : "80");
    return `${url.protocol}//*:${port}`;
  }
  return url.origin;
}

export function buildContentSecurityPolicy({
  nonce,
  officeUrl,
  isDev = false,
}: {
  nonce: string;
  officeUrl?: string;
  isDev?: boolean;
}): string {
  const office = officeFrameSource(officeUrl);
  const directives: Record<string, (string | null)[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // PDF.js decodes some images with WebAssembly. This does not allow eval().
      "'wasm-unsafe-eval'",
      // React's error overlay and hot reload use eval() under `next dev`.
      isDev ? "'unsafe-eval'" : null,
    ],
    // Editor, diagrams and document previews all set inline styles. The Google
    // hosts serve the slide theme fonts of presentation mode.
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "data:", "blob:", "https://fonts.gstatic.com"],
    "img-src": ["'self'", "data:", "blob:", "http:", "https:"],
    "media-src": ["'self'", "data:", "blob:", "http:", "https:"],
    "connect-src": ["'self'", "data:", "blob:", "http:", "https:", isDev ? "ws:" : null],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'self'", "blob:", office],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.filter(Boolean).join(" ")}`)
    .join("; ");
}

/**
 * The nonce this page was served with. A window opened with `window.open("")`
 * inherits the page's policy, so scripts written into it need the same nonce.
 */
export function currentCspNonce(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce || undefined;
}
