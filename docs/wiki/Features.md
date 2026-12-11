# Features

> Everything WikiHub includes out of the box across editing, search, migration, AI, and administration.

**On this page:** [Knowledge & Editing](#knowledge--editing) · [Real-Time Team Messaging](#real-time-team-messaging) · [Search & Commands](#search--commands) · [Import, Export & Office](#import-export--office) · [AI Assistant & Knowledge Graph](#ai-assistant--knowledge-graph) · [Workspace Polish & Bilingual UI](#workspace-polish--bilingual-ui)

## Knowledge & Editing

- **Spaces & Page Trees**: Organise documentation into Open or Restricted spaces with unique keys, icons, and arbitrarily nested page trees. Move pages anywhere (including across spaces) with cycle checks.
- **Rich Tiptap 3 Editor**: WYSIWYG editing with `/` slash commands, tables (format painter, sticky headers, right-click menu), CodeMirror 6 syntax-highlighted code blocks, Mermaid diagrams, callouts, toggles, to-do lists, page properties, Child pages reports, and instant switching to Markdown or HTML source mode.
- **Presentation Mode**: Press `:present` on any page to launch a full-screen slide presentation directly from its sections.
- **Page Templates**: 18 built-in bilingual (EN/VI) templates (ADR, RFC, PRD, Runbook, Post-mortem, API Spec, Deployment Checklist, etc.), global and per-space templates, and one-click *Save as template*.
- **Drafts & Immutable Revisions**: Auto-saved server drafts survive closed tabs with recovery banners. Every explicit save creates an append-only snapshot in `page_revisions` with visual diff and non-destructive restore.
- **Collaboration**: Threaded comments, `@mentions` with in-app notifications, likes, *Save for later*, and *Pinned pages*.
- **Trash & Retention**: Soft-deleted pages stay recoverable in Trash until purged automatically on the configured retention schedule.

<p align="center">
<img src="images/screenshot-architecture.png" alt="Code blocks with syntax highlighting" width="720"><br>
<em>Syntax-highlighted code blocks with language labels and one-click copy.</em>
</p>

## Real-Time Team Messaging

- **Everywhere in WikiHub**: Open 1-on-1 or group conversations from the top-bar Messenger popover (`MessageCircleMore`), floating mini chat windows at the bottom right (minimizable to avatar bubbles, with settings menu opening outside to the left), teammate profile cards, `:messages`, or the full 3-card `/messages` workspace (conversation list, chat timeline, and a permanently docked desktop right info panel with large avatar, circular *Profile*, *Mute*, and *Search* actions, and clickable direct-chat header links).
- **Groups**: Create groups, upload/crop custom group photos, rename rooms, add or remove members, and leave safely with automatic owner promotion.
- **Polls, Files, Link Previews & Wiki Cards**: Create single- or multi-choice polls directly from the composer `+` menu (`More actions` → *Create a poll*), vote live, let members add options, inspect voter avatar stacks, and close polls; upload multiple files or images up to **5 MB** each (picker, drag-and-drop, `Ctrl+V` paste, full-screen lightbox, and zero-flicker *Shared media* / *Shared files* tabs); unfurl compact SSRF-safe OpenGraph link previews; and share WikiHub page cards checked per viewer.
- **Mentions & Rich Interactions**: Type `@` to autocomplete conversation members (`@mentions` bypass conversation mute to trigger chime sound, auto-open floating chat, and show native desktop pop-ups, and clicking any `@username` opens their profile popover card); react with unified corner reaction capsules; send borderless 1–3 jumbo emoji messages; reply cleanly with jump-to-message; pin up to 50 important messages; forward messages to up to 10 targets; edit or unsend messages; and follow live presence, typing waves, and `seen_at` read receipt tooltips.
- **Flat SVG Themes, Nicknames & Controls**: Pick from **14 synced conversation themes** styled with flat solid colours and hand-drawn SVG vector backdrops/watermarks (zero gradients), inherit a DM partner's `welcome_effect` theme in direct headers when no custom theme is set, set per-conversation nicknames cleanly row by row, mute threads (15m / 1h / 8h / 24h / permanently), and enforce admin `chat_enabled` / impersonation safeguards.

## Search & Commands

<p align="center">
<img src="images/demo-search.gif" alt="Ctrl+K global search and commands" width="720"><br>
<em>Global search, Go to shortcuts, and :commands from Ctrl/⌘+K.</em>
</p>

- **Accent-insensitive Full-Text Search**: PostgreSQL `tsvector` with unaccenting and EN/VI synonym expansion (`tai khoan` matches *tài khoản*).
- **Hybrid Semantic Search**: Optional vector similarity search powered by `pgvector`, fused with keyword search using reciprocal rank fusion.
- **Attachment Text Search**: Background worker extracts readable text from attached Word, PDF, Excel, HTML, and text files so attached files appear in search and AI answers.
- **Go To & `:commands`**: Press `Ctrl`/`⌘`+`K` to jump directly (`:help`, `:account`, `:password`, `:messages`, `:present`, `:chat`, `:ask <question>`, `:users`, `:backup`, `:server`, etc.).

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

[← Home](Home) &nbsp;|&nbsp; [Getting Started →](Getting-Started)

</div>
