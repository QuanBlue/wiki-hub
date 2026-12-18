/** Shapes mirrored from the backend Pydantic schemas. */

export interface InstanceFeatures {
  local_auth: boolean;
  oidc_auth: boolean;
  attachments: boolean;
  comments: boolean;
  search: boolean;
  imports: string[];
  exports: string[];
}

export interface SearchResultPage {
  id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
  snippet: string;
  updated_at: string | null;
  /** Set when the words are in a file attached to the page, not on the page itself. */
  file_id?: string | null;
  file_name?: string | null;
  /** The title answers the query, not only the page's text (absent on older servers). */
  title_match?: boolean;
  /** Exact / regex search: how many times the page (and its best file) match. */
  match_count?: number | null;
  /** Exact / regex search: where the matches are, as `[start, end)` string offsets. */
  title_ranges?: SearchRange[] | null;
  snippet_ranges?: SearchRange[] | null;
}

/** `[start, end)` offsets of a match in a string, as JavaScript counts them. */
export type SearchRange = [number, number];

/** smart: ideas, accents and capitals ignored; exact: the phrase as typed; regex: an expression. */
export type SearchMode = "smart" | "exact" | "regex";

export interface SearchResultSpace {
  id: string;
  key: string;
  name: string;
  description: string;
  name_ranges?: SearchRange[] | null;
  description_ranges?: SearchRange[] | null;
}

/** A member whose name answers the query: what their public profile shows (no email). */
export interface SearchResultUser {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  avatar_content_type?: string | null;
  avatar_crop?: { zoom: number; x: number; y: number } | null;
  avatar_updated_at?: string | null;
  name_ranges?: SearchRange[] | null;
  username_ranges?: SearchRange[] | null;
}

export interface SearchResults {
  query: string;
  mode?: SearchMode;
  pages: SearchResultPage[];
  spaces: SearchResultSpace[];
  /** People whose name answers the query (absent on older servers). */
  users?: SearchResultUser[];
  /** Folded words and synonyms to highlight (absent on older servers). */
  terms?: string[];
  /** More pages match than were listed. */
  has_more?: boolean;
}

/** One of the member's past searches (without what it found). */
export interface SearchHistoryItem {
  id: string;
  query: string;
  mode: SearchMode;
  case_sensitive: boolean;
  whole_word: boolean;
  space_key: string | null;
  result_count: number;
  has_more: boolean;
  pinned: boolean;
  run_count: number;
  searched_at: string;
  created_at: string;
}

/** A past search with the results it showed then (less what can no longer be opened). */
export interface SearchHistoryDetail extends SearchHistoryItem {
  results: {
    pages?: SearchResultPage[];
    spaces?: SearchResultSpace[];
    users?: SearchResultUser[];
    terms?: string[];
  };
  hidden_count: number;
}

export interface SearchHistoryList {
  items: SearchHistoryItem[];
  total: number;
}

export interface RecentPageItem {
  id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
  created_at: string;
  updated_at: string;
  user_username: string;
  user_full_name: string;
  user_avatar_url?: string | null;
  /** How many versions the page has; 1 means its latest change created it. */
  revision_count?: number | null;
}

export interface RevisionAuthor {
  user_id?: string | null;
  username?: string | null;
  full_name?: string | null;
}

export interface PageRevisionItem {
  id: string;
  page_id: string;
  version: number;
  title: string;
  content: string;
  content_format: "html" | "markdown";
  created_at: string;
  change_summary: string | null;
  created_by_username: string | null;
  created_by_full_name: string | null;
  co_authors?: RevisionAuthor[];
}

export interface CollabContributor {
  user_id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
}

export interface CollabStatus {
  enabled: boolean;
  has_unpublished_changes: boolean;
  active_editors_count: number;
  contributors: CollabContributor[];
  updated_at?: string | null;
  base_updated_at?: string | null;
}

export interface CollabDiscardResult {
  reset: boolean;
  active_editors_notified: number;
}

export type CollabConnectionStatus =
  | "connecting"
  | "synced"
  | "reconnecting"
  | "disconnected"
  | "revoked";

export type CollabRevokedReason =
  | "permission_revoked"
  | "session_expired"
  | "collab_disabled"
  | "impersonation_not_allowed"
  | "space_not_active"
  | "invalid_token"
  | "authentication_required"
  | "too_many_connections"
  | string;

export interface CollabPublishedEvent {
  actor_id: string;
  actor_name: string;
  version: number;
  updated_at: string;
  title: string;
}

export interface CollabResetEvent {
  reason: string;
  actor_id?: string | null;
  actor_name?: string | null;
}

export interface CollabPeerDiscardedEvent {
  actor_id: string;
  actor_name: string;
}

export interface PageRevisionDiffChunk {
  operation: "add" | "delete" | "equal";
  text: string;
}

export interface PageRevisionDiffSegment {
  operation: "add" | "delete" | "equal";
  text: string;
}

export interface PageRevisionDiffLine {
  operation: "add" | "delete" | "equal" | "replace";
  old_line_number: number | null;
  new_line_number: number | null;
  old_text: string | null;
  new_text: string | null;
  old_segments: PageRevisionDiffSegment[];
  new_segments: PageRevisionDiffSegment[];
}

export interface PageRevisionDiff {
  from_version: number;
  to_version: number;
  title_changed: boolean;
  from_title: string;
  to_title: string;
  chunks: PageRevisionDiffChunk[];
  added_count: number;
  deleted_count: number;
  lines: PageRevisionDiffLine[];
}

export interface PageDraft {
  id: string;
  page_id: string;
  content: string;
  content_format: "html" | "markdown";
  edit_mode: "normal" | "markdown" | "html";
  base_updated_at: string;
  updated_at: string;
  is_conflict: boolean;
}

/** One of the three feature blurbs on the sign-in page. `null` text = built-in default. */
export interface LoginPanelFeature {
  enabled: boolean;
  title: string | null;
  description: string | null;
}

/** Sign-in page copy for one language. `null` text = built-in default. */
export interface LoginPanelCopy {
  tagline: string | null;
  headline: string | null;
  subheading: string | null;
  footer: string | null;
  /** Always exactly three. */
  features: LoginPanelFeature[];
}

export interface LoginPanel {
  en: LoginPanelCopy;
  vi: LoginPanelCopy;
  hide_image: boolean;
}

export interface InstanceInfo {
  site_name: string;
  theme_color?: string;
  default_font?: string;
  logo_icon?: string;
  custom_logo_url?: string | null;
  version: string;
  environment: string;
  max_upload_size_bytes: number;
  /** How long a deleted page can still be restored from its space's Trash. */
  trash_retention_days?: number;
  public_shares_enabled?: boolean;
  chat_enabled?: boolean;
  collab_enabled?: boolean;
  announcement?: SystemAnnouncement | null;
  seasonal_theme?: ActiveSeasonalTheme;
  login_panel?: LoginPanel;
  login_image_url?: string | null;
  features: InstanceFeatures;
}

export type WelcomeEffect =
  | ""
  | "phoenix"
  | "hacker"
  | "admin"
  | "aurora"
  | "sakura"
  | "fireworks"
  | "ocean"
  | "neon"
  | "vice"
  | "storm"
  | "cosmos"
  | "snow"
  | "lantern"
  | "arcade"
  | "koi"
  | "blockcraft"
  | "platformer"
  | "racing"
  | "tet"
  | "halloween"
  | "christmas"
  | "midautumn"
  | "pirate"
  | "ninja"
  | "rocket"
  | "jungle"
  | "cyberpunk"
  | "steampunk"
  | "candy"
  | "kawaii";

/** Festival-only scenes: played on Home during the matching seasonal theme, never member-pickable. */
export type SeasonalWelcomeEffect =
  | "valentine"
  | "floral"
  | "teachers"
  | "mensday"
  | "national"
  | "heritage"
  | "lotus"
  | "kids"
  | "easter"
  | "spring"
  | "harvest"
  | "memorial";

export type PlayableWelcomeEffect = WelcomeEffect | SeasonalWelcomeEffect;

export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  avatar_content_type?: string | null;
  avatar_updated_at?: string | null;
  cover_url?: string | null;
  cover_content_type?: string | null;
  cover_updated_at?: string | null;
  /** The uncropped picture is kept, so "Reposition" can reopen it. */
  avatar_has_original?: boolean;
  avatar_crop?: { zoom: number; x: number; y: number } | null;
  cover_has_original?: boolean;
  cover_crop?: { zoom: number; x: number; y: number } | null;
  bio: string;
  pronouns: string;
  profile_url: string;
  social_links: string[];
  company: string;
  status_emoji?: string;
  status_text?: string;
  status_expires_at?: string | null;
  welcome_effect?: WelcomeEffect;
  welcome_message?: string;
  is_active: boolean;
  is_superuser: boolean;
  /** Whether this account currently holds `system_admin` from any source -
   * `is_superuser` directly, a group's global permission, or a personal
   * override - not just `is_superuser` on its own. A `Role: Member` account
   * can still have this `true` when a group they belong to grants
   * `system_admin`; the People directory's Role badge and the Edit User
   * dialog's Global Access tab both read this instead of `is_superuser`
   * alone, so effective access is never hidden behind a Role column that
   * only reflects one of the three paths that can grant it. */
  is_effective_admin: boolean;
  /** The built-in administrator: immutable and undeletable through the API. */
  is_protected: boolean;
  /** Whether this administrator receives notification emails for user requests and issues. */
  receive_admin_emails: boolean;
  /** Whether TOTP two-factor authentication is enabled on this account. */
  totp_enabled?: boolean;
  last_login_at: string | null;
  privacy_accepted_at: string | null;
  /** Only filled in by the People directory list (`GET /users`). */
  last_active_at?: string | null;
  is_online?: boolean;
  created_at: string;
  groups: string[];
  /** Only populated by a single-user fetch (`GET /users/{id}`), never by the
   * People directory's own list endpoint - same reasoning as
   * `global_permission_overrides` below. `groups` above stays name-only for
   * the directory table's badges; this is for the Edit User dialog's Groups
   * tab, which needs an id to act on ("leave this group"), not just a
   * label. */
  group_memberships: UserGroupMembership[];
  global_permissions: GlobalPermission[];
  /** This user's own grant/deny rows - each one beats whatever their groups
   * say for that one permission. `global_permissions` above already
   * reflects the result; this is only so the Edit User dialog can show
   * *why* (inherited vs overridden) and change just the override.
   *
   * Only populated by a single-user fetch, never by the People directory's
   * list endpoint - a row built straight from that list used to seed the
   * dialog's Global Access tab, which always looked empty there, making a
   * just-saved override look reverted the next time the dialog opened. */
  global_permission_overrides: GlobalPermissionOverride[];
  /** What this user's groups grant on their own, before any override above
   * is applied - `global_permissions` has already folded an override in and
   * cannot be un-mixed back apart, so the Edit User dialog reads this
   * separately to show, the instant an override dropdown is changed, what
   * `Inherit from groups` would actually fall back to - instead of only
   * being able to show that after a save and a re-open.
   *
   * Only populated by a single-user fetch, same as
   * `global_permission_overrides`. */
  global_permissions_from_groups: GlobalPermission[];
}

export interface UserGroupMembership {
  id: string;
  name: string;
}

/**
 * `/auth/me` — the session, which is more than the account.
 *
 * `impersonator` comes from the signed token, so the "you are viewing as…"
 * banner cannot be dismissed by tampering with anything the client holds.
 */
export interface Me extends User {
  impersonator: User | null;
}

/** Collaboration-safe profile data for another signed-in workspace member. */
export interface PublicUser {
  id?: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  avatar_content_type?: string | null;
  avatar_crop?: { zoom: number; x: number; y: number } | null;
  avatar_updated_at?: string | null;
  cover_url?: string | null;
  cover_content_type?: string | null;
  cover_crop?: { zoom: number; x: number; y: number } | null;
  cover_updated_at?: string | null;
  bio: string;
  pronouns: string;
  profile_url: string;
  social_links: string[];
  company: string;
  status_emoji?: string;
  status_text?: string;
  status_expires_at?: string | null;
  welcome_effect?: WelcomeEffect;
  welcome_message?: string;
  email: string;
  created_at: string;
  last_active_at: string | null;
  is_workspace_admin: boolean;
}

/** Cursor page returned by a member's activity feed. */
export interface UserActivityPage {
  items: RecentPageItem[];
  next_cursor: string | null;
}

export interface UserProfileStats {
  pages_updated: number;
  pages_created: number;
  spaces_contributed: number;
}

/** Page edits per day for one year of a member's profile chart. */
export interface UserContributions {
  year: number;
  start: string;
  end: string;
  total: number;
  years: number[];
  days: { date: string; count: number }[];
  /** Only when asked for the last few hours: one entry per hour that had edits. */
  hours: { hour: string; count: number }[];
}

export interface UserDraftItem {
  id: string;
  page_id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
  content: string;
  updated_at: string;
}

export interface UserPinnedPageItem {
  id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
  pinned_at: string;
}

export interface UserTag {
  id: string;
  name: string;
}

export interface PageLabel {
  id: string;
  name: string;
}

export interface UserPageLabelItem extends PageLabel {
  page_id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
}

export interface LoginResponse {
  access_token: string | null;
  token_type: string;
  expires_at: string | null;
  user: User | null;
  requires_2fa?: boolean;
  requires_2fa_setup?: boolean;
  challenge_token?: string | null;
  email_otp_available?: boolean;
  masked_email?: string | null;
}

export type RequireTwoFactorMode = "off" | "admins" | "all";

export type TwoFactorVerifyMethod = "totp" | "email" | "recovery";

export interface TwoFactorStatus {
  enabled: boolean;
  enabled_at: string | null;
  recovery_codes_remaining: number;
  enforced: boolean;
  email_otp_available?: boolean;
  has_deliverable_email?: boolean;
  masked_email?: string | null;
}

export interface TwoFactorEmailOtpSendResponse {
  sent: boolean;
  masked_email: string;
  expires_in_seconds: number;
  resend_after_seconds: number;
}

export interface TwoFactorSetupResponse {
  secret: string;
  otpauth_uri: string;
}

export interface TwoFactorConfirmResponse {
  enabled: true;
  recovery_codes: string[];
  access_token?: string | null;
  expires_at?: string | null;
  user?: User | null;
}

export interface TwoFactorRecoveryCodesResponse {
  recovery_codes: string[];
}

export interface AccountSession {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  ip_address: string | null;
  user_agent: string | null;
  is_current: boolean;
  is_admin_session: boolean;
}

export type SpaceStatus = "active" | "archived";
export type SpaceRole = "viewer" | "editor" | "admin";
export type SpaceVisibility = "open" | "restricted";
export type SpacePermission =
  | "view"
  | "add"
  | "delete"
  | "delete_own"
  | "restrictions"
  | "export"
  | "move"
  | "admin";
export type GlobalPermission =
  | "create_space"
  | "manage_users"
  | "manage_groups"
  | "manage_issues"
  | "customize_profile_welcome"
  | "use_nas"
  | "system_admin";
export interface GlobalPermissionOverride {
  permission: GlobalPermission;
  enabled: boolean;
}
/** One row of the Administrators tab: a `User` plus why they hold
 * system_admin - `is_superuser` trumps everything else, so it's checked
 * first even for an account that also has a group grant or an override. */
export interface AdminAccount extends User {
  admin_source: "superuser" | "override" | "group";
  /** Username of whoever last granted this - `null` when that predates the
   * audit trail, was never recorded, or the source is `group` (group
   * membership and a group's own permission grants aren't audited per
   * member, so there is no individual actor to name). */
  granted_by: string | null;
  /** Name(s) of the group(s) currently granting it, only set for a `group`
   * source. */
  granted_via_group: string | null;
}
export type MailHealth =
  "unknown" | "ok" | "auth_failed" | "unreachable" | "error";
export type SmtpSecurity = "ssl" | "starttls" | "none";

/** An administrator mailbox. The SMTP password is never part of this: the
 * API only says whether one is stored. */
export interface AdminMailbox {
  id: string;
  user_id: string;
  username: string;
  user_full_name: string | null;
  user_is_active: boolean;
  user_receive_admin_emails?: boolean;
  email: string;
  display_name: string | null;
  smtp_host: string;
  smtp_port: number;
  smtp_security: SmtpSecurity;
  smtp_username: string;
  has_password: boolean;
  is_enabled: boolean;
  /** `is_enabled` and the linked account is active: what actually decides
   * whether the mailbox receives requests. */
  effective_enabled: boolean;
  health_status: MailHealth;
  health_checked_at: string | null;
  health_error: string | null;
  created_at: string;
}

export interface MailboxTestResult {
  ok: boolean;
  health_status: MailHealth;
  error: string | null;
}

/** What every page needs to know: whether to show the Inbox and bell, how
 * many requests are unread, and whether the password banner should show. */
export interface MailSummary {
  has_mailbox: boolean;
  /** Requests page and its bell count - every active system administrator,
   * whether or not they have a mailbox of their own. */
  has_inbox?: boolean;
  mailbox_id: string | null;
  mailbox_email: string | null;
  health_status: MailHealth | null;
  health_error: string | null;
  unread_count: number;
  /** When the newest request arrived; changes whenever a new one lands. */
  latest_request_at?: string | null;
  /** Whether Create user / Edit user can email this account's sign-in details
   * automatically. Independent of `has_mailbox`: a mailbox with "Receive
   * requests" switched off still has no Inbox (`has_mailbox` is false), but a
   * connected mailbox can still send. */
  can_send_account_mail: boolean;
}

export type AdminRequestKind = "account" | "password_reset" | "other";
export type InboxFilter = "all" | "unread" | "open" | "resolved";
/** How many requests each Inbox tab lists. */
export type InboxCounts = Record<InboxFilter, number>;
/** What happened to a request submitted from the public form. */
export type ContactDelivery = "sent" | "failed" | "no_mailbox";

export type MailLogStatus = "sent" | "partial" | "failed";
export type MailLogStatusFilter = "all" | "sent" | "failed";
export type MailLogSortField = "created_at" | "status" | "kind" | "to_email" | "subject";
export type MailLogSortOrder = "asc" | "desc";
export type MailLogKind =
  | "contact_request"
  | "account_created"
  | "password_reset"
  | "admin_granted"
  | "space_access"
  | "issue_created"
  | "issue_assigned"
  | "issue_closed"
  | "two_factor_otp";

export interface MailLogRecipient {
  to_email: string;
  from_email: string;
  mailbox_id: string | null;
  status: "sent" | "failed";
  error_code: string | null;
  error: string | null;
}

export interface AdminMailLog {
  id: string;
  created_at: string;
  mailbox_id: string | null;
  from_email: string;
  to_email: string;
  subject: string;
  kind: MailLogKind;
  status: MailLogStatus;
  error_code: string | null;
  error: string | null;
  recipients: MailLogRecipient[] | null;
  actor_id: string | null;
  actor_username: string | null;
}

export type MailLogCounts = Record<MailLogStatusFilter, number>;

export interface InboxItem {
  id: string;
  kind: AdminRequestKind;
  requester_name: string;
  requester_email: string;
  requester_username: string | null;
  message: string;
  created_at: string;
  read_at: string | null;
  resolved_at: string | null;
  /** The email sent to *this* account's mailbox. */
  /** `none`: no mailbox received it, so it was only shown in the app. */
  delivery_status: "sent" | "failed" | "none";
  delivery_error: string | null;
  mailbox_email: string;
}

/** One thing that happened to the signed-in person (the bell's list). */
export interface AppNotification {
  id: string;
  /** What happened, e.g. `space_member_added`; the client words it. */
  kind: string;
  params: Record<string, string>;
  /** In-app path the notification leads to, if any. */
  link: string | null;
  /** Who caused it, when a person did. */
  actor_name: string | null;
  created_at: string;
  read_at: string | null;
}

export interface NotificationSummary {
  unread_count: number;
  latest_at: string | null;
}

/** The account a password-reset request appears to be about. */
export interface MatchedAccount {
  id: string;
  username: string;
  full_name: string;
  email: string;
  is_active: boolean;
}

/** Why the automatic action is not offered for a request. */
export type AutoBlocked =
  | "not_applicable"
  | "already_resolved"
  | "email_in_use"
  | "email_invalid"
  | "email_mismatch"
  | "account_inactive"
  | "account_protected"
  | "peer_admin";

/** What the Inbox can offer for one request. */
export interface RequestActionPreview {
  kind: AdminRequestKind;
  suggested_username: string | null;
  email_in_use: boolean;
  matched_account: MatchedAccount | null;
  email_matches: boolean;
  /** What the automatic button does. For an account request whose address
   * already has an account, that is a password reset rather than a creation. */
  auto_action: "create_account" | "reset_password" | null;
  auto_allowed: boolean;
  auto_blocked: AutoBlocked | null;
}

export interface AutoActionResult {
  item: InboxItem;
  username: string;
  emailed_to: string;
  email_sent: boolean;
  email_error: string | null;
  /** Only present when the email could not be sent. Shown once. */
  password: string | null;
}

export type PageContentFormat = "html" | "markdown";

export interface Space {
  id: string;
  key: string;
  name: string;
  description: string;
  icon: string;
  font_family?: string | null;
  /** Attachment ceiling in MB, or null when the Space follows the workspace. */
  max_upload_size_mb?: number | null;
  status: SpaceStatus;
  visibility: SpaceVisibility;
  created_at: string;
  updated_at: string;
  created_by_username: string | null;
  /** This space's protected administrators - see the backend's `SpaceOwner`.
   * Always at least one for any space created since that feature shipped;
   * possibly empty for one migrated in before it that had no resolvable
   * creator or admin to backfill from. */
  owners: SpaceOwner[];
  /** Whether the current user is one of `owners` above. */
  is_owner: boolean;
  member_count: number;
  /** Live pages in the space (the Trash is not counted). */
  page_count?: number;
  /** Knowledge-graph ties (link, mention, similar) between live pages that
   * start in this space; the page tree is not counted. */
  graph_link_count?: number;
  /** Distinct groups holding a direct permission on this space. */
  group_permission_count: number;
  /** Distinct non-superuser users holding a direct permission on this space. */
  direct_user_permission_count: number;
  is_favorite: boolean;
  is_watched?: boolean;
  /** The current user's role in this space, or null if not a member. */
  my_role: SpaceRole | null;
  my_permissions?: string[];
}

export interface SpaceOwner {
  user_id: string;
  username: string;
  full_name: string;
}

export interface SpaceMember {
  user_id: string;
  username: string;
  full_name: string;
  role: SpaceRole;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  owner_username: string | null;
  owner_ids?: string[];
  is_active: boolean;
  member_count: number;
  created_at: string;
  updated_at: string;
  global_permissions: GlobalPermission[];
  /** How many distinct Spaces/Pages currently grant this group an access
   * permission - what deleting it would refuse over (`group_in_use`). Zero
   * on both means the group can be deleted outright. */
  space_count: number;
  page_count: number;
}

export type PageRestrictionPermission = "view" | "edit";

/** One Space a group is granted access to, and with what - one entry of the
 * Edit Group dialog's "Used in" tab. */
export interface GroupSpaceUsage {
  space_id: string;
  space_key: string;
  space_name: string;
  permissions: SpacePermission[];
}

export interface GroupPagePermissionEntry {
  permission: PageRestrictionPermission;
  /** `true` for an explicit block on this group, `false` for an allow-list
   * grant. */
  denied: boolean;
}

/** One Page a group has a restriction row on (a grant or a block) - the
 * other half of the "Used in" tab. */
export interface GroupPageUsage {
  page_id: string;
  page_title: string;
  page_slug: string;
  space_id: string;
  space_key: string;
  space_name: string;
  entries: GroupPagePermissionEntry[];
}

export interface GroupUsage {
  spaces: GroupSpaceUsage[];
  pages: GroupPageUsage[];
}

/** One row of the page-restriction picker's search - every active user/group,
 * not just ones the space already grants access to (see `PageRestrictionsDialog`). */
export interface PageRestrictionUserOption {
  id: string;
  username: string;
  full_name: string;
  has_space_access: boolean;
}

export interface PageRestrictionGroupOption {
  id: string;
  name: string;
  has_space_access: boolean;
}

/** One row of the Open-page access roster - a space member's *current*
 * View/Edit access to this specific page, pre-reflected rather than blank.
 * `view_locked` is only ever true for a space Admin - `can_view_page`/
 * `can_edit_page` bypass page restrictions for one entirely, so blocking
 * them here would silently do nothing. `edit_locked` covers that same case
 * plus anyone whose space role doesn't include editing outright, or who
 * currently lacks View (nobody edits what they can't view). See
 * `PageRestrictionsDialog` and the backend's `list_page_access_roster_users`. */
export interface PageAccessRosterUser {
  id: string;
  username: string;
  full_name: string;
  view: boolean;
  edit: boolean;
  view_locked: boolean;
  edit_locked: boolean;
  /** View/Edit is withheld by an ancestor page's restrictions, not this page's. */
  inherited?: boolean;
}

export interface PageAccessRosterGroup {
  id: string;
  name: string;
  view: boolean;
  edit: boolean;
  view_locked: boolean;
  edit_locked: boolean;
  inherited?: boolean;
}

export interface GroupMember {
  user_id: string;
  username: string;
  full_name: string;
  email: string;
}

export interface SpacePermissionAssignment {
  space_id: string;
  principal_id: string;
  principal_type: "user" | "group";
  principal_name: string;
  permissions: SpacePermission[];
}

export interface EffectiveSpacePermissions {
  space_id: string;
  permissions: SpacePermission[];
  visibility: SpaceVisibility;
}

export type PageStatus =
  | "draft"
  | "in_progress"
  | "verified"
  | "outdated"
  | "archived";

export interface PageCustomProperty {
  key: string;
  value: string;
}

export interface PagePropertiesOwner {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
}

export interface PageProperties {
  status?: PageStatus | null;
  owner_id?: string | null;
  owner?: PagePropertiesOwner | null;
  custom?: PageCustomProperty[];
}

export interface WikiPage {
  id: string;
  space_id: string;
  parent_id: string | null;
  title: string;
  slug: string;
  content: string;
  content_format: PageContentFormat;
  created_at: string;
  updated_at: string;
  created_by_username: string | null;
  updated_by_username: string | null;
  can_edit?: boolean;
  can_export?: boolean;
  /** Requires the space's own Move permission, on top of Edit access to this page. */
  can_move?: boolean;
  /** Delete, or Delete Own on a page this user authored. */
  can_delete?: boolean;
  /** A view restriction on this page or an ancestor narrows who may read it. */
  is_restricted?: boolean;
  /** This page's own General-access setting, ignoring anything inherited. */
  own_restricted?: boolean;
  /** The nearest ancestor whose restrictions this page inherits, if any. */
  restricted_ancestor_title?: string | null;
  restricted_ancestor_slug?: string | null;
  /** An ancestor is Restricted, so this page is too even while its own setting is Open. */
  inherits_view_restriction?: boolean;
  /** Whether this child page follows its parent's access at all (default true). */
  inherit_restrictions?: boolean;
  is_watched?: boolean;
  watch_descendants?: boolean;
  properties?: PageProperties;
}

export interface PageWatchRead {
  watching: boolean;
  include_descendants: boolean;
}

export interface PageWatchUpdate {
  watching: boolean;
  include_descendants?: boolean;
}

export interface SpaceWatchRead {
  watching: boolean;
}

export interface SpaceWatchUpdate {
  watching: boolean;
}

export interface PresenceUser {
  user_id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  state: "viewing" | "editing";
  last_seen: string;
}

export interface PresenceHeartbeatResponse {
  users: PresenceUser[];
  page_updated_at: string;
}

export interface PageSavedEvent {
  actor_id: string;
  actor_name: string;
  saved_at: string;
  title: string;
}

export type DependencyStatus = "ok" | "error" | "timeout";

export interface ReadinessResponse {
  status: "ok" | "degraded";
  checks: Record<string, DependencyStatus>;
}

/** Paginated collection envelope returned by every new list endpoint. */
export interface Page<T> {
  items: T[];
  /** Total matching rows after filtering, not the size of the table. */
  total: number;
  limit: number;
  offset: number;
}

export type AnnouncementLevel = "info" | "warning" | "danger" | "success";

export interface SystemAnnouncement {
  enabled: boolean;
  level: AnnouncementLevel;
  title: string | null;
  content_html: string;
  starts_at: string | null;
  expires_at: string | null;
  dismissible: boolean;
  show_on_login: boolean;
  updated_at: string | null;
}

export interface AnnouncementRead {
  announcement: SystemAnnouncement | null;
}

export type SeasonalEffectPresetId =
  | "none"
  | "new_year"
  | "lunar_new_year"
  | "floral_pink"
  | "heritage_gold"
  | "national_red_gold"
  | "lotus_gold"
  | "memorial_candle"
  | "mid_autumn"
  | "halloween"
  | "blue_neon"
  | "christmas"
  | "valentine"
  | "spring_green"
  | "easter"
  | "kids_party"
  | "autumn_harvest"
  | "teachers_day";

/** `easter` = Western Easter Sunday; `weekday` = Nth weekday of a month. */
export type SeasonalCalendarType = "solar" | "lunar" | "easter" | "weekday";
export type SeasonalThemeMode = "off" | "auto" | "manual";

export interface SeasonalEventItem {
  id: string;
  builtin: boolean;
  name_en: string;
  name_vi: string;
  preset: SeasonalEffectPresetId;
  calendar_type: SeasonalCalendarType;
  event_month: number;
  event_day: number;
  start_month: number;
  start_day: number;
  end_month: number;
  end_day: number;
  is_public_holiday: boolean;
  holiday_days: number;
  holiday_note_en: string | null;
  holiday_note_vi: string | null;
  /** `weekday` calendars: 0 = Monday ... 6 = Sunday. */
  weekday: number;
  /** `weekday` calendars: 1-5 = nth, -1 = last. */
  week_of_month: number;
  /** Days the effect runs before / after the date (`easter` and `weekday`). */
  window_before: number;
  window_after: number;
  enabled: boolean;
  auto_activate: boolean;
  show_on_home_calendar: boolean;
}

export interface SeasonalThemeSettings {
  mode: SeasonalThemeMode;
  manual_preset: SeasonalEffectPresetId;
  reminder_enabled: boolean;
  reminder_days_before: number;
  reminder_send_email: boolean;
  events: SeasonalEventItem[];
  notified_occurrences: Record<string, string>;
  /** Server-managed: `"<event_id>:<year>"` -> day an admin started it early. */
  early_starts?: Record<string, string>;
}

export interface ActiveSeasonalTheme {
  preset: SeasonalEffectPresetId;
  event_id: string | null;
  event_name_en: string | null;
  event_name_vi: string | null;
  source: SeasonalThemeMode;
  /** An admin-started early window is running (before the scheduled start). */
  started_early?: boolean;
}

export interface UpcomingSeasonalReminder {
  event_id: string;
  occurrence_key: string;
  name_en: string;
  name_vi: string;
  preset: SeasonalEffectPresetId;
  event_date: string;
  starts_on: string;
  ends_on: string;
  days_until: number;
  auto_activate: boolean;
  /** An administrator already started this occurrence early. */
  started_early?: boolean;
}

export interface SeasonalCalendarEntry {
  event_id: string;
  name_en: string;
  name_vi: string;
  preset: SeasonalEffectPresetId;
  calendar_type: SeasonalCalendarType;
  lunar_label: string | null;
  event_date: string;
  starts_on: string;
  ends_on: string;
  days_until: number;
  is_active: boolean;
  is_today: boolean;
  is_public_holiday: boolean;
  holiday_days: number;
  holiday_note_en: string | null;
  holiday_note_vi: string | null;
}

export interface SiteSettingsOverrides {
  site_name: string | null;
  theme_color: string | null;
  default_font: string | null;
  logo_icon: string | null;
  custom_logo_url: string | null;
  max_upload_size_mb: number | null;
  max_backup_import_size_mb: number | null;
  allowed_attachment_types: string[] | null;
  sidebar_permissions: SidebarPermissions | null;
  announcement?: SystemAnnouncement | null;
  seasonal_theme?: SeasonalThemeSettings | null;
  login_panel?: LoginPanel | null;
  session_ttl_hours: number | null;
  trash_retention_days: number | null;
  public_shares_enabled?: boolean | null;
  chat_enabled?: boolean | null;
  collab_enabled?: boolean | null;
  require_2fa_mode?: RequireTwoFactorMode | null;
}

export interface EffectiveSettings {
  site_name: string;
  theme_color: string;
  default_font: string;
  logo_icon: string;
  custom_logo_url: string | null;
  max_upload_size_mb: number;
  max_upload_size_bytes: number;
  max_backup_import_size_mb: number;
  max_backup_import_size_bytes: number;
  allowed_attachment_types: string[];
  sidebar_permissions: SidebarPermissions;
  announcement?: SystemAnnouncement;
  seasonal_theme?: SeasonalThemeSettings;
  login_panel?: LoginPanel;
  login_image_url?: string | null;
  session_ttl_hours: number;
  trash_retention_days: number;
  public_shares_enabled?: boolean;
  chat_enabled?: boolean;
  collab_enabled?: boolean;
  require_2fa_mode?: RequireTwoFactorMode;
}

export type AppRole = "admin" | "member";

export interface SidebarPermissions {
  home: AppRole[];
  spaces: AppRole[];
  recent?: AppRole[];
  favorites: AppRole[];
  pinned: AppRole[];
  settings: AppRole[];
  backups: AppRole[];
}

export interface SiteSettings {
  overrides: SiteSettingsOverrides;
  effective: EffectiveSettings;
  updated_at: string | null;
  updated_by_username: string | null;
}

//: A WikiHub `.zip` backup archive uploaded (and, once scanned, its
//: contained spaces listed) via `/api/v1/backup/archives/*` - the restore
//: counterpart of `ConfluenceArchive` below. Carries the same per-space
//: fields, so both space pickers can show page counts and warn about keys
//: that already exist.
export interface BackupArchiveSpace {
  key: string;
  name: string;
  page_count: number;
  /** A space with this key already exists here and would be skipped. */
  conflict: boolean;
}
export interface BackupArchive {
  id: string;
  filename: string;
  size_bytes: number;
  sha256: string | null;
  status: string;
  error: string | null;
  spaces: BackupArchiveSpace[];
}

//: One in-flight or ready-to-restore backup archive, from
//: `GET /api/v1/backup/archives/uploads/active`. Lets the restore card rebuild
//: itself from the server after a remount, instead of losing an upload or a
//: finished scan the moment the user navigates away.
export interface BackupArchiveUploadProgress {
  archive_id: string;
  filename: string;
  size_bytes: number;
  sha256: string | null;
  status: string;
  part_size_bytes: number;
  uploaded_parts: number[];
}

export interface ConfluenceSpaceCandidate {
  key: string;
  name: string;
  page_count: number;
  attachment_count: number;
  conflict: boolean;
}
export interface ConfluenceArchive {
  id: string;
  filename: string;
  size_bytes: number;
  sha256: string | null;
  status: string;
  error: string | null;
  spaces: ConfluenceSpaceCandidate[];
}
export interface ConfluenceUploadTarget {
  archive_id: string;
  object_key: string;
  max_size_bytes: number;
  part_size_bytes: number;
  uploaded_parts: number[];
  status: string;
  sha256: string | null;
  reused: boolean;
}
export interface ConfluenceUploadProgress {
  archive_id: string;
  filename: string;
  size_bytes: number;
  sha256: string | null;
  status: string;
  part_size_bytes: number;
  uploaded_parts: number[];
}
export interface ConfluenceImportJob {
  id: string;
  archive_id: string;
  import_all: boolean;
  space_keys: string[];
  overwrite_existing: boolean;
  status: string;
  phase: string;
  counters: Record<string, number>;
  cancel_requested: boolean;
  error: string | null;
  created_at: string;
  updated_at: string;
}
export interface ConfluenceImportLog {
  id: string;
  created_at: string;
  level: string;
  phase: string;
  entity_type: string | null;
  entity_label: string | null;
  message: string;
}

//: One narration line from a backup job (`GET /api/v1/backup/jobs/:id/logs`).
//: Same shape as `ConfluenceImportLog` on purpose - the admin panel renders
//: both kinds of job in the same list, so they must read the same way.
export interface BackupJobLog {
  id: string;
  created_at: string;
  level: string;
  phase: string;
  entity_type: string | null;
  entity_label: string | null;
  message: string;
}

export interface SidebarPermissionsRead {
  permissions: SidebarPermissions;
}

export interface ImportEntry {
  kind: string;
  label: string;
  outcome: "created" | "skipped" | "error";
  reason: string;
}

export interface ImportReport {
  dry_run: boolean;
  version: number;
  includes_credentials: boolean;
  created: Record<string, number>;
  skipped: Record<string, number>;
  errors: Record<string, number>;
  /** Restored accounts that cannot sign in until an admin sets a password. */
  users_without_password: string[];
  entries: ImportEntry[];
  entries_truncated: boolean;
  /** Space keys skipped because a space with that key already exists -
   * exact and never truncated, unlike `entries`. Offer these back as
   * `overwrite_space_keys` on a follow-up restore to replace them. */
  conflicting_space_keys: string[];
}

// ---------------------------------------------------------------------------
// Storage management
// ---------------------------------------------------------------------------

export interface StorageObject {
  key: string;
  size: number;
  etag: string | null;
  last_modified: string | null;
  kind:
    | "page_attachment"
    | "avatar"
    | "issue_attachment"
    | "chat_attachment"
    | "chat_avatar"
    | "import_archive"
    | "document_import"
    | "backup_archive"
    | "backup_export"
    | "other";
  space_id: string | null;
  space_name: string | null;
  page_id: string | null;
  page_title: string | null;
}

export interface StoragePresignedUrl {
  url: string;
  key: string;
}

export interface PageAttachmentUpload {
  id: string;
  filename: string;
  content_type: string;
  content_url: string;
}

export interface StorageDeleteResult {
  key: string;
  archive_cleared: boolean;
  attachment_deleted: boolean;
}

/** The chrome-less /print route's payload - see backend `ExportBundle`. */
export interface ExportBundle {
  page: {
    id: string;
    title: string;
    slug: string;
    /** Sanitized, toggle-forced-open, attachment-inlined HTML, ready to render. */
    content: string;
  };
  space: {
    key: string;
    name: string;
    font_family: string | null;
  };
  site: {
    site_name: string;
    theme_color: string;
    default_font: string;
  };
  theme: "light" | "dark";
  fmt: "pdf" | "html" | "docx";
}

/** What the review of an imported page against its file found and did. */
export interface DocumentImportReview {
  /** clean: matches; fixed: all differences mended; partial: some left; kept: the page
   *  stays as converted; skipped: this file type is not reviewed; failed: it could not finish;
   *  running: still going, see the log. */
  status:
    "running" | "clean" | "fixed" | "partial" | "kept" | "skipped" | "failed";
  issues_before: number;
  issues_after: number;
  fixes: number;
  ai_calls: number;
  notes: string[];
  /** What the review did, step by step; it grows while the review runs. */
  log?: string[];
}

/** What the AI translation of an imported page did. */
export interface DocumentImportTranslation {
  /** running: still going; done: all of it translated; partial: some pieces left in the
   *  original language; skipped: nothing to do or not possible; failed: it could not finish. */
  status: "running" | "done" | "partial" | "skipped" | "failed";
  /** The language asked for: en or vi. */
  language: string;
  units_total: number;
  units_done: number;
  units_left: number;
  ai_calls: number;
  notes: string[];
  /** What it did, step by step; it grows while the translation runs. */
  log?: string[];
}

/** One file in a document import, and what became of it. */
export interface DocumentImportItem {
  id: string;
  position: number;
  filename: string;
  size_bytes: number;
  source_format: string;
  status: "queued" | "running" | "complete" | "failed" | "cancelled";
  error: string | null;
  /** Non-fatal notes: images dropped, a scanned PDF, content truncated. */
  warnings: string[];
  /** Null until the page exists, and null again if it is later deleted -
   *  `page_title` and `page_slug` keep the record readable either way. */
  page_id: string | null;
  page_title: string | null;
  page_slug: string | null;
  attachments_created: number;
  /** Null when no review was asked for. */
  review?: DocumentImportReview | null;
  /** Null when no translation was asked for. */
  translation?: DocumentImportTranslation | null;
}

/** A batch of documents being turned into pages. */
export interface DocumentImportJob {
  id: string;
  space_key: string;
  parent_id: string | null;
  status: "queued" | "running" | "complete" | "failed" | "cancelled";
  phase: string;
  conflict_mode?: "rename" | "replace";
  /** Each page is compared with its file and mended once it has been made. */
  ai_review?: boolean;
  /** The language the pages are translated into (en, vi), or null for none. */
  translate_to?: string | null;
  counters: Record<string, number>;
  cancel_requested: boolean;
  error: string | null;
  /** Null while there is not yet enough data to estimate; show an
   *  indeterminate bar rather than a number the server made up. */
  percent: number | null;
  eta_seconds: number | null;
  started_at: string | null;
  heartbeat_at: string | null;
  created_at: string;
  updated_at: string;
  items: DocumentImportItem[];
}

export type IssueStatus = "open" | "in_progress" | "done";
export interface IssuePerson {
  id: string;
  username: string;
  full_name: string;
}
export interface IssueAttachment {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  content_url: string;
}
export interface IssueNote {
  id: string;
  author: IssuePerson | null;
  body: string;
  /** Shown to the reporter too (the closing note); otherwise managers only. */
  public: boolean;
  created_at: string;
}
export interface Issue {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  page_url: string | null;
  /** Label slugs; see `lib/issue-labels.ts`. */
  labels: string[];
  reporter: IssuePerson;
  assignee: IssuePerson | null;
  attachments: IssueAttachment[];
  notes: IssueNote[];
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  /** Computed by the server for the requesting user. */
  can_claim: boolean;
  can_set_status: boolean;
  /** Only on the response to closing: was the reporter emailed? */
  email?: "sent" | "failed" | "skipped" | null;
}
export interface IssueBulkResult {
  updated: number;
  failed: { id: string; reason: string }[];
  emailed: number;
}
export interface IssueCounts {
  open: number;
  in_progress: number;
  done: number;
}

export interface CommentAuthor {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
}

export interface PageComment {
  id: string;
  parent_id: string | null;
  body: string;
  author: CommentAuthor | null;
  created_at: string;
  edited_at: string | null;
  like_count: number;
  liked_by_me: boolean;
  /** Usernames @mentioned in the body who can see the page. */
  mentions: string[];
  can_edit: boolean;
  can_delete: boolean;
}

export interface CommentLikeStatus {
  liked_by_me: boolean;
  like_count: number;
}

/** ``GET …/pages/{slug}/shares``: how many times the page was shared. */
export interface ShareSummary {
  share_count: number;
}

/** ``POST …/pages/{slug}/shares``: who was told, and who was left out. */
export interface ShareResult extends ShareSummary {
  shared: string[];
  /** Cannot open the page - not told, not counted. */
  no_access: string[];
  /** Unknown, deactivated, or the sharer themselves. */
  not_found: string[];
  /** Authorized recipients who also received an automatic direct chat message. */
  messaged?: string[];
}

export interface MentionCandidate {
  username: string;
  full_name: string;
  avatar_url: string | null;
  /** False for someone who cannot open this page - shown disabled. */
  can_view: boolean;
}

export interface PublicShareItem {
  id: string;
  token: string;
  page_id: string;
  created_at: string;
  expires_at: string | null;
  has_password: boolean;
  view_count: number;
  is_active: boolean;
  is_expired: boolean;
  share_url?: string | null;
}

export interface PublicShareListResponse {
  enabled: boolean;
  shares: PublicShareItem[];
}

export interface PublicShareCreatePayload {
  expires_in_days?: number | null;
  password?: string | null;
}

export interface PublicShareUpdatePayload {
  expires_in_days?: number | null;
  clear_expiration?: boolean;
  password?: string | null;
  clear_password?: boolean;
}

export interface PublicShareView {
  title: string;
  content_html: string;
  space_key: string;
  space_name: string;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
  has_password: boolean;
  is_password_verified: boolean;
  view_count: number;
}

export type StatsRange = "7d" | "30d" | "90d";

export interface StatsDateQuery {
  range?: StatsRange;
  start?: string;
  end?: string;
}

export interface StatsOverviewPrevious {
  new_users: number;
  active_users: number;
  new_spaces: number;
  new_pages: number;
  edits: number;
  views: number;
  daily_active_users: number;
  active_seconds: number;
}

export interface StatsOverview {
  range_days: number;
  start_date?: string;
  end_date?: string;
  totals: {
    users: number;
    new_users: number;
    active_users: number;
    spaces: number;
    new_spaces?: number;
    pages: number;
    new_pages?: number;
    edits: number;
    views: number;
    /** Average people active per day, over the days activity was tracked. */
    daily_active_users: number;
    /** Average seconds one active person spent in the app on a day. */
    active_seconds: number;
  };
  previous?: StatsOverviewPrevious;
  daily: Array<{
    day: string;
    edits: number;
    views: number;
    new_users: number;
    active_users: number;
    /** Average seconds each of that day's active people spent in the app. */
    active_seconds: number;
  }>;
  recent_activity: Array<{
    id: string;
    created_at: string;
    actor_username: string;
    action: string;
    entity_type: string;
    entity_label: string;
  }>;
  views_tracked_since: string | null;
  /** First day activity was recorded; earlier days show nobody active. */
  activity_tracked_since: string | null;
}

export interface StatsAiPrevious {
  tokens: number;
  prompt_tokens: number;
  completion_tokens: number;
  calls: number;
  users: number;
}

export interface StatsAi {
  range_days: number;
  start_date?: string;
  end_date?: string;
  totals: {
    tokens: number;
    prompt_tokens: number;
    completion_tokens: number;
    calls: number;
    users: number;
  };
  previous?: StatsAiPrevious;
  daily: Array<{
    day: string;
    tokens: number;
    prompt_tokens?: number;
    completion_tokens?: number;
    calls: number;
  }>;
  by_user: Array<{
    user_id: string | null;
    username: string;
    full_name: string | null;
    tokens: number;
    calls: number;
  }>;
  by_feature: Array<{ feature: string; tokens: number; calls: number }>;
  by_model?: Array<{ model: string; tokens: number; calls: number }>;
  tracked_since: string | null;
}

export interface StatsTopItem {
  id: string;
  title: string;
  /** Page slug; null for a space. */
  slug: string | null;
  space_key: string;
  space_name: string;
  views: number;
  stars: number;
  /** Null for a space, which cannot be saved. */
  saves: number | null;
  /** Total active pages inside a space; null for pages. */
  page_count?: number | null;
}

export interface StatsTopContent {
  range_days: number;
  start_date?: string;
  end_date?: string;
  sort: string;
  items: StatsTopItem[];
}

export interface StatsContributorItem {
  user_id: string | null;
  username: string;
  full_name: string | null;
  edits: number;
  pages_created: number;
}

export interface StatsTopContributors {
  range_days: number;
  start_date?: string;
  end_date?: string;
  items: StatsContributorItem[];
}

/** What deleting a page did: it went to the space's Trash, from where `id` restores it. */
export interface PageTrashResult {
  id: string;
  title: string;
  moved_children: number;
}

export interface TrashedPage {
  id: string;
  title: string;
  slug: string;
  deleted_at: string;
  /** When the page leaves the Trash for good. */
  purge_at: string;
  deleted_by_username: string | null;
  deleted_by_full_name: string | null;
  /** The page it was under, if that page is still there. */
  parent_title: string | null;
}

/** A page in the Trash with its content, for the read-only preview. */
export interface TrashedPageDetail extends TrashedPage {
  content: string;
  content_format: "html" | "markdown";
}

export interface TrashList {
  items: TrashedPage[];
  retention_days: number;
  /** Space admins may delete pages for good and empty the Trash. */
  can_purge: boolean;
}

export interface PageRestoreResult {
  id: string;
  title: string;
  slug: string;
  /** False when the page it was under is gone and it came back at the top of the space. */
  restored_to_parent: boolean;
}

/** Why a page is related to another, seen from that other page. */
export type RelatedVia =
  "link" | "linked_from" | "mention" | "mentioned_by" | "similar";

export interface RelatedPage {
  id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
  /** Strongest tie first. */
  via: RelatedVia[];
}

/** A page this page names by its title, so the words can link to it. */
export interface MentionedPage {
  title: string;
  slug: string;
  space_key: string;
}

export interface PageRelated {
  pages: RelatedPage[];
  mentions: MentionedPage[];
}

export type GraphEdgeKind = "link" | "mention" | "similar" | "tree";

export interface GraphNode {
  id: string;
  title: string;
  slug: string;
  parent_id: string | null;
  /** The top-level page of its branch of the page tree. */
  branch_id: string;
  /** Group of pages tied together, numbered largest first. */
  community: number;
  degree: number;
  /** The start of the page's text, for a preview. */
  excerpt: string;
  space_key: string;
  space_name: string;
}

export interface GraphEdge {
  source: string;
  /** For a `tree` edge, `source` is the parent. */
  target: string;
  kind: GraphEdgeKind;
  weight: number;
}

export interface SpaceGraph {
  /** The spaces with pages on the map, by name, with how many. */
  spaces: { key: string; name: string; pages: number }[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Pages the reader may see; more than `nodes` when the map is capped. */
  total_pages: number;
  insights: {
    orphans: string[];
    bridges: string[];
    /** Groups of several pages held together by only a few ties. */
    sparse_groups: { community: number; size: number }[];
  };
}

/** A page as the content health report lists it. */
export interface HealthPage {
  id: string;
  title: string;
  slug: string;
  space_key: string;
  space_name: string;
  updated_at: string;
}

/** A page that could link to an orphan: close to it in content, or its parent. */
export interface LinkSuggestion {
  page: HealthPage;
  reason: "similar" | "parent";
  similarity?: number | null;
}

export interface OrphanPage extends HealthPage {
  /** Where a link to it would fit best, the most fitting first. */
  link_from?: LinkSuggestion[];
}

export interface StalePage {
  page: HealthPage;
  /** When someone last marked it still correct, if ever. */
  reviewed_at: string | null;
  /** Pages tied to it edited recently, after it, most recent first. */
  newer: HealthPage[];
  newer_count: number;
}

export type BrokenLinkReason = "missing" | "trashed" | "archived_space";

export interface BrokenLink {
  /** The page holding the link. */
  page: HealthPage;
  href: string;
  target_space_key: string;
  target_slug: string;
  /** The page it pointed at, when there is one the reader may see. */
  target_title: string | null;
  reason: BrokenLinkReason;
}

export interface DuplicateGroup {
  /** `title`: the same title but for a "(2)"; `content`: nearly the same text. */
  kind: "title" | "content";
  similarity: number | null;
  /** The most recently edited first. */
  pages: HealthPage[];
}

export interface ConflictPair {
  id: string;
  page_a: HealthPage;
  page_b: HealthPage;
  relation: "similar" | "link" | "mention";
  similarity: number | null;
}

export interface SpaceHealth {
  stale_days: number;
  recent_days: number;
  stale: StalePage[];
  stale_total: number;
  broken_links: BrokenLink[];
  broken_total: number;
  orphans: OrphanPage[];
  orphans_total: number;
  duplicates: DuplicateGroup[];
  duplicates_total: number;
  conflicts: ConflictPair[];
  conflicts_total: number;
  /** Whether nearly identical content was looked for (semantic search is on). */
  semantic: boolean;
}

export interface StaleCheck {
  /** Markdown; empty when no newer page was there to compare with. */
  result: string;
  compared: HealthPage[];
  cached: boolean;
}

export interface ConflictCheck {
  has_conflict: boolean;
  /** "duplicate": the pages agree but repeat each other - merge, nothing to settle. */
  verdict?: "conflict" | "consistent" | "duplicate";
  result: string;
  compared: HealthPage[];
  cached?: boolean;
}

export interface QuestionPage {
  id: string;
  title: string;
  slug: string;
  space_key: string;
}

export type QuestionReason =
  | "no_match"
  | "not_in_pages"
  | "ungrounded"
  | "web_failed"
  | "general"
  | "web"
  | "disliked";

/** One question the wiki did not answer, however often and by whom it was asked. */
export interface QuestionGroup {
  key: string;
  question: string;
  standalone: string | null;
  variants: string[];
  count: number;
  askers: { id: string; username: string; name: string }[];
  first_asked_at: string;
  last_asked_at: string;
  reasons: QuestionReason[];
  surfaces: ("chat" | "search")[];
  near_pages: QuestionPage[];
  answer_excerpt: string | null;
  resolution: "answered" | "dismissed" | null;
  resolved_at: string | null;
  answer_page: QuestionPage | null;
}

export interface QuestionGroupList {
  items: QuestionGroup[];
  recording: boolean;
  retention_days: number;
}

export interface AuditLogEntry {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_username: string;
  impersonator_username: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string;
  details: Record<string, unknown>;
  ip_address: string | null;
  actor_avatar_url?: string | null;
  actor_full_name?: string | null;
  impersonator_avatar_url?: string | null;
  impersonator_full_name?: string | null;
}

export type PageTemplateScope = "builtin" | "global" | "space";

export interface PageTemplate {
  id: string;
  scope: PageTemplateScope;
  is_builtin: boolean;
  space_id: string | null;
  space_key: string | null;
  name: string;
  description: string;
  category: string;
  icon: string;
  content: string;
  content_format: PageContentFormat;
  created_by_username: string | null;
  updated_by_username: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface PageTemplateCreatePayload {
  name: string;
  description?: string;
  category?: string;
  icon?: string;
  content?: string;
  content_format?: PageContentFormat;
}

export interface PageTemplateUpdatePayload {
  name?: string;
  description?: string;
  category?: string;
  icon?: string;
  content?: string;
  content_format?: PageContentFormat;
}

export interface SavePageAsTemplatePayload {
  name: string;
  description?: string;
  category?: string;
  icon?: string;
  scope: "space" | "global";
}

// ---------------------------------------------------------------------------
// User-to-User Messaging
// ---------------------------------------------------------------------------

export interface ChatUser {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  avatar_content_type?: string | null;
  avatar_crop?: { zoom: number; x: number; y: number } | null;
  avatar_updated_at?: string | null;
  is_online: boolean;
  last_active_at: string | null;
  status_emoji?: string;
  status_text?: string;
  status_expires_at?: string | null;
  welcome_effect?: WelcomeEffect | "";
}

export type ChatParticipantRole = "owner" | "admin" | "member";

export interface ChatParticipant {
  user: ChatUser;
  role: ChatParticipantRole;
  joined_at: string;
  last_read_message_id: string | null;
  last_read_at: string | null;
  seen_at?: string | null;
  nickname?: string | null;
}

export interface ChatAttachment {
  id: string;
  message_id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  is_image: boolean;
  content_url: string;
  created_at: string;
}

export interface ChatReactor {
  user_id: string;
  username: string;
  full_name: string;
}

export interface ChatReactionSummary {
  emoji: string;
  count: number;
  reacted_by_me: boolean;
  users: ChatReactor[];
}

export interface ChatReplyPreview {
  id: string;
  sender_id: string | null;
  sender_name: string;
  body: string;
  is_deleted: boolean;
  attachment_count: number;
}

export interface ChatSharedPage {
  id: string;
  accessible: boolean;
  title: string | null;
  slug: string | null;
  space_key: string | null;
  space_name: string | null;
  excerpt: string | null;
}

/** A file or folder from someone's NAS shared into a chat; see `lib/nas.ts`. */
export interface ChatNasShare {
  grant_id: string;
  item_id: string | null;
  accessible: boolean;
  /** `ok`, or why the card is closed: `revoked`, `expired`, `unavailable`. */
  state: string;
  name: string | null;
  is_dir: boolean;
  size_bytes: number | null;
  content_type: string | null;
  owner_name: string | null;
  permission: "view" | "download" | null;
  expires_at: string | null;
  is_owner: boolean;
}

export interface ChatLinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
  favicon_url: string | null;
}

export interface ChatSharedLink {
  message_id: string;
  url: string;
  title: string | null;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
  favicon_url: string | null;
  sender: ChatUser | null;
  created_at: string;
}

export interface ChatPollVoter {
  user_id: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  avatar_crop?: { zoom: number; x: number; y: number } | null;
  avatar_content_type?: string | null;
  avatar_updated_at?: string | null;
}

export interface ChatPollOption {
  id: string;
  text: string;
  position: number;
  vote_count: number;
  voted_by_me: boolean;
  voters: ChatPollVoter[];
}

export interface ChatPoll {
  id: string;
  question: string;
  allow_multiple: boolean;
  allow_add_options: boolean;
  is_closed: boolean;
  closed_at: string | null;
  total_votes: number;
  total_voters: number;
  options: ChatPollOption[];
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  sender: ChatUser | null;
  kind: "text" | "system";
  body: string;
  system_event: Record<string, unknown> | null;
  reply_to_id: string | null;
  reply_to: ChatReplyPreview | null;
  shared_page: ChatSharedPage | null;
  nas_share?: ChatNasShare | null;
  link_preview?: ChatLinkPreview | null;
  poll?: ChatPoll | null;
  attachments: ChatAttachment[];
  reactions: ChatReactionSummary[];
  mentions?: string[];
  is_pinned?: boolean;
  is_forwarded?: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface ChatPinnedMessage {
  id: string;
  conversation_id: string;
  message_id: string;
  message: ChatMessage;
  pinned_by: ChatUser | null;
  pinned_at: string;
}

export interface ChatConversation {
  id: string;
  kind: "direct" | "group";
  title: string | null;
  theme_key?: string | null;
  pinned_count?: number;
  avatar_url: string | null;
  avatar_updated_at: string | null;
  participants: ChatParticipant[];
  last_message: ChatMessage | null;
  last_message_at: string | null;
  unread_count: number;
  muted_until: string | null;
  is_muted: boolean;
  created_at: string;
}

export interface ChatSummary {
  chat_enabled: boolean;
  unread_conversations: number;
  unread_messages: number;
}

export interface ChatMessagePage {
  items: ChatMessage[];
  has_more_before: boolean;
  has_more_after: boolean;
}

export interface ChatSearchHit {
  message: ChatMessage;
  conversation_title: string;
}

export type ChatStreamEvent =
  | { type: "connected" }
  | { type: "message.new"; conversation_id: string; message: ChatMessage }
  | { type: "message.updated"; conversation_id: string; message: ChatMessage }
  | { type: "message.deleted"; conversation_id: string; message: ChatMessage }
  | {
      type: "reaction.updated";
      conversation_id: string;
      message_id: string;
      reactions: ChatReactionSummary[];
    }
  | {
      type: "typing";
      conversation_id: string;
      user_id: string;
      username: string;
      full_name: string;
      is_typing: boolean;
    }
  | {
      type: "read_receipt";
      conversation_id: string;
      user_id: string;
      last_read_message_id: string;
      last_read_at: string;
      seen_at?: string | null;
    }
  | {
      type: "pin.updated";
      conversation_id: string;
      message_id: string;
      is_pinned: boolean;
    }
  | {
      type: "conversation.updated";
      conversation_id: string;
      removed?: boolean;
      theme_key?: string | null;
    }
  | {
      type: "presence";
      user_id: string;
      is_online: boolean;
      last_active_at: string | null;
    };
