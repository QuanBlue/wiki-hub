/** Shared sample data for the NAS tests. */

import type {
  NasConnection,
  NasEntry,
  NasGrant,
  NasItemAccess,
  NasListing,
  NasSharedWithMe,
  NasStatus,
  NasView,
} from "@/lib/nas";

const AT = "2026-03-05T12:00:00Z";
const OWNER = {
  id: "u-1",
  username: "alice",
  full_name: "Alice Doe",
  avatar_url: null,
};

export const nasStatus = (over: Partial<NasStatus> = {}): NasStatus => ({
  enabled: true,
  can_use: true,
  public_links_enabled: true,
  organization_links_enabled: true,
  max_public_link_days: null,
  has_allowed_hosts: true,
  ...over,
});

export const nasConnection = (
  over: Partial<NasConnection> = {},
): NasConnection => ({
  id: "conn-1",
  name: "Office NAS",
  host: "192.168.1.20",
  port: 445,
  share_name: "Public",
  base_path: "",
  domain: "",
  username: "alice",
  require_encryption: false,
  is_active: true,
  last_checked_at: null,
  last_error: null,
  shared_item_count: 0,
  created_at: AT,
  updated_at: AT,
  ...over,
});

export const nasFile = (
  path: string,
  over: Partial<NasEntry> = {},
): NasEntry => ({
  name: path.split("/").pop()!,
  path,
  is_dir: false,
  size: 2048,
  modified_at: AT,
  content_type: null,
  shared_item_id: null,
  ...over,
});

export const nasFolder = (path: string): NasEntry =>
  nasFile(path, { is_dir: true, size: 0, modified_at: null });

export const nasListing = (
  path: string,
  entries: NasEntry[],
  truncated = false,
): NasListing => ({
  path,
  entries,
  truncated,
});

export const nasGrant = (over: Partial<NasGrant> = {}): NasGrant => ({
  id: "g-1",
  kind: "user",
  permission: "view",
  principal: {
    id: "u-2",
    name: "Bob Ray",
    detail: "@bob",
    avatar_url: null,
  } as NasGrant["principal"],
  link_path: null,
  has_password: false,
  expires_at: null,
  is_expired: false,
  view_count: 0,
  created_at: AT,
  ...over,
});

export const nasLinkGrant = (
  kind: "organization" | "public",
  over: Partial<NasGrant> = {},
): NasGrant =>
  nasGrant({
    id: `g-${kind}`,
    kind,
    principal: null,
    link_path: `/link/${kind}`,
    ...over,
  });

const ITEM = {
  id: "item-1",
  name: "plan.zip",
  path: "docs/plan.zip",
  is_dir: false,
  size_bytes: 2048,
  modified_at: AT,
  content_type: null,
  owner: OWNER,
  connection_name: "Office NAS",
  created_at: AT,
};

export const nasAccess = (
  grants: NasGrant[],
  over: Partial<NasItemAccess> = {},
): NasItemAccess => ({ ...ITEM, connection_id: "conn-1", grants, ...over });

export const nasSharedItem = (
  over: Partial<NasSharedWithMe> = {},
): NasSharedWithMe => ({
  ...ITEM,
  permission: "view",
  shared_at: AT,
  via: [],
  expires_at: null,
  ...over,
});

export const nasView = (
  over: Partial<Omit<NasView, "item">> & {
    item?: Partial<NasView["item"]>;
  } = {},
): NasView => ({
  permission: "view",
  is_owner: false,
  available: true,
  unavailable_reason: null,
  current_size: null,
  current_modified_at: null,
  changed_since_shared: false,
  listing: null,
  entry: null,
  ...over,
  item: { ...ITEM, ...over.item },
});

/** A promise settled by the test, to look at the screen while a request runs. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
