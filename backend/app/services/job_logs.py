"""Shared reads over a job's stored narration (`ImportLog` / `BackupJobLog`).

The two log tables have the same shape on purpose, so the history endpoints for
Confluence imports and WikiHub restores share these helpers instead of each
growing its own copy.
"""

from __future__ import annotations

import re
import uuid
from collections.abc import Iterable
from datetime import UTC
from typing import Any, Literal

from sqlalchemy import Select, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

LogLevelFilter = Literal["warning", "error"]
LogOrder = Literal["asc", "desc"]

MAX_ERROR_LENGTH = 300
_DRIVER_PREFIX = re.compile(r"^(?:\([\w.]+\)\s*)?(?:<class '[^']+'>:\s*)?")
_FAILED_OBJECT = re.compile(r"^could not [^\"]*\"[^\"]*\":\s*")


def concise_error(error: BaseException | str) -> str:
    """The point of a failure, without the driver and SQL wrapping around it.

    A database error arrives as `(sqlalchemy...Error) <class '...DiskFullError'>:
    could not extend file "base/1/2": No space left on device HINT: ... [SQL:
    INSERT ... thousands of parameters] (Background on this error at: ...)`.
    The operator needs "No space left on device HINT: Check free disk space".
    """
    text = str(error)
    text = text.split("[SQL:", 1)[0].split("(Background on this error", 1)[0]
    text = _DRIVER_PREFIX.sub("", " ".join(text.split()))
    text = _FAILED_OBJECT.sub("", text).strip()
    if len(text) > MAX_ERROR_LENGTH:
        text = text[: MAX_ERROR_LENGTH - 1].rstrip() + "…"
    return text or "Unknown error"


async def problem_counts(
    session: AsyncSession, log_model: type[Any], job_ids: Iterable[uuid.UUID]
) -> dict[uuid.UUID, tuple[int, int]]:
    """`{job_id: (warnings, errors)}` for many jobs in one grouped query.

    Jobs with no such lines are simply absent; callers default them to (0, 0).
    """
    ids = list(job_ids)
    if not ids:
        return {}
    rows = await session.execute(
        select(
            log_model.job_id,
            func.count(case((log_model.level == "warning", 1))),
            func.count(case((log_model.level == "error", 1))),
        )
        .where(log_model.job_id.in_(ids))
        .group_by(log_model.job_id)
    )
    return {job_id: (int(warnings), int(errors)) for job_id, warnings, errors in rows.all()}


def job_logs_query(
    log_model: type[Any],
    job_id: uuid.UUID,
    *,
    level: LogLevelFilter | None = None,
    order: LogOrder = "desc",
) -> Select[Any]:
    """One job's lines, optionally only one level, in a stable order."""
    query = select(log_model).where(log_model.job_id == job_id)
    if level is not None:
        query = query.where(log_model.level == level)
    if order == "asc":
        return query.order_by(log_model.created_at.asc(), log_model.id.asc())
    return query.order_by(log_model.created_at.desc(), log_model.id.desc())


def format_log_line(entry: Any) -> str:
    """One plain-text line: `2026-09-24T18:51:23+00:00 WARNING attachments file.pdf: message`.

    The time is shown in the server's timezone (``TZ``) with its offset; the
    stored value stays UTC.
    """
    label = f" {entry.entity_label}:" if entry.entity_label else ""
    created_at = entry.created_at
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=UTC)
    return (
        f"{created_at.astimezone().isoformat()} {entry.level.upper()} {entry.phase}{label} "
        f"{entry.message}"
    )
