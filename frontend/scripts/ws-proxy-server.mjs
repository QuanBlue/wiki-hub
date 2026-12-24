import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

/**
 * The X-Forwarded-For chain with the address that connected to us added last.
 * The backend reads it from the right (WIKIHUB_TRUSTED_PROXIES), so whatever a
 * visitor put in the header themselves is never believed.
 */
function forwardedFor(req) {
  const previous = req.headers["x-forwarded-for"];
  return [previous, req.socket?.remoteAddress].filter(Boolean).join(", ");
}

/**
 * Build raw HTTP/1.1 upgrade request bytes forwarding headers cleanly.
 */
function buildUpgradeRequest(req, targetHost) {
  const lines = [`${req.method || "GET"} ${req.url || "/"} HTTP/${req.httpVersion || "1.1"}`];
  const rawHeaders = req.rawHeaders || [];
  let hasHost = false;
  let originalHost = "";
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = rawHeaders[i];
    const value = rawHeaders[i + 1] ?? "";
    const lower = name.toLowerCase();
    if (lower === "host") {
      hasHost = true;
      originalHost = value;
      lines.push(`Host: ${targetHost}`);
    } else if (lower !== "x-forwarded-for") {
      lines.push(`${name}: ${value}`);
    }
  }
  if (!hasHost) {
    lines.push(`Host: ${targetHost}`);
  }
  if (originalHost) {
    lines.push(`X-Forwarded-Host: ${originalHost}`);
  }
  const chain = forwardedFor(req);
  if (chain) {
    lines.push(`X-Forwarded-For: ${chain}`);
  }
  lines.push("");
  lines.push("");
  return lines.join("\r\n");
}

function parseTargetUrl(rawUrl, fallback) {
  const base = (rawUrl || fallback).replace(/\/+$/, "");
  const parsed = new URL(base);
  const isHttps = parsed.protocol === "https:" || parsed.protocol === "wss:";
  const port = parsed.port ? Number(parsed.port) : isHttps ? 443 : 80;
  return {
    hostname: parsed.hostname,
    port,
    host: parsed.host,
    isHttps,
  };
}

/**
 * Create an HTTP + WebSocket proxy server sitting in front of Next.js.
 * Regular HTTP requests stream directly to Next.js without body buffering;
 * WebSocket upgrades on `/api/v1/*` tunnel directly to `apiInternalBaseUrl`.
 */
export function createProxyServer({ nextPort, apiInternalBaseUrl }) {
  const apiTarget = parseTargetUrl(apiInternalBaseUrl, "http://localhost:8000");

  const server = http.createServer((req, res) => {
    const proxyReq = http.request(
      {
        hostname: "127.0.0.1",
        port: nextPort,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, "x-forwarded-for": forwardedFor(req) },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      },
    );

    proxyReq.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
      }
      res.end("Frontend server is starting or unavailable.");
    });

    req.on("aborted", () => proxyReq.destroy());
    req.pipe(proxyReq);
  });

  server.on("upgrade", (req, clientSocket, head) => {
    const urlPath = req.url || "/";
    const toApi = urlPath === "/api/v1" || urlPath.startsWith("/api/v1/");
    const target = toApi
      ? apiTarget
      : {
          hostname: "127.0.0.1",
          port: nextPort,
          host: req.headers.host || `127.0.0.1:${nextPort}`,
          isHttps: false,
        };

    const connectOpts = { host: target.hostname, port: target.port };
    const upstream = target.isHttps
      ? tls.connect({ ...connectOpts, servername: target.hostname })
      : net.connect(connectOpts);

    const destroyBoth = () => {
      if (!clientSocket.destroyed) clientSocket.destroy();
      if (!upstream.destroyed) upstream.destroy();
    };

    clientSocket.on("error", destroyBoth);
    upstream.on("error", destroyBoth);

    upstream.once(target.isHttps ? "secureConnect" : "connect", () => {
      upstream.write(buildUpgradeRequest(req, target.host));
      if (head && head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
  });

  return server;
}

function startCli() {
  const args = process.argv.slice(2);
  const isDev = args.includes("--dev");
  const publicPort = Number(process.env.PORT || 3000);
  const hostname = process.env.HOSTNAME || "0.0.0.0";
  const nextInternalPort = Number(process.env.NEXT_INTERNAL_PORT || 3001);
  const apiInternalBaseUrl =
    process.env.API_INTERNAL_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:8000";

  const childArgs = isDev
    ? [
        path.resolve("node_modules/next/dist/bin/next"),
        "dev",
        "--webpack",
        "-H",
        "127.0.0.1",
        "-p",
        String(nextInternalPort),
      ]
    : ["server.js"];

  const child = spawn(process.execPath, childArgs, {
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(nextInternalPort),
      HOSTNAME: "127.0.0.1",
    },
  });

  const server = createProxyServer({
    nextPort: nextInternalPort,
    apiInternalBaseUrl,
  });

  server.listen(publicPort, hostname, () => {
    console.log(
      `[ws-proxy] listening on http://${hostname}:${publicPort} -> next=127.0.0.1:${nextInternalPort}, ws-api=${apiInternalBaseUrl}`,
    );
  });

  const shutdown = (signal) => {
    server.close();
    if (!child.killed) {
      child.kill(signal);
    }
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  child.on("exit", (code) => {
    server.close();
    process.exit(code ?? 0);
  });
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  startCli();
}
