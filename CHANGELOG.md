# Changelog

All notable changes to WikiHub are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/QuanBlue/wiki-hub/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/QuanBlue/wiki-hub/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/QuanBlue/wiki-hub/releases/tag/v0.1.0
