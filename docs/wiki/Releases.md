# Releases

> Version history, published release artifacts, and how a release is cut.

**On this page:** [v0.4.3 (2026-12-25)](#v043-2026-12-25) · [v0.4.1 (2026-12-25)](#v041-2026-12-25) · [v0.4.0 (2026-12-24)](#v040-2026-12-24) · [v0.3.18 (2026-12-23)](#v0318-2026-12-23) · [v0.3.17 (2026-12-23)](#v0317-2026-12-23) · [v0.3.16 (2026-12-23)](#v0316-2026-12-23) · [v0.3.15 (2026-12-21)](#v0315-2026-12-21) · [v0.3.14 (2026-12-21)](#v0314-2026-12-21) · [v0.3.13 (2026-12-21)](#v0313-2026-12-21) · [v0.3.12 (2026-12-18)](#v0312-2026-12-18) · [v0.3.11 (2026-12-18)](#v0311-2026-12-18) · [v0.3.10 (2026-12-17)](#v0310-2026-12-17) · [v0.3.9 (2026-12-15)](#v039-2026-12-15) · [v0.3.8 (2026-12-12)](#v038-2026-12-12) · [v0.3.7 (2026-12-12)](#v037-2026-12-12) · [v0.3.6 (2026-12-12)](#v036-2026-12-12) · [v0.3.5 (2026-12-12)](#v035-2026-12-12) · [v0.3.4 (2026-12-11)](#v034-2026-12-11) · [v0.3.3 (2026-12-11)](#v033-2026-12-11) · [v0.3.2 (2026-12-11)](#v032-2026-12-11) · [v0.3.1 (2026-12-11)](#v031-2026-12-11) · [v0.3.0 (2026-12-11)](#v030-2026-12-11) · [v0.2.3 (2026-12-10)](#v023-2026-12-10) · [v0.2.2 (2026-12-10)](#v022-2026-12-10) · [v0.2.1 (2026-12-10)](#v021-2026-12-10) · [v0.2.0 (2026-12-10)](#v020-2026-12-10) · [v0.1.0 (2026-12-08)](#v010-2026-12-08) · [What a Release Publishes](#what-a-release-publishes) · [How a Release Is Cut](#how-a-release-is-cut)

All changes: [`CHANGELOG.md`](https://github.com/QuanBlue/wikihub/blob/master/CHANGELOG.md). Downloads: [GitHub Releases](https://github.com/QuanBlue/wikihub/releases).

Versions follow Semantic Versioning. Before `1.0.0`, minor versions may introduce configuration or chart value updates documented in the changelog.

<p align="center">
<img src="images/social-preview.png" alt="WikiHub social preview" width="800"><br>
<em>WikiHub: open-source, self-hosted alternative to Confluence and Notion.</em>
</p>

## v0.4.3 (2026-12-25)

A security release (0.4.2 was not published). No configuration changes are needed. If you are upgrading from 0.4.0 or earlier, read the v0.4.1 notes first.

- **Container Images**: The backend and frontend images moved from Debian to Wolfi, and a vulnerability scan at release finds no known issues in them (about 2,000 in 0.4.0).
- **Dependencies**: Removed an unused library with a critical flaw, and moved the frontend to Node.js 26 LTS.

## v0.4.1 (2026-12-25)

The project's repository, images, and Helm chart are now named `wikihub`. Read these points before upgrading:

- **Docker Compose**: Download the new `docker-compose.release.yml`. If `WIKIHUB_IMAGE_PREFIX` is set in your `.env`, change it to `ghcr.io/quanblue/wikihub`. The old `wiki-hub` images stop at 0.4.0.
- **Helm**: When upgrading from the old `wiki-hub` chart, add `--set nameOverride=wiki-hub`. Without it, WikiHub starts with an empty database. See [Installation](Installation#upgrading-from-the-wiki-hub-chart).

What changed:

- **NAS**: Turning off organisation links also closes items people had already opened. Files no longer come from the wrong connection after switching, editing a saved connection works again, and long downloads are not cut off.
- **Messages**: Search results from another chat open at the right message, and failed actions show an error.
- **Editor**: Resizing a table while others edit the page, and quick whiteboard strokes, no longer lose the last change.
- **Video Preview**: Shortcuts and menus keep working after the switch to the compatible version.
- **Administration**: Ollama buttons no longer save the search settings form, and memory charts no longer show "1 B".

## v0.4.0 (2026-12-24)

A security release. Read these points before upgrading:

- **Default Secrets Are Refused**: With `WIKIHUB_ENV=production`, WikiHub does not start while `WIKIHUB_S3_SECRET_ACCESS_KEY` or (with ONLYOFFICE on) `WIKIHUB_ONLYOFFICE_JWT_SECRET` still has a value published in the repository. Set your own values first.
- **Local-Only Ports**: PostgreSQL, Redis, and the MinIO console listen on `127.0.0.1` only. Use an SSH tunnel to reach them from another machine.
- **Content-Security-Policy**: Pages only run WikiHub's own scripts. Inline scripts added by a reverse proxy are blocked.

What changed:

- **Sessions End with the Password**: Changing a password signs out the account's other sessions, and an administrator's reset signs out all of them.
- **Permissions**: Managing groups or users no longer lets someone gain more access than they already have, and restricted pages stay restricted when a parent is deleted, moved, or exported.
- **Page Content**: Scripts hidden in pages, diagrams, or slides no longer run, including on public links.
- **Sign-In Limits**: Limits follow each visitor's own address, a two-factor code works once, and wrong guesses by strangers do not lock you out of a browser you already use.
- **Document Previews**: Updated PDF.js and the spreadsheet preview libraries to versions with security fixes.

## v0.3.18 (2026-12-23)

- **Administrator Emails Arriving Empty**: Some company mail filters showed WikiHub emails (account requests, new or reset passwords, issues, admin and space access, two-factor codes) as an empty coloured header bar. WikiHub now writes its email styling in a form those filters accept, so the full message shows everywhere.

## v0.3.17 (2026-12-23)

- **Office Editing for Files with Vietnamese Names**: Editing a Word, Excel, or PowerPoint attachment whose name contains characters outside Latin-1 (for example `Kế hoạch.docx`) no longer fails with "Download failed." WikiHub now encodes the name correctly when ONLYOFFICE downloads the file. The Object Storage Office preview and object downloads have the same fix.

## v0.3.16 (2026-12-23)

- **Office Editor Load Timeout Fix**: Opening a Word, Excel, or PowerPoint attachment for editing no longer fails with "took too long to respond" after 15 seconds while ONLYOFFICE is still loading. WikiHub now allows 60 seconds for the editor to start and a further 180 seconds for the document to load, with a separate error message for each stage. The Object Storage Office preview uses the same limits.

## v0.3.15 (2026-12-21)

- **MKV Subtitle Rendering Fix**: Target converted WebVTT `<track>` elements directly in `VideoAttachmentPreview` so Chromium's in-band Matroska tracks cannot shadow selected subtitles, show a loading indicator while extracting NAS subtitles, and harden `ffmpeg` pipe draining for large MKV files.

## v0.3.14 (2026-12-21)

- **Shared Video Player & Full Keyboard Controls**: NAS video previews now reuse the page/editor `VideoAttachmentPreview` with playback speed, Picture-in-Picture, and full keyboard controls (`Space`/`K`, `←`/`→`, `J`/`L`, `↑`/`↓`, `M`, `F`, `0`–`9`) across both pages and NAS.
- **Seekable MKV Playback**: Browser-compatible `.mkv` videos stream natively with `206 Partial Content` byte-range seeking for instant timeline scrubbing, falling back to FFmpeg MP4 only for unsupported codecs or browsers.
- **NAS Video Subtitles & Audio Tracks**: Loads sibling `.srt`/`.vtt` files (in My NAS and shared folders) as well as embedded MKV/MP4 subtitle and audio tracks as WebVTT.

## v0.3.13 (2026-12-21)

- **Streamlined NAS Sharing & Inline Connection Modals**: Create and copy NAS share links in one click, add people/groups/chats from a compact row with collapsible expiry & note options, and add or manage NAS connections directly inside `/nas` without redirecting to account settings. Also fixes the NAS connection dropdown showing a raw UUID before opening and removes the stray vertical scrollbar on the NAS tab bar.
- **MKV Video Playback & Faster NAS Previews**: Stream `.mkv`, `.avi`, `.ts`, and incompatible video codecs on the fly as browser-compatible fragmented MP4 via FFmpeg, preview your own files inline from *My NAS*, and speed up opening/seeking with smaller initial SMB chunks and windowed byte ranges.
- **Search Ranking Fixes**: Avoid matching compound document codes as space names, require minimum query coverage for named-space boosting, and prioritize stronger attached-file matches.

## v0.3.12 (2026-12-18)

- Search by exact phrase or regular expression in quick search and on the new `/search` page. Filter by space, match case or require whole words.
- Reopen saved results, pin searches or run them again. WikiHub checks current access before displaying saved results.
- Apply database migration `20261218_0001` for search history.

## v0.3.11 (2026-12-18)

Patch release fixing admin settings layout and custom logo uploads:
- **Sticky Settings Headers Below the Announcement Banner**: Each settings section's save header stays visible under a system announcement instead of scrolling beneath it.
- **NAS Sharing Header Aligned**: Primary *Save NAS settings* button with a saving state and a *Discard changes* button, matching the other sections.
- **Custom Logo Uploads Fixed**: Large raster logos are scaled down in the browser so they no longer fail with "The request payload is invalid"; save errors now name the field the server rejected.

## v0.3.10 (2026-12-17)

Feature release adding live NAS file sharing, early-start holiday effects, a log timezone setting, and a Messenger-style chat composer:
- **NAS File Sharing (SMB)**: Connect a personal NAS (permission `use_nas`) and share files or folders live with people, groups, chats or public links, with *View only* / *View and download* access, expiry, optional link passwords, a "Who has access" manager, in-app previews, *From NAS* in Messenger, and admin host allow-listing. Requires migration `20261217_0001`.
- **Start Holiday Effects Early**: Admins can start an upcoming holiday's effect today while automatic mode keeps its end date, from the Home calendar or the new *Coming up* list in Seasonal Effects settings, and cancel it to return to schedule.
- **Log Timezone & Chat Polish**: `TZ` sets the timezone of backend, job and Postgres logs (default `UTC`); the chat composer stays a pill that widens and grows to 3/5 of the chat; opening or downloading an attachment now marks the conversation as read.

## v0.3.9 (2026-12-15)

Feature & UX release upgrading `/page` cross-space linking, spanned/column table headers, Move Page tree navigation, and bilingual site polish:
- **Cross-Space `/page` Picker & Modal Title Fix**: Fixed the raw `slash.linkLabel` dialog title on `/page` and replaced single-space filtering with `PageLinkPickerDialog` backed by `GET /api/v1/search?scope=pages` hybrid keyword + semantic search across visible spaces.
- **Spanned Table Auto-Headers, Sticky Header Columns & Link Toolbar Overlap Fix**: Propagated table row header levels across `rowspan` sub-rows while sticking the whole group and hiding duplicate child badges, added sticky `data-header-col="true"` header columns (`PanelLeft` toggle, `HC` badges, `nh3` allowlist), and hid the floating AI sparkle trigger while `LinkFloatingToolbar` is open.
- **Move Page Tree Dropdown & Bilingual Site Polish**: Converted the `MovePageDialog` parent picker into a collapsible, accent-insensitive searchable tree with full keyboard navigation (`Escape` closes only the dropdown), added Vietnamese comparison/alternative SEO pages, unified navigation, added favicons/manifest, and achieved 100 Lighthouse accessibility.

## v0.3.8 (2026-12-12)

Feature & SEO release adding automatic direct chat messages on internal page shares and launching the bilingual WikiHub SEO hub:
- **Auto-DM on Internal Page Share**: Sharing a page internally now accepts an optional chat note (`message`, up to 2000 chars) and automatically delivers a 1-on-1 direct message containing the shared Wiki page card (`shared_page_id`) to each authorized recipient when `chat_enabled` is on and not impersonating, complete with EN/VI UI localization and rebuilt Help AI knowledge JSON.
- **Bilingual Multi-Page SEO Hub & Documentation**: Launched `/` (EN), `/vi/` (VI with `hreflang`), `/confluence-alternative/`, `/notion-alternative/`, `/compare/`, `404.html`, `robots.txt`, `sitemap.xml`, `llms.txt`, and JSON-LD on `https://wikihub.thanhquan.dev/`; added GitHub Wiki comparison & FAQ guides (`Comparison`, `FAQ`, `VI-So-Sanh`, `VI-Cau-Hoi-Thuong-Gap`) and Community Health templates; consolidated canonical URLs across the repo, Wiki, and Helm chart.

## v0.3.7 (2026-12-12)

Patch release hardening chat attachment S3/MinIO uploads, adding `ArrowUp` quick-editing for recent messages, and refining left-panel UI contrast:
- **S3/MinIO Attachment Upload Reliability**: Sanitized S3 object keys with `safe_storage_filename` (keeping original UTF-8 display filenames), enabled `when_required` checksum settings for `botocore`, added single-retry `NoSuchBucket` auto-creation plus detailed storage/auth/disk-full error messages, and ordered `minio-init` before `backend`/`worker` in `docker-compose.release.yml`.
- **Up-Arrow Quick Edit (`ArrowUp`)**: Pressing `ArrowUp` in an empty composer in `MessagesWorkspace` or `FloatingChatWindow` opens your most recent own text message sent within the last 5 minutes for editing with the caret placed at the end.
- **Left Panel Search & Notification Banner**: Brightened the conversation search box (`bg-surface-sunken/70 border-border`) and styled the blocked/insecure-context desktop notification notice as a soft warning callout (`bg-warning-bg border-warning/30 text-warning`).

## v0.3.6 (2026-12-12)

Patch release fixing floating chatbox code block overflow and keeping right-panel shared tabs on a single row:
- **Chat Code Block Width Fix**: Removed fixed pixel minimum widths (`min-w-[210px] sm:min-w-[260px]`) from `ChatCodeBlock` and reinforced `min-w-0 max-w-full` across `ChatMessageMarkdown` and `MessageTimeline` wrappers so code blocks fit inside narrow `344px` floating chat windows without clipping the **Copy** button.
- **Single-Row Right Panel Tabs**: Switched the Media/Files/Links tab bar in `MessagesWorkspace` to `grid-cols-3` with concise labels (`Media` / `Files` / `Links` and `Ảnh` / `Tệp` / `Liên kết`) so all three tabs stay on one line.

## v0.3.5 (2026-12-12)

Patch release adding a Shared Links tab in the chat info panel, redesigning team chat code blocks with semantic dark code tokens, and upgrading the chatbox image lightbox:
- **Shared Links Tab**: Added `GET /api/v1/messages/conversations/{conversation_id}/links` and a **Shared links** tab alongside Shared media and Shared files in `MessagesWorkspace`, updating live as links are sent, edited, unsent, or received over SSE.
- **Redesigned Chat Code Blocks**: Switched `ChatCodeBlock` to WikiHub's semantic `.wikihub-code` palette (`bg-code-bg`, `bg-code-inset`, `border-code-border`, `text-code-fg`, `text-code-muted`) and rendered code-only messages (`isCodeOnlyMarkdown`) standalone without an outer colored bubble wrapper.
- **Chatbox Image Lightbox**: Sized small images up to `560x420` (up to `2x`), constrained large images within `max-h-[82vh] max-w-[84vw]`, enabled click-outside backdrop closing, and added zoom buttons, wheel zoom (`1x`-`4x`), double-click toggle (`1x`/`2x`), and drag-to-pan.

## v0.3.4 (2026-12-11)

Patch release adding safe Markdown/code-block formatting in team chat, per-user edit discarding during real-time co-editing, and comprehensive Messenger & collaborative UI refinements:
- **Chat Markdown & Code Blocks**: Team chat now renders fenced code blocks (with syntax header and Copy button), headings, blockquotes, lists, inline code, bold/italic/strikethrough (preserving `snake_case`), safe links, bare URLs, and `@mentions` / `@all`.
- **Chatbox UI & Layout Polish**: Isolated theme previews to the modal preview card until **Save**, stabilized group/member dialog heights (`520px`/`460px`), reset top-bar popover search/filter state on selection or close, slimmed floating chat headers with faded motifs, synchronized flush bright Left and neutral Right `/messages` panels, softened corner radii, and compacted queued image thumbnails.
- **Per-User Collaborative Discard & Caret Fixes**: Eliminated solo-discard blank flashes/duplicate toasts, introduced per-user **Discard my edits** (`Y.UndoManager` + `peer_discarded` toast) when co-editing so collaborators' work stays untouched, unclipped row-1 table cursor labels, styled the `Synced` pill, and cleaned up presence tooltips and profile popover focus rings.

## v0.3.3 (2026-12-11)

Patch release polishing real-time collaborative cursor persistence, seeding recovery, and presence UI:
- **Persistent Last-Known Peer Cursors**: Publish `lastCursor` right when opening an editor, suppress cross-client awareness timeout evictions (`origin === "timeout"`), refresh local awareness on tab `visibilitychange`, and keep Jump-to-cursor working across blur, idle tabs, and deleted nodes.
- **Presence UI Cleanup & Empty-Seed Hardening**: Removed the duplicate `concurrent-editing-banner` in favor of the `Editing (N)` `PagePresence` pill directly below, added `overflow-visible` so the editing pencil badge on collaborator avatars is never clipped, and rejected empty `<paragraph></paragraph>` fragments as valid seeded content on both backend and frontend.

## v0.3.2 (2026-12-11)

Patch release introducing `@all` / `@everyone` group chat mentions, expanding synced conversation themes to 26 presets (including Pride LGBT 🏳️‍🌈) with live canvas preview and a seamless themed composer bar, separating `Viewing` and `Editing` presence badges, polishing the co-editing banner, and fixing `E` shortcut collab editing & seen-by tooltip responsiveness:
- **Group `@all` / `@everyone` Mentions & Snappy Seen-By Tooltips**: Resolve and deduplicate `@all`/`@everyone` across active group members (bypassing mute with in-app notifications while remaining literal in DMs), and eliminate tooltip lag when hovering across seen-by avatars in `MessageTimeline`.
- **26 Conversation Themes (incl. Pride LGBT), Live Theme Preview & Themed Composer**: Expanded chat themes across 4 categorized groups with per-theme quick emojis, 2-column `ChatThemeDialog` live canvas preview before saving, and frosted themed composer styling across `/messages` and floating chat windows.
- **Collab Presence Split, Co-Editing Banner & `E` Shortcut Fix**: Separated `Viewing` and `Editing` pills in `PagePresence`, added collaborator avatars + Jump-to-cursor buttons to the concurrent-editing banner, ensured `E` opens the collaborative Normal editor when collab is enabled, and switched chart/release Cosign signing to Rekor v2.

## v0.3.1 (2026-12-11)

Patch release fixing real-time Yjs collaborative editing synchronization, idle peer carets, and instant presence updates, extending flat SVG chat themes to the `/messages` right info panel, calming editor focus rings, and adding live collaboration and messaging screenshots across the docs and landing page:
- **Real-Time Collab Sync, Auto-Recovery & Idle Carets**: Prevented early non-Yjs mounts (`collabInitializing`), synced initial Yjs seeds through `ySyncPlugin`, added empty/title-only `PageCollabState` recovery in `room.py`, kept blurred peers' cursors visible via `createIdleCollabCaretExtension`, and sent immediate `{"action":"heartbeat","editing"}` presence updates on edit toggle.
- **Themed `/messages` Right Panel, Calm Editor Focus & Live Screenshots**: Styled the full-screen `/messages` right info panel (`<aside data-workspace-card="info">`) with the active flat SVG conversation theme across light/dark modes, removed distracting editor focus rings, and published live `screenshot-collab.png` and `screenshot-messages.png` captures across the landing page, Wiki, demo walkthrough, and READMEs.

## v0.3.0 (2026-12-11)

Feature release introducing real-time multi-user collaborative page editing, a full categorized chat emoji picker with in-chat wiki page quick view, and improved Ctrl+K search ranking:
- **Real-Time Collaborative Page Editing**: Built on Yjs CRDT (`yjs`, `pycrdt`) directly inside FastAPI WebSockets with Redis Pub/Sub cross-worker sync (`20261211_0001`), following a shared live draft → **Publish** lifecycle that credits co-authors cleanly in revision history (`RevisionCoAuthorsBadge`), syncs title + WYSIWYG body with semantic-token carets, supports Jump-to-cursor presence avatars, locks raw Markdown/HTML source mode whenever multiple editors join, includes a zero-dependency Node WS proxy (`ws-proxy-server.mjs`) and Helm Ingress routing, and provides an admin `collab_enabled` control plus EN/VI Help documentation.
- **Full Messaging Emoji Picker, Wiki Quick View & Desktop Notifications**: Added a searchable mobile-style `ChatEmojiPicker` (`emojibase-data` with categories and recents), in-chat `WikiPageQuickViewDialog`, browser/OS desktop notifications in the top-bar Notification Bell alongside chat alerts, whole-window file drag-and-drop, and poll/timeline polish.
- **Improved Ctrl+K Search Ranking**: Prioritized title matches (`title_match`) ahead of body hits and simplified the search dialog UX.

## v0.2.3 (2026-12-10)

Patch release introducing conversation polls, flat vector SVG theme backdrops, live theme sync fixes, and messaging UI refinements:
- **Conversation Polls & Live Voting**: Create single- or multi-choice polls from the composer `+` menu (`CreatePollDialog`, `ChatPollCard`), vote or add options inline, view voter avatar stacks, close polls, and receive live per-viewer updates via SSE (`20261210_0004`).
- **Flat Themes, SVG Watermarks & Messenger UI Polish**: Removed all gradients across chat themes, bubbles, and headers in favor of flat solid colors paired with drawn SVG patterns/watermarks (`ChatCanvasBackdrop`), added clickable `@mention` profile popovers (`UserProfileTrigger`), redesigned `ChatNicknamesDialog`, aligned 3-card `/messages` surfaces with `bg-background` and the redesigned right-panel circular actions (`Profile`, `Mute`, `Search`), normalized compact `LinkPreviewEmbed` cards and reaction capsules, moved floating chat settings outside to the left, and softened chat input focus styles.
- **Instant Live Sync & Header Alignment**: Committed DB writes before SSE broadcasts (`_commit_before_publish`) so chat theme changes update immediately without refresh, and aligned the center header avatar ring cleanly.

## v0.2.2 (2026-12-10)

Patch release expanding WikiHub messaging with synced customization, pinning, forwarding, SSRF-safe link previews, Messenger-style layout polish, and security hardening:
- **Themes, Nicknames, Pins & Forwarding**: Added 14 synced conversation themes (`ChatThemeDialog`), per-conversation participant nicknames (`ChatNicknamesDialog`), multi-message pinning (`PinnedMessagesBar`, `PinnedMessagesDialog`, auto-unpin on unsend), multi-target forwarding (`ForwardMessageDialog` with per-viewer `shared_page` filtering), `seen_at` read receipt tooltips, and Alembic migration `20261210_0003`.
- **Link Previews & 3-Card Workspace Polish**: Added background SSRF-safe OpenGraph link previews (`LinkPreviewEmbed`), 3-card `/messages` layout with zero-flicker `Shared media`/`Shared files` tabs, floating header badge dropdown, `MessageCircleMore` top-bar icon aligned with Notification Bell styling, jumbo borderless 1–3 emoji messages, clean bold `@mentions`, unified reaction capsules, 5 MB attachment limits, and standardized `<Tooltip>` popups across all messaging controls.
- **Messaging Security Hardening**: Periodic JWT/session/active-user revalidation (`auth_revoked` SSE event) and 8-stream concurrency caps, magic-byte raster image verification + active web file blocking + `sandbox` download CSP headers, DNS-pinned anti-rebinding link preview fetches (`no-referrer` preview images), expanded endpoint rate limits, 50-pin cap, and forwarding `can_view_page` enforcement.

## v0.2.1 (2026-12-10)

Patch release introducing `@mention` user tagging with mute-bypass alerts, native desktop message notifications, welcome-effect chat headers, viewport-locked `/messages` layout, and messaging UI refinements:
- **Chat `@mentions` & Mute-Bypass Alerts**: Mention members with `@username` using the inline autocomplete picker; tagged messages highlight mentions cleanly, trigger in-app bell notifications (`chat_mention` / `chat_mention_direct`), and still deliver sound, auto-opened floating chat windows, and desktop popup notifications even when the conversation is muted.
- **Native Desktop Popups & Auto-Open Dock**: Optional browser/desktop `Notification` popups with multi-tab deduplication, permission prompt, and bell toggle, plus automatic floating mini-window opening on incoming unmuted messages and focus-aware read receipts.
- **Welcome-Effect Headers & Messenger UI Polish**: 1-on-1 chat headers and minimized bubbles reflect the partner's 42 `welcome_effect` presets; redesigned header chat popover, elevated bubbles/frames, dynamic ScrollToTop dock offset, centered `⋮ ↩ ☺` toolbar with Copy/Edit/Unsend, tucked reply quotes, corner reaction badges, smooth typing wave, viewport-locked `/messages` panes, and an updated 2FA sign-in verification method switcher.

## v0.2.0 (2026-12-10)

Feature release adding real-time user-to-user messaging, two-factor email OTP fallback, separated release/edge image tagging, and 100% unit test coverage:
- **Real-time User-to-User Messaging**: Direct 1-on-1 and group chat from the top-bar Messenger popover, floating mini dock, profile cards, `:messages`, and full `/messages` workspace, with multi-file/image uploads, permission-checked WikiHub page sharing, reactions, quoted replies, edit/unsend, live presence, typing indicators, seen receipts, thread muting, group management, and admin `chat_enabled` controls.
- **Two-Factor Email OTP Fallback**: Optional email OTP delivery during 2FA sign-in when an admin SMTP mailbox is active, with masked email display, rate limiting, audit events, delivery logs, and an extended 10-minute challenge window.
- **Validation, Polish & Release Tagging**: Space names may now begin with Unicode letters or digits; navigation progress, holiday loaders, and container tagging (`:latest` on releases, `:edge` on `master`) were refined; and backend + frontend test suites reached 100% line coverage.

## v0.1.0 (2026-12-08)

Initial tagged release of WikiHub:
- **Workspaces, Spaces & Pages**: Open and Restricted spaces, nested page trees, 18 built-in EN/VI templates, Tiptap 3 editor, drafts, immutable revisions, comments, and Trash recovery.
- **Attachments & ONLYOFFICE**: Magic-byte validated uploads, S3/MinIO storage, video preview with subtitle extraction, and optional ONLYOFFICE editing.
- **Search, Import & Export**: Accent-insensitive `Ctrl`/`⌘`+`K` search, `:commands`, batch import (Word, PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF, Google Docs/Sheets), Confluence XML/HTML migration, and offline export (Markdown/HTML ZIP, PDF, `.docx`).
- **Optional AI Assistant & Knowledge Graph**: BYO OpenAI-compatible API, streaming chat, TL;DR, *Create page with AI*, `Ctrl`+`Space` editor assistant, hybrid semantic search (`pgvector` + optional Ollama), web search, and content-health graph.
- **Administration & Deployment**: Argon2id, JWT rotation, TOTP 2FA, RBAC + Effective Permissions, audited impersonation, audit logs, scheduled backups, server monitor, statistics, SMTP mail, branding & seasonal themes, Docker Compose, GHCR images, and the Kubernetes Helm chart on Artifact Hub.

## What a Release Publishes

Pushing a `vX.Y.Z` tag runs the release pipeline automatically:
- **Container images**: `ghcr.io/quanblue/wikihub-backend` and `ghcr.io/quanblue/wikihub-frontend` (`linux/amd64`), tagged `<version>`, `<major>.<minor>`, `<major>` (from `v1.0.0`), `latest` (stable releases only), and `sha-<short>`
- **GitHub Release**: Release notes extracted from `CHANGELOG.md`, `docker-compose.release.yml`, `.env.example`, `wikihub-<version>.tgz`, and `wikihub-<version>.tgz.sigstore.json`
- **Helm Chart (OCI & Artifact Hub)**: `oci://ghcr.io/quanblue/charts/wikihub` (`--version <version>`), signed by digest with Cosign, plus `artifacthub-repo.yml` metadata for Artifact Hub

## How a Release Is Cut

1. Update `version` and `appVersion` in `deploy/helm/wikihub/Chart.yaml` (and `artifacthub.io/images` tags).
2. Add and date the `## [X.Y.Z]` section in `CHANGELOG.md`.
3. Verify locally:
   ```bash
   helm lint deploy/helm/wikihub
   bash scripts/release-notes.sh X.Y.Z
   ```
4. Commit and merge to `master`.
5. Push the tag:
   ```bash
   git tag vX.Y.Z && git push origin vX.Y.Z
   ```

---

<div align="center">

[← Development](Development) &nbsp;|&nbsp; [Tiếng Việt: Trang chủ →](VI-Trang-Chu)

</div>
