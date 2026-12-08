# Features

> Everything WikiHub includes out of the box across editing, search, migration, AI, and administration.

**On this page:** [Knowledge & Editing](#knowledge--editing) · [Search & Commands](#search--commands) · [Import, Export & Office](#import-export--office) · [AI Assistant & Knowledge Graph](#ai-assistant--knowledge-graph) · [Workspace Polish & Bilingual UI](#workspace-polish--bilingual-ui)

## Knowledge & Editing

- **Spaces & Page Trees**: Organise documentation into Open or Restricted spaces with unique keys, icons, and arbitrarily nested page trees. Move pages anywhere (including across spaces) with cycle checks.
- **Rich Tiptap 3 Editor**: WYSIWYG editing with `/` slash commands, tables, CodeMirror 6 syntax-highlighted code blocks, Mermaid diagrams, callouts, toggles, to-do lists, and instant switching to Markdown or HTML source mode.
- **Page Templates**: 18 built-in bilingual (EN/VI) templates (ADR, RFC, PRD, Runbook, Post-mortem, API Spec, Deployment Checklist, etc.), global and per-space templates, and one-click *Save as template*.
- **Drafts & Immutable Revisions**: Auto-saved server drafts survive closed tabs with recovery banners. Every explicit save creates an append-only snapshot in `page_revisions` with visual diff and non-destructive restore.
- **Collaboration**: Threaded comments, `@mentions` with in-app notifications, likes, *Save for later*, and *Pinned pages*.
- **Trash & Retention**: Soft-deleted pages stay recoverable in Trash until purged automatically on the configured retention schedule.

<p align="center">
<img src="images/screenshot-architecture.png" alt="Code blocks with syntax highlighting" width="720"><br>
<em>Syntax-highlighted code blocks with language labels and one-click copy.</em>
</p>

## Search & Commands

<p align="center">
<img src="images/demo-search.gif" alt="Ctrl+K global search and commands" width="720"><br>
<em>Global search, Go to shortcuts, and :commands from Ctrl/⌘+K.</em>
</p>

- **Accent-insensitive Full-Text Search**: PostgreSQL `tsvector` with unaccenting and EN/VI synonym expansion (`tai khoan` matches *tài khoản*).
- **Hybrid Semantic Search**: Optional vector similarity search powered by `pgvector`, fused with keyword search using reciprocal rank fusion.
- **Attachment Text Search**: Background worker extracts readable text from attached Word, PDF, Excel, HTML, and text files so attached files appear in search and AI answers.
- **Go To & `:commands`**: Press `Ctrl`/`⌘`+`K` to jump directly (`:help`, `:account`, `:password`, `:chat`, `:ask <question>`, `:users`, `:backup`, `:server`, etc.).

## Import, Export & Office

- **Confluence Migration**: Chunked, resumable multipart upload for Confluence XML or HTML space exports with conflict checks, background progress logs, and unsupported-macro reports.
- **Batch Document Import**: Convert up to 20 Word (`.docx`), PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF, or shared Google Docs/Sheets links into pages, with optional AI quality review and EN/VI translation.
- **Offline Export**: Export a single page, subtree, Space, or full instance to Markdown/HTML ZIP, pixel-faithful PDF (via headless Chromium), or Word (`.docx` via Pandoc).
- **ONLYOFFICE Integration**: Optional ONLYOFFICE Document Server support for in-place editing of attached `.docx`, `.xlsx`, and `.pptx` files.
- **Media Attachments**: Magic-byte and MIME validation, S3/MinIO storage, PDF viewer, and video preview with FFmpeg WebVTT subtitle extraction and Picture-in-Picture.

## AI Assistant & Knowledge Graph

- **BYO Endpoint**: Connect any OpenAI-compatible chat and embedding API, or run self-hosted Ollama managed from the Admin UI. Zero overhead when disabled.
- **Permission-aware RAG**: Cited answers and streaming multi-turn chat read only pages the signed-in user can access, enriched with related pages from the knowledge graph.
- **Reading & Writing Tools**: One-click TL;DR summaries, *Create page with AI*, `Ctrl`+`Space` in-editor generation/rewriting, selection explain/translate, and label/related-page suggestions.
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
