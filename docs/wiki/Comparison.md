# WikiHub Comparison: vs Confluence, Notion, Outline & BookStack

> An objective, side-by-side comparison of **WikiHub** against **Atlassian Confluence**, **Notion**, **Outline**, and **BookStack** across licensing, self-hosting, real-time co-editing, Confluence migration, Office editing, built-in chat, RBAC, AI/Ollama RAG, bilingual support, and deployment.

**Language:** **English** · [Tiếng Việt (So sánh đối thủ)](VI-So-Sanh) · **Web Guides:** [Compare Overview](https://wikihub.thanhquan.dev/compare/) · [Confluence Alternative](https://wikihub.thanhquan.dev/confluence-alternative/) · [Notion Alternative](https://wikihub.thanhquan.dev/notion-alternative/)

**On this page:** [At-a-Glance Comparison Matrix](#at-a-glance-comparison-matrix) · [Deep-Dive Comparisons](#deep-dive-comparisons) · [When to Choose Which Tool](#when-to-choose-which-tool) · [Migrating to WikiHub](#migrating-to-wikihub)

---

## At-a-Glance Comparison Matrix

| Capability | **WikiHub** | **Confluence** | **Notion** | **Outline** | **BookStack** |
|---|---|---|---|---|---|
| **License & Pricing** | **Apache-2.0** (free, unlimited seats) | Commercial (per-seat SaaS / Data Center) | Proprietary SaaS (per-seat) | BSL 1.1 (source-available, commercial cloud) | **MIT** (free, open source) |
| **Self-Hosting & Air-Gapped** | **First-class** (Docker Compose & Helm) | Data Center only (high enterprise floor) | No (cloud-only) | Yes (requires external OIDC/SSO IdP) | Yes (PHP/MySQL, simple LAMP/Docker) |
| **Real-Time Co-Editing** | **Yjs CRDT** (`pycrdt` + WebSockets, live cursors, per-user Discard, shared draft → Publish) | Built-in collaborative editor | Built-in real-time blocks | Built-in Yjs collaborative editor | Single-editor locking (no simultaneous CRDT) |
| **Confluence XML/HTML Import** | **Native resumable chunked import** + macro report + DC 8.x/9.x XML export | Native | Importer (cloud-only, limited macros) | Partial / Markdown-oriented | No native Confluence XML importer |
| **ONLYOFFICE `.docx`/`.xlsx`/`.pptx`** | **Optional built-in integration** for in-place Office editing | Paid marketplace add-ons | Embedded previews / third-party links | Attachments / preview only | Attachments only |
| **Built-In Team Messaging** | **Built-in 1-on-1 & group chat** (Markdown/code blocks, polls, Shared links, `@all`, 26 themes, Wiki Quick View) | No (relies on Slack/Teams) | No (comments only) | No (comments + Slack integration) | No (comments only) |
| **Granular RBAC & Effective Permissions** | Open/Restricted spaces, page inheritance, **Effective Permissions** inspector, Argon2id, TOTP + email OTP 2FA | Granular space/page permissions (enterprise tiers) | Workspace/page sharing (RBAC on higher plans) | Collection/group permissions (external SSO) | Role-based Shelf/Book/Chapter/Page permissions |
| **Optional AI & Self-Hosted Ollama RAG** | **Optional** BYO OpenAI-compatible or **self-hosted Ollama** + `pgvector` RAG & Knowledge Graph (zero overhead when off) | Paid Atlassian Intelligence (cloud) | Paid Notion AI add-on (cloud) | Not built-in natively | Not built-in natively |
| **Bilingual EN/VI UI & Search** | **Native instant EN/VI switch**, accent-insensitive Vietnamese search, 18 EN/VI templates | English-centric (limited VI UI) | English-centric (no native VI UI) | Community translations | Community translations |
| **Deployment Options** | **Docker Compose**, GHCR images, **Cosign-signed Kubernetes Helm chart** (Artifact Hub) | Cloud SaaS / Data Center cluster | Cloud SaaS only | Docker / Kubernetes (needs S3 + OIDC) | Docker / bare-metal PHP + MySQL |

---

## Deep-Dive Comparisons

### 1. Licensing, Pricing & Data Residency

- **WikiHub** is licensed under **Apache-2.0** with zero per-seat fees, zero feature gating behind enterprise paywalls, and full ownership of your PostgreSQL database, Redis cache, and S3/MinIO object storage. Everything runs on your own VPS, on-premise server, or private Kubernetes cluster—including completely air-gapped networks.
- **Confluence** scales steeply in cost as headcount grows, especially after Atlassian's shift toward Cloud and high minimum seat tiers for Data Center.
- **Notion** is cloud-only: organizations with strict data-residency, compliance, or intranet requirements cannot host Notion on their own infrastructure.
- **Outline** uses the **Business Source License (BSL 1.1)** rather than an OSI-approved open-source license, and requires an external authentication provider (OIDC/SAML/Google/Slack) even for small self-hosted setups.
- **BookStack** is permissively **MIT-licensed** and lightweight to self-host, making it a strong simple wiki, though it does not aim to provide simultaneous Yjs co-editing, built-in team chat, or integrated RAG.

### 2. Real-Time Collaborative Editing & Revision Safety

WikiHub pairs a **Tiptap 3 WYSIWYG** editor with **Yjs CRDT** (`yjs`, `pycrdt`) over FastAPI WebSockets and Redis Pub/Sub:
- Separate **`Viewing`** and **`Editing`** presence badges ensure readers are never mistaken for active editors.
- **Persistent last-known peer cursors** remain visible when collaborators switch tabs, with one-click **Jump to cursor** from header avatars.
- **Shared Live Draft → Publish**: unpublished edits persist cleanly across reloads, and explicit **Publish** creates one immutable revision in `page_revisions` crediting every contributor as a co-author (`RevisionCoAuthorsBadge`).
- **Per-user Discard my edits**: during multi-editor sessions (`≥ 2` editors), reverting your own unpublished changes uses `Y.UndoManager` across title and body without wiping teammates' work, while broadcasting a peer notification.
- Solo editors keep raw **Markdown/HTML source mode** switching, which locks automatically whenever 2+ editors join.

See [Real-Time Collaborative Editing](Features#real-time-collaborative-editing) for full details.

### 3. Confluence Migration & Office Document Workflows

Teams moving off Atlassian Confluence often stall on broken imports and legacy Word/Excel files. WikiHub addresses both natively:
- **Confluence XML & HTML Migration**: Chunked, resumable multipart upload (with browser refresh warnings and scan resume), space key/name conflict checks, background `arq` conversion, attachment preservation, and an unsupported-macro report. WikiHub also exports back to **Confluence Data Center 8.x / 9.x XML** so you never face lock-in.
- **Batch Document Import & Offline Export**: Convert up to 20 `.docx`, `.pdf`, `.xlsx`, `.csv`, `.html`, `.md`, `.epub`, `.odt`, `.rtf`, or shared Google Docs/Sheets links at once (with optional AI formatting review & EN/VI translation), and export pages, subtrees, or whole spaces to Markdown/HTML ZIP, headless-Chromium PDF, or Pandoc Word (`.docx`).
- **ONLYOFFICE Integration**: Optional ONLYOFFICE Document Server support lets teams edit attached `.docx`, `.xlsx`, and `.pptx` files directly inside WikiHub.

See [Backup and Migration](Backup-and-Migration) and the dedicated [Confluence Alternative guide](https://wikihub.thanhquan.dev/confluence-alternative/).

### 4. Built-In Real-Time Team Messaging

Unlike Confluence, Notion, Outline, and BookStack—which treat communication as page comments or rely on external chat tools—WikiHub includes a permission-aware **1-on-1 and group messaging workspace** (`/messages`, top-bar popover, and floating mini chat windows):
- Rich **Markdown & syntax-highlighted code blocks** with one-click Copy and `snake_case`-safe formatting.
- **Shared media**, **Shared files**, and **Shared links** tabs in a clean 3-tab conversation info panel.
- Live **Polls**, searchable emoji picker (`emojibase-data`), `@mentions` plus group **`@all` / `@everyone`** mute-bypass alerts, **`ArrowUp`** 5-minute quick edit in an empty composer, in-chat **Wiki Quick View** modal, and **26 synced conversation themes** across 4 categories with modal live preview and themed composer bar.
- Admins can enable or disable chat globally via `chat_enabled`.

### 5. Access Control, Security & Optional Local AI (Ollama)

- **RBAC & Auditing**: Open or Restricted spaces, per-page inheritance and allow-lists, an **Effective Permissions** inspector, `Argon2id` password hashing, rotating JWTs, **TOTP 2FA with SMTP email OTP fallback**, magic-byte upload validation, and immutable audit logs. See [Permissions and Security](Permissions-and-Security).
- **Privacy-First Optional AI**: AI is 100% opt-in with zero background overhead when unconfigured. Connect any OpenAI-compatible API or **self-hosted Ollama** (managed via `ollama-controller`) for `pgvector` hybrid semantic search, permission-checked RAG (`can_view_page`), Knowledge Graph expansion, TL;DR summaries, and in-editor `Ctrl`+`Space` drafting. See [AI Assistant and RAG](AI-Assistant-and-RAG).

### 6. Bilingual English / Vietnamese Experience & Operations

- **Instant EN/VI Switching**: Change languages in the top bar without reloading or losing unsaved edits; enjoy accent-insensitive Vietnamese full-text search (`tai khoan` matches *tài khoản*), EN/VI synonym expansion, 18 bilingual templates, and 35+ seasonal festival packs.
- **Production-Ready Packaging**: Start in minutes with Docker Compose and prebuilt GHCR images, or deploy on Kubernetes using the official Cosign-signed OCI Helm chart on [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub) with external PostgreSQL, Redis, and S3 support. See [Installation](Installation).

---

## When to Choose Which Tool

Every documentation platform makes different trade-offs. Choose the one that fits your team's real constraints:

- **Choose WikiHub** when you want an **Apache-2.0, self-hosted alternative to Confluence and Notion** with unlimited users, native Confluence XML/HTML migration, Yjs real-time co-editing, built-in team messaging, granular RBAC with Effective Permissions, optional ONLYOFFICE & local Ollama RAG, first-class English/Vietnamese support, and turnkey Docker Compose + Kubernetes Helm deployment.
- **Choose Confluence** when your organization is deeply invested in the **Atlassian Cloud ecosystem** (tight Jira Service Management / Jira Software / Trello workflows and paid Marketplace apps) and per-seat SaaS pricing is already budgeted.
- **Choose Notion** when you prefer a **hosted SaaS all-in-one workspace** built around relational databases, Kanban/calendar views, and custom no-code workflows, and you do not require self-hosting or on-premise data residency. See also our [Notion Alternative overview](https://wikihub.thanhquan.dev/notion-alternative/).
- **Choose Outline** when you want a sleek, minimalist **Markdown-first knowledge base** tied to an existing corporate SSO provider (Google Workspace, Slack, Okta/OIDC) and you do not need built-in team chat, Confluence XML import, or ONLYOFFICE integration.
- **Choose BookStack** when you prefer a **strict Book → Chapter → Page mental model** on a very lightweight PHP/MySQL stack with minimal RAM requirements and do not need simultaneous CRDT co-editing, built-in messaging, or AI RAG.

---

## Migrating to WikiHub

1. **Try locally in 2 minutes**: Follow [Getting Started](Getting-Started) with Docker Compose (`./scripts/run.sh`).
2. **Import existing knowledge**: Upload Confluence XML/HTML exports via **Administration → Backup** or batch-import Word, PDF, Excel, Markdown, and Google Docs via **⋯ → Import from file...** ([Backup and Migration](Backup-and-Migration)).
3. **Roll out to production**: Deploy with GHCR Docker images or the Kubernetes Helm chart ([Installation](Installation)) and review the [FAQ](FAQ).

---

<div align="center">

[← Features](Features) &nbsp;|&nbsp; [FAQ →](FAQ) &nbsp;|&nbsp; [So sánh (Tiếng Việt)](VI-So-Sanh)

</div>
