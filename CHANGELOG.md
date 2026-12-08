# Changelog

All notable changes to WikiHub are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/QuanBlue/wiki-hub/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/QuanBlue/wiki-hub/releases/tag/v0.1.0
