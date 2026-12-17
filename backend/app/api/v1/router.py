"""Aggregates every versioned API router under ``/api/v1``.

Feature modules register themselves here as they land; keeping the wiring in one
file makes the public surface of the monolith easy to audit.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    admin_mail,
    admin_monitor,
    admin_stats,
    ai,
    attachments,
    audit_logs,
    auth,
    backup,
    collab,
    comments,
    confluence_import,
    document_imports,
    export_render,
    graph,
    groups,
    issues,
    messages,
    meta,
    nas,
    notifications,
    pages,
    revisions,
    search,
    shares,
    site_settings,
    spaces,
    storage_admin,
    templates,
    users,
)

api_router = APIRouter()

api_router.include_router(meta.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(groups.router)
api_router.include_router(spaces.router)
api_router.include_router(pages.router)
api_router.include_router(pages.standalone_router)
api_router.include_router(pages.trash_router)
api_router.include_router(collab.router)
api_router.include_router(graph.router)
api_router.include_router(graph.global_router)
api_router.include_router(revisions.router)
api_router.include_router(comments.router)
api_router.include_router(shares.router)
api_router.include_router(shares.public_shares_router)
api_router.include_router(search.router)
api_router.include_router(attachments.router)
api_router.include_router(attachments.upload_router)
api_router.include_router(site_settings.router)
api_router.include_router(audit_logs.router)
api_router.include_router(backup.router)
api_router.include_router(confluence_import.router)
api_router.include_router(document_imports.router)
api_router.include_router(document_imports.space_router)
api_router.include_router(storage_admin.router)
api_router.include_router(admin_mail.router)
api_router.include_router(admin_mail.public_router)
api_router.include_router(notifications.router)
api_router.include_router(messages.router)
api_router.include_router(nas.router)
api_router.include_router(nas.admin_router)
api_router.include_router(nas.public_router)
api_router.include_router(issues.router)
api_router.include_router(ai.router)
api_router.include_router(admin_stats.router)
api_router.include_router(admin_monitor.router)
api_router.include_router(export_render.router)
api_router.include_router(templates.router)
api_router.include_router(templates.space_router)
api_router.include_router(templates.page_router)

# Registered in later phases:
#   groups, roles, revisions,
#   attachments, search, imports, exports
