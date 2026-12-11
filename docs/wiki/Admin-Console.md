# Admin Console

> Managing users, groups, spaces, site settings, branding, seasonal themes, SMTP mail, storage, server monitoring, and analytics.

**On this page:** [Users, Groups & Impersonation](#users-groups--impersonation) · [Spaces & Global Templates](#spaces--global-templates) · [Settings, Branding & Announcements](#settings-branding--announcements) · [Seasonal Effects & Welcome Themes](#seasonal-effects--welcome-themes) · [Server Monitor, Statistics, Mail & Storage](#server-monitor-statistics-mail--storage)

Open Administration from the sidebar or via `Ctrl`/`⌘`+`K` commands (`:users`, `:groups`, `:manage-spaces`, `:stats`, `:server`, `:settings`, `:backup`, `:storage`, `:mail`, `:ai`).

## Users, Groups & Impersonation

- **Users** (`:users`): Create, activate, disable, edit, or reset passwords for accounts, inspect TOTP 2FA status, and **Reset 2FA** (logged in Audit logs) if someone loses their authenticator device. The protected bootstrap admin (`WIKIHUB_ADMIN_USERNAME`) cannot be deleted, deactivated, or modified via the API.
- **Groups** (`:groups`): Organize users into groups and assign space/page permissions by group instead of individual accounts.
- **Impersonation**: Administrators can temporarily view the workspace as another user for troubleshooting. A clear banner stays visible and every impersonation start/stop is written to the **Audit log**.

## Spaces & Global Templates

- **Spaces** (`:manage-spaces`): Create, archive, or delete spaces, review membership, and run the **Effective permissions** checker to see exactly what any user can do on a space or page.
- **Templates**: Manage workspace-wide page templates available to every space alongside WikiHub's 18 built-in EN/VI templates.

## Settings, Branding & Announcements

<p align="center">
<img src="images/screenshot-theme.png" alt="Theme and branding settings" width="720"><br>
<em>Custom brand colour presets, hex picker, logo upload, and live preview.</em>
</p>

Under **Administration → Settings**:
- **Theme & Branding**: Choose curated palettes or a custom hex colour, upload a custom SVG/image logo, set default page typography, and preview before saving.
- **General & Sessions**: Site name, session lifetime, upload/archive size limits, allowed attachment extensions, the global **Real-time Collaborative Editing (`collab_enabled`)** toggle (switching it off immediately returns active sessions to single-editor mode; collaborative editing is also disabled while impersonating), the global **User messaging (`chat_enabled`)** toggle, and **2FA enforcement policy** (*Off*, *Administrators only*, or *Everyone*) paired with optional SMTP email OTP fallback.
- **Sign-in page**: Customize the headline, description, three feature blurbs, footer, and illustration separately in English and Tiếng Việt with live preview.
- **System Announcement**: Publish a scheduled top banner (*Information*, *Warning*, *Critical*, or *Completed*) with optional user dismissal.

## Seasonal Effects & Welcome Themes

<p align="center">
<img src="images/screenshot-festival-home.png" alt="Seasonal festival theme on Home" width="720"><br>
<em>Automatic or manual seasonal packs decorate Home, the top bar, and the sign-in screen.</em>
</p>

- **Seasonal Effects**: Choose *Off*, *Automatic schedule* (35+ solar and lunar Vietnamese and international holidays), or *Manual override*, with a scaled preview of Home and the sign-in page before enabling.
- Users can also customize their own profile **Welcome effect** (26 themes) and **Personal status** from the account menu.

## Server Monitor, Statistics, Mail & Storage

- **Server** (`:server`): Read-only host metrics (CPU load, memory, swap, disk, uptime) and WikiHub container health, resource usage, and credential-redacted logs.
- **Statistics** (`:stats`): 7/30/90-day activity trends, active users, page views, top spaces/pages, and per-user/per-feature AI token consumption.
- **Mail** (`:mail`): Configure outbound SMTP mailboxes (passwords encrypted via Fernet), review delivery logs (including 2FA email OTP sends), manage contact-admin inbox requests, and send workspace broadcasts.
- **Storage** (`:storage`): Browse S3/MinIO bucket objects (including tracked `chat_attachment` and `chat_avatar` uploads), preview safe files, generate presigned links, and clean up orphaned objects.

---

<div align="center">

[← AI Assistant and RAG](AI-Assistant-and-RAG) &nbsp;|&nbsp; [Backup and Migration →](Backup-and-Migration)

</div>
