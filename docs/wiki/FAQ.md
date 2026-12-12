# Frequently Asked Questions (FAQ)

> Answers to the most common questions about WikiHub licensing, server requirements, Confluence migration, real-time collaborative editing, built-in team chat, optional AI & Ollama privacy, security/RBAC, and backups/upgrades.

**Language:** **English** · [Tiếng Việt (Câu hỏi thường gặp)](VI-Cau-Hoi-Thuong-Gap) · **Website:** [wikihub.thanhquan.dev](https://wikihub.thanhquan.dev/)

**On this page:** [Licensing & Cost](#licensing--cost) · [Server Requirements & Deployment](#server-requirements--deployment) · [Migrating from Confluence, Office & Google Docs](#migrating-from-confluence-office--google-docs) · [Real-Time Collaborative Editing](#real-time-collaborative-editing) · [Built-In Team Chat](#built-in-team-chat) · [Optional AI & Offline Ollama Privacy](#optional-ai--offline-ollama-privacy) · [Security, 2FA & RBAC](#security-2fa--rbac) · [Backups & Upgrades](#backups--upgrades)

---

## Licensing & Cost

### Is WikiHub completely free for commercial and enterprise teams?
Yes. WikiHub is open-source software licensed under the **Apache License 2.0** ([LICENSE](https://github.com/QuanBlue/wiki-hub/blob/master/LICENSE)). There are **no per-seat fees**, no user caps, and no enterprise paywalls—real-time Yjs co-editing, granular RBAC, 2FA, Confluence migration, team messaging, and AI/Ollama RAG are all included out of the box.

### Can we customize branding, logos, and sign-in copy?
Yes. Under **Administration → Settings**, administrators can upload custom logos, pick brand colour palettes, edit bilingual EN/VI sign-in page copy, schedule System Announcements, and toggle seasonal festival effects without modifying source code.

---

## Server Requirements & Deployment

### What are the minimum and recommended server specs for Docker Compose?
For a typical self-contained Docker Compose deployment (FastAPI backend, `arq` worker, Next.js frontend, PostgreSQL 16 with `pgvector`, Redis 7, and MinIO):

| Team Size / Profile | CPU | RAM | Disk |
|---|---|---|---|
| **Trial / Small team** (up to ~30 users, no local Ollama) | 2 vCPU | 4 GB | 20 GB SSD |
| **Production team** (30–250 users, active co-editing & chat) | 4 vCPU | 8 GB | 50+ GB SSD (plus attachment/backup storage) |
| **With optional ONLYOFFICE Document Server** | +2 vCPU | +2–4 GB | +10 GB |
| **With self-hosted Ollama** (e.g., `bge-m3` embeddings + local LLM) | +4 vCPU (or GPU) | +8–16 GB | +10–30 GB for model weights |

Requires **Docker 24+** and **Docker Compose v2** (or Kubernetes with **Helm 3.12+**). See [Getting Started](Getting-Started) and [Installation](Installation).

### Should we deploy with Docker Compose or Kubernetes Helm?
- Choose **Docker Compose** (`docker-compose.release.yml` with prebuilt GHCR images) for a single VM/server setup that is fast to operate and upgrade.
- Choose the **Kubernetes Helm Chart** (`oci://ghcr.io/quanblue/charts/wiki-hub`, indexed on [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub) and keyless-signed with Cosign) when you already run Kubernetes, want automated TLS Ingress routing (including `/api/v1` WebSockets & SSE), or want to attach managed external PostgreSQL, Redis, and S3 services.

### Can WikiHub use external managed PostgreSQL, Redis, and S3 instead of bundled containers?
Yes. Both Docker Compose and the Helm chart support disabling bundled PostgreSQL, Redis, and MinIO and pointing WikiHub to your managed database, Redis instance, and S3-compatible bucket (AWS S3, Cloudflare R2, MinIO, Ceph, etc.). Note that external PostgreSQL should have the `unaccent` extension (for accent-insensitive search) and `vector` (`pgvector`) if you enable Semantic Search. See [Installation](Installation#using-external-postgresql-redis--s3).

---

## Migrating from Confluence, Office & Google Docs

### How does Confluence migration work?
Open **Administration → Backup** (`:backup`) and upload a **Confluence XML or HTML space export**:
1. Uploads use **chunked, resumable multipart transfers** with browser refresh warnings—if a large upload or scan is interrupted, returning to the Backup screen restores your scanned archive so you can pick spaces without re-uploading.
2. WikiHub scans space keys/names, flags conflicts before writing, converts pages and attachments in a background `arq` worker, and outputs a detailed report of any unsupported Confluence macros.

You can also export spaces back out in **Confluence Data Center 8.x / 9.x XML** format. See [Backup and Migration](Backup-and-Migration) and the [Confluence Alternative guide](https://wikihub.thanhquan.dev/confluence-alternative/).

### Can we import Word, PDF, Excel, Markdown, or Google Docs?
Yes. From any page (or Home), click **⋯ → Import from file...** to batch-import up to **20 files at once** (`.docx`, `.pdf`, `.xlsx`, `.csv`, `.html`, `.md`, `.epub`, `.odt`, `.rtf`, or shared Google Docs/Sheets links). If AI is enabled, you can also enable **Review with AI after importing** (fixes broken tables, headings, and repeated headers/footers) and **Translate with AI** (`EN`/`VI`), while keeping the original conversion in page revision history.

### What offline export formats are supported?
You can export a single page, a page subtree, an entire Space, or the whole instance to:
- **Markdown or HTML ZIP** bundles with relative media assets
- **PDF** rendered pixel-faithfully via headless Chromium
- **Word (`.docx`)** converted via Pandoc
- **Confluence Data Center 8.x / 9.x XML** (Space export)

---

## Real-Time Collaborative Editing

### How does real-time collaborative editing work in WikiHub?
WikiHub uses **Yjs CRDT** (`yjs` on Next.js 16 + `pycrdt` on FastAPI) over WebSockets (`/api/v1/spaces/{key}/pages/{slug}/collab/ws`) synchronized across backend workers via Redis Pub/Sub:
- Both the page title (`Y.Text`) and Tiptap 3 body (`Y.XmlFragment`) sync in real time while regular readers continue viewing the last published revision.
- **Separate `Viewing` & `Editing` presence badges** distinguish readers from active editors.
- **Persistent last-known peer cursors** stay visible even when a teammate switches browser tabs, and clicking an editor's avatar triggers **Jump to cursor**.
- Unpublished team edits live in a shared persisted draft (`page_collab_states`) until someone clicks **Publish**, which saves one clean revision crediting all co-authors (`RevisionCoAuthorsBadge`) without kicking editors out.

### What happens if I want to revert only my own edits while others are editing?
During multi-editor sessions (`≥ 2` editors), click **Discard my edits**. WikiHub uses `Y.UndoManager` across both page body and title to undo *only* your unpublished edits while keeping every peer's changes intact, and broadcasts a subtle notification so collaborators know you discarded your local changes.

### Can administrators disable collaborative editing, and what about Markdown/HTML source mode?
Yes. Administrators can toggle `collab_enabled` globally under **Administration → Settings** (or via `WIKIHUB_COLLAB_ENABLED`). When editing alone, you can still switch freely between WYSIWYG and raw **Markdown/HTML source mode**; source tabs lock automatically only when 2+ editors are active on the same page to protect CRDT consistency.

---

## Built-In Team Chat

### How do teams use WikiHub's built-in messaging?
Logged-in users can chat 1-on-1 or in groups from the top-bar Messenger popover, floating mini chat windows at the bottom right (minimizable to avatar bubbles), teammate profile cards, `:messages`, or the full 3-card `/messages` workspace:
- **Markdown & code blocks**: `#` headings, lists, blockquotes, `snake_case`-safe inline formatting, and syntax-highlighted fenced code blocks with a one-click **Copy** button.
- **Organized media & links**: The right info panel displays single-row **Media**, **Files**, and **Shared links** tabs.
- **Group workflows**: Create live single/multi-choice **Polls**, share Wiki page cards with in-chat **Quick View**, use `@mentions` or **`@all` / `@everyone`** (bypasses mute in groups), and press **`ArrowUp`** in an empty composer to quick-edit your latest own message within 5 minutes.
- **26 synced conversation themes**: Choose across 4 categories (**Classic**, **Nature & Mood**, **Vibrant & Pride**, **Festivals & Seasons**) with modal live preview and a seamlessly themed bottom composer bar.

Administrators can disable messaging globally via `chat_enabled` under **Administration → Settings**.

---

## Optional AI & Offline Ollama Privacy

### Does WikiHub send any data to OpenAI or external services by default?
**No.** AI features are completely optional and disabled until an administrator configures a provider under **Administration → AI assistant**. When unconfigured, zero outbound model requests occur and background semantic indexing stays idle.

### Can we run WikiHub's AI Assistant completely offline (air-gapped)?
Yes. WikiHub natively supports **self-hosted Ollama** (including `ollama-controller` in Docker Compose and default `bge-m3` embeddings with PostgreSQL `pgvector`), so all embeddings, hybrid semantic search, Knowledge Graph expansion, and RAG answers stay 100% inside your private network.

### Does the AI Assistant respect space and page permissions?
Yes. Every retrieved passage, attached document excerpt, and Knowledge Graph neighbor is filtered server-side through `PermissionService.can_view_page` for the signed-in user before anything reaches the prompt. Secrets and tokens in answers are redacted to `[hidden]`, browser chat history is encrypted per user (`WIKIHUB_CHAT_STORAGE_KEY`), and optional Web Search (disabled by default) strips emails, IP addresses, and internal hostnames before sending sanitized fallback queries. See [AI Assistant and RAG](AI-Assistant-and-RAG).

---

## Security, 2FA & RBAC

### How does WikiHub handle permissions and authentication?
- **Granular RBAC**: Spaces can be **Open** or **Restricted** with `View`, `Add/Edit`, `Delete`, `Delete own`, `Restrictions`, `Move`, and `Admin` grants for users and groups. Pages inherit parent permissions or apply stricter allow-lists, and the **Effective Permissions** inspector shows exactly what any user can do on any page.
- **Authentication & 2FA**: `Argon2id` password hashing, rotating JWT refresh tokens, login rate limiting, active session management, and **TOTP 2FA** (local browser QR code + 10 one-time recovery codes) with **SMTP email OTP fallback**. Admins can enforce 2FA for administrators or everyone.
- **Defense in depth**: Tiptap JSON allow-list validation (`nh3` HTML sanitization), magic-byte + MIME upload checks (blocking SVG/HTML/JS uploads), 30-second WebSocket & SSE keepalive auth revalidation, SSRF-safe link previews, and immutable **Audit logs**. See [Permissions and Security](Permissions-and-Security).

---

## Backups & Upgrades

### How do backups and restores work?
Under **Administration → Backup** (`:backup`), you can export a **Full WikiHub Backup (`.zip`)** containing users, groups, spaces, pages, immutable revisions, templates, permissions, settings, attachments, and avatars (password hashes and 2FA secrets are excluded by default; AI API keys are never exported). You can also schedule **Automatic backups** on a recurring interval with retention limits. Before restoring, WikiHub runs a **Preview** verifying SHA-256 checksums, ZIP path/symlink safety, and space conflicts. See [Backup and Migration](Backup-and-Migration).

### How do we upgrade WikiHub safely?
Always take a backup before upgrading, then update the image tag or Helm chart version:
- **Docker Compose**: Update `WIKIHUB_IMAGE_TAG` in `.env` and run `docker compose -f docker-compose.release.yml pull && docker compose -f docker-compose.release.yml up -d`. The one-shot `migrate` service automatically runs `alembic upgrade head` before `backend` and `worker` start.
- **Kubernetes Helm**: Run `helm upgrade wiki-hub oci://ghcr.io/quanblue/charts/wiki-hub --version <new-version> -n wikihub -f values-prod.yaml`.

Still evaluating WikiHub against other tools? Read the [Comparison](Comparison) guide, the [Notion Alternative overview](https://wikihub.thanhquan.dev/notion-alternative/), or jump straight to [Getting Started](Getting-Started).

---

<div align="center">

[← Comparison](Comparison) &nbsp;|&nbsp; [Getting Started →](Getting-Started) &nbsp;|&nbsp; [Câu hỏi thường gặp (Tiếng Việt)](VI-Cau-Hoi-Thuong-Gap)

</div>
