# Backup and Migration

> Full-instance backups, scheduled automated backups, safe preview-before-restore, Confluence space migration, and offline exports.

**On this page:** [WikiHub Full Backups](#wikihub-full-backups) · [Automated Scheduled Backups](#automated-scheduled-backups) · [Restoring Safely](#restoring-safely) · [Confluence Migration](#confluence-migration) · [Batch Document Import & Offline Export](#batch-document-import--offline-export)

Open **Administration → Backup** (`:backup`) for instance-level backup, restore, and migration operations.

<p align="center">
<img src="images/screenshot-backup.png" alt="Administration Backup and migration view" width="720"><br>
<em>Backup &amp; migration console with full ZIP backup, restore, and scheduled runs.</em>
</p>

## WikiHub Full Backups

A **Full WikiHub Backup (`.zip`)** packages:
- Users, groups, spaces, hierarchical pages, and immutable page revisions
- Page templates, labels, comments, space/page permissions, and site settings
- Attachments and internal avatar files stored in S3/MinIO

Password hashes and encrypted 2FA secrets are **excluded by default** and must be explicitly opted into only when performing a full server migration. AI API keys are never included in backups.

## Automated Scheduled Backups

Under **Automatic backups**:
- Enable a recurring schedule (every *N* days at a configured start time and timezone) with a configurable retention count.
- Trigger **Run now** at any time or inspect **Run history** and logs.
- Backups are written inside the container to `WIKIHUB_AUTOMATED_BACKUP_DIRECTORY` (`/backups`), backed by `./data/automated-backups` in Docker Compose or the `backups` PVC in Kubernetes.

## Restoring Safely

Before applying a legacy JSON or full ZIP backup, always **Preview** first:
- WikiHub verifies ZIP path safety (no traversal or symlinks), duplicate entries, compression ratio limits, manifest integrity, and SHA-256 checksums.
- Existing users and spaces are skipped by default to prevent accidental data loss.
- For conflicting spaces in a full ZIP backup, an administrator can explicitly opt to overwrite page content, revisions, restrictions, and attachments while keeping destination space metadata, members, and permissions intact.

## Confluence Migration

Import real **Confluence XML or HTML space exports** into structured WikiHub Spaces and Pages:
1. Upload the archive using WikiHub's **chunked, resumable multipart upload** (page refresh/navigation warns while active, and scanned archives can be resumed if you return to the Backup screen later).
2. Review detected spaces and resolve key/name conflicts.
3. Start the background `arq` job and monitor live progress, converted pages, attached files, and any unsupported Confluence macros in the job report.

WikiHub also supports **Confluence Data Center 8.x / 9.x XML export** for exporting spaces out of WikiHub.

## Batch Document Import & Offline Export

From any page (or Home), open **⋯ → Import from file...**:
- Batch import up to 20 files at once: `.docx`, `.pdf`, `.xlsx`, `.csv`, `.html`, `.md`, `.epub`, `.odt`, `.rtf`, or shared Google Docs/Sheets URLs.
- Optionally enable **Review with AI after importing** and **Translate with AI** (`EN`/`VI`).

From any page or space, export offline copies:
- **Page / Subtree / Space / Instance ZIP**: Markdown or HTML bundles with relative assets
- **PDF**: Pixel-faithful capture rendered via headless Chromium (`/print` route)
- **Word (`.docx`)**: Converted via Pandoc

---

<div align="center">

[← Admin Console](Admin-Console) &nbsp;|&nbsp; [Permissions and Security →](Permissions-and-Security)

</div>
