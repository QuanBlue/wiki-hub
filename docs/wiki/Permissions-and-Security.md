# Permissions and Security

> Authentication, TOTP 2FA, space/page RBAC, upload validation, XSS boundaries, and production hardening.

**On this page:** [Access Control Model (RBAC)](#access-control-model-rbac) · [Authentication & Two-Factor (2FA)](#authentication--two-factor-2fa) · [Content & Upload Security](#content--upload-security) · [Production Hardening Checklist](#production-hardening-checklist)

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
- **Sessions**: Rotating JWT refresh tokens, rate-limited login (`WIKIHUB_LOGIN_RATE_LIMIT`, default `10/minute`), and per-user active session management (**Account → Sessions**).
- **TOTP 2FA**: Works with Google Authenticator, Authy, 1Password, and Bitwarden. QR codes are generated locally in the browser, backed by 10 downloadable one-time recovery codes. Administrators can enforce 2FA for *Off*, *Administrators only*, or *Everyone* (the protected bootstrap admin remains exempt from lockout).
- **Audited impersonation**: Support impersonation displays a persistent banner and writes immutable entries to **Audit logs**.

## Content & Upload Security

- **Tiptap JSON XSS boundary**: Canonical page content is stored as structured `jsonb` validated against an explicit node/mark allowlist. HTML exports and raw HTML mode pass through `nh3` sanitization.
- **Upload validation**: Uploaded attachments are checked against configured extensions, max sizes (`max_upload_size_mb`), and **MIME + magic bytes**. SVG uploads are disallowed by default to prevent inline script execution.
- **Archive & import limits**: Backup restores verify paths, symlinks, compression ratios, and SHA-256 manifests. Document imports enforce media count (`300`), unpacked media byte limits (`100 MB`), and PDF page ceilings (`2000`).
- **Observability & redaction**: Production logs emit structured JSON with automatic redaction of passwords, tokens, secrets, keys, and cookies, plus `X-Request-ID` correlation headers.

## Production Hardening Checklist

1. Set `WIKIHUB_ENV=production`.
2. Generate strong unique values for `WIKIHUB_SECRET_KEY`, `WIKIHUB_ADMIN_PASSWORD`, and (if used) `WIKIHUB_ONLYOFFICE_JWT_SECRET`.
3. Terminate TLS in front of WikiHub (reverse proxy or Kubernetes Ingress with `tls.enabled=true`) and set `WIKIHUB_PUBLIC_URL` and `WIKIHUB_CORS_ORIGINS` to your HTTPS origin.
4. Set `WIKIHUB_SECURE_COOKIES=true` when serving over HTTPS.
5. Enforce 2FA for administrators (or everyone) under **Administration → Settings**.
6. Configure scheduled automated backups onto a separate persistent disk/PVC.

---

<div align="center">

[← Backup and Migration](Backup-and-Migration) &nbsp;|&nbsp; [Development →](Development)

</div>
