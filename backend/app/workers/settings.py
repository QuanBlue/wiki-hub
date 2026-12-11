"""Background worker definition.

Run with::

    arq app.workers.settings.WorkerSettings

The worker shares the backend image and codebase — it is the same modular
monolith invoked with a different entrypoint, not a separate service.
"""

from __future__ import annotations

from typing import Any, ClassVar

from arq import cron, func
from arq.connections import RedisSettings

from app.core.config import settings
from app.core.logging import configure_logging, get_logger
from app.db.session import dispose_engine
from app.workers.tasks import (
    build_page_graph,
    check_admin_mailboxes,
    check_ai_connections,
    check_seasonal_theme_reminders,
    cleanup_stale_collab_states,
    extract_attachment_texts,
    index_search_pages,
    keep_ollama_running,
    install_ollama,
    ping,
    purge_expired_trash,
    purge_unanswered_questions,
    reap_backup_jobs,
    schedule_automated_backup,
    run_backup_job,
    run_confluence_import,
    run_document_import,
)

logger = get_logger(__name__)

#: Ceiling for the two jobs that legitimately run for hours: a full Confluence
#: site import (download tens of GB, then upload every attachment) and a full
#: backup restore. The worker-wide default below is far too short for them -
#: at one hour, importing every space of a 26GB export was cancelled part way
#: through the attachments phase, so the pages existed but never got linked
#: to their files, while importing a single space always finished in time.
LONG_RUNNING_JOB_TIMEOUT_SECONDS = 24 * 3600
#: A batch of documents with each page reviewed and translated is many model calls per file.
DOCUMENT_IMPORT_JOB_TIMEOUT_SECONDS = 4 * 3600


def redis_settings() -> RedisSettings:
    return RedisSettings.from_dsn(settings.redis_url)


async def startup(ctx: dict[str, Any]) -> None:
    configure_logging()
    logger.info("worker_startup", environment=str(settings.env))
    # A restart is the most common way an export job is orphaned - whatever
    # this worker was running a moment ago is gone. Sweep immediately instead
    # of leaving the operator waiting for the first scheduled pass. Never let
    # this stop the worker from coming up: housekeeping failing (the database
    # may not be reachable yet at boot) must not cost us a job consumer.
    try:
        await reap_backup_jobs(ctx, every_running_job=True)
    except Exception:  # noqa: BLE001 - startup housekeeping is strictly best-effort
        logger.warning("backup_job_reap_on_startup_failed", exc_info=True)


async def shutdown(ctx: dict[str, Any]) -> None:
    await dispose_engine()
    logger.info("worker_shutdown")


class WorkerSettings:
    """arq entrypoint. Task functions are registered here as phases land."""

    functions: ClassVar[list[Any]] = [
        ping,
        func(run_confluence_import, timeout=LONG_RUNNING_JOB_TIMEOUT_SECONDS),
        func(run_backup_job, timeout=LONG_RUNNING_JOB_TIMEOUT_SECONDS),
        func(run_document_import, timeout=DOCUMENT_IMPORT_JOB_TIMEOUT_SECONDS),
        func(install_ollama, timeout=LONG_RUNNING_JOB_TIMEOUT_SECONDS),
        schedule_automated_backup,
    ]
    cron_jobs: ClassVar[list[Any]] = [
        # Every minute: bounds how long a stuck export can hold the UI hostage
        # when a worker dies without restarting (so `on_startup` never runs).
        cron(reap_backup_jobs, second=0, run_at_startup=False),
        cron(schedule_automated_backup, second=10, run_at_startup=False),
        # Keeps the semantic-search index current (a no-op until an embedding
        # model is configured).
        cron(index_search_pages, second=40, run_at_startup=False),
        # Brings the self-hosted Ollama back after Docker or the machine restarted.
        cron(keep_ollama_running, second=15, run_at_startup=True),
        # Keeps the knowledge graph (which pages relate to which) current; needs no AI.
        cron(build_page_graph, second=25, run_at_startup=False),
        # Reads the words inside files attached to pages, for search and the assistant.
        cron(extract_attachment_texts, second=5, run_at_startup=False),
        # Every five minutes: refresh each AI connection's Working/Failing status.
        cron(check_ai_connections, minute=set(range(0, 60, 5)), second=50, run_at_startup=False),
        # Hourly. Mailbox passwords expire on the mail provider's schedule, so
        # this is what turns "a request silently failed to arrive" into a
        # banner in front of the mailbox's owner.
        cron(check_admin_mailboxes, minute=0, second=20, run_at_startup=False),
        # Daily, at night: pages past the Trash's retention period go for good.
        cron(purge_expired_trash, hour=3, minute=15, second=0, run_at_startup=False),
        # Daily: unanswered questions, and who asked them, are kept 90 days at most.
        cron(purge_unanswered_questions, hour=3, minute=25, second=0, run_at_startup=False),
        # Daily at 01:00 UTC (08:00 UTC+7): remind admins about upcoming seasonal events.
        cron(check_seasonal_theme_reminders, hour=1, minute=0, second=0, run_at_startup=False),
        # Daily: clean up published, idle Yjs snapshots older than 7 days.
        cron(cleanup_stale_collab_states, hour=3, minute=35, second=0, run_at_startup=False),
    ]
    redis_settings = redis_settings()
    on_startup = startup
    on_shutdown = shutdown
    max_jobs = 5
    job_timeout = 3600  # default for short jobs; long ones set their own via `func(...)` above
    keep_result = 3600
    # Heartbeat written to Redis; the container healthcheck reads it via
    # `arq ... --check`, so keep it well below the 30s probe interval.
    health_check_interval = 10
