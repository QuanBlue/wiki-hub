<div align="center">

<img src="assets/social-preview.png" alt="WikiHub: open-source, self-hosted alternative to Confluence and Notion" width="100%">

# WikiHub

**The open-source, self-hosted alternative to Confluence and Notion.**<br>
Spaces, hierarchical pages, real-time collaborative editing, a rich editor with revision history, attachments, Confluence migration, offline export, real-time team messaging, and an optional AI assistant — all on infrastructure you control.<br>
No per-seat pricing. No vendor lock-in.

[![Stars](https://img.shields.io/github/stars/QuanBlue/wiki-hub?color=f6cf8f)](https://github.com/QuanBlue/wiki-hub/stargazers)
[![Forks](https://img.shields.io/github/forks/QuanBlue/wiki-hub)](https://github.com/QuanBlue/wiki-hub/network/members)
[![Release](https://img.shields.io/github/v/release/QuanBlue/wiki-hub)](https://github.com/QuanBlue/wiki-hub/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/QuanBlue/wiki-hub)](https://github.com/QuanBlue/wiki-hub/commits/master)
[![License](https://img.shields.io/badge/license-Apache--2.0-0a64d8)](LICENSE)
[![Artifact Hub](https://img.shields.io/endpoint?url=https://artifacthub.io/badge/repository/wiki-hub)](https://artifacthub.io/packages/search?repo=wiki-hub)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

**English** · [Tiếng Việt](README.vi.md) · **[Website](https://wikihub.thanhquan.dev/)** · **[Wiki](https://github.com/QuanBlue/wiki-hub/wiki)** · [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub) · [Demo & Screenshots](docs/demo) · [Issues](https://github.com/QuanBlue/wiki-hub/issues)<br>
[Compare](https://wikihub.thanhquan.dev/compare/) · [Confluence Alternative](https://wikihub.thanhquan.dev/confluence-alternative/) · [Notion Alternative](https://wikihub.thanhquan.dev/notion-alternative/)

<p align="center">
  <img src="docs/demo/assets/demo-editor.gif" alt="WikiHub demo: sign in, open a space and page, edit with the slash menu, and save" width="800">
</p>

</div>

## Why WikiHub

- **Self-hosted & free.** Apache-2.0 open source with no per-seat pricing; your team's knowledge stays on your own servers.
- **One-command Docker setup.** `./scripts/run.sh` creates `.env`, resolves host-port conflicts, runs migrations, seeds the admin account, and brings the stack up.
- **Real-time collaborative editing.** Co-edit any page simultaneously via Yjs CRDT over WebSockets and Redis Pub/Sub — with synced titles and rich text, separate `Viewing` & `Editing` presence badges, persistent last-known peer cursors, Jump-to-cursor avatars, per-user **Discard my edits**, shared live drafts → Publish with co-author attribution, and an admin `collab_enabled` switch.
- **First-class Confluence migration.** Import real Confluence XML or HTML space exports into structured Spaces and Pages with a live progress report, or export back to Confluence XML, Markdown, HTML, PDF, or Word.
- **Built-in team messaging.** Real-time 1-on-1 and group chat from the top-bar popover, floating mini dock, profile cards, or `/messages` workspace — with Markdown & syntax-highlighted code blocks, interactive polls, a full searchable emoji picker, in-chat Wiki page quick view, `Shared links` alongside Media/Files, `@mentions` + `@all`/`@everyone` group mentions, `ArrowUp` 5-minute quick-edit, OS/desktop alerts, link previews, and 26 synced conversation themes across 4 categories.
- **Fine-grained access control.** Open or Restricted spaces, per-user and per-group grants, page-level inheritance and allow-lists, plus an Effective Permissions view.
- **Security built in.** Argon2id passwords, rotating JWTs, optional TOTP 2FA with recovery codes and email OTP fallback, audited admin impersonation, strict MIME/magic-byte upload validation, DNS-pinned SSRF-safe messaging controls, and hardened WebSocket collaboration with continuous session/permission revalidation.
- **Optional AI assistant (BYO endpoint).** Connect any OpenAI-compatible API for cited Q&A, streaming chat, page drafting, TL;DR summaries, translation, and hybrid semantic search (with optional self-hosted Ollama). Zero overhead when disabled.
- **English & Vietnamese.** Instant top-bar language switch without reload, 18 built-in EN/VI templates, and accent-insensitive search.

## Features

**Knowledge & editing**

- [Spaces & pages](docs/demo#a-page-rendered): nested page trees, drag-and-drop moves, favorites, and Trash with configurable retention
- [Real-time collaborative editing](docs/demo#real-time-collaborative-editing): Yjs CRDT sync over WebSockets (`pycrdt`) for page titles and rich-text content, separate `Viewing` & `Editing` presence badges, colour-coded live cursors with persistent last-known peer cursors and auto-fading name pills, **Jump to cursor** presence avatars, per-user **Discard my edits** during multi-editor collaboration, offline buffering with Publish safety guard, and automatic Markdown/HTML lock while multiple editors are active
- [Rich-text editor](docs/demo#editing-a-page): Tiptap WYSIWYG with `/` slash commands, tables (format painter, sticky headers, borders, right-click menu), right-click image menus, code blocks, Mermaid diagrams, callouts, toggles, page properties, Child pages reports, and solo Markdown/HTML source mode
- **Presentation mode**: `:present` turns any page into a full-screen slide deck straight from the wiki
- **Page templates**: 18 built-in EN/VI templates, global & per-space templates, and one-click *Save as template*
- [Revisions & drafts](docs/demo#drafts--recovery): immutable version history with visual diffs and non-destructive restore, co-author attribution (`RevisionCoAuthorsBadge`), personal auto-saved drafts, and persisted shared collaborative drafts until Publish
- **Comments**: threaded replies, `@mentions` with notifications, likes, and discussion filters
- **Attachments & Office editing**: images, video (subtitles & PiP), PDFs, and in-place Word/Excel/PowerPoint editing via ONLYOFFICE

**Team messaging (real-time)**

- [Direct & group chat](docs/demo#real-time-team-messaging): 1-on-1 and group conversations via the top-bar Messenger popover (`MessageCircleMore`), floating mini dock (minimizable bubbles, active-window highlight, and outside-left settings menu), teammate profile cards, `:messages`, and the 3-card `/messages` workspace (custom group photos, rename, member management, safe owner promotion on leave)
- **Markdown, polls, files, links & Wiki quick view**: Markdown & syntax-highlighted code blocks with one-click copy in chat, single- or multi-choice conversation polls with live voting (`Create a poll` in `+`), up to 5 MB multi-file/image uploads (picker, whole-window drag-and-drop, clipboard paste, zoomable lightbox, `Shared media`/`Shared files`/`Shared links` tabs), SSRF-safe OpenGraph link previews, and permission-checked Wiki page cards with an **in-chat quick-view dialog** (`WikiPageQuickViewDialog`)
- **Emoji picker, `@mentions`, `@all` & interactions**: full categorised, searchable emoji picker with recent history (`ChatEmojiPicker` backed by `emojibase-data`) for messages and reactions; `@mentions` and `@all`/`@everyone` group mentions with autocomplete, mute-bypass alerts, and clickable profile popovers; `ArrowUp` 5-minute quick-edit in an empty composer; OS/desktop browser notifications across both the Notification Bell and chat; jumbo 1–3 emoji messages; quoted replies with jump-to-message; pinning (up to 50); forwarding (up to 10); edit/unsend; live presence, typing, and `seen_at` read receipts
- **26 synced conversation themes, nicknames & admin control**: 26 synced conversation themes across 4 categories (Classic, Nature & Mood, Vibrant & Pride, Festivals & Seasons) with modal live preview and a themed composer bar across light and dark mode, partner welcome-effect headers, synced per-conversation nicknames, flexible muting, `chat_enabled` toggle, and hardened SSE/upload security

**Search, import & export**

- [Search & commands](docs/demo#global-search-shortcuts--commands): `Ctrl`/`⌘`+`K` accent-insensitive search ranking people, **Go to** shortcuts, Help guides, Spaces, and matching page titles ahead of *Found in page content* hits, plus `:commands` (`:help`, `:trash`, `:messages`, `:present`, `:chat`, `:ask`)
- **Document import**: batch-import Word, PDF, Excel, CSV, HTML, Markdown, EPUB, ODT, RTF, or shared Google Docs/Sheets links, with optional AI review & translation
- [Confluence import & export](docs/demo#backup--migration): XML and HTML space imports with unsupported-macro reports; Confluence Data Center XML export
- **Offline export**: export a page, subtree, Space, or entire instance to Markdown/HTML ZIP, PDF, or Word (`.docx`)

**AI assistant (optional)**

- [Cited Q&A & chat](docs/demo#ai-features): streaming multi-turn chat grounded in pages you can read and attached files, optional web search, and confirmation-gated actions
- **Reading & writing tools**: one-click TL;DR, *Create page with AI*, `Ctrl`+`Space` in-editor assistant, selection explain/translate, and label/related-page suggestions
- **Knowledge graph & content health**: related-page map, stale-page detection, broken links, orphans, duplicates, and unanswered questions
- **Hybrid & semantic search**: keyword + vector ranking via any OpenAI-compatible endpoint or UI-managed self-hosted Ollama

**Administration & workspace**

- [Permissions & auth](docs/demo#permissions--access-control): RBAC, Effective Permissions, TOTP & email OTP 2FA, audited account impersonation, and audit logs
- [Backups & operations](docs/demo#backup--migration): scheduled resumable backups, read-only server/container monitor, usage statistics, SMTP mail, storage tracking (`chat_attachment`, `chat_avatar`), global `collab_enabled` and `chat_enabled` toggles, and an issue tracker with Word export
- [Branding & polish](docs/demo#theme--branding): custom themes & logos, editable EN/VI sign-in page, system announcements, personal status, welcome & [seasonal effects](docs/demo#seasonal-effects--festivals)

<table>
  <tr>
    <td><img src="docs/demo/assets/screenshot-page.png" alt="Rendered wiki page with table of contents and sidebar"></td>
    <td><img src="docs/demo/assets/screenshot-search.png" alt="Ctrl+K global search and commands"></td>
  </tr>
  <tr>
    <td><img src="docs/demo/assets/screenshot-collab.png" alt="Real-time collaborative editing with live colour-coded cursors and presence avatars"></td>
    <td><img src="docs/demo/assets/screenshot-messages.png" alt="Real-time 3-card team messaging workspace with polls, shared Wiki cards, and synced conversation themes"></td>
  </tr>
  <tr>
    <td><img src="docs/demo/assets/screenshot-permissions.png" alt="Space and page permissions with Effective Permissions"></td>
    <td><img src="docs/demo/assets/screenshot-festival-home.png" alt="WikiHub Home with seasonal festival theme"></td>
  </tr>
</table>

**[Every feature in detail, with screenshots →](docs/demo)**

## How WikiHub compares

| Capability | WikiHub | Confluence | Notion | Outline | BookStack |
|---|---|---|---|---|---|
| License & self-hosting | **Apache-2.0, self-hosted** | Proprietary (Cloud / DC) | Proprietary (Cloud only) | BSL 1.1 (source-available) | MIT, self-hosted |
| Per-seat pricing | **Free ($0)** | Per-user paid | Per-user paid | Paid for Enterprise SSO/audit | Free ($0) |
| Real-time collaborative editing | **Yes (Yjs CRDT)** | Yes | Yes | Yes | No (lock-based) |
| Built-in team chat | **Yes (DM, groups, polls, themes)** | No | No | No | No |
| Confluence XML/HTML import & export | **Import + DC XML export** | Native | Partial import | Markdown/Notion import | No |
| Offline export (PDF / Word / MD) | **Page, subtree, Space, full** | PDF / Word / XML | PDF / HTML / MD | MD / HTML / PDF | PDF / HTML / MD |
| Optional BYO AI / Ollama (air-gapped) | **Yes (zero overhead if off)** | Cloud AI add-on | Cloud AI add-on | No built-in RAG | No |
| Deployment | **Docker Compose & K8s Helm** | Managed / DC | Managed only | Docker | Docker / PHP |

See the full breakdown on **[wikihub.thanhquan.dev/compare](https://wikihub.thanhquan.dev/compare/)**, the **[Confluence Alternative](https://wikihub.thanhquan.dev/confluence-alternative/)** and **[Notion Alternative](https://wikihub.thanhquan.dev/notion-alternative/)** guides, or the **[GitHub Wiki comparison](https://github.com/QuanBlue/wiki-hub/wiki/Comparison)**.

## FAQ

<details>
<summary><strong>Is WikiHub really free for commercial self-hosting?</strong></summary>

Yes. WikiHub is released under the permissive [Apache-2.0 License](LICENSE) with no per-seat fees, feature paywalls, or telemetry. You can host it for personal, team, or enterprise use on your own infrastructure.
</details>

<details>
<summary><strong>Can I migrate existing Spaces from Confluence?</strong></summary>

Yes. WikiHub imports real Confluence XML and HTML space exports directly into structured Spaces and Pages with attachments, hierarchy, and an unsupported-macro report. You can also export back to Confluence Data Center XML, Markdown, HTML, PDF, or Word (`.docx`).
</details>

<details>
<summary><strong>How does real-time collaborative editing work?</strong></summary>

Multiple teammates can edit the same page simultaneously via Yjs CRDT over WebSockets (`pycrdt`) and Redis Pub/Sub. WikiHub syncs titles and rich text, shows separate `Viewing` and `Editing` presence badges, retains persistent last-known peer cursors, supports per-user **Discard my edits**, and writes clean immutable revisions with co-author attribution on Publish.
</details>

<details>
<summary><strong>Does WikiHub include built-in team messaging?</strong></summary>

Yes. Teams can chat 1-on-1 or in groups from the top bar, floating mini dock, or `/messages` workspace — complete with Markdown & code blocks, polls, file/image/link tabs, in-chat Wiki quick view, `@all`/`@everyone` mentions, `ArrowUp` quick-edit, and 26 synced conversation themes. Admins can toggle chat globally with `chat_enabled`.
</details>

<details>
<summary><strong>Can I run WikiHub completely offline / air-gapped or with local AI?</strong></summary>

Yes. AI is 100% optional and has zero overhead when disabled. When enabled, you can connect any OpenAI-compatible endpoint or a self-hosted Ollama instance on your private network for cited Q&A, summaries, translation, and hybrid semantic search.
</details>

<details>
<summary><strong>How do I deploy WikiHub in production?</strong></summary>

Run `./scripts/run.sh` (or `docker compose -f docker-compose.release.yml up -d` using prebuilt GHCR images) on a single host, or deploy on Kubernetes with the signed Helm chart (`oci://ghcr.io/quanblue/charts/wiki-hub`) using either bundled or external PostgreSQL, Redis, and S3.
</details>

More answers in the **[full GitHub Wiki FAQ](https://github.com/QuanBlue/wiki-hub/wiki/FAQ)**.

## Quick start

Requires **Docker 24+** and **Docker Compose v2**.

```bash
./scripts/run.sh --dev   # development with hot reload
./scripts/run.sh         # production-like build
```

Run `./scripts/run.sh --help` for all flags (`--fresh`, `--rebuild`, `--no-build`, `--logs`, `--stop`).

| Service | Default URL |
|---|---|
| Frontend | http://localhost:3000 |
| API docs (Swagger / ReDoc) | http://localhost:8000/docs · `/redoc` |
| Health / readiness | http://localhost:8000/health · `/ready` |
| MinIO console | http://localhost:9001 |

### Deploy with prebuilt images

Prebuilt `linux/amd64` images are published to GHCR (`ghcr.io/quanblue/wiki-hub-backend` and `ghcr.io/quanblue/wiki-hub-frontend`): `vX.Y.Z` release tags publish versioned tags and `latest` (stable releases only), while commits to `master` publish `edge` and `sha-<short>`. On a server without the source tree, copy [`docker-compose.release.yml`](docker-compose.release.yml) and `.env` (from [`.env.example`](.env.example)), set your secrets, `WIKIHUB_ENV=production`, `WIKIHUB_CORS_ORIGINS`, and `NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL`, then run:

```bash
docker compose -f docker-compose.release.yml pull
docker compose -f docker-compose.release.yml up -d
```

### Deploy on Kubernetes (Helm & Artifact Hub)

A self-contained Helm chart (Backend, Worker, Migrate Job, Frontend, PostgreSQL `pgvector`, Redis, and MinIO, with external DB/Redis/S3 overrides) is published to GHCR and listed on [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub):

```bash
helm install wiki-hub oci://ghcr.io/quanblue/charts/wiki-hub \
  -n wikihub --create-namespace
```

See the [Installation wiki](https://github.com/QuanBlue/wiki-hub/wiki/Installation) and [`deploy/helm/wiki-hub/README.md`](deploy/helm/wiki-hub/README.md) for Ingress, TLS, ONLYOFFICE, and external database options.

## Development

To run the app outside Docker (requires Python 3.12+ and Node.js 20+):

```bash
make deps              # postgres + redis + minio in Docker
make install           # backend virtualenv
make install-frontend  # npm install

make dev-backend       # http://localhost:8000
make dev-worker        # background job worker
make dev-frontend      # http://localhost:3000
```

### Migrations & tests

```bash
make migrate                        # apply Alembic migrations (Docker)
make migration m="add page labels"  # autogenerate a new revision
make seed                           # bootstrap admin + demo content

./scripts/test.sh                   # full test suite + coverage
./scripts/test.sh --unit            # fast unit tests (no DB required)
make check                          # lint, typecheck, and tests
make e2e                            # Playwright end-to-end tests
```

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy 2 (async) · Alembic · `pycrdt` · SSE & WebSockets · structlog |
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Radix UI · TanStack Query · Yjs (`yjs`) |
| Editor & Docs | Tiptap 3 · CodeMirror 6 · Yjs CRDT · Mermaid · ONLYOFFICE Document Server · Pandoc · PyMuPDF · openpyxl · python-docx |
| Data & Storage | PostgreSQL 16 (full-text search) · Redis 7 (collab/chat pub/sub, cache) · arq (async jobs) · MinIO / S3 |
| Auth & Security | Argon2id · JWT (rotating refresh tokens) · TOTP & email OTP 2FA · `nh3` HTML sanitizer |
| AI (optional) | Any OpenAI-compatible chat & embedding endpoint · self-hosted Ollama |
| Testing & Deploy | pytest · Vitest · Playwright · Ruff · mypy · ESLint · Docker Compose · Kubernetes Helm |

## Documentation

| Document | Contents |
|---|---|
| [GitHub Wiki](https://github.com/QuanBlue/wiki-hub/wiki) | Full user & operator wiki (source in [`docs/wiki/`](docs/wiki/)) |
| [`deploy/helm/wiki-hub/`](deploy/helm/wiki-hub/README.md) | Kubernetes Helm chart & Artifact Hub values |
| [`docs/demo/`](docs/demo) | Full feature tour with screenshots and GIFs |
| [`docs/architecture.md`](docs/architecture.md) | System design and module layout |
| [`docs/knowledge-graph-and-rag.md`](docs/knowledge-graph-and-rag.md) | Search, knowledge graph, and AI retrieval |
| [`docs/development.md`](docs/development.md) | Day-to-day workflow and conventions |
| [`docs/design-system.md`](docs/design-system.md) | Visual language and layout tokens |
| [`docs/user-guide.md`](docs/user-guide.md) | Hướng dẫn sử dụng WikiHub (Tiếng Việt) |
| [`docs/licensing.md`](docs/licensing.md) | Third-party license obligations |
| [`docs/adr/`](docs/adr/) | Architecture decision records |

## Contributing & Security

Contributions of bug reports, documentation, translations, and code are warmly welcome:

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for local setup, quality gates (`make check`, `./scripts/test.sh --unit`), and pull request guidelines.
- Follow our [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) in all community spaces.
- Found a vulnerability? Please report it privately via [`SECURITY.md`](SECURITY.md) instead of opening a public issue.

## License

WikiHub is free software under the [Apache-2.0 License](LICENSE).

WikiHub is an independent project and is not affiliated with, endorsed by, sponsored by, or derived from Atlassian or Notion Labs, Inc. "Confluence" and "Notion" are trademarks of their respective owners and are used strictly for comparative and interoperability purposes.

If WikiHub saves your team time, a ⭐ on GitHub helps a lot!

## Star History

<a href="https://www.star-history.com/?repos=QuanBlue%2Fwiki-hub&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=QuanBlue/wiki-hub&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=QuanBlue/wiki-hub&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=QuanBlue/wiki-hub&type=date&legend=top-left" />
 </picture>
</a>

---

<div align="center">

GitHub [@QuanBlue](https://github.com/QuanBlue) · Email [quannguyenthanh558@gmail.com](mailto:quannguyenthanh558@gmail.com)

</div>
