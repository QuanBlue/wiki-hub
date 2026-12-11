<div align="center">

<img src="images/logo.svg" alt="WikiHub logo" width="96">

<h1>WikiHub</h1>

<p><b>The open-source, self-hosted alternative to Confluence and Notion.</b></p>

<p>
<a href="https://github.com/QuanBlue/wiki-hub/releases/latest"><img src="https://img.shields.io/github/v/release/QuanBlue/wiki-hub" alt="Latest release"></a>
<a href="https://github.com/QuanBlue/wiki-hub/blob/master/LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-0a64d8" alt="License: Apache-2.0"></a>
<a href="https://artifacthub.io/packages/helm/wiki-hub/wiki-hub"><img src="https://img.shields.io/endpoint?url=https://artifacthub.io/badge/repository/wiki-hub" alt="Artifact Hub"></a>
<a href="https://github.com/QuanBlue/wiki-hub/actions/workflows/release-images.yml"><img src="https://github.com/QuanBlue/wiki-hub/actions/workflows/release-images.yml/badge.svg?branch=master" alt="Release images workflow"></a>
</p>

<p><b>English</b> &nbsp;·&nbsp; <a href="VI-Trang-Chu"><b>Tiếng Việt</b></a></p>

<p><a href="Features"><b>Features</b></a> &nbsp;·&nbsp; <a href="Getting-Started"><b>Quick Start</b></a> &nbsp;·&nbsp; <a href="Installation"><b>Install (Docker &amp; Helm)</b></a> &nbsp;·&nbsp; <a href="Configuration"><b>Configure</b></a> &nbsp;·&nbsp; <a href="AI-Assistant-and-RAG"><b>AI &amp; RAG</b></a> &nbsp;·&nbsp; <a href="Permissions-and-Security"><b>Security</b></a></p>

<img src="images/demo-editor.gif" alt="WikiHub demo: sign in, open a space and page, edit with the slash menu, and save" width="800">

</div>

WikiHub is a modular, self-hosted documentation platform built with Python (FastAPI, WebSockets, `pycrdt`), Next.js 16 (`Yjs`), PostgreSQL (`pgvector`), Redis (`arq`), and S3/MinIO. Your team's knowledge stays on your own infrastructure with no per-seat licensing or vendor lock-in.

## Why WikiHub

<table>
<tr>
<td width="33%" valign="top">
<h4>Organised in Spaces &amp; Trees</h4>
Nested page trees with drag-and-drop moves, 18 built-in EN/VI templates, favorites, pins, and Trash recovery.
</td>
<td width="33%" valign="top">
<h4>Real-Time Co-Editing &amp; History</h4>
Yjs CRDT collaborative editing with live colour-coded cursors, Jump to cursor, shared live drafts → Publish with co-author tracking, Tiptap 3 WYSIWYG, and append-only revisions.
</td>
<td width="33%" valign="top">
<h4>First-class Confluence Migration</h4>
Resumable chunked import of Confluence XML and HTML space exports, plus offline export to Markdown/HTML ZIP, PDF, and Word.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h4>Fine-grained Access Control</h4>
Open or Restricted spaces, group/user grants, page-level inheritance, Effective Permissions checker, Argon2id, and TOTP &amp; email OTP 2FA.
</td>
<td width="33%" valign="top">
<h4>Optional AI Assistant &amp; RAG</h4>
BYO OpenAI-compatible endpoint or self-hosted Ollama for cited Q&amp;A, streaming chat, hybrid search, and knowledge graph links.
</td>
<td width="33%" valign="top">
<h4>Deploy Anywhere</h4>
One-command Docker Compose, prebuilt GHCR images, or the Kubernetes Helm chart on Artifact Hub.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h4>Real-Time Team Messaging</h4>
1-on-1 and group chat from the top bar, floating dock, or <code>/messages</code> — with polls, full searchable emoji picker, in-chat Wiki quick view, <code>@mentions</code>, OS desktop alerts, and 14 flat SVG themes.
</td>
<td width="33%" valign="top">
<h4>Search, Knowledge Graph &amp; Slides</h4>
<code>Ctrl</code>/<code>⌘</code>+<code>K</code> title-first EN/VI search (separating <em>Found in page content</em>), interactive space knowledge maps, Content Health reports, and <code>:present</code> slides.
</td>
<td width="33%" valign="top">
<h4>Bilingual EN/VI &amp; Branding</h4>
Instant EN/VI switching, custom colour palettes &amp; logos, editable sign-in pages, 26 welcome effects, and 35+ seasonal festivals.
</td>
</tr>
</table>

## Screenshots

<table>
<tr>
<td width="50%" align="center" valign="top">
<img src="images/screenshot-page.png" alt="Rendered wiki page"><br>
<em>Page view with tree navigation and actions</em>
</td>
<td width="50%" align="center" valign="top">
<img src="images/screenshot-search.png" alt="Global search"><br>
<em>Ctrl/⌘+K accent-insensitive search &amp; commands</em>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
<img src="images/screenshot-collab.png" alt="Real-time collaborative editing with live cursors"><br>
<em>Real-time Yjs co-editing with colour-coded cursors &amp; presence</em>
</td>
<td width="50%" align="center" valign="top">
<img src="images/screenshot-messages.png" alt="Real-time team messaging workspace"><br>
<em>Team messaging with polls, Wiki cards &amp; flat SVG themes</em>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
<img src="images/screenshot-permissions.png" alt="Page permissions"><br>
<em>Granular space and page permissions</em>
</td>
<td width="50%" align="center" valign="top">
<img src="images/screenshot-festival-home.png" alt="Festival home"><br>
<em>Custom branding, welcome effects &amp; seasonal themes</em>
</td>
</tr>
</table>

## Where to next

| I want to | English | Tiếng Việt |
|---|---|---|
| Explore every feature | [Features](Features) | [Trang chủ](VI-Trang-Chu) |
| Collaborate in real time on Wiki pages | [Real-Time Collaborative Editing](Features#real-time-collaborative-editing) | [Spaces &amp; Cộng tác trên trang](VI-Huong-Dan-Su-Dung#spaces--cộng-tác-trên-trang) |
| Use real-time 1-on-1 &amp; group messaging | [Real-Time Team Messaging](Features#real-time-team-messaging) | [Nhắn tin trực tiếp &amp; Nhóm chat](VI-Huong-Dan-Su-Dung#nhắn-tin-trực-tiếp--nhóm-chat) |
| Run WikiHub locally in 2 minutes | [Getting Started](Getting-Started) | [Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung) |
| Deploy with Docker Compose or Kubernetes Helm | [Installation](Installation) | [Quản trị &amp; Triển khai](VI-Quan-Tri-va-Trien-Khai) |
| Set environment variables &amp; secrets | [Configuration](Configuration) | [Quản trị &amp; Triển khai](VI-Quan-Tri-va-Trien-Khai) |
| Connect an AI model, Ollama &amp; RAG | [AI Assistant and RAG](AI-Assistant-and-RAG) | [Hướng dẫn sử dụng](VI-Huong-Dan-Su-Dung) |
| Operate users, backups, server monitor &amp; branding | [Admin Console](Admin-Console) · [Backup and Migration](Backup-and-Migration) | [Quản trị &amp; Triển khai](VI-Quan-Tri-va-Trien-Khai) |
| Understand RBAC, 2FA &amp; hardening | [Permissions and Security](Permissions-and-Security) | [Quản trị &amp; Triển khai](VI-Quan-Tri-va-Trien-Khai) |
| Build, test &amp; understand CI/CD | [Development](Development) | — |
| See releases &amp; how releases are cut | [Releases](Releases) | — |

---

<div align="center">

[Features →](Features)

</div>
