# Features

> Everything WikiHub includes out of the box across editing, search, migration, AI, and administration.

**On this page:** [Knowledge & Editing](#knowledge--editing) · [Real-Time Collaborative Editing](#real-time-collaborative-editing) · [Real-Time Team Messaging](#real-time-team-messaging) · [Search & Commands](#search--commands) · [Import, Export & Office](#import-export--office) · [AI Assistant & Knowledge Graph](#ai-assistant--knowledge-graph) · [Workspace Polish & Bilingual UI](#workspace-polish--bilingual-ui)

## Knowledge & Editing

- **Spaces & Page Trees**: Organise documentation into Open or Restricted spaces with unique keys, icons, and arbitrarily nested page trees. Move pages anywhere (including across spaces) with cycle checks.
- **Rich Tiptap 3 Editor**: WYSIWYG editing with `/` slash commands, tables (format painter, sticky headers, borders, right-click menu), right-click image menus, CodeMirror 6 syntax-highlighted code blocks, Mermaid diagrams, callouts, toggles, to-do lists, page properties, Child pages reports, and solo Markdown or HTML source mode switching (automatically locked while co-editing).
- **Presentation Mode**: Press `:present` on any page to launch a full-screen slide presentation directly from its sections.
- **Page Templates**: 18 built-in bilingual (EN/VI) templates (ADR, RFC, PRD, Runbook, Post-mortem, API Spec, Deployment Checklist, etc.), global and per-space templates, and one-click *Save as template*.
- **Drafts & Immutable Revisions**: Auto-saved personal server drafts (when solo) and persisted shared live collaborative drafts survive closed tabs cleanly. Every explicit **Publish** creates an append-only snapshot in `page_revisions` with visual diff, non-destructive restore, and co-author attribution (`RevisionCoAuthorsBadge`).
- **Comments & Curation**: Threaded comments, `@mentions` with optional browser/OS desktop notifications, likes, *Save for later*, and *Pinned pages*.
- **Trash & Retention**: Soft-deleted pages stay recoverable in Trash until purged automatically on the configured retention schedule.

<p align="center">
<img src="images/screenshot-architecture.png" alt="Code blocks with syntax highlighting" width="720"><br>
<em>Syntax-highlighted code blocks with language labels and one-click copy.</em>
</p>

## Real-Time Collaborative Editing

- **Simultaneous Multi-User Co-Editing**: Driven by Yjs CRDT (`yjs`, `pycrdt`) over FastAPI WebSockets and Redis Pub/Sub cross-worker relay, syncing both the page title (`Y.Text`) and rich-text body (`Y.XmlFragment`) in real time while readers see the last published revision.
- **Separate `Viewing` & `Editing` Presence + Persistent Peer Cursors**: Distinct `Viewing` and `Editing` presence badges ensure readers are never mistaken for active editors. Each active editor receives a semantic-token cursor and selection colour (`--wh-collab-1..8`) with an auto-fading name pill; last-known peer cursors remain visible even when a teammate blurs or switches tabs, and clicking any editing teammate's avatar triggers one-click **Jump to cursor**.
- **Shared Live Draft → Publish & Per-User Discard**: Closing the editor keeps unpublished team edits inside a shared persisted live draft (`page_collab_states`), showing an *Unpublished collaborative draft* banner with **Continue editing** and **Discard draft** actions. During multi-editor sessions (`≥ 2` editors), clicking **Discard my edits** reverts only your own unpublished changes across title and body via `Y.UndoManager` while preserving peers' edits and notifying teammates. Clicking **Publish** commits one clean revision crediting every contributor since the previous publish as a co-author without removing active editors.
- **Resilience & Solo Source Protection**: Brief drops show a *Reconnecting...* badge, buffer local keystrokes, and pause **Publish** until resynced. Pressing `E` opens the Normal WYSIWYG editor directly in collab mode; raw Markdown/HTML source tabs remain available when editing alone and lock automatically when 2+ editors are active. Administrators can toggle `collab_enabled` globally under **Administration → Settings** (`WIKIHUB_COLLAB_ENABLED`).

<p align="center">
<img src="images/screenshot-collab.png" alt="Real-time collaborative editing with live colour-coded cursors and presence avatars" width="720"><br>
<em>Real-time multi-user co-editing with separate Viewing &amp; Editing presence, persistent colour-coded cursors, and shared live draft publishing.</em>
</p>

## Real-Time Team Messaging

- **Everywhere in WikiHub**: Open 1-on-1 or group conversations from the top-bar Messenger popover (`MessageCircleMore`), floating mini chat windows at the bottom right (minimizable to avatar bubbles, with active-window highlight and settings opening outside to the left), teammate profile cards, `:messages`, or the full 3-card `/messages` workspace (custom group photos, rename rooms, add/remove members, and safe owner promotion on leave).
- **Markdown & Syntax-Highlighted Code Blocks**: Format messages cleanly with `#`/`##`/`###` headings, ordered and unordered lists, blockquotes, inline `` `code` ``, bold, italic (`snake_case`-safe so filenames and identifiers stay untouched), strikethrough, safe links, and fenced code blocks with language labels and a one-click **Copy** button (code-only messages render cleanly outside colored bubble wrappers).
- **Polls, Files, Shared Links Tab & Wiki Quick View**: Create single- or multi-choice polls directly from the composer `+` menu (`More actions` → *Create a poll*), vote live, let members add options, inspect voter avatar stacks, and close polls; upload multiple files or images up to **5 MB** each (picker, whole-window drag-and-drop, `Ctrl+V` paste, zoomable lightbox); browse **Shared media**, **Shared files**, and **Shared links** in a clean 3-tab right info panel; unfurl compact SSRF-safe OpenGraph link previews; and click any shared Wiki page card to open the in-chat **Quick View** modal (`WikiPageQuickViewDialog`) or jump to the full page.
- **Searchable Emoji Picker, `@all` / `@everyone` Mentions & `ArrowUp` Quick Edit**: Pick reactions or composer emojis from a full **categorized, searchable emoji picker** with persistent recents (`ChatEmojiPicker` powered by `emojibase-data`); type `@` to autocomplete conversation members or use `@all` / `@everyone` in group rooms (`@mentions` bypass mute to play audio, open floating chat, and trigger desktop popups; clicking `@username` opens their profile card); press `ArrowUp` in an empty composer to quick-edit your latest own message sent within the last 5 minutes; enable browser/OS desktop notifications in both the top-bar **Notification Bell** and chat; send borderless 1–3 jumbo emoji messages; quote replies; pin up to 50 messages; forward to up to 10 targets; edit or unsend; and track live presence, typing waves, and `seen_at` read timestamps.
- **26 Synced Conversation Themes, Nicknames & Controls**: Pick from **26 synced conversation themes** across 4 categories (**Classic**, **Nature & Mood**, **Vibrant & Pride**, and **Festivals & Seasons**) with SVG backdrops, per-theme quick emojis, modal live preview before saving, and a matching themed bottom composer bar across `/messages` and floating mini chat windows. Inherit a DM partner's `welcome_effect` theme in direct headers when no custom theme is set, set per-conversation nicknames cleanly row by row, mute threads flexibly, and enforce admin `chat_enabled` / impersonation safeguards.

<p align="center">
<img src="images/screenshot-messages.png" alt="Real-time team messaging workspace with polls, shared Wiki page cards, reactions, and synced conversation themes" width="720"><br>
<em>Full 3-card /messages workspace with 26 synced conversation themes, shared Wiki page cards, @mentions, reactions, and live polls.</em>
</p>

## Search & Commands

<p align="center">
<img src="images/demo-search.gif" alt="Ctrl+K global search and commands" width="720"><br>
<em>Global search, Go to shortcuts, and :commands from Ctrl/⌘+K.</em>
</p>

- **Title-First, Accent-Insensitive Search**: `Ctrl`/`⌘`+`K` uses PostgreSQL `tsvector` with unaccenting and EN/VI synonym expansion (`tai khoan` matches *tài khoản*) while ranking People, **Go to** screens, Help guides, Spaces, and matching page titles (`title_match`) ahead of body/file hits under *Found in page content*.
- **Hybrid Semantic Search**: Optional vector similarity search powered by `pgvector`, fused with keyword search using reciprocal rank fusion.
- **Attachment Text Search**: Background worker extracts readable text from attached Word, PDF, Excel, HTML, and text files so attached files appear in search and AI answers.
- **Go To & `:commands`**: Type actions like *change password*, or start with `:` to launch commands directly (`:help`, `:account`, `:password`, `:messages`, `:present`, `:chat`, `:ask <question>`, `:users`, `:backup`, `:server`, etc.). Press `?` anytime for the keyboard shortcuts and commands cheat sheet.

## Import, Export & Office

- **Confluence Migration**: Chunked, resumable multipart upload for Confluence XML or HTML space exports with conflict checks, background progress logs, and unsupported-macro reports.
- **Batch Document Import**: Convert up to 20 Word (`.docx`), PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF, or shared Google Docs/Sheets links into pages, with optional AI quality review and EN/VI translation.
- **Offline Export**: Export a single page, subtree, Space, or full instance to Markdown/HTML ZIP, pixel-faithful PDF (via headless Chromium), or Word (`.docx` via Pandoc).
- **ONLYOFFICE Integration**: Optional ONLYOFFICE Document Server support for in-place editing of attached `.docx`, `.xlsx`, and `.pptx` files.
- **Media Attachments**: Magic-byte and MIME validation, S3/MinIO storage, PDF viewer, and video preview with FFmpeg WebVTT subtitle extraction and Picture-in-Picture.

## AI Assistant & Knowledge Graph

- **BYO Endpoint**: Connect any OpenAI-compatible chat and embedding API, or run self-hosted Ollama managed from the Admin UI. Zero overhead when disabled.
- **Permission-aware RAG**: Cited answers and streaming multi-turn chat read only pages the signed-in user can access, enriched with related pages from the knowledge graph.
- **Reading & Writing Tools**: One-click TL;DR summaries, *Create page with AI* (with interactive clarifying *Grill-me* questions before drafting), `Ctrl`+`Space` in-editor generation/rewriting, selection explain/translate, and label/related-page suggestions.
- **Knowledge Graph & Content Health**: Visual related-page map plus detection of stale pages, broken links, orphan pages, duplicate titles, and unanswered search questions.

## Workspace Polish & Bilingual UI

- **Instant EN/VI Switch**: Toggle English and Tiếng Việt in the top bar without reloading or losing unsaved editor changes.
- **Branding & Custom Themes**: Custom brand palette, logos, editable EN/VI sign-in screen copy, and scheduled System Announcements.
- **Personal Status, Welcome & Seasonal Effects**: Share short user statuses, pick from 26 profile welcome effects, and enable automatic or manual holiday packs (Tết, Halloween, Christmas, etc.).

<p align="center">
<img src="images/demo-knowledge.gif" alt="Liking, saving, and pinning a page" width="720"><br>
<em>Liking, saving for later, and pinning pages in one click.</em>
</p>

---

<div align="center">

[← Home](Home) &nbsp;|&nbsp; [Comparison](Comparison) &nbsp;|&nbsp; [Getting Started →](Getting-Started)

</div>
