# Permissions and Security

> Authentication, TOTP & email OTP 2FA, space/page RBAC, upload validation, messaging security, XSS boundaries, and production hardening.

**On this page:** [Access Control Model (RBAC)](#access-control-model-rbac) · [Authentication & Two-Factor (2FA)](#authentication--two-factor-2fa) · [Content & Upload Security](#content--upload-security) · [Collaborative Editing Security](#collaborative-editing-security) · [Messaging Security](#messaging-security) · [Production Hardening Checklist](#production-hardening-checklist)

## Access Control Model (RBAC)

<p align="center">
<img src="images/screenshot-permissions.png" alt="Page access dialog" width="720"><br>
<em>Per-page inheritance, Open/Restricted visibility, and user/group allow-lists.</em>
</p>

WikiHub enforces authorization server-side across reads, writes, search results, attachment downloads, exports, and AI RAG retrieval:

- **Space permissions**: Spaces are **Open** or **Restricted**. Space Owners and Admins grant permissions (`View`, `Add/Edit`, `Delete`, `Delete own`, `Restrictions`, `Move`, `Admin`) to individual users or groups.
- **Page inheritance & restrictions**: Pages inherit permissions from their parent page by default, or can narrow visibility/editing via a page-level allow-list (`View` and `Edit` restrictions cascade down to child pages).
- **Effective permissions**: Use the **Effective permissions** inspector under Space settings or **Administration → Spaces** to verify what a specific user can do without tracing groups manually. Every page footer also displays how many users and groups can read it.

## Authentication & Two-Factor (2FA)

- **Password hashing**: `Argon2id` with strength rules enforced on creation and change.
- **Sessions**: Rotating JWT refresh tokens, rate-limited login (`WIKIHUB_LOGIN_RATE_LIMIT`, default `10/minute` per address and three times that per account; browsers that signed in before have their own allowance, so strangers cannot lock an account), and per-user active session management (**Account → Sessions**). Changing a password signs out every other session of that account; an administrator's reset signs out all of them.
- **TOTP 2FA & Email OTP Fallback**: Works with Google Authenticator, Authy, 1Password, and Bitwarden. QR codes are generated locally in the browser, backed by 10 downloadable one-time recovery codes. When an account has a deliverable email and an admin SMTP mailbox is active, users can also request a one-time 6-digit email OTP at sign-in within an extended 10-minute challenge window (protected by IP/user rate limits, audit events, and mail delivery logs). Administrators can enforce 2FA for *Off*, *Administrators only*, or *Everyone* (the protected bootstrap admin remains exempt from lockout).
- **Audited impersonation**: Support impersonation displays a persistent banner and writes immutable entries to **Audit logs**.

## Content & Upload Security

- **Tiptap JSON XSS boundary**: Canonical page content is stored as structured `jsonb` validated against an explicit node/mark allowlist. HTML exports and raw HTML mode pass through `nh3` sanitization.
- **Upload validation**: Uploaded attachments are checked against configured extensions, max sizes (`max_upload_size_mb`), and **MIME + magic bytes**. SVG uploads are disallowed by default to prevent inline script execution.
- **Archive & import limits**: Backup restores verify paths, symlinks, compression ratios, and SHA-256 manifests. Document imports enforce media count (`300`), unpacked media byte limits (`100 MB`), and PDF page ceilings (`2000`).
- **Observability & redaction**: Production logs emit structured JSON with automatic redaction of passwords, tokens, secrets, keys, and cookies, plus `X-Request-ID` correlation headers.

## Collaborative Editing Security

Real-time multi-user page editing (`/api/v1/spaces/{key}/pages/{slug}/collab/ws`) validates access both at connection time and continuously throughout the session:

- **Handshake & 30-second keepalive revalidation**: Connections check JWT validity, active session state (`SessionService.require_active`), active user state (`AuthService.get_active_user`), global `collab_enabled`, active space status, and `PermissionService.can_edit_page`. Revocation switches active editors safely to read-only.
- **Impersonation guard**: Collaborative WebSocket connections and edits are blocked while an administrator is impersonating another account (`4403`), preventing unattributed synced edits.
- **Connection & payload caps**: Concurrent collaborative WebSocket connections are capped at **8 per user** and **30 per page**, with a **2 MB** frame payload ceiling and server-side validation on publish and co-author recording.

## Messaging Security

Real-time user messaging applies defense-in-depth protections alongside workspace permissions:

- **SSE stream revalidation & caps**: Live `/api/v1/messages/stream` connections periodically revalidate JWT expiry, active session state (`SessionService.require_active`), active user status, and `chat_enabled` on keepalives (emitting `auth_revoked` to stop stale clients), cap concurrent streams per user (`8`), and exclude deactivated users from live broadcasts and online presence.
- **Upload & download hardening**: Chat attachments and group photos enforce a **5 MB** ceiling (`MAX_CHAT_ATTACHMENT_BYTES`), validate raster images via magic bytes, strictly block active web content extensions (`.svg`, `.html`, `.js`, `.xml`, `.swf`), and serve downloads with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **SSRF-safe link previews & permission-checked forwards**: Background link preview fetches restrict protocols/ports (`80`/`443`), resolve and pin public IPs with `Host`/SNI verification to block DNS rebinding and private-network SSRF, and load preview images with `referrerPolicy="no-referrer"`. Forwarded messages duplicate attachments to independent S3 keys, enforce per-viewer `can_view_page` access checks on shared Wiki cards, cap pinned messages at `50` per conversation, and apply rate limits across messaging routes. Messaging APIs are blocked during admin user impersonation.

## Production Hardening Checklist

1. Set `WIKIHUB_ENV=production`.
2. Generate strong unique values for `WIKIHUB_SECRET_KEY`, `WIKIHUB_ADMIN_PASSWORD`, `WIKIHUB_ONLYOFFICE_JWT_SECRET`, `POSTGRES_PASSWORD`, and `MINIO_ROOT_PASSWORD` with the matching `WIKIHUB_S3_SECRET_ACCESS_KEY`. In production the backend refuses to start with the example values of the ONLYOFFICE and storage secrets.
3. Terminate TLS in front of WikiHub (reverse proxy or Kubernetes Ingress with `tls.enabled=true`) and set `WIKIHUB_PUBLIC_URL` and `WIKIHUB_CORS_ORIGINS` to your HTTPS origin.
4. Set `WIKIHUB_SECURE_COOKIES=true` when serving over HTTPS.
5. Enforce 2FA for administrators (or everyone) under **Administration → Settings**.
6. Tell WikiHub which proxies to believe with `WIKIHUB_TRUSTED_PROXIES`, so sign-in limits and audit logs use each visitor's own address. The compose files already trust the `frontend` container; when nginx or another proxy sits in front of it, use `frontend,<that proxy's address>`. On Kubernetes set `config.trustedProxies` to the pod range.
7. Leave PostgreSQL, Redis and the MinIO console bound to `127.0.0.1`, as the compose files do. Redis has no password, and write access to it is enough to run code in the worker.
8. Configure scheduled automated backups onto a separate persistent disk/PVC.

---

<div align="center">

[← Backup and Migration](Backup-and-Migration) &nbsp;|&nbsp; [Development →](Development)

</div>
