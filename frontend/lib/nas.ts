/**
 * NAS connections and NAS file sharing (backend: `app/api/v1/nas.py`).
 *
 * Files never leave the NAS: every preview or download is streamed through
 * WikiHub after it checks the reader's access, so the URLs built here are API
 * URLs, not links to the NAS itself.
 */

import { api } from "@/lib/api-client";
import { apiBaseUrl } from "@/lib/env";
import type { ChatMessage } from "@/types/api";

export type NasGrantKind = "user" | "group" | "conversation" | "organization" | "public";
export type NasPersonKind = "user" | "group" | "conversation";
export type NasLinkKind = "organization" | "public";
export type NasPermission = "view" | "download";

export interface NasStatus {
  enabled: boolean;
  can_use: boolean;
  public_links_enabled: boolean;
  organization_links_enabled: boolean;
  max_public_link_days: number | null;
  has_allowed_hosts: boolean;
}

export interface NasSettings {
  enabled: boolean;
  allowed_hosts: string[];
  public_links_enabled: boolean;
  organization_links_enabled: boolean;
  max_public_link_days: number | null;
}

export interface NasConnection {
  id: string;
  name: string;
  host: string;
  port: number;
  share_name: string;
  base_path: string;
  domain: string;
  username: string;
  require_encryption: boolean;
  is_active: boolean;
  last_checked_at: string | null;
  last_error: string | null;
  shared_item_count: number;
  created_at: string;
  updated_at: string;
}

export interface NasConnectionInput {
  name: string;
  host: string;
  port: number;
  share_name: string;
  base_path: string;
  domain: string;
  username: string;
  password?: string;
  require_encryption: boolean;
}

export interface NasEntry {
  name: string;
  path: string;
  is_dir: boolean;
  size: number;
  modified_at: string | null;
  content_type: string | null;
  shared_item_id?: string | null;
}

/** A folder listing together with the connection it was read from. */
export interface NasFolderView {
  connectionId: string;
  path: string;
  listing: NasListing;
}

export interface NasListing {
  path: string;
  entries: NasEntry[];
  truncated: boolean;
}

export interface NasPrincipal {
  id: string;
  name: string;
  detail: string;
  avatar_url: string | null;
}

export interface NasGrant {
  id: string;
  kind: NasGrantKind;
  permission: NasPermission;
  principal: NasPrincipal | null;
  link_path: string | null;
  has_password: boolean;
  expires_at: string | null;
  is_expired: boolean;
  view_count: number;
  created_at: string;
}

export interface NasOwner {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
}

export interface NasItem {
  id: string;
  name: string;
  path: string;
  is_dir: boolean;
  size_bytes: number;
  modified_at: string | null;
  content_type: string | null;
  owner: NasOwner;
  connection_name: string | null;
  created_at: string;
}

export interface NasItemAccess extends NasItem {
  connection_id: string;
  grants: NasGrant[];
}

export interface NasSharedWithMe extends NasItem {
  permission: NasPermission;
  shared_at: string;
  via: string[];
  expires_at: string | null;
}

export interface NasView {
  item: NasItem;
  permission: NasPermission;
  is_owner: boolean;
  available: boolean;
  unavailable_reason: string | null;
  current_size: number | null;
  current_modified_at: string | null;
  changed_since_shared: boolean;
  listing: NasListing | null;
  entry: NasEntry | null;
}

export interface NasRecipientCandidate {
  kind: NasPersonKind;
  id: string;
  name: string;
  detail: string;
  avatar_url: string | null;
}

export interface NasShareResult {
  item: NasItemAccess;
  skipped: string[];
}

export interface PublicNasView {
  name: string;
  is_dir: boolean;
  owner_name: string;
  permission: NasPermission;
  has_password: boolean;
  is_password_verified: boolean;
  expires_at: string | null;
  access_key: string | null;
  available: boolean;
  unavailable_reason: string | null;
  entry: NasEntry | null;
  listing: NasListing | null;
}

const enc = encodeURIComponent;

export const nasApi = {
  status: () => api.get<NasStatus>("/api/v1/nas/status"),

  adminSettings: () => api.get<NasSettings>("/api/v1/admin/nas/settings"),
  updateAdminSettings: (
    body: Partial<NasSettings> & { clear_max_public_link_days?: boolean },
  ) => api.put<NasSettings>("/api/v1/admin/nas/settings", body),

  connections: () => api.get<NasConnection[]>("/api/v1/nas/connections"),
  createConnection: (body: NasConnectionInput) =>
    api.post<NasConnection>("/api/v1/nas/connections", body),
  updateConnection: (id: string, body: Partial<NasConnectionInput> & { is_active?: boolean }) =>
    api.patch<NasConnection>(`/api/v1/nas/connections/${enc(id)}`, body),
  deleteConnection: (id: string) => api.delete<void>(`/api/v1/nas/connections/${enc(id)}`),
  checkConnection: (id: string) =>
    api.post<{ ok: boolean; code: string | null; message: string | null }>(
      `/api/v1/nas/connections/${enc(id)}/check`,
    ),
  browse: (id: string, path: string) =>
    api.get<NasListing>(`/api/v1/nas/connections/${enc(id)}/browse`, { query: { path } }),

  candidates: (q: string) =>
    api.get<NasRecipientCandidate[]>("/api/v1/nas/share-candidates", { query: { q } }),
  lookup: (connectionId: string, path: string) =>
    api.get<NasItemAccess | null>("/api/v1/nas/items/lookup", {
      query: { connection_id: connectionId, path },
    }),
  share: (body: {
    connection_id: string;
    path: string;
    recipients: { kind: NasPersonKind; id: string }[];
    permission: NasPermission;
    expires_in_days: number | null;
    message?: string;
  }) => api.post<NasShareResult>("/api/v1/nas/shares", body),
  createLink: (body: {
    connection_id: string;
    path: string;
    kind: NasLinkKind;
    permission: NasPermission;
    expires_in_days: number | null;
    password?: string;
  }) => api.post<NasItemAccess>("/api/v1/nas/links", body),
  access: (itemId: string) => api.get<NasItemAccess>(`/api/v1/nas/items/${enc(itemId)}/access`),
  stopSharing: (itemId: string) => api.delete<void>(`/api/v1/nas/items/${enc(itemId)}/access`),
  updateGrant: (
    grantId: string,
    body: {
      permission?: NasPermission;
      expires_in_days?: number | null;
      clear_expiration?: boolean;
      password?: string;
      clear_password?: boolean;
    },
  ) => api.patch<NasItemAccess>(`/api/v1/nas/grants/${enc(grantId)}`, body),
  revokeGrant: (grantId: string) => api.delete<NasItemAccess>(`/api/v1/nas/grants/${enc(grantId)}`),
  sharedByMe: () => api.get<NasItemAccess[]>("/api/v1/nas/shared-by-me"),
  sharedWithMe: () => api.get<NasSharedWithMe[]>("/api/v1/nas/shared-with-me"),

  view: (itemId: string, path: string, link?: string | null) =>
    api.get<NasView>(`/api/v1/nas/items/${enc(itemId)}`, { query: { path, link } }),
  viewLink: (token: string, path: string) =>
    api.get<NasView>(`/api/v1/nas/links/${enc(token)}`, { query: { path } }),

  publicView: (token: string, path: string, key?: string | null) =>
    api.get<PublicNasView>(`/api/v1/public/nas/${enc(token)}`, { query: { path, key } }),
  publicUnlock: (token: string, password: string) =>
    api.post<PublicNasView>(`/api/v1/public/nas/${enc(token)}/unlock`, { password }),

  shareIntoConversation: (
    conversationId: string,
    body: {
      connection_id: string;
      path: string;
      permission: NasPermission;
      expires_in_days: number | null;
      body?: string;
    },
  ) => api.post<ChatMessage>(`/api/v1/nas/conversations/${enc(conversationId)}/share`, body),
};

function apiUrl(path: string, query: Record<string, string | undefined | null>): string {
  const url = new URL(path, `${apiBaseUrl()}/`);
  for (const [key, value] of Object.entries(query)) {
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}

/** Where the browser fetches a shared file - for `<img>`, `<video>`, iframes and downloads. */
export function nasContentUrl(
  itemId: string,
  path: string,
  {
    download = false,
    link,
    compat = false,
  }: { download?: boolean; link?: string | null; compat?: boolean } = {},
): string {
  return apiUrl(`/api/v1/nas/items/${enc(itemId)}/content`, {
    path,
    link,
    download: download ? "true" : undefined,
    compat: compat ? "true" : undefined,
  });
}

/** Direct preview/download URL for a file on the owner's own NAS connection. */
export function nasConnectionContentUrl(
  connectionId: string,
  path: string,
  { download = false, compat = false }: { download?: boolean; compat?: boolean } = {},
): string {
  return apiUrl(`/api/v1/nas/connections/${enc(connectionId)}/content`, {
    path,
    download: download ? "true" : undefined,
    compat: compat ? "true" : undefined,
  });
}

export function publicNasContentUrl(
  token: string,
  path: string,
  key: string | null,
  { download = false, compat = false }: { download?: boolean; compat?: boolean } = {},
): string {
  return apiUrl(`/api/v1/public/nas/${enc(token)}/content`, {
    path,
    key,
    download: download ? "true" : undefined,
    compat: compat ? "true" : undefined,
  });
}

function relativeApiPath(path: string, query: Record<string, string | undefined | null>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function nasMediaTracksPath(
  itemId: string,
  path: string,
  { link }: { link?: string | null } = {},
): string {
  return relativeApiPath(`/api/v1/nas/items/${enc(itemId)}/media-tracks`, { path, link });
}

export function nasConnectionMediaTracksPath(connectionId: string, path: string): string {
  return relativeApiPath(`/api/v1/nas/connections/${enc(connectionId)}/media-tracks`, { path });
}

export function publicNasMediaTracksPath(
  token: string,
  path: string,
  key: string | null,
): string {
  return relativeApiPath(`/api/v1/public/nas/${enc(token)}/media-tracks`, { path, key });
}

const REMUX_VIDEO_EXTENSIONS = new Set(["avi", "flv", "wmv", "ts", "m2ts"]);

export function nasNeedsCompatVideo(name: string): boolean {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return REMUX_VIDEO_EXTENSIONS.has(ext);
}

export function nasWithCompatUrl(url: string): string {
  try {
    const parsed = new URL(url, typeof window !== "undefined" ? window.location.origin : "http://localhost");
    parsed.searchParams.set("compat", "true");
    return parsed.toString();
  } catch {
    return url.includes("?") ? `${url}&compat=true` : `${url}?compat=true`;
  }
}

/** A grant's link as an absolute URL people can paste anywhere. */
export function nasLinkUrl(grant: NasGrant): string | null {
  if (!grant.link_path) return null;
  if (typeof window === "undefined") return grant.link_path;
  return `${window.location.origin}${grant.link_path}`;
}

export type NasPreviewKind = "image" | "video" | "audio" | "pdf" | "text" | null;

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "log",
  "csv",
  "tsv",
  "json",
  "yaml",
  "yml",
  "ini",
  "conf",
  "xml",
]);

const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "webm",
  "mkv",
  "mov",
  "m4v",
  "avi",
  "flv",
  "wmv",
  "ts",
  "m2ts",
]);

/** Mirrors `app/modules/nas/content.py::is_previewable` - what may render inline. */
export function nasPreviewKind(name: string, contentType?: string | null): NasPreviewKind {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  const type = (contentType ?? "").toLowerCase();
  if (ext === "svg" || type === "image/svg+xml") return null;
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/") || VIDEO_EXTENSIONS.has(ext)) return "video";
  if (type.startsWith("audio/")) return "audio";
  if (type === "application/pdf" || ext === "pdf") return "pdf";
  if (TEXT_EXTENSIONS.has(ext)) return "text";
  return null;
}

/** Breadcrumb segments for a relative path: `[{name, path}]`, root excluded. */
export function nasCrumbs(path: string): { name: string; path: string }[] {
  const parts = path.split("/").filter(Boolean);
  return parts.map((name, index) => ({ name, path: parts.slice(0, index + 1).join("/") }));
}

export function nasJoin(base: string, name: string): string {
  return base ? `${base}/${name}` : name;
}

let statusCache: { at: number; promise: Promise<NasStatus> } | null = null;

/**
 * `GET /nas/status`, shared for a minute - the sidebar asks on every page, and
 * the answer only changes when an administrator edits settings or permissions.
 */
export function cachedNasStatus(): Promise<NasStatus> {
  const now = Date.now();
  if (!statusCache || now - statusCache.at > 60_000) {
    // `then` rather than a direct call, so even a synchronous failure in the
    // client (a test double, say) surfaces as a rejection the caller catches.
    const promise = Promise.resolve()
      .then(() => nasApi.status())
      .catch((error: unknown) => {
        statusCache = null;
        throw error;
      });
    statusCache = { at: now, promise };
  }
  return statusCache.promise;
}
