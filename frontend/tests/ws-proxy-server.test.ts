import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createProxyServer } from "../scripts/ws-proxy-server.mjs";

const servers: Array<http.Server> = [];
const sockets: Array<net.Socket> = [];

function listen(server: http.Server): Promise<number> {
  servers.push(server);
  server.on("connection", (socket) => {
    sockets.push(socket);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve(addr.port);
    });
  });
}

afterEach(async () => {
  for (const sock of sockets.splice(0)) {
    sock.destroy();
  }
  await Promise.all(
    servers.splice(0).map(
      (srv) =>
        new Promise<void>((resolve) => {
          srv.closeAllConnections?.();
          srv.close(() => resolve());
        }),
    ),
  );
});

describe("ws-proxy-server", () => {
  it("forwards standard HTTP requests to Next.js and returns 503 when Next.js is down", async () => {
    const nextServer = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ url: req.url, method: req.method }));
    });
    const nextPort = await listen(nextServer);

    const apiServer = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end("api");
    });
    const apiPort = await listen(apiServer);

    const proxy = createProxyServer({
      nextPort,
      apiInternalBaseUrl: `http://127.0.0.1:${apiPort}`,
    });
    const proxyPort = await listen(proxy);

    const res = await fetch(`http://127.0.0.1:${proxyPort}/spaces/ENG/pages/home?view=1`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: "/spaces/ENG/pages/home?view=1",
      method: "GET",
    });

    await new Promise<void>((resolve) => nextServer.close(() => resolve()));
    const downRes = await fetch(`http://127.0.0.1:${proxyPort}/spaces/ENG`);
    expect(downRes.status).toBe(503);
    expect(await downRes.text()).toContain("unavailable");
  });

  it("adds the connecting address after whatever X-Forwarded-For the visitor sent", async () => {
    const seen: string[] = [];
    const record = (req: http.IncomingMessage) => {
      seen.push(String(req.headers["x-forwarded-for"] ?? ""));
    };
    const nextServer = http.createServer((req, res) => {
      record(req);
      res.end("ok");
    });
    const apiServer = http.createServer();
    apiServer.on("upgrade", (req, socket) => {
      record(req);
      socket.end("HTTP/1.1 101 Switching Protocols\r\n\r\n");
    });
    const proxy = createProxyServer({
      nextPort: await listen(nextServer),
      apiInternalBaseUrl: `http://127.0.0.1:${await listen(apiServer)}`,
    });
    const proxyPort = await listen(proxy);

    await fetch(`http://127.0.0.1:${proxyPort}/`, { headers: { "X-Forwarded-For": "1.2.3.4" } });
    await new Promise<void>((resolve, reject) => {
      const sock = net.connect(proxyPort, "127.0.0.1", () => {
        sock.write(
          "GET /api/v1/x HTTP/1.1\r\nHost: h\r\nX-Forwarded-For: 1.2.3.4\r\n" +
            "Upgrade: websocket\r\nConnection: Upgrade\r\n\r\n",
        );
      });
      sockets.push(sock);
      sock.on("data", () => resolve());
      sock.on("error", reject);
    });

    expect(seen).toEqual(["1.2.3.4, 127.0.0.1", "1.2.3.4, 127.0.0.1"]);
  });

  it("tunnels /api/v1/* WebSocket upgrades to apiInternalBaseUrl and other upgrades to Next.js", async () => {
    const seenUpgrades: Array<{ target: string; url: string; host: string; xfh: string; cookie: string }> = [];

    const attachUpgradeEcho = (srv: http.Server, label: string) => {
      srv.on("upgrade", (req, socket) => {
        sockets.push(socket as net.Socket);
        seenUpgrades.push({
          target: label,
          url: req.url ?? "",
          host: String(req.headers.host ?? ""),
          xfh: String(req.headers["x-forwarded-host"] ?? ""),
          cookie: String(req.headers.cookie ?? ""),
        });
        socket.write(
          "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n\r\n" +
            `hello-from-${label}`,
        );
        socket.on("data", (chunk) => {
          socket.write(chunk);
        });
      });
    };

    const nextServer = http.createServer();
    const apiServer = http.createServer();
    attachUpgradeEcho(nextServer, "next");
    attachUpgradeEcho(apiServer, "api");

    const nextPort = await listen(nextServer);
    const apiPort = await listen(apiServer);
    const proxy = createProxyServer({
      nextPort,
      apiInternalBaseUrl: `http://127.0.0.1:${apiPort}`,
    });
    const proxyPort = await listen(proxy);

    const runUpgrade = (path: string) =>
      new Promise<string>((resolve, reject) => {
        const sock = net.connect(proxyPort, "127.0.0.1", () => {
          sock.write(
            `GET ${path} HTTP/1.1\r\n` +
              `Host: wiki.example.test\r\n` +
              `Upgrade: websocket\r\n` +
              `Connection: Upgrade\r\n` +
              `Cookie: wikihub_access=abc\r\n\r\n`,
          );
        });
        sockets.push(sock);
        let received = "";
        sock.on("data", (buf) => {
          received += buf.toString("utf8");
          if (received.includes("101 Switching Protocols") && received.includes("hello-from-")) {
            sock.destroy();
            resolve(received);
          }
        });
        sock.on("error", reject);
      });

    const apiResp = await runUpgrade("/api/v1/spaces/ENG/pages/home/collab/ws");
    expect(apiResp).toContain("hello-from-api");

    const nextResp = await runUpgrade("/_next/webpack-hmr");
    expect(nextResp).toContain("hello-from-next");

    expect(seenUpgrades).toEqual([
      {
        target: "api",
        url: "/api/v1/spaces/ENG/pages/home/collab/ws",
        host: `127.0.0.1:${apiPort}`,
        xfh: "wiki.example.test",
        cookie: "wikihub_access=abc",
      },
      {
        target: "next",
        url: "/_next/webpack-hmr",
        host: "wiki.example.test",
        xfh: "wiki.example.test",
        cookie: "wikihub_access=abc",
      },
    ]);
  });

  it("closes upgrade client socket cleanly when upstream refuses connection", async () => {
    const deadServer = http.createServer();
    const deadPort = await listen(deadServer);
    await new Promise<void>((resolve) => deadServer.close(() => resolve()));

    const nextServer = http.createServer();
    const nextPort = await listen(nextServer);

    const proxy = createProxyServer({
      nextPort,
      apiInternalBaseUrl: `http://127.0.0.1:${deadPort}`,
    });
    const proxyPort = await listen(proxy);

    const closed = await new Promise<boolean>((resolve) => {
      const sock = net.connect(proxyPort, "127.0.0.1", () => {
        sock.write(
          "GET /api/v1/spaces/ENG/pages/home/collab/ws HTTP/1.1\r\n" +
            "Host: localhost\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n\r\n",
        );
      });
      sock.on("close", () => resolve(true));
      sock.on("error", () => resolve(true));
    });
    expect(closed).toBe(true);
  });
});
