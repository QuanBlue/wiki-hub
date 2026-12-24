import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "@/lib/api-client";
import {
  nasApi,
  nasConnectionContentUrl,
  nasConnectionMediaTracksPath,
  nasContentUrl,
  nasCrumbs,
  nasJoin,
  nasLinkUrl,
  nasMediaTracksPath,
  nasNeedsCompatVideo,
  nasPreviewKind,
  nasWithCompatUrl,
  publicNasContentUrl,
  publicNasMediaTracksPath,
} from "@/lib/nas";

import { nasLinkGrant } from "./nas-fixtures";

vi.mock("@/lib/api-client", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const ORIGIN = window.location.origin;

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("nasApi", () => {
  const connection = {
    name: "N",
    host: "h",
    port: 445,
    share_name: "s",
    base_path: "",
    domain: "",
    username: "u",
    require_encryption: false,
  };
  const share = {
    connection_id: "c",
    path: "a",
    recipients: [],
    permission: "view" as const,
    expires_in_days: null,
  };
  const link = {
    connection_id: "c",
    path: "a",
    kind: "public" as const,
    permission: "view" as const,
    expires_in_days: 7,
  };
  const chat = {
    connection_id: "c",
    path: "a",
    permission: "view" as const,
    expires_in_days: null,
  };

  // Ids and tokens hold a slash here: each must reach the server as one path segment.
  it.each<
    [
      string,
      () => unknown,
      "get" | "post" | "put" | "patch" | "delete",
      unknown[],
    ]
  >([
    ["status", () => nasApi.status(), "get", ["/api/v1/nas/status"]],
    [
      "admin settings",
      () => nasApi.adminSettings(),
      "get",
      ["/api/v1/admin/nas/settings"],
    ],
    [
      "saving admin settings",
      () => nasApi.updateAdminSettings({ enabled: true }),
      "put",
      ["/api/v1/admin/nas/settings", { enabled: true }],
    ],
    [
      "connections",
      () => nasApi.connections(),
      "get",
      ["/api/v1/nas/connections"],
    ],
    [
      "adding a connection",
      () => nasApi.createConnection(connection),
      "post",
      ["/api/v1/nas/connections", connection],
    ],
    [
      "changing a connection",
      () => nasApi.updateConnection("a/b", { is_active: false }),
      "patch",
      ["/api/v1/nas/connections/a%2Fb", { is_active: false }],
    ],
    [
      "removing a connection",
      () => nasApi.deleteConnection("a/b"),
      "delete",
      ["/api/v1/nas/connections/a%2Fb"],
    ],
    [
      "checking a connection",
      () => nasApi.checkConnection("a/b"),
      "post",
      ["/api/v1/nas/connections/a%2Fb/check"],
    ],
    [
      "browsing",
      () => nasApi.browse("a/b", "x/y"),
      "get",
      ["/api/v1/nas/connections/a%2Fb/browse", { query: { path: "x/y" } }],
    ],
    [
      "recipient search",
      () => nasApi.candidates("bo"),
      "get",
      ["/api/v1/nas/share-candidates", { query: { q: "bo" } }],
    ],
    [
      "looking an item up",
      () => nasApi.lookup("c", "x"),
      "get",
      [
        "/api/v1/nas/items/lookup",
        { query: { connection_id: "c", path: "x" } },
      ],
    ],
    [
      "sharing",
      () => nasApi.share(share),
      "post",
      ["/api/v1/nas/shares", share],
    ],
    [
      "creating a link",
      () => nasApi.createLink(link),
      "post",
      ["/api/v1/nas/links", link],
    ],
    [
      "access",
      () => nasApi.access("a/b"),
      "get",
      ["/api/v1/nas/items/a%2Fb/access"],
    ],
    [
      "stopping sharing",
      () => nasApi.stopSharing("a/b"),
      "delete",
      ["/api/v1/nas/items/a%2Fb/access"],
    ],
    [
      "changing a grant",
      () => nasApi.updateGrant("a/b", { clear_password: true }),
      "patch",
      ["/api/v1/nas/grants/a%2Fb", { clear_password: true }],
    ],
    [
      "revoking a grant",
      () => nasApi.revokeGrant("a/b"),
      "delete",
      ["/api/v1/nas/grants/a%2Fb"],
    ],
    [
      "shared by me",
      () => nasApi.sharedByMe(),
      "get",
      ["/api/v1/nas/shared-by-me"],
    ],
    [
      "shared with me",
      () => nasApi.sharedWithMe(),
      "get",
      ["/api/v1/nas/shared-with-me"],
    ],
    [
      "opening an item",
      () => nasApi.view("a/b", "x", "tok"),
      "get",
      ["/api/v1/nas/items/a%2Fb", { query: { path: "x", link: "tok" } }],
    ],
    [
      "opening a WikiHub link",
      () => nasApi.viewLink("a/b", "x"),
      "get",
      ["/api/v1/nas/links/a%2Fb", { query: { path: "x" } }],
    ],
    [
      "opening a public link",
      () => nasApi.publicView("a/b", "x", "key"),
      "get",
      ["/api/v1/public/nas/a%2Fb", { query: { path: "x", key: "key" } }],
    ],
    [
      "unlocking a public link",
      () => nasApi.publicUnlock("a/b", "pw"),
      "post",
      ["/api/v1/public/nas/a%2Fb/unlock", { password: "pw" }],
    ],
    [
      "sending into a chat",
      () => nasApi.shareIntoConversation("a/b", chat),
      "post",
      ["/api/v1/nas/conversations/a%2Fb/share", chat],
    ],
  ])(
    "%s calls its endpoint and returns the answer",
    async (_name, call, method, args) => {
      const answer = { from: "server" };
      vi.mocked(api[method]).mockResolvedValue(answer);

      await expect(call()).resolves.toBe(answer);
      expect(api[method]).toHaveBeenCalledExactlyOnceWith(...args);
    },
  );
});

describe("NAS file addresses", () => {
  it("builds content URLs, leaving out what is not asked for", () => {
    expect(nasContentUrl("i/1", "")).toBe(
      `${ORIGIN}/api/v1/nas/items/i%2F1/content`,
    );
    expect(
      nasContentUrl("i", "a b&c.mp4", {
        download: true,
        link: "tok",
        compat: true,
      }),
    ).toBe(
      `${ORIGIN}/api/v1/nas/items/i/content?path=a+b%26c.mp4&link=tok&download=true&compat=true`,
    );
    expect(nasConnectionContentUrl("c/1", "a.txt")).toBe(
      `${ORIGIN}/api/v1/nas/connections/c%2F1/content?path=a.txt`,
    );
    expect(
      nasConnectionContentUrl("c", "a", { download: true, compat: true }),
    ).toBe(
      `${ORIGIN}/api/v1/nas/connections/c/content?path=a&download=true&compat=true`,
    );
    expect(publicNasContentUrl("t/1", "a", null)).toBe(
      `${ORIGIN}/api/v1/public/nas/t%2F1/content?path=a`,
    );
    expect(
      publicNasContentUrl("t", "a", "k", { download: true, compat: true }),
    ).toBe(
      `${ORIGIN}/api/v1/public/nas/t/content?path=a&key=k&download=true&compat=true`,
    );
  });

  it("builds media-track paths", () => {
    expect(nasMediaTracksPath("i/1", "")).toBe(
      "/api/v1/nas/items/i%2F1/media-tracks",
    );
    expect(nasMediaTracksPath("i", "a.mkv", { link: "tok" })).toBe(
      "/api/v1/nas/items/i/media-tracks?path=a.mkv&link=tok",
    );
    expect(nasConnectionMediaTracksPath("c/1", "a.mkv")).toBe(
      "/api/v1/nas/connections/c%2F1/media-tracks?path=a.mkv",
    );
    expect(publicNasMediaTracksPath("t/1", "a.mkv", "k")).toBe(
      "/api/v1/public/nas/t%2F1/media-tracks?path=a.mkv&key=k",
    );
  });

  it("asks for the browser-compatible stream", () => {
    expect(nasWithCompatUrl("/v?path=a")).toBe(
      `${ORIGIN}/v?path=a&compat=true`,
    );
    // Not a valid address: still ends up with the flag.
    expect(nasWithCompatUrl("http://[bad")).toBe("http://[bad?compat=true");
    expect(nasWithCompatUrl("http://[bad?x=1")).toBe(
      "http://[bad?x=1&compat=true",
    );
    expect(nasNeedsCompatVideo("Film.AVI")).toBe(true);
    expect(nasNeedsCompatVideo("film.mp4")).toBe(false);
    expect(nasNeedsCompatVideo("avi")).toBe(false);
  });

  it("asks for the browser-compatible stream while rendering on the server too", () => {
    vi.stubGlobal("window", undefined);
    expect(nasWithCompatUrl("https://wiki.example/v?path=a")).toBe(
      "https://wiki.example/v?path=a&compat=true",
    );
    expect(nasWithCompatUrl("/v")).toBe("http://localhost/v?compat=true");
  });

  it("makes a grant's link absolute in the browser", () => {
    expect(nasLinkUrl(nasLinkGrant("public", { link_path: null }))).toBeNull();
    const grant = nasLinkGrant("public", { link_path: "/share/nas/tok" });
    expect(nasLinkUrl(grant)).toBe(`${ORIGIN}/share/nas/tok`);
    vi.stubGlobal("window", undefined);
    expect(nasLinkUrl(grant)).toBe("/share/nas/tok");
  });

  it("splits and joins folder paths", () => {
    expect(nasCrumbs("a//b/c")).toEqual([
      { name: "a", path: "a" },
      { name: "b", path: "a/b" },
      { name: "c", path: "a/b/c" },
    ]);
    expect(nasCrumbs("")).toEqual([]);
    expect(nasJoin("", "a")).toBe("a");
    expect(nasJoin("x/y", "a")).toBe("x/y/a");
  });
});

describe("nasPreviewKind", () => {
  it.each([
    ["logo.svg", "image/svg+xml", null],
    ["logo", "image/svg+xml", null],
    ["a.png", "IMAGE/PNG", "image"],
    ["a.bin", "video/mp4", "video"],
    ["a.MKV", null, "video"],
    ["a.mp3", "audio/mpeg", "audio"],
    ["a", "application/pdf", "pdf"],
    ["a.pdf", null, "pdf"],
    ["notes.md", undefined, "text"],
    ["a.zip", "application/zip", null],
    ["README", null, null],
  ])("%s (%s) previews as %s", (name, type, kind) => {
    expect(nasPreviewKind(name, type)).toBe(kind);
  });
});
