import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, Mock

import pytest
from sqlalchemy.exc import MissingGreenlet

from app.models.backup_job import BackupJob, BackupJobLog
from app.modules.backup import jobs as jobs_module
from app.modules.backup.jobs import (
    create_export_job,
    create_import_job,
    reap_abandoned_export_jobs,
    run_backup_job,
)
from app.modules.backup.service import STALE_JOB_AFTER, ExportCancelled
from app.schemas.backup import ImportReport


@pytest.mark.asyncio
async def test_create_export_job():
    session = AsyncMock()
    user_id = uuid.uuid4()

    with pytest.raises(ValueError, match="Unknown backup export type"):
        await create_export_job(session, actor_id=user_id, kind="invalid")

    with pytest.raises(ValueError, match="Confluence Data Center compatibility profile is required"):
        await create_export_job(session, actor_id=user_id, kind="confluence_export")

    job = await create_export_job(session, actor_id=user_id, kind="full_export")
    assert job.kind == "full_export"

    job2 = await create_export_job(session, actor_id=user_id, kind="confluence_export", confluence_profile="dc-8")
    assert job2.kind == "confluence_export"


@pytest.mark.asyncio
async def test_create_export_job_names_an_automated_export_immediately():
    # The history table used to have nothing to show for a scheduled backup
    # until it finished - or, for one cancelled mid-run, ever - and fell back
    # to a bare timestamp instead. The name is a pure function of
    # `created_at`, so this is set right away rather than waiting for the
    # export to actually produce a file.
    session = AsyncMock()
    created = datetime(2026, 9, 7, 14, 30, 5, tzinfo=UTC)

    async def fake_refresh(obj: object) -> None:
        if getattr(obj, "created_at", None) is None:
            obj.created_at = created  # type: ignore[attr-defined]

    session.refresh = AsyncMock(side_effect=fake_refresh)

    job = await create_export_job(
        session, actor_id=None, kind="full_export", automated=True
    )

    assert job.output_filename == "wikihub-auto-backup-07092026-143005.zip"
    # Distinct from `local_filename`, which means "a file exists on disk
    # under this name" and must stay unset until the export actually writes
    # one - `run_backup_job` is what sets that, once it's actually true.
    assert job.local_filename is None


@pytest.mark.asyncio
async def test_create_export_job_leaves_a_manual_export_unnamed() -> None:
    session = AsyncMock()
    session.refresh = AsyncMock(
        side_effect=lambda obj: setattr(obj, "created_at", datetime(2026, 9, 7, tzinfo=UTC))
    )

    job = await create_export_job(session, actor_id=None, kind="full_export")

    assert job.output_filename is None


@pytest.mark.asyncio
async def test_create_export_job_skips_naming_when_created_at_is_unknown() -> None:
    # A session mocked out entirely (as every other test in this file uses)
    # never actually populates `created_at` - it is a bare `server_default`,
    # nothing Python-side sets it - so `refresh()` here is a no-op and it
    # stays `None`. The naming guard must not blow up trying to format that;
    # a real request always has a real timestamp by this point.
    session = AsyncMock()

    job = await create_export_job(
        session, actor_id=None, kind="full_export", automated=True
    )

    assert job.output_filename is None


@pytest.mark.asyncio
async def test_create_import_job():
    session = AsyncMock()
    user_id = uuid.uuid4()
    archive_id = uuid.uuid4()

    # Unknown archive.
    session.get.return_value = None
    with pytest.raises(ValueError, match="Unknown backup archive"):
        await create_import_job(session, actor_id=user_id, archive_id=archive_id)

    # Archive still mid-upload - nothing to restore yet.
    archive = Mock(status="uploading")
    session.get.return_value = archive
    with pytest.raises(ValueError, match="has not finished uploading"):
        await create_import_job(session, actor_id=user_id, archive_id=archive_id)

    # A scanned archive is ready.
    archive.status = "scanned"
    job = await create_import_job(
        session,
        actor_id=user_id,
        archive_id=archive_id,
        overwrite_space_keys=["ENG"],
        space_keys=["ENG", "SALES"],
    )
    assert job.kind == "full_import"
    assert job.archive_id == archive_id
    assert job.overwrite_space_keys == ["ENG"]
    assert job.space_keys == ["ENG", "SALES"]
    assert job.status == "queued"

    # An already-uploaded (not yet scanned) archive is also accepted.
    archive.status = "uploaded"
    job2 = await create_import_job(session, actor_id=user_id, archive_id=archive_id)
    assert job2.space_keys == []
    assert job2.overwrite_space_keys == []


@pytest.mark.asyncio
async def test_create_export_job_rejects_unknown_space_keys():
    session = AsyncMock()
    user_id = uuid.uuid4()

    m_res = Mock()
    m_res.scalars.return_value = ["ENG"]
    session.execute.return_value = m_res

    with pytest.raises(ValueError, match="Unknown space key"):
        await create_export_job(
            session, actor_id=user_id, kind="full_export", space_keys=["ENG", "GHOST"]
        )

    # A fully-known scope is accepted and stored as given.
    job = await create_export_job(
        session, actor_id=user_id, kind="full_export", space_keys=["ENG"]
    )
    assert job.space_keys == ["ENG"]

    # Empty scope ("all spaces") never triggers the lookup, so it's accepted
    # even though session.execute is still stubbed to only know "ENG".
    job_all = await create_export_job(session, actor_id=user_id, kind="full_export")
    assert job_all.space_keys == []


@pytest.mark.asyncio
async def test_run_backup_job_complete(monkeypatch):
    session = AsyncMock()
    storage = AsyncMock()
    job_id = uuid.uuid4()

    # 1. Job not found
    session.get.return_value = None
    await run_backup_job(session, storage, job_id)

    # 2. Cancelled job
    job = BackupJob(id=job_id, kind="full_export", status="queued", cancel_requested=True, created_at=datetime.now(UTC))
    session.get.return_value = job
    await run_backup_job(session, storage, job_id)
    assert job.status == "cancelled"

    # 3. Full export - also asserts job.space_keys reaches export_full_package.
    job = BackupJob(
        id=job_id,
        kind="full_export",
        status="queued",
        cancel_requested=False,
        created_at=datetime.now(UTC),
        space_keys=["ENG"],
    )
    session.get.return_value = job

    captured_space_keys = []

    async def mock_export(self, path, storage, include_credentials=False, space_keys=None, job=None):
        captured_space_keys.append(space_keys)
        with open(path, "w") as f:
            f.write("test")
        return {"counts": {"pages": 1}}

    monkeypatch.setattr("app.modules.backup.jobs.BackupService.export_full_package", mock_export)
    await run_backup_job(session, storage, job_id)
    assert job.status == "complete"
    assert job.counters == {"pages": 1}
    assert captured_space_keys == [["ENG"]]
    # Regression coverage: a `checkpoint_backup_job()` call after these were
    # set used to discard them before they were ever flushed (`autoflush` is
    # off on this session) - the job finished "complete" with no file a
    # download link could ever point at.
    assert job.output_key and job.output_filename

    # 4. Confluence export
    job = BackupJob(id=job_id, kind="confluence_export", status="queued", cancel_requested=False, created_at=datetime.now(UTC), confluence_profile="dc-8", space_keys=["TEST"])
    session.get.return_value = job

    async def mock_conf_export(path, storage, *, profile, spaces, pages, attachments, **_kwargs):
        with open(path, "w") as f:
            f.write("test")

    monkeypatch.setattr("app.modules.backup.jobs.write_confluence_dc_export", mock_conf_export)

    m_res = Mock()
    m_res.scalars.return_value = []
    session.execute.return_value = m_res

    await run_backup_job(session, storage, job_id)
    assert job.status == "complete"
    assert job.counters == {"spaces": 0}

    # 5. Cancelled during execution
    job = BackupJob(id=job_id, kind="full_export", status="queued", cancel_requested=False, created_at=datetime.now(UTC))
    session.get.return_value = job
    async def mock_export_cancel(self, path, storage, include_credentials=False, space_keys=None, job=None):
        job.cancel_requested = True
        return {"counts": {}}
    monkeypatch.setattr("app.modules.backup.jobs.BackupService.export_full_package", mock_export_cancel)
    await run_backup_job(session, storage, job_id)
    assert job.status == "cancelled"

    # 6. Unknown job
    job = BackupJob(id=job_id, kind="unknown", status="queued", cancel_requested=False, created_at=datetime.now(UTC))
    session.get.return_value = job
    with pytest.raises(ValueError, match="Unknown backup job"):
        await run_backup_job(session, storage, job_id)


@pytest.mark.asyncio
async def test_run_backup_job_lands_on_failed_when_the_automated_directory_is_unavailable(monkeypatch):
    """Regression: this check used to run *before* the try/except below it.

    An automated job whose configured directory disappears (unmounted,
    removed) raised straight out of `run_backup_job` uncaught - the row was
    already committed to "running" moments earlier and nothing ever set it
    to "failed", leaving the schedule showing a job stuck "running" forever
    with no error to explain why.
    """
    session = AsyncMock()
    storage = AsyncMock()
    job_id = uuid.uuid4()
    job = BackupJob(
        id=job_id, kind="full_export", status="queued", cancel_requested=False,
        created_at=datetime.now(UTC), automated=True,
    )
    session.get.return_value = job

    monkeypatch.setattr(
        "app.modules.backup.automated.configured_directory", AsyncMock(return_value=None)
    )

    with pytest.raises(ValueError, match="not configured or available"):
        await run_backup_job(session, storage, job_id)
    assert job.status == "failed"
    assert job.error and "not configured or available" in job.error


def _restore_job(**overrides):
    defaults = dict(
        id=uuid.uuid4(),
        kind="full_import",
        status="queued",
        phase="queued",
        counters={},
        cancel_requested=False,
        created_at=datetime.now(UTC),
        archive_id=uuid.uuid4(),
        overwrite_space_keys=[],
        space_keys=[],
    )
    return BackupJob(**{**defaults, **overrides})


@pytest.mark.asyncio
async def test_run_backup_job_full_import_downloads_then_restores(monkeypatch):
    """A restore job downloads its already-uploaded archive, applies it, and
    stores the resulting `ImportReport` on `job.result` - the piece the old
    synchronous `/backup/import-zip` endpoint used to hand back directly in
    its HTTP response."""
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job()
    archive = Mock(object_key="backups/imports/x/file.zip", size_bytes=1000)

    def get_side_effect(model, _pk):
        return job if model is BackupJob else archive

    session.get.side_effect = get_side_effect

    captured = {}

    async def mock_restore(self, path, storage, *, dry_run, overwrite_space_keys, space_keys, job):
        captured["dry_run"] = dry_run
        captured["job"] = job
        return ImportReport(
            dry_run=False, version=2, includes_credentials=False, created={"page": 1}
        )

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job.id)

    assert job.status == "complete"
    assert job.phase == "complete"
    assert job.result == {
        "dry_run": False,
        "version": 2,
        "includes_credentials": False,
        "created": {"page": 1},
        "skipped": {},
        "errors": {},
        "users_without_password": [],
        "entries": [],
        "entries_truncated": False,
        "conflicting_space_keys": [],
    }
    assert captured["dry_run"] is False
    assert captured["job"] is job
    storage.download_to_file.assert_awaited_once()
    assert storage.download_to_file.await_args.args[0] == archive.object_key


@pytest.mark.asyncio
async def test_run_backup_job_full_import_narrates_download_progress(monkeypatch):
    """The one log line for the whole download is rewritten in place at each
    tenth - not appended every chunk, which would bury every later phase
    under a hundred near-identical lines on a large archive."""
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job()
    archive = Mock(object_key="backups/imports/x/file.zip", size_bytes=1000)

    def get_side_effect(model, _pk):
        return job if model is BackupJob else archive

    session.get.side_effect = get_side_effect

    checkpoint_calls = []
    real_checkpoint = jobs_module.checkpoint_backup_job

    async def counting_checkpoint(sess, j, **kwargs):
        checkpoint_calls.append(kwargs)
        await real_checkpoint(sess, j, **kwargs)

    monkeypatch.setattr(jobs_module, "checkpoint_backup_job", counting_checkpoint)

    async def fake_download(_key, _path, *, on_progress):
        # Below the 25-chunk logging interval and short of the full size -
        # skipped entirely, neither logged nor checkpointed.
        for chunk in range(1, 25):
            await on_progress(chunk * 10)
        # The 25th chunk crosses the interval - this one narrates and
        # checkpoints. Landing exactly on the full size also crosses a
        # whole 10%-tenth boundary on its own, independent of the chunk
        # count, which is what the final call below re-exercises alone.
        await on_progress(1000)

    storage.download_to_file = fake_download

    async def mock_restore(self, path, storage, *, dry_run, overwrite_space_keys, space_keys, job):
        return ImportReport(dry_run=False, version=2, includes_credentials=False, created={})

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job.id)

    assert job.status == "complete"
    # Only the 25th (final) chunk actually checkpointed the download phase -
    # the first 24 were both under the interval and short of the full size.
    download_checkpoints = [
        c["counters"] for c in checkpoint_calls if "items_processed" in c.get("counters", {})
    ]
    assert len(download_checkpoints) == 1
    assert download_checkpoints[0] == {"items_processed": 1000, "items_total": 1000}


@pytest.mark.asyncio
async def test_run_backup_job_full_import_cancelled(monkeypatch):
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job()
    archive = Mock(object_key="k", size_bytes=1000)

    def get_side_effect(model, _pk):
        return job if model is BackupJob else archive

    session.get.side_effect = get_side_effect

    async def mock_restore(self, path, storage, *, dry_run, overwrite_space_keys, space_keys, job):
        raise ExportCancelled("Export cancelled by administrator.")

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job.id)
    assert job.status == "cancelled"
    assert job.phase == "cancelled"


@pytest.mark.asyncio
async def test_run_backup_job_full_import_missing_archive_fails():
    """No `archive_id` (or a deleted archive) fails the job cleanly instead of
    crashing the worker - `BackupArchive.archive_id` is a `SET NULL` foreign
    key, so this is reachable if the archive row is ever removed."""
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job(archive_id=None)
    session.get.return_value = job

    with pytest.raises(ValueError, match="no uploaded archive"):
        await run_backup_job(session, storage, job.id)
    assert job.status == "failed"


@pytest.mark.asyncio
async def test_run_backup_job_full_import_deleted_archive_fails():
    """`archive_id` is set but the row behind it is gone - the same
    SET NULL race as the "missing archive_id" case above, just caught one
    step later (after the FK itself was already nulled out elsewhere, or
    the row deleted outright)."""
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job()

    def get_side_effect(model, _pk):
        return job if model is BackupJob else None

    session.get.side_effect = get_side_effect

    with pytest.raises(ValueError, match="archive was not found"):
        await run_backup_job(session, storage, job.id)
    assert job.status == "failed"


def _running_job(**overrides):
    defaults = dict(
        id=uuid.uuid4(), kind="full_export", status="running", phase="exporting",
        counters={}, cancel_requested=False, created_at=datetime.now(UTC),
    )
    return BackupJob(**{**defaults, **overrides})


@pytest.mark.asyncio
async def test_reap_abandoned_export_jobs():
    """Regression test for a reported bug: a job whose worker had been restarted
    stayed "running" forever, so the admin UI's progress bar never stopped and
    Cancel had nobody left to act on the request - even after a page reload.
    """
    stale = datetime.now(UTC) - STALE_JOB_AFTER - timedelta(seconds=1)
    orphaned = _running_job(heartbeat_at=stale)
    orphaned_after_cancel = _running_job(heartbeat_at=stale, cancel_requested=True)
    # Rows predating heartbeats cannot be proven alive, so they are reaped too.
    never_beat = _running_job(heartbeat_at=None)

    session = AsyncMock()
    result = Mock()
    result.scalars.return_value.all.return_value = [
        orphaned,
        orphaned_after_cancel,
        never_beat,
    ]
    session.execute.return_value = result

    assert await reap_abandoned_export_jobs(session) == 3
    session.commit.assert_awaited_once()

    assert (orphaned.status, orphaned.phase) == ("failed", "failed")
    assert orphaned.error == "The export worker stopped before this job finished."
    assert (never_beat.status, never_beat.phase) == ("failed", "failed")
    # An operator who asked for cancellation should not be told it failed.
    assert (orphaned_after_cancel.status, orphaned_after_cancel.phase) == (
        "cancelled",
        "cancelled",
    )
    assert orphaned_after_cancel.error is None


@pytest.mark.asyncio
async def test_reap_abandoned_export_jobs_leaves_live_jobs_alone():
    """The query must be what excludes healthy jobs: a live worker's job is
    still running and reaping it would report a false failure."""
    session = AsyncMock()
    result = Mock()
    result.scalars.return_value.all.return_value = []
    session.execute.return_value = result

    assert await reap_abandoned_export_jobs(session) == 0
    # Nothing to write - and no empty transaction left behind either.
    session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_reap_every_running_job_skips_the_heartbeat_filter():
    """A worker's own startup knows it is running nothing, so it finalises
    every running row without waiting out a heartbeat timeout - that is what
    makes a job orphaned by a worker restart clear in seconds instead of
    minutes."""
    session = AsyncMock()
    result = Mock()
    result.scalars.return_value.all.return_value = []
    session.execute.return_value = result

    def executed_where_clause():
        # `heartbeat_at` is always in the SELECT column list, so only the
        # filter tells the two sweeps apart.
        return str(session.execute.await_args.args[0]).split("WHERE", 1)[1]

    await reap_abandoned_export_jobs(session, every_running_job=True)
    assert "heartbeat_at" not in executed_where_clause()

    session.execute.reset_mock()
    await reap_abandoned_export_jobs(session)
    assert "heartbeat_at" in executed_where_clause()


def _logged(session) -> list[BackupJobLog]:
    """Every `BackupJobLog` handed to `session.add`, in the order written."""
    return [
        call.args[0]
        for call in session.add.call_args_list
        if isinstance(call.args[0], BackupJobLog)
    ]


@pytest.mark.asyncio
async def test_run_backup_job_full_import_narrates_what_it_is_doing(monkeypatch):
    """`phase` and `counters` are overwritten on every checkpoint, so once a
    step is over nothing records that it happened. A restore that runs for
    hours behind a single progress bar gives an operator no way to tell steady
    work from a wedged worker, and no account afterwards of what it touched."""
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job()
    archive = Mock(
        object_key="backups/imports/x/file.zip", size_bytes=1000, filename="backup.zip"
    )

    def get_side_effect(model, _pk):
        return job if model is BackupJob else archive

    session.get.side_effect = get_side_effect

    async def mock_restore(self, path, storage, *, dry_run, overwrite_space_keys, space_keys, job):
        return ImportReport(
            dry_run=False,
            version=2,
            includes_credentials=False,
            created={"space": 1, "page": 3},
            conflicting_space_keys=["ENG"],
        )

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job.id)

    entries = _logged(session)
    assert [entry.phase for entry in entries] == [
        "downloading",
        "restoring",
        "complete",
        "complete",
    ]
    assert all(entry.job_id == job.id for entry in entries)
    # The filename is named up front - an operator watching this needs to know
    # *which* archive is being applied, not just that something is.
    assert "backup.zip" in entries[0].message
    # The report's counts are spelled out rather than left to the progress bar.
    assert "1 space" in entries[2].message and "3 pages" in entries[2].message
    # Spaces that were left alone are a warning, not an aside: they are the
    # part of the backup that did *not* land.
    assert entries[3].level == "warning"
    assert "ENG" in entries[3].message


@pytest.mark.asyncio
async def test_run_backup_job_full_import_narrates_a_cancellation(monkeypatch):
    """The closing line has to be written after the rollback, not before it.

    `except ExportCancelled` rolls the session back, which discards every log
    row still pending in it - so a line added before that call would vanish
    exactly when the record matters most."""
    session = AsyncMock()
    storage = AsyncMock()
    job = _restore_job()
    archive = Mock(object_key="k", size_bytes=1000, filename="backup.zip")

    def get_side_effect(model, _pk):
        return job if model is BackupJob else archive

    session.get.side_effect = get_side_effect

    async def mock_restore(self, path, storage, *, dry_run, overwrite_space_keys, space_keys, job):
        raise ExportCancelled("Export cancelled by administrator.")

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job.id)

    assert job.status == "cancelled"
    closing = _logged(session)[-1]
    assert closing.phase == "cancelled"
    assert closing.level == "warning"
    # Added after the rollback: no `session.rollback` call may follow it.
    add_calls = [c for c in session.method_calls if c[0] in {"add", "rollback"}]
    assert add_calls[-1][0] == "add"


class _ExpiringJob:
    """A job row that behaves the way SQLAlchemy does after a rollback.

    `AsyncSession.rollback()` expires every instance in the identity map, and
    reading an expired attribute fires the loader - which issues its SELECT
    synchronously and therefore raises `MissingGreenlet` on an async session.
    A plain `BackupJob` built in a test is attached to nothing and so can never
    reproduce that, which is exactly why the real bug shipped: the cancel
    finaliser read `job.id` after its own rollback, blew up, and left the row
    stuck on "running" until the five-minute reaper found it.
    """

    def __init__(self, **attrs):
        object.__setattr__(self, "_expired", False)
        for name, value in attrs.items():
            object.__setattr__(self, name, value)

    def expire(self) -> None:
        object.__setattr__(self, "_expired", True)

    def __getattribute__(self, name):
        expired = object.__getattribute__(self, "_expired")
        if expired and not name.startswith("_") and name != "expire":
            raise MissingGreenlet(
                "greenlet_spawn has not been called; can't call await_only() here."
            )
        return object.__getattribute__(self, name)


@pytest.mark.asyncio
async def test_run_backup_job_full_import_cancel_survives_the_rollback(monkeypatch):
    """Cancelling a restore must finalise the row, not crash the finaliser.

    Regression: the closing status was written via `session.get(BackupJob,
    job.id)` *after* `session.rollback()`, so evaluating the argument raised
    `MissingGreenlet` and the job stayed "running"/"downloading" with
    `cancel_requested` set - an admin panel spinning on "Cancelling
    restore..." for as long as the reaper's heartbeat timeout.
    """
    session = AsyncMock()
    storage = AsyncMock()
    job_id = uuid.uuid4()
    stale = _ExpiringJob(
        id=job_id,
        kind="full_import",
        status="queued",
        phase="queued",
        error=None,
        counters={},
        cancel_requested=False,
        archive_id=uuid.uuid4(),
        overwrite_space_keys=[],
        space_keys=[],
        started_at=None,
        heartbeat_at=None,
    )
    fresh = _restore_job(id=job_id)
    archive = Mock(object_key="k", size_bytes=1000)

    async def rollback():
        stale.expire()

    session.rollback.side_effect = rollback

    def get_side_effect(model, _pk):
        if model is not BackupJob:
            return archive
        return fresh if object.__getattribute__(stale, "_expired") else stale

    session.get.side_effect = get_side_effect

    async def mock_restore(self, path, storage, *, dry_run, overwrite_space_keys, space_keys, job):
        raise ExportCancelled("Export cancelled by administrator.")

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job_id)

    assert fresh.status == "cancelled"
    assert fresh.phase == "cancelled"

@pytest.mark.asyncio
async def test_a_slow_download_checkpoints_without_rewriting_its_log_line(monkeypatch):
    """25 chunks in but still under the first tenth: the job proves it is alive
    and reports its bytes, and the log line keeps what it said."""
    session = AsyncMock()
    session.add = Mock()
    storage = AsyncMock()
    job = _restore_job()
    archive = Mock(object_key="k", filename="big.zip", size_bytes=1_000_000)
    session.get.side_effect = lambda model, _pk: job if model is BackupJob else archive
    seen = []

    async def fake_download(_key, _path, *, on_progress):
        before = [entry.args[0].message for entry in session.add.call_args_list]
        for chunk in range(1, 26):
            await on_progress(chunk)
        after = [entry.args[0].message for entry in session.add.call_args_list]
        seen.append((before, after, dict(job.counters)))

    storage.download_to_file = fake_download

    async def mock_restore(self, path, storage, **kwargs):
        return ImportReport(dry_run=False, version=2, includes_credentials=False, created={})

    monkeypatch.setattr(
        "app.modules.backup.jobs.BackupService.restore_full_package", mock_restore
    )

    await run_backup_job(session, storage, job.id)

    [(before, after, counters)] = seen
    assert before and after == before
    assert counters == {"items_processed": 25, "items_total": 1_000_000}


@pytest.mark.asyncio
async def test_a_confluence_export_without_chosen_spaces_takes_every_space(monkeypatch):
    session = AsyncMock()
    job = BackupJob(
        id=uuid.uuid4(), kind="confluence_export", status="queued", cancel_requested=False,
        created_at=datetime.now(UTC), confluence_profile="dc-8", space_keys=[],
    )
    session.get.return_value = job
    session.execute.return_value = Mock(scalars=Mock(return_value=[]))
    monkeypatch.setattr("app.modules.backup.jobs.write_confluence_dc_export", AsyncMock())

    await run_backup_job(session, AsyncMock(), job.id)

    assert job.status == "complete"
    spaces_query = str(session.execute.await_args_list[0].args[0])
    assert "FROM spaces" in spaces_query and "WHERE" not in spaces_query
