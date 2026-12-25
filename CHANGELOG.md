# Changelog

All notable changes to WikiHub are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.3] - 2026-12-25

Replaces 0.4.2, whose release build failed and was never published in full.

### Security
- **Container Images**: The backend and frontend images are now built on Wolfi instead of Debian. A Trivy scan reports no known vulnerabilities in either, down from about 2,000 in 0.4.0, most of which Debian had not fixed. Release builds also no longer reuse system packages cached on an earlier day.
- **Dependencies**: Removed `orjson`, which was not used and has a critical flaw without a fix. The frontend runs on Node.js 26 LTS, because Node.js 20 no longer gets security updates.

## [0.4.1] - 2026-12-25

### Upgrade notes
- The repository is now `QuanBlue/wikihub`. Images and the Helm chart of later releases are published as `ghcr.io/quanblue/wikihub-backend`, `ghcr.io/quanblue/wikihub-frontend` and `oci://ghcr.io/quanblue/charts/wikihub`. Versions up to 0.4.0 stay under the old `wiki-hub` names; to run one with the new `docker-compose.release.yml`, set `WIKIHUB_IMAGE_PREFIX=ghcr.io/quanblue/wiki-hub`.
- **Helm**: when upgrading a release installed from the old `wiki-hub` chart, add `--set nameOverride=wiki-hub`. Without it, resources get new names and WikiHub starts with an empty database.

### Security
- **Internal NAS Links**: Turning off organisation links now also stops people who kept the address of an opened item from seeing its details and folder listing. What was shared with them directly stays open.

### Fixed
- **NAS Files from the Wrong Connection**: Switching NAS connection while a folder was still loading, in "My NAS" or in the chat file picker, could offer or share a file of the previous connection. A listing is now only used with the connection it came from.
- **NAS Connections**: Editing a saved connection no longer fails with a server error, browsing the connection that is already open no longer loads forever, and the chat file picker opens even when the NAS status cannot be read.
- **NAS Downloads and Subtitles**: Reading a file for more than 10 minutes is no longer cut off, and a subtitle track that could only be read in part is no longer kept and shown again.
- **NAS Share Dialog**: Escape closes the list of suggested people first, not the whole dialog.
- **Messages**: A search result from another chat opens at that message, a failed mute shows an error, a poll option that could not be added keeps its text, and reactions accept only real emoji.
- **Video Preview**: Keyboard shortcuts, speed, audio and subtitle menus keep working after the switch to the compatible version, and the subtitle spinner stops when the file has loaded or failed.
- **Resizing Tables Together**: Dragging a column or row edge while someone else edits the page above the table, or deletes it, no longer loses the new size or leaves the resize cursor stuck.
- **Ollama Buttons**: "Try again", "Enable and download" and the other Ollama buttons no longer also save the search settings form.
- **Whiteboard**: The last bit of a quick drag or pen stroke is no longer lost when the pointer is released.
- **Ollama Memory and Monitor Charts**: An Ollama memory limit that is off or cannot be read is no longer shown as "1 B", and the container charts no longer show "Free 1 B" before the first reading.
- **Group Owners**: Making an existing co-owner the main owner through the API no longer fails.

## [0.4.0] - 2026-12-24

### Upgrade notes
- With `WIKIHUB_ENV=production`, the backend no longer starts while `WIKIHUB_S3_SECRET_ACCESS_KEY` or (with ONLYOFFICE on) `WIKIHUB_ONLYOFFICE_JWT_SECRET` is still a value published in this repository. `docker-compose.release.yml` also requires `WIKIHUB_ONLYOFFICE_JWT_SECRET` to be set.
- PostgreSQL, Redis and the MinIO console are now published on `127.0.0.1` only. To reach them from another machine, use an SSH tunnel.
- Pages now send a Content-Security-Policy. A reverse proxy or tool that injects its own inline scripts into WikiHub pages will find them blocked.

### Security
- **Sessions End with the Password**: Changing a password signs out every other session of the account, and an administrator's reset signs out all of them, including "Switch account" sessions it had opened. Signing out now also invalidates the token, and a "Switch account" session ends as soon as the administrator behind it is demoted or deactivated.
- **Privilege Escalation**: `manage_groups` or owning a group no longer lets someone join, take over or disable a group that grants permissions they do not hold. `manage_users` no longer allows resetting or editing an account with more power than one's own. Only the built-in administrator can switch to another administrator's account.
- **Script in Page Content**: Presentation mode, also on public links, sanitizes page content before showing it, and Mermaid diagrams no longer accept `javascript:` links.
- **Restricted Pages**: Deleting or purging a restricted page no longer opens its child pages to the space, moving a page to another space requires edit access to everything under it, exported child-page lists leave out pages the reader cannot open, and turning off inheritance no longer adds the parent's readers to a page with its own list.
- **Server-Side Requests**: Video track detection no longer lets an uploaded playlist make the server fetch other addresses, and slide PDF export runs no script from the submitted deck.
- **Sign-In Limits**: Limits and audit logs use each visitor's own address behind the frontend proxy (`WIKIHUB_TRUSTED_PROXIES`), so one visitor can no longer use up everyone's attempts. Public link passwords, password changes and turning off 2FA are limited too, and a 2FA code works once.
- **Account Lockout by Strangers**: Someone typing wrong passwords for an account can no longer lock its owner out of a browser that has signed in to it before, because that browser gets its own allowance. Each browser is remembered at its first sign-in after this upgrade. Also, one address can no longer use up an account's attempts alone, and IPv6 visitors are counted by network.
- **Content-Security-Policy**: Every page now only runs scripts carrying a one-time code, so a script that slips into page content is refused by the browser.
- **Document Previews**: Updated PDF.js to 6.5, which fixes a flaw that let a malicious PDF run JavaScript, and the zip library behind spreadsheet previews. `npm audit` reports nothing for production packages.
- **Other**: The sign-in page no longer redirects to other sites through `/\host`; notice emails only carry links to a known WikiHub address; comparing very large versions no longer blocks the server; a public link can be changed only by its creator or a page editor; page presence stops when access is lost; audit CSV cells cannot run as formulas; the unused image optimizer is off; Helm sets secure cookies when TLS is on. Updated Next.js, Tiptap, DOMPurify, ProseMirror, mammoth and sharp, and removed the unused zod.

## [0.3.18] - 2026-12-23

### Fixed
- **Administrator Emails Arriving Empty**: Some company mail filters showed WikiHub emails (account requests, new or reset passwords, issues, admin and space access, two-factor codes) as an empty coloured header bar. The inline font list used quotes inside the `style` attribute, which strict filters treat as unsafe and strip together with the text. The emails now use font names without quotes and look the same everywhere.

## [0.3.17] - 2026-12-23

### Fixed
- **Office Editing for Files with Vietnamese Names**: Editing a `.docx`, `.xlsx` or `.pptx` attachment whose name contains characters outside Latin-1 (for example `Kế hoạch.docx`) no longer fails with "Download failed." The download route used by ONLYOFFICE put the raw name in the `Content-Disposition` header and crashed; it now sends an encoded name, as do the Object Storage Office preview and object download routes.

## [0.3.16] - 2026-12-23

### Fixed
- **Office Editor Giving Up Too Early**: Editing a `.docx`, `.xlsx` or `.pptx` attachment no longer fails with "The document editor took too long to respond" while ONLYOFFICE is still loading. The single 15-second limit is now 60 seconds for the editor to start and a further 180 seconds for the document to load, each with its own message; the Object Storage preview uses the same limits.

## [0.3.15] - 2026-12-21

### Fixed
- **MKV Subtitle Rendering in Video Preview**: Match converted WebVTT `<track>` elements directly via `data-track-id` and `HTMLTrackElement.track` instead of indexing into `video.textTracks`, preventing Chromium's unrendered in-band Matroska ASS/SSA tracks at index `0` from shadowing the selected WebVTT subtitle; disable in-band tracks automatically (including on `addtrack`), show a loading spinner while subtitles are fetched, and drain `ffmpeg` stdout/stderr concurrently with `-vn -an -dn` when extracting embedded NAS subtitles.

## [0.3.14] - 2026-12-21

### Added
- **Subtitles & Audio Tracks for NAS Videos**: Added `media-tracks` and `subtitle-track` endpoints for My NAS connections (`/api/v1/nas/connections/{id}/...`), signed-in shares (`/api/v1/nas/items/{id}/...`), and public NAS links (`/api/v1/public/nas/{token}/...`), loading both sibling `.srt`/`.vtt` files in the same folder (converted to WebVTT) and embedded MKV/MP4 subtitle and audio streams (probed with `ffprobe` and extracted on demand with `ffmpeg` with in-memory caching).
- **Full Keyboard Controls for Video Previews**: Added `K` (play/pause), `←`/`→` (±5s), `J`/`L` (±10s), `↑`/`↓` (volume ±5%), `M` (mute), `F` (fullscreen), and `0`–`9` (jump to 0%–90%) alongside `Space` in `VideoAttachmentPreview`, applying across page attachments, the editor, and NAS previews.

### Changed
- **Shared Video Player Across Pages & NAS**: Reused `VideoAttachmentPreview` inside `NasFilePreview` so NAS videos gain playback speed controls, Picture-in-Picture (including Document PiP with captions and modal auto-close), subtitle/audio track pickers, and clean unmount teardown.

### Fixed
- **Seekable MKV Playback in NAS**: Probe the first 256 KB of `.mkv` files (cached per file version) and stream browser-compatible codecs (`H.264`/`VP8`/`VP9`/`AV1` + `AAC`/`Opus`/`Vorbis`/`MP3`/`FLAC`) directly as `video/webm` with `206 Partial Content` byte-range seeking so timeline scrubbing works instantaneously, automatically falling back to `?compat=true` FFmpeg MP4 only when codecs or browsers require it.

## [0.3.13] - 2026-12-21

### Added
- **Direct Owner NAS File Preview**: Clicking a file in *My NAS* now opens an inline preview modal backed by `GET /api/v1/nas/connections/{connection_id}/content` with a one-click *Share* action, avoiding extra page redirects and redundant SMB roundtrips.
- **Browser-Compatible NAS Video Streaming (MKV & Non-Native Formats)**: Added on-the-fly FFmpeg streaming to fragmented MP4 (`backend/app/modules/nas/transcode.py`) for `.mkv`, `.avi`, `.flv`, `.wmv`, `.ts`, and `.m2ts` files (remuxing H.264 video with `-c:v copy` when possible), plus automatic `?compat=true` fallback and clear loading/error states in `NasFilePreview`.

### Changed
- **Simplified NAS Sharing Dialog**: One-click *Copy link* creates (with default view permission) and copies internal or public links immediately without nested sub-forms; people/group/chat sharing fits on a single row with expiry and note collapsed under *Expiry & note*; and *Shared by me* rows now include a quick *Copy link* button.
- **Inline NAS Connection Setup & Management**: *Add NAS connection* and *Manage connections* in *My NAS* (and the Messenger *From NAS* picker) now open inline modals instead of redirecting to *Account → NAS connections*.
- **Faster NAS File Opening & Video Seeking**: Reduced initial SMB read chunk size to 64 KB (256 KB subsequent), capped open-ended `Range: bytes=N-` responses to 4 MB windows on large files, and switched inline NAS media to `Cache-Control: private, no-cache`.

### Fixed
- **Select Trigger Label & NAS Tab Scrollbar**: Extract `SelectItem` labels synchronously in `Select` so dropdowns (such as the NAS connection selector) display the item's human-readable name immediately instead of its raw UUID until opened, and remove the stray 1px vertical scrollbar on the `/nas` tab bar.
- **Search Space & Attachment Ranking**: Skip compound document codes (e.g. `QT.VTS.X`) when detecting named spaces, require minimum query coverage before promoting a named space's pages, and weight attached-file matches higher when an attachment covers more of the query than page text.

## [0.3.12] - 2026-12-18

### Added
- **Exact and Regex Search**: Search now has three modes - *Smart* (as before), *Exact* (the phrase as typed: accents kept, no synonyms, special characters literal) and *Regex* (a PostgreSQL regular expression; `\b`/`\B` are read as word boundaries) - with *Aa* (match case) and *ab* (whole words) switches for the last two. They search page titles, page text (markup removed), attached-file text, space names and people, show a match count per page and highlight the exact matches (ranges returned by the server). Patterns run in the database under an 8-second statement timeout; an invalid pattern, one that matches empty text, or one that runs too long gets a clear 400 (`invalid_pattern`, `pattern_matches_empty`, `pattern_timeout`). `GET /api/v1/search` gains `mode`, `case_sensitive`, `whole_word`, `space` and `limit` up to 100 (smart stays capped at 50), plus `has_more`.
- **Search Page (`/search`)**: A full search page with the mode switches, a space filter, up to 100 results with *Show more*, and the search history beside it. The search box (`Ctrl+K`) gets the same mode switches (remembered between visits), an *All results* link (`Alt+Enter`) and, while empty, your recent searches.
- **Search History With Results**: Searches you mean (Enter, opening a result, or searching on `/search` - not every keystroke) are kept per account with a snapshot of what they found. Open one to read its saved results or *Run again*; pin searches to keep them; only the latest 100 unpinned ones are kept; remove one or clear all unpinned (with confirmation). Snapshots are private and re-checked against current permissions when read, so deleted or restricted pages drop out. New endpoints under `/api/v1/search/history`; run migration `20261218_0001`.

## [0.3.11] - 2026-12-18

### Changed
- **NAS Sharing Settings Header**: The *Settings → NAS sharing* header now matches the other settings sections, with a primary *Save NAS settings* button that shows *Saving...*, a *Discard changes* button that restores the saved values, and a one-line description so the actions stay on the same row.

### Fixed
- **Settings Headers Hidden Under the Announcement Banner**: While a system announcement is shown, the sticky save header of every settings section (and the section list and sign-in preview) now stays just below the banner instead of scrolling underneath it.
- **Custom Logo Upload Rejected as an Invalid Payload**: Logos up to 2 MB were accepted in the browser but anything over about 730 KB exceeded the server's 1,000,000-character limit for `custom_logo_url`, so saving failed with "The request payload is invalid". Large PNG, JPG and WebP logos are now scaled down to 512 px in the browser (PNG, or WebP when smaller), an SVG that is still too large is refused with a clear message, and validation errors on save now name the rejected field and reason.

## [0.3.10] - 2026-12-17

### Added
- **NAS File Sharing (SMB)**: People with the new `use_nas` permission can connect their own NAS under *Account → NAS connections* (connection tested before saving; passwords encrypted with `WIKIHUB_NAS_ENCRYPTION_KEY`, derived from `WIKIHUB_SECRET_KEY` when blank) and share files or folders live from it, without copying. The new *NAS Files* page (*Shared with me*, *My NAS*, *Shared by me*) and a share dialog grant *View only* or *View and download* to people, groups or chats, with an optional expiry (1-365 days) and message, internal links or optionally password-protected public links (`/share/nas/...`), and a "Who has access" list for changing or revoking each grant. The file viewer previews images, video, audio, PDF and text and browses subfolders; Office previews require download permission. Messenger gains *From NAS* in the **+** menu and NAS cards in messages, pins and replies. Admins enable the feature, allow-list NAS hosts or networks (SSRF guard), and set link rules under *Settings → NAS sharing*. Run migration `20261217_0001`; adds the `smbprotocol` dependency.
- **Start Holiday Effects Early**: In automatic mode, admins can show an upcoming holiday's effect from today (`POST /api/v1/settings/seasonal-theme/early-start`) from the Home calendar or the new *Coming up* list in *Settings → Seasonal Effects*; the schedule stays in charge and still turns it off on its last day, a higher-priority holiday still wins when it starts, and *Cancel* (`DELETE .../early-start/{event_id}`) returns it to schedule. The list shows even with reminders off (`GET /api/v1/settings/seasonal-reminders?all=true`), reminder emails and bell notifications mention the option, and holidays already started early are not reminded again.
- **Log Timezone (`TZ`)**: Backend and worker log timestamps, downloaded backup/import job logs and the Postgres log clock (`log_timezone`) now follow the `TZ` environment variable (IANA name, default `UTC`); stored data stays UTC.

### Changed
- **Messenger-Style Chat Composer**: The input is a pill when idle, widens smoothly while typing as the action icons collapse (attachments move into the **+** menu), and grows with its text up to 3/5 of the chat area before scrolling.

### Fixed
- **Read Receipts on Attachments**: Opening or downloading an attachment or image in a conversation (timeline or media panel, full page or floating window) now marks it as read, so the sender sees *Seen*.

## [0.3.9] - 2026-12-15

### Added
- **Cross-Space `/page` Link Picker with Hybrid Search**: Added `scope=pages` on `GET /api/v1/search` (`SearchService.search`) and replaced the inline single-space picker with `PageLinkPickerDialog` (using shared `SearchHighlightText`), listing current-space pages initially and switching to debounced cross-space keyword + semantic search with space badges, attachment/content snippets, keyboard navigation, and target-space links.
- **Spanned Table Row Auto-Headers & Sticky Header Columns**: Setting Header 1 / Header 2 / Normal on a row with `rowspan` cells now automatically propagates the header level across all child sub-rows in the group, hides duplicate `H1`/`H2` edit badges on child rows, and keeps the full multi-row header group sticky together. Added sticky Header Columns (`data-header-col="true"` allowlisted in `nh3` sanitizer, `PanelLeft` toggle in `TableActionsMenu`, `HC` edit badges, `TableStickyColumns` ProseMirror plugin, horizontal pinning in `TableStickyHeaders`, and opaque light/dark `--wh-sticky-header-surface` token).
- **Move Page Searchable Tree Dropdown**: Replaced the flat parent dropdown in `MovePageDialog` with a collapsible sidebar-style page tree supporting accent-insensitive ancestor-preserving search, match highlighting, full keyboard navigation (`ArrowDown`/`ArrowUp`/`ArrowLeft`/`ArrowRight`/`Home`/`End`/`Enter`), and `Escape` closing only the dropdown.
- **Vietnamese SEO Pages & Site Polish**: Added Vietnamese `/vi/so-sanh/`, `/vi/thay-the-confluence/`, and `/vi/thay-the-notion/` pages, unified EN/VI header navigation, refreshed EN/VI screenshots, added `favicon.ico`/PNG favicons/web manifest, and reached 100 Lighthouse accessibility.

### Fixed
- **Link-to-Page Modal Header**: Fixed raw i18n key `slash.linkLabel` appearing as the `/page` dialog title by rendering the localized `slash.linkToPageLabel` string.
- **Floating AI Trigger Overlap**: Emitted `wikihub:link-floating-toolbar` from `LinkFloatingToolbar` and hid the floating `WritingAssistant` sparkle trigger while the link toolbar is open so it does not cover link actions.

## [0.3.8] - 2026-12-12

### Added
- **Auto-DM on Internal Page Share**: Sharing a page internally (`POST /api/v1/spaces/{key}/pages/{slug}/shares`) now accepts an optional `message` note (up to 2000 characters), returns `messaged`, and automatically sends each authorized recipient a 1-on-1 direct chat message with the shared Wiki page card (`shared_page_id`) via `MessageService` when `chat_enabled` is on and not impersonating. Updated `SharePageDialog` with an optional chat note input, EN/VI localization, and rebuilt in-app Help / AI help knowledge JSON.
- **Bilingual Multi-Page SEO Hub & Community Health Files**: Launched bilingual static SEO landing pages (`/`, `/vi/` with bidirectional `hreflang`, `/confluence-alternative/`, `/notion-alternative/`, `/compare/`, custom `404.html`, `robots.txt`, `sitemap.xml`, `llms.txt`, JSON-LD `WebSite`/`SoftwareApplication`/`FAQPage`/`BreadcrumbList`), added GitHub Wiki comparison & FAQ guides (`Comparison`, `FAQ`, `VI-So-Sanh`, `VI-Cau-Hoi-Thuong-Gap`), and added `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, Issue Forms, and PR template.

### Changed
- **Canonical URL Consolidation & Helm SEO**: Consolidated all Website references across `site/`, `README.md`, `README.vi.md`, `docs/wiki/`, and `deploy/helm/wiki-hub/` to `https://wikihub.thanhquan.dev/`, enriched `Chart.yaml` metadata/keywords for Artifact Hub, and synced landing/README/Wiki feature descriptions.

## [0.3.7] - 2026-12-12

### Added
- **Up-Arrow Quick Edit (`ArrowUp`)**: Added `QUICK_EDIT_WINDOW_MS` (5 minutes) and `findRecentEditableMessage` plus `onEditLastMessage` handling in `MessageComposer`, `MessagesWorkspace`, and `FloatingChatWindow` so pressing `ArrowUp` in an empty composer opens your newest own text message sent within the last 5 minutes in edit mode with the caret placed at the end.

### Changed
- **Left Panel Search & Desktop Notification Callout**: Brightened the conversation search bar in `MessagesWorkspace` (`bg-surface-sunken/70 border-border`) and styled the blocked/insecure-context desktop notification notice using WikiHub's soft warning callout tokens (`bg-warning-bg border-warning/30 text-warning`) with an `<Info />` icon.

### Fixed
- **Chat Image & Attachment S3/MinIO Upload Reliability**: Added `safe_storage_filename` for compact ASCII-safe S3 object keys while preserving full Unicode display names, configured `request_checksum_calculation="when_required"` and `response_checksum_validation="when_required"` on the S3 client, added single-retry `NoSuchBucket` auto-creation in `S3ObjectStorage` with clearer storage/auth/disk-full error messages, and added `minio-init` startup ordering in `docker-compose.release.yml`.

## [0.3.6] - 2026-12-12

### Fixed
- **Chatbox Code Block Right-Edge Overflow**: Removed the fixed `min-w-[210px] sm:min-w-[260px]` constraint from `ChatCodeBlock` and ensured `min-w-0 max-w-full` across `ChatCodeBlock`, `ChatMessageMarkdown`, and `MessageTimeline` bubble wrappers so code blocks fit inside narrow `344px` `FloatingChatWindow` panels and scroll cleanly inside `<pre>` without clipping the **Copy** button.
- **Single-Row Right Panel Media / Files / Links Tabs**: Replaced the wrapping flex tab row in `MessagesWorkspace` with a 3-column grid (`grid-cols-3`) and concise localized labels (`Media` / `Files` / `Links` and `Ảnh` / `Tệp` / `Liên kết`) so all three tabs stay aligned on a single row.

## [0.3.5] - 2026-12-12

### Added
- **Shared Links Tab in Conversation Info Panel**: Added `GET /api/v1/messages/conversations/{conversation_id}/links` (`extract_all_urls`, `MessageService.list_links`, `ChatSharedLinkRead`) and a third **Shared links** tab alongside Shared media and Shared files in `MessagesWorkspace`, refreshing automatically when links are sent, edited, unsent, or received over SSE.

### Changed
- **Redesigned Chat Code Blocks**: Updated `ChatCodeBlock` to use WikiHub's semantic `.wikihub-code` tokens (`bg-code-bg`, `bg-code-inset`, `border-code-border`, `text-code-fg`, `text-code-muted`) for crisp contrast across every chat theme, and rendered code-only messages (`isCodeOnlyMarkdown`) standalone (`rounded-2xl`) outside colored bubble wrappers.
- **Improved Chatbox Image Lightbox**: Updated `MessageImageLightbox` to upscale small images up to `560x420` (capped at `2x`), constrain large images within `max-h-[82vh] max-w-[84vw]`, support click-outside backdrop dismissal, and provide toolbar zoom controls, mouse-wheel zoom (`1x`-`4x`), double-click toggle (`1x`/`2x`), and drag-to-pan.

## [0.3.4] - 2026-12-11

### Added
- **Markdown & Code Blocks in Team Chat**: Added a safe React-only Markdown renderer (`ChatMessageMarkdown`) in `MessageTimeline` supporting fenced code blocks (with syntax label and one-click Copy button), `#`/`##`/`###` headings, blockquotes, ordered/unordered lists, inline `` `code` ``, bold, italic (preserving `snake_case` filenames/identifiers), strikethrough, safe HTTP(S) Markdown links, auto-linked URLs, and nested `@mentions` / `@all`.
- **Per-User Collaborative Edit Discard**: Added per-user **Discard my edits** during multi-editor collaboration (`>= 2` editors) using `Y.UndoManager` across both page body and title so reverting your own unpublished changes preserves peers' edits, paired with WebSocket/Redis `local_discard` -> `peer_discarded` toast notifications.

### Changed
- **Modal-Only Theme Preview**: `ChatThemeDialog` previews themes solely inside its live preview card until **Save** is clicked, leaving the external chatbox unchanged during exploration.
- **Chatbox Visual Polish & Panel Consistency**: Slimmed the `FloatingChatWindow` header to match compact Messenger proportions with subtle center-faded motifs, softened rounded corners across bubbles/cards/dialogs/menus, synchronized `/messages` with a flush bright Left Panel (`bg-surface md:border-r`) and a neutral un-themed Right Info Panel, and compactly anchored queued attachment image thumbnails (`size-12 rounded-xl`) with a top-left remove button.
- **Refined Editor Synced Pill**: Styled the collaborative `Synced` status pill in `WorkspaceHeader` as a compact rounded-full pill with a ringed status dot.

### Fixed
- **Blank-Editor Flash & Duplicate Toast on Solo Collab Discard**: Propagated `actor_id` in `CollabHub.reset_room` so self-initiated solo discards skip redundant `onReset` reconnects and duplicate toast alerts.
- **Group Dialog Height Jumping**: Switched `NewChatDialog` (`520px`) and `GroupMembersDialog` (`460px`) to fixed-height flex layouts so switching tabs, toggling member chips, or loading results never resizes the modal.
- **Messenger Popover State Reset**: Cleared search query, user results, and filter tab when closing `MessengerTopBarButton` or picking a searched user so reopening shows the conversation list.
- **Row-1 Table Collaborator Cursor Clipping**: Added top padding on `.tableWrapper` in edit mode and elevated collaborator caret/label stacking (`z-index: 30`) in `globals.css`.
- **Presence & Profile Card Polish**: Removed native browser hover `title` tooltips on `PagePresence` badges and prevented initial auto-focus ring highlighting on the `UserProfileTrigger` `Message` button.

## [0.3.3] - 2026-12-11

### Fixed
- **Persistent Last-Known Peer Cursors & Reliable Jump-to-Cursor**: Prevented `WikiHubCollabProvider` from broadcasting peer awareness timeout removals (`origin === "timeout"`, filtering exclusively to `this.doc.clientID`) and refreshed local awareness on tab wake-up (`visibilitychange`), while updating `createIdleCollabCaretExtension` to publish initial `lastCursor` positions on mount (`queueMicrotask`), retain cached peer cursor markers across blur/background-tab timeouts, and clamp fallback positions cleanly if target blocks are removed.
- **Empty-Paragraph Collab Seeding Guard**: Updated `_doc_has_prosemirror_content` in `backend/app/modules/collab/room.py` and seeding checks in `frontend/components/pages/rich-text-editor.tsx` so empty `<paragraph></paragraph>` fragments never block re-seeding non-empty published content (even when flagged dirty).
- **Unclipped `Editing` Avatar Pencil Badge**: Added `overflow-visible` to `UserProfileTrigger` (`variant="avatar"`) and jump-to-cursor avatar buttons in `PagePresence` with `size-3.5` + `z-10` badge sizing so the bottom-right editing pencil icon is never clipped.

### Changed
- **Streamlined Co-Editing Header**: Removed the duplicate `concurrent-editing-banner` in `PageEditorPane` since the `Editing (N)` pill in `PagePresence` right below already displays active collaborators and provides one-click Jump-to-cursor controls.

## [0.3.2] - 2026-12-11

### Added
- **Group `@all` / `@everyone` Chat Mentions**: Support `@all` and `@everyone` in group conversations (autocomplete picker, backend resolution and deduplication across message send and edit, mute-bypass alerts and in-app notifications for all active group members, non-expanding in 1-on-1 DMs).
- **26 Conversation Themes (including Pride LGBT), Live Theme Preview & Seamless Themed Composer**: Expanded synced chat themes from 14 to 26 across 4 categories (Classic, Nature & Mood, Vibrant & Pride — including `pride` 🏳️‍🌈, Festivals & Seasons) with rich gradients, SVG backdrops, and per-theme quick emojis; redesigned `ChatThemeDialog` into a 2-column picker with category tabs, mini live preview card, and real-time canvas preview before saving (reverting on Cancel); styled the bottom chat composer bar (`.wh-chat-composer` / `.wh-chat-composer-input`) across both `/messages` and floating mini chat windows to match the active theme seamlessly.

### Changed
- **Separate `Viewing` & `Editing` Presence Badges + Polished Co-Editing Banner**: Split `PagePresence` into distinct `Viewing` and `Editing` indicators so readers are never mistaken for active editors, and upgraded `PageEditorPane`'s concurrent-editing notice with collaborator avatars and direct **Jump to cursor** actions.

### Fixed
- **`E` Shortcut Opens Normal Editor in Collab Mode**: Pressing `E` when real-time collaborative editing is active now always opens the Normal WYSIWYG editor rather than Markdown/HTML source mode.
- **Seen-By Avatar Hover Tooltip Responsiveness**: Fixed tooltip lag/stickiness when sweeping the cursor across seen-by user avatars in `MessageTimeline` (`disableHoverableContent`, `skipDelayDuration={300}`, `pointer-events-none`).
- **Cosign Rekor v2 Release Signing**: Updated `.github/workflows/release.yml` and `.github/workflows/chart.yml` to sign Helm charts with Cosign Rekor v2 signing config and retry loops.

## [0.3.1] - 2026-12-11

### Fixed
- **Real-Time Collaborative Sync, Auto-Recovery & Idle Peer Carets**: Prevented `RichTextEditor` from mounting outside Yjs mode during initial `collabSession` setup (`collabInitializing`), rebound `useEditor` on `[collabConfig?.document, collabConfig?.provider]`, synced initial document seeds directly through `ySyncPlugin` (clearing seed undo history and guarding destroyed editor toolbar cleanup), added empty/title-only `PageCollabState` auto-recovery (`_doc_has_prosemirror_content`) and mid-seed snapshot broadcasts in `backend/app/modules/collab/room.py`, and added `createIdleCollabCaretExtension` so blurred peers' remote cursors remain visible with `pt-6` top spacing and tuned idle label opacity.
- **Immediate `Editing (N)` Presence Broadcast**: Updated `frontend/lib/use-page-presence.ts` to transmit `{"action":"heartbeat","editing"}` immediately over open presence WebSockets when toggling edit mode so teammates see `Editing (N)` instantly instead of waiting for the next periodic heartbeat.

### Changed
- **Themed `/messages` Right Info Panel & Calm Editor Focus**: Applied the active flat SVG conversation theme (`data-chat-theme`, `data-welcome-theme`, `cssVars`, `.wh-chat-canvas`, and `ChatThemeHeaderDecor`/`ChatHeaderWelcomeDecor`) to the full-screen `/messages` right info panel (`<aside data-workspace-card="info">`) across light and dark modes with zero gradients; removed distracting focus rings around the rich-text editor, source-code editor, and page title input while retaining neutral focus borders.
- **Updated Landing Page, Wiki, Demo Walkthrough & Live Screenshots**: Expanded the landing page (`#tour`), GitHub Wiki (`Home`, `Features`, `VI-Huong-Dan-Su-Dung`), `docs/demo/README.md`, and `README*.md` with live production screenshots of real-time collaborative editing and `/messages` team messaging.

## [0.3.0] - 2026-12-11

### Added
- **Real-Time Collaborative Page Editing**: Integrated Yjs (`yjs`, `y-protocols`, `lib0`) and `pycrdt` directly into FastAPI WebSockets (`/api/v1/spaces/{key}/pages/{slug}/collab/ws`) with Redis Pub/Sub cross-worker synchronization, persisted live drafts (`page_collab_states`, Alembic migration `20261211_0001`), and a shared live draft → **Publish** lifecycle (`WikiPage` + clean `PageRevision` attribution via `RevisionCoAuthorsBadge`). Synchronizes page title (`Y.Text`) and Tiptap 3 WYSIWYG body (`Y.XmlFragment`) with semantic-token colored carets and auto-fading name pills (`--wh-collab-1..8`), **Jump to cursor** actions in `PagePresence`, solo Markdown/HTML source mode switching with automatic lock (`workspace.collabSourceModeLocked`) when two or more editors join, offline reconnect buffering with Publish safety guard, an administrator `collab_enabled` toggle (`WIKIHUB_COLLAB_ENABLED`), a zero-dependency Node HTTP/WebSocket proxy (`frontend/scripts/ws-proxy-server.mjs`), Helm Ingress `/api/v1` WebSocket routing, bilingual EN/VI Help documentation & AI Help knowledge JSON, and 100% unit/integration coverage across all collaboration modules.
- **Full Searchable Messaging Emoji Picker & Wiki Quick View (`ChatEmojiPicker`, `WikiPageQuickViewDialog`)**: Replaced the compact reaction list with a full categorized, searchable emoji picker backed by `emojibase-data` and per-browser recent history, plus added an in-chat quick-view dialog so users can inspect shared wiki pages directly without leaving `/messages` or the floating chat dock.

### Changed
- **Ctrl+K Search Ranking & Simplified Search UX**: Prioritized page title matches (`title_match`) in search ranking and streamlined the `Ctrl`/`⌘`+`K` search dialog by removing legacy filter-syntax complexity while updating documentation and screenshots.
- **Messaging Desktop Alerts, Polls & Timeline Polish**: Refined native desktop message notification handling, poll interactions, floating dock behavior, and composer/timeline styling.

### Fixed
- Guarded `PageReaderPane` contributor rendering against non-array payloads and eliminated nested button markup inside `RevisionCoAuthorsBadge` rows in revision history.

### Security
- Enforced WebSocket handshake and 30-second keepalive revalidation across JWTs, `SessionService.require_active`, `AuthService.get_active_user`, `collab_enabled`, `can_edit_page`, and active space checks; blocked Admin Impersonation in live collaboration (`4403`); and capped collaborative connections (8 per user, 30 per page) and WebSocket frame payloads (2 MB).

## [0.2.3] - 2026-12-10

### Added
- **Conversation Polls & Live Voting (`ChatPollCard`, `CreatePollDialog`)**: Create single-choice or multi-choice polls directly from the composer `+` menu (`More actions` → `Create a poll`), toggle votes, optionally allow participants to add new choices, inspect stacked voter avatars with hover tooltips, close polls (creator or group admin), and stream live per-viewer updates via SSE (`POST /api/v1/messages/conversations/{id}/polls`, `POST /api/v1/messages/polls/{id}/vote`, `POST /api/v1/messages/polls/{id}/options`, `POST /api/v1/messages/polls/{id}/close`, and Alembic migration `20261210_0004`).
- **Flat Solid Themes & Vector SVG Backdrops (`chat-canvas-backdrop.tsx`)**: Replaced all gradients across chat themes, outgoing message bubbles, chat headers, and theme swatches with flat solid palette fills paired with hand-drawn SVG vector patterns and corner watermarks (`ChatCanvasBackdrop`, `ChatThemeHeaderDecor`, `ChatThemeSwatchArtwork`) for both light and dark modes.

### Changed
- **Clickable `@mention` Profile Menus & Redesigned Nicknames Dialog**: Clicking any `@username` mention inside a chat bubble opens that member's `UserProfileTrigger` profile popover card (`cursor-pointer` with hover underline), and redesigned `ChatNicknamesDialog` into a centered-header list-to-inline-row-edit dialog without a bottom Close footer.
- **3-Card Workspace Palette, Right-Panel Circular Actions & Center Header Links**: Balanced `/messages` desktop views onto the standard `bg-background` canvas with distinct side (`list`, `info`) and center (`chat`) cards; updated the right info panel with a larger `size-20` (`2xl`) avatar and three circular icon-with-label actions (`Profile`, `Mute`, `Search`); kept the desktop info card docked without a desktop collapse toggle (`lg:hidden` Info button only); made direct-chat center headers clickable links to `/users/{username}`; and positioned floating mini-chatbox settings menus outside to the left of the frame (`side="left"`).
- **Compact Link Previews, Tighter Reaction Capsules & Calm Input Focus**: Standardized `LinkPreviewEmbed` cards to compact width (`w-[272px] sm:w-[292px]`) with natural aspect-ratio images across floating and full-screen views, packed reaction emojis tighter inside unified corner capsules without per-emoji pill fills, merged the composer `+` menu and `WikiPagePickerPanel` into one popover, and softened focus outlines on chat text and search inputs.

### Fixed
- **Instant Live Theme Updates & Center Header Avatar Ring Alignment**: Committed database mutations before broadcasting SSE events (`_commit_before_publish` plus `theme_key` in `conversation.updated`) and wired `onUpdated` in `MessagesWorkspace` so changing chat themes updates live without page refresh; fixed downward oval baseline distortion on the center chat header avatar ring (`inline-flex items-center justify-center leading-none` and `isolate` on `Avatar`).

## [0.2.2] - 2026-12-10

### Added
- **Synced Conversation Themes & Participant Nicknames**: Added 14 synced conversation themes (`ChatThemeDialog`, `frontend/lib/messages/chat-themes.ts`) that style outgoing bubbles, timeline/composer accents, and light/dark canvas tinting (taking precedence over partner `welcome_effect`, with Reset to Default support), plus synced per-conversation nicknames (`ChatNicknamesDialog`) with live system messages and SSE updates (`theme_changed`, `theme_reset`, `nickname_changed`, `nickname_cleared`, and Alembic migration `20261210_0003`).
- **Multi-Message Pinning & Message Forwarding**: Any active participant can pin or unpin messages (`PinnedMessagesBar`, `PinnedMessagesDialog`, SSE `pin.updated`, auto-unpin on unsend) and forward messages to up to 10 conversations and/or users (`ForwardMessageDialog`, duplicating attachment blobs to independent S3 keys and filtering restricted `shared_page` metadata per viewer).
- **SSRF-Safe Link Previews, URL Auto-Linking & `seen_at` Tooltips**: Automatically links `http(s)://` URLs inside message bubbles and unfurls OpenGraph metadata in the background (`backend/app/modules/messages/link_preview.py`) into flush preview cards (`LinkPreviewEmbed`), while tracking per-user `seen_at` read timestamps for exact `"Seen by ... at ..."` hover/focus tooltips.

### Changed
- **3-Card `/messages` Layout, Messenger Redesign & Top-Bar Alignment**: Split `/messages` desktop views into three distinct rounded cards (`data-workspace-card="list|chat|info"`) with a redesigned left conversation list card, consolidated mini-chatbox header actions into the clickable badge dropdown (`Conversation settings`), updated `MessengerTopBarButton` to `MessageCircleMore` matching Notification Bell rounding/shadows, rendered 1–3 emoji messages jumbo without bubble chrome, switched `@mention` styling to bold colored text without pill borders/fills, grouped message reactions into a unified bottom-corner capsule, simplified Reply/Edit composer banners, enforced a 5 MB chat attachment ceiling on both client and server, replaced all native `title=` attributes in messaging components with WikiHub `<Tooltip>`, and synced bilingual EN/VI Help knowledge (`backend/app/assets/help_{en,vi}.json`).

### Fixed
- **Zero-Flicker Media Tabs**: Decoupled `Shared media` and `Shared files` state in `MessagesWorkspace` (`mediaByTab`) so switching tabs never re-fetches timeline messages or flashes an empty state.

### Security
- **SSE Stream Revalidation, Slot Caps & Upload/SSRF Hardening**: Periodically revalidates JWT expiry, `SessionService.require_active`, `AuthService.get_active_user`, and `chat_enabled` on SSE keepalives (`auth_revoked` event stops client reconnect loops), caps concurrent streams per user (`MAX_CONCURRENT_STREAMS_PER_USER = 8`), filters deactivated users out of live broadcasts/presence, validates raster chat images and group avatars via magic bytes with an unconditional active-content denylist (`.svg`, `.html`, `.js`, `.xml`, `.swf`) and strict `nosniff` + `default-src 'none'; sandbox` response headers, pins DNS-resolved public IPs with `Host`/SNI verification and port `80`/`443` filtering during link preview unfurling (plus `referrerPolicy="no-referrer"` on preview images), expands rate limiting across 14 messaging endpoints, caps conversation pins at 50, and re-verifies `can_view_page` before copying `shared_page_id` on forward.

## [0.2.1] - 2026-12-10

### Added
- **Chat `@mention` Tagging & Mute-Bypass Notifications**: Mention active conversation members with `@username` via the inline keyboard/mouse autocomplete picker (`MessageComposer`); messages return resolved canonical `mentions` from the backend, highlight `@username` pills inside bubbles (emphasizing mentions of the current user), create in-app bell notifications (`chat_mention` / `chat_mention_direct` linking directly to `/messages?c=<id>`), and bypass conversation mute to play notification sound, auto-open floating chat windows, and pop up native desktop alerts whenever you are tagged.
- **Native Desktop Notifications & Auto-Open Dock**: Added Web `Notification` API support (`frontend/lib/messages/desktop-notify.ts`) with multi-tab deduplication, permission request strip, and bell toggle in both the header chat popover and `/messages` sidebar, alongside automatic floating chat window opening for incoming unmuted messages and live `welcome_effect` synchronization (`wikihub:user-welcome-changed`).
- **Welcome-Effect Chat Header Themes**: Styled 1-on-1 chat headers in floating mini windows and `/messages` (plus minimized dock bubble rings/badges) after the conversation partner's `welcome_effect` across all 42 presets (`frontend/components/messages/chat-header-theme.tsx`).

### Changed
- **Top-Bar Chat Popover Redesign**: Upgraded `MessengerTopBarButton` with an elevated borderless layout, larger `size-12` avatars, pill search bar, generous filter tabs, preview timestamps, unread dot indicators, hover action menu, and a header `···` dropdown containing desktop notifications, sound, and group chat controls.
- **Message Timeline & Sign-In UI Polish**: Elevated floating dock frames and bubbles, added dynamic `--wh-messenger-dock-offset` sizing for stacked minimized bubbles so `ScrollToTop` never overlaps, replaced hover buttons with a centered `⋮ ↩ ☺` toolbar (moving Copy/Edit/Unsend into `⋮`), adopted Messenger-style tucked reply quotes, overlapped corner reaction pills (omitting count `1`), smoothed typing dots with `wh-typing-dot`, and refined the 2FA verification method selector in `LoginForm`.

### Fixed
- **Viewport-Locked `/messages` Workspace**: Added `lockViewport` mode to `AppShell` and `AppMain` (`Math.ceil(getBoundingClientRect().height)` banner measurement) so system announcements or long threads never push the message composer off-screen, confining scrolling cleanly to inner panes (conversation list, message timeline, bounded member list, and shared media/files).
- **Timeline Alignment, Card Overflow & Read Receipts**: Aligned incoming avatars to the bottom of the bubble (`self-end`), clipped long filenames cleanly on attachment cards (`min-w-0 overflow-hidden`), and gated automatic floating-window read receipts on tab/window focus (`document.hasFocus()` + `pointerDown` / `focusCapture`).

## [0.2.0] - 2026-12-10

### Added
- **Real-time User-to-User Messaging**: Direct 1-on-1 and group messaging accessible from the top-bar Messenger popover, floating mini chat dock, profile cards, `:messages` quick-search command, and the full `/messages` three-pane workspace. Supports multi-file/image uploads (picker, drag-and-drop, clipboard paste, lightbox), rich WikiHub page sharing with per-viewer permission checks, emoji reactions, quoted replies with jump-to-message, message editing and unsending (cleaning up attachments), live online presence, typing indicators, seen avatars, thread muting, group management (avatars, rename, members, safe owner promotion on leave), an administrator `chat_enabled` toggle (disabled during impersonation), storage admin tracking (`chat_attachment`, `chat_avatar`), and bilingual EN/VI Help documentation.
- **Two-Factor Email OTP Fallback**: Users with a deliverable email address can request a one-time email verification code during 2FA sign-in whenever an admin SMTP mailbox is configured, complete with masked email display, IP/user rate limiting, audit events, mail delivery logs, and an extended 10-minute 2FA challenge window.

### Changed
- **Release & Container Tag Strategy**: Separated stable release tags (`:0.2.0`, `:0.2`, `:latest` on `vX.Y.Z` tags only) from branch builds (`:edge` and `:sha-<short>` on `master`/`main`) across CI workflows, `docker-compose.release.yml`, `.env.example`, the landing page, and Wiki documentation.
- **Space Naming Validation**: Allowed space names to begin with a Unicode letter or digit (previously letters only) across backend validation and create/edit space modals.
- **Navigation & Seasonal UI Polish**: Refined route navigation progress tracking, holiday loader animation triggers, and scroll-to-top behaviour.
- **100% Unit Test Coverage**: Expanded backend and frontend test suites to 100% line coverage, raised Vitest `thresholds.lines` to `100`, and removed unreachable dead code across frontend editor/presentation components.

### Fixed
- Closed Redis client connections cleanly during backend test teardown (`backend/tests/conftest.py`) and updated stale tests/fixtures for messaging, 2FA, admin mail, issues, spaces, and exports.

## [0.1.0] - 2026-12-08

Initial tagged release of WikiHub.

### Added
- **Workspaces, Spaces & Pages**: Open and Restricted spaces, hierarchical page trees with drag-and-drop moves, favorites, pinned pages, likes, saved-for-later, threaded comments with `@mentions`, and configurable Trash retention.
- **Rich Editor & Templates**: Tiptap 3 WYSIWYG editor with `/` slash commands, syntax-highlighted code blocks, Mermaid diagrams, tables, callouts, toggles, Markdown/HTML source mode, server-backed drafts, immutable revision history with visual diff and restore, and 18 built-in bilingual (EN/VI) templates plus custom global and space templates.
- **Attachments & ONLYOFFICE**: Magic-byte and MIME upload validation, MinIO/S3 storage, video preview with WebVTT subtitle extraction, and optional in-place Word/Excel/PowerPoint editing via ONLYOFFICE Document Server.
- **Search, Import & Export**: Accent-insensitive `Ctrl`/`⌘`+`K` search, **Go to** navigation, `:commands`, batch import (Word, PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF, Google Docs/Sheets links), Confluence XML/HTML space import, and offline export (Markdown/HTML ZIP, PDF via headless Chromium, `.docx` via Pandoc).
- **Optional AI Assistant & Knowledge Graph**: OpenAI-compatible BYO endpoint for cited Q&A, streaming multi-turn chat, *Create page with AI*, `Ctrl`+`Space` in-editor assistance, translation/review on import, hybrid semantic search (`pgvector` + optional UI-managed Ollama), optional web search, and knowledge graph / content-health diagnostics.
- **Security & Administration**: Argon2id passwords, rotating JWT refresh tokens, TOTP 2FA with recovery codes, granular RBAC with Effective Permissions, audited admin impersonation, audit logs, scheduled resumable backups, server/container monitor, usage statistics, SMTP mail, issue tracker, custom themes, sign-in page editor, system announcements, and seasonal/welcome effects.
- **Deployment & Distribution**: Docker Compose (`scripts/run.sh`, `docker-compose.release.yml`), prebuilt GHCR container images, Kubernetes Helm chart (`deploy/helm/wiki-hub`) published to GHCR OCI for Artifact Hub, and GitHub Wiki automation (`docs/wiki/`).

[Unreleased]: https://github.com/QuanBlue/wikihub/compare/v0.4.3...HEAD
[0.4.3]: https://github.com/QuanBlue/wikihub/compare/v0.4.1...v0.4.3
[0.4.1]: https://github.com/QuanBlue/wikihub/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/QuanBlue/wikihub/compare/v0.3.18...v0.4.0
[0.3.18]: https://github.com/QuanBlue/wikihub/compare/v0.3.17...v0.3.18
[0.3.17]: https://github.com/QuanBlue/wikihub/compare/v0.3.16...v0.3.17
[0.3.16]: https://github.com/QuanBlue/wikihub/compare/v0.3.15...v0.3.16
[0.3.15]: https://github.com/QuanBlue/wikihub/compare/v0.3.14...v0.3.15
[0.3.14]: https://github.com/QuanBlue/wikihub/compare/v0.3.13...v0.3.14
[0.3.13]: https://github.com/QuanBlue/wikihub/compare/v0.3.12...v0.3.13
[0.3.12]: https://github.com/QuanBlue/wikihub/compare/v0.3.11...v0.3.12
[0.3.11]: https://github.com/QuanBlue/wikihub/compare/v0.3.10...v0.3.11
[0.3.10]: https://github.com/QuanBlue/wikihub/compare/v0.3.9...v0.3.10
[0.3.9]: https://github.com/QuanBlue/wikihub/compare/v0.3.8...v0.3.9
[0.3.8]: https://github.com/QuanBlue/wikihub/compare/v0.3.7...v0.3.8
[0.3.7]: https://github.com/QuanBlue/wikihub/compare/v0.3.6...v0.3.7
[0.3.6]: https://github.com/QuanBlue/wikihub/compare/v0.3.5...v0.3.6
[0.3.5]: https://github.com/QuanBlue/wikihub/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/QuanBlue/wikihub/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/QuanBlue/wikihub/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/QuanBlue/wikihub/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/QuanBlue/wikihub/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/QuanBlue/wikihub/compare/v0.2.3...v0.3.0
[0.2.3]: https://github.com/QuanBlue/wikihub/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/QuanBlue/wikihub/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/QuanBlue/wikihub/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/QuanBlue/wikihub/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/QuanBlue/wikihub/releases/tag/v0.1.0
