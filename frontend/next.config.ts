import type { NextConfig } from "next";

// Spreadsheet previews only ever run in the browser, yet the server build would
// bundle ExcelJS's Node version, whose zip reader wants the AWS SDK. Use the
// browser build on both sides.
const EXCELJS_BROWSER_BUILD = "exceljs/dist/exceljs.min.js";

const nextConfig: NextConfig = {
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, exceljs$: EXCELJS_BROWSER_BUILD };
    return config;
  },
  turbopack: { resolveAlias: { exceljs: EXCELJS_BROWSER_BUILD } },
  // Emits a minimal self-contained server bundle for the runtime Docker stage.
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // The app never uses next/image, so the optimizer would only be an open endpoint
  // that decodes images on behalf of anyone who asks.
  images: { unoptimized: true },
  experimental: {
    // The same proxy also gives up on a slow *response*: unset, it aborts any
    // request the backend is still answering after 30 s, and the browser gets
    // a bare 500 (frontend log: "Failed to proxy ... socket hang up") even
    // though the backend goes on to finish with a 200. `POST
    // /confluence-imports/archives/{id}/scan` reads the whole uploaded archive
    // out of object storage, which for a real Confluence export takes minutes:
    // the upload finished, but the space picker never opened until a refresh
    // restored the scanned archive from the server.
    proxyTimeout: 15 * 60 * 1000,
    // The /api/v1/:path* rewrite below proxies every backend request
    // through this dev/runtime server, which by default only buffers the
    // first 10MB of a request body before silently truncating it - past
    // that, "Restore WikiHub Backup" (a single multipart upload, unlike
    // the Confluence importer's chunked one) sent a corrupt, truncated
    // body, and the backend connection died with "socket hang up",
    // surfacing to the user as a generic 500. Raised well above the
    // backend's default `max_import_size_mb` (1024MB, see
    // backend/app/core/config.py) so an out-of-the-box restore fits
    // comfortably; an admin who raises that setting far beyond this needs
    // to raise this ceiling too, or hit the same truncation again.
    proxyClientMaxBodySize: 2 * 1024 * 1024 * 1024, // 2GB
  },
  // The backend's headless-browser export visits /print via the Docker
  // service hostname ("http://frontend:3000/print?..."), not localhost. Next
  // dev's cross-origin guard blocks unrecognised hosts from dev-only
  // resources (HMR, RSC) by default, which silently stalls client hydration
  // for that request - the exported page's readiness signal then never
  // fires. Harmless outside `next dev`; ignored in production builds.
  //
  // The same guard blocks a tunnel (ngrok) opened in `next dev`: the page
  // arrives but its dev-only requests get 403, so it never hydrates and the
  // sign-in form does nothing. Tunnel hosts are therefore allowed too.
  allowedDevOrigins: [
    "frontend",
    "*.ngrok-free.app",
    "*.ngrok-free.dev",
    "*.ngrok.app",
    "*.ngrok.io",
  ],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
  async rewrites() {
    const backendUrl = process.env.API_INTERNAL_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
