from __future__ import annotations

import uuid
import zipfile
from datetime import UTC, datetime

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.import_job import ImportArchive, ImportJob, ImportLog
from app.models.page import WikiPage
from app.models.permission import Group, GroupMember, SpaceGroupPermission
from app.models.restriction import (
    PageGroupRestriction,
    PageRestrictionPermission,
    PageUserRestriction,
)
from app.models.space import Space, SpaceMember, SpaceRole, SpaceVisibility
from app.models.user import User
from app.modules.auth.service import AuthService
from app.modules.import_export import service as import_module
from app.modules.import_export.confluence import (
    ConfluenceAttachment,
    ConfluenceGroup,
    ConfluencePage,
    ConfluencePageRestriction,
    ConfluencePermission,
    ConfluenceSpace,
    ConfluenceSpaceList,
)
from app.modules.import_export.service import (
    STALE_IMPORT_AFTER,
    ConfluenceImportService,
    reap_abandoned_confluence_imports,
    run_import,
)
from app.modules.permissions.service import ROLE_PERMISSIONS
from app.repositories.space import SpaceRepository
from app.schemas.user import UserCreate

pytestmark = pytest.mark.integration


class WorkerStorage:
    async def download_to_file(self, _key: str, destination: str, on_progress=None) -> None:
        with zipfile.ZipFile(destination, "w") as archive:
            archive.writestr("entities.xml", "<root />")
        if on_progress:
            await on_progress(10)


async def test_run_import_imports_space_pages_and_completes(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    user = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{uuid.uuid4().hex[:8]}",
            email=f"worker{uuid.uuid4().hex[:8]}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=10,
        sha256="a" * 64,
        status="scanned",
        created_by_id=user.id,
        spaces=[{"key": "ENG", "name": "Engineering", "page_count": 1}],
    )
    session.add(archive)
    await session.flush()
    job = ImportJob(
        archive_id=archive.id,
        created_by_id=user.id,
        import_all=True,
        space_keys=[],
        overwrite_existing=False,
        status="queued",
        phase="queued",
        counters={},
    )
    session.add(job)
    await session.flush()
    source = ConfluencePage(
        source_id="p1",
        space_id="s1",
        parent_id=None,
        title="Home",
        status="current",
        created_at=None,
        updated_at=None,
        creator="missing-import-user",
        last_modifier=None,
    )
    space = ConfluenceSpace(source_id="s1", key="ENG", name="Engineering", pages=[source])
    monkeypatch.setattr(import_module, "scan_archive", lambda _path: [space])
    monkeypatch.setattr(import_module, "iter_page_bodies", lambda _path: [("p1", "<p>Body</p>")])
    monkeypatch.setattr(import_module, "iter_attachments", lambda _path: [])

    await run_import(session, WorkerStorage(), job.id)
    await session.refresh(job)
    assert job.status == "completed"
    assert job.counters["pages_processed"] == 1


async def _import_one_space(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch, *, key: str
) -> ImportJob:
    """Run a Confluence import of a single space whose key is `key`."""
    user = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{uuid.uuid4().hex[:8]}",
            email=f"worker{uuid.uuid4().hex[:8]}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=10,
        sha256=uuid.uuid4().hex * 2,
        status="scanned",
        created_by_id=user.id,
        spaces=[{"key": key, "name": "2.team_devops", "page_count": 1}],
    )
    session.add(archive)
    await session.flush()
    job = ImportJob(
        archive_id=archive.id,
        created_by_id=user.id,
        import_all=True,
        space_keys=[],
        overwrite_existing=False,
        status="queued",
        phase="queued",
        counters={},
    )
    session.add(job)
    await session.flush()
    source = ConfluencePage(
        source_id="p1",
        space_id="s1",
        parent_id=None,
        title="Home",
        status="current",
        created_at=None,
        updated_at=None,
        creator="missing-import-user",
        last_modifier=None,
    )
    space = ConfluenceSpace(source_id="s1", key=key, name="2.team_devops", pages=[source])
    monkeypatch.setattr(import_module, "scan_archive", lambda _path: [space])
    monkeypatch.setattr(import_module, "iter_page_bodies", lambda _path: [("p1", "<p>Body</p>")])
    monkeypatch.setattr(import_module, "iter_attachments", lambda _path: [])

    await run_import(session, WorkerStorage(), job.id)
    await session.refresh(job)
    return job


async def test_confluence_import_stores_the_space_key_upper_cased(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Every other writer of `Space.key` upper-cases; this one used not to.

    `SpaceCreate` normalises what the UI sends and `BackupService` restores
    with `.strip().upper()`, so a lower-case key could only ever enter through
    here - and once one did, it was indistinguishable from a real second
    space.
    """
    await _import_one_space(session, monkeypatch, key="devsecops")

    keys = (await session.execute(select(Space.key))).scalars().all()
    assert keys == ["DEVSECOPS"]


async def test_confluence_import_skips_a_space_that_differs_only_in_case(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The reported bug, end to end.

    A restore had already created "DEVSECOPS". The import's existence check
    compared `Space.key == "devsecops"` - case-sensitively, against a raw
    Confluence key - missed it, and created a second space holding another
    copy of all 164 pages. `ix_spaces_key` is case-sensitive so the pair was
    perfectly legal, while `SpaceRepository.get_by_key` matches on
    `upper(key)` and found both: every read of that space then died on
    MultipleResultsFound, which is the 500 the operator hit on the space page.
    """
    restored = Space(
        key="DEVSECOPS", name="2.team_devops", description="", icon="", status="active"
    )
    session.add(restored)
    await session.flush()

    job = await _import_one_space(session, monkeypatch, key="devsecops")

    assert job.status == "completed"
    spaces = (await session.execute(select(Space))).scalars().all()
    assert [s.key for s in spaces] == ["DEVSECOPS"]
    assert spaces[0].id == restored.id

    skipped = (
        (
            await session.execute(
                select(ImportLog).where(ImportLog.message.like("Skipped: Space key%"))
            )
        )
        .scalars()
        .all()
    )
    assert [log.entity_label for log in skipped] == ["DEVSECOPS"]

    # The whole point: this is what used to raise MultipleResultsFound.
    found = await SpaceRepository(session).get_by_key("devsecops")
    assert found is not None and found.id == restored.id


async def test_confluence_import_replace_collapses_a_case_differing_pair(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Replace must leave exactly one space, whatever it found.

    An instance that already collected the duplicate pair is exactly where an
    operator reaches for Replace, and "replace" that leaves the other copy
    standing has not replaced anything - the space still reads as two rows and
    still dies on MultipleResultsFound.
    """
    for key in ("DEVSECOPS", "devsecops"):
        session.add(Space(key=key, name="2.team_devops", description="", icon="", status="active"))
    await session.flush()

    user = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{uuid.uuid4().hex[:8]}",
            email=f"worker{uuid.uuid4().hex[:8]}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=10,
        sha256=uuid.uuid4().hex * 2,
        status="scanned",
        created_by_id=user.id,
        spaces=[{"key": "devsecops", "name": "2.team_devops", "page_count": 1}],
    )
    session.add(archive)
    await session.flush()
    job = ImportJob(
        archive_id=archive.id,
        created_by_id=user.id,
        import_all=True,
        space_keys=[],
        overwrite_existing=True,
        status="queued",
        phase="queued",
        counters={},
    )
    session.add(job)
    await session.flush()
    source = ConfluencePage(
        source_id="p1",
        space_id="s1",
        parent_id=None,
        title="Home",
        status="current",
        created_at=None,
        updated_at=None,
        creator="missing-import-user",
        last_modifier=None,
    )
    space = ConfluenceSpace(source_id="s1", key="devsecops", name="2.team_devops", pages=[source])
    monkeypatch.setattr(import_module, "scan_archive", lambda _path: [space])
    monkeypatch.setattr(import_module, "iter_page_bodies", lambda _path: [("p1", "<p>Body</p>")])
    monkeypatch.setattr(import_module, "iter_attachments", lambda _path: [])

    await run_import(session, WorkerStorage(), job.id)
    await session.refresh(job)

    assert job.status == "completed"
    spaces = (await session.execute(select(Space))).scalars().all()
    assert [s.key for s in spaces] == ["DEVSECOPS"]
    assert await SpaceRepository(session).get_by_key("devsecops") is not None


async def test_confluence_scan_flags_a_conflict_across_case(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The picker has to offer Replace in the first place.

    The conflict flag was a case-sensitive membership test against raw
    `Space.key` values, so a Confluence "devsecops" landing on an existing
    "DEVSECOPS" was shown as a clean, conflict-free choice - the operator was
    never asked whether to replace, and the import built the second copy
    without a word.
    """
    session.add(
        Space(key="DEVSECOPS", name="2.team_devops", description="", icon="", status="active")
    )
    await session.flush()

    user = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{uuid.uuid4().hex[:8]}",
            email=f"worker{uuid.uuid4().hex[:8]}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=10,
        sha256=uuid.uuid4().hex * 2,
        status="scanned",
        created_by_id=user.id,
        spaces=[{"key": "devsecops", "name": "2.team_devops", "page_count": 1}],
    )
    session.add(archive)
    await session.flush()

    scanned = await ConfluenceImportService(session, WorkerStorage()).scan(archive)
    assert [item["conflict"] for item in scanned.spaces] == [True]


async def _orphan_import(session: AsyncSession, **overrides) -> ImportJob:
    user = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{uuid.uuid4().hex[:8]}",
            email=f"worker{uuid.uuid4().hex[:8]}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=10,
        sha256=uuid.uuid4().hex * 2,
        status="scanned",
        created_by_id=user.id,
        spaces=[],
    )
    session.add(archive)
    await session.flush()
    defaults = {
        "archive_id": archive.id,
        "created_by_id": user.id,
        "import_all": True,
        "space_keys": [],
        "overwrite_existing": False,
        "status": "running",
        "phase": "downloading",
        "counters": {},
        "cancel_requested": False,
        "heartbeat_at": datetime.now(UTC) - STALE_IMPORT_AFTER * 2,
    }
    job = ImportJob(**{**defaults, **overrides})
    session.add(job)
    await session.flush()
    return job


async def test_reaper_fails_a_confluence_import_whose_worker_died(
    session: AsyncSession,
) -> None:
    """`import_jobs` was the one job table with neither heartbeat nor reaper.

    A "running" row nothing is advancing left the progress bar spinning and
    made Cancel a no-op, because cancelling a running import means waiting for
    a worker loop to observe `cancel_requested`.
    """
    job = await _orphan_import(session)

    assert await reap_abandoned_confluence_imports(session) == 1

    await session.refresh(job)
    assert (job.status, job.phase) == ("failed", "failed")
    assert job.error == "The import worker stopped before this job finished."


async def test_reaper_reports_a_cancelled_import_as_cancelled(
    session: AsyncSession,
) -> None:
    """Cancellation wins: an operator who asked to stop did not cause a failure."""
    job = await _orphan_import(session, cancel_requested=True)

    assert await reap_abandoned_confluence_imports(session) == 1

    await session.refresh(job)
    assert (job.status, job.phase) == ("cancelled", "cancelled")
    assert job.error is None


async def test_reaper_leaves_an_import_that_is_still_beating(session: AsyncSession) -> None:
    """The regression guard that matters: never kill a healthy import.

    `iter_page_bodies` reads a whole multi-GB archive in one pass, so a live
    import can go quiet for a long time - which is why `STALE_IMPORT_AFTER` is
    far more generous than the five minutes the other job families use.
    """
    job = await _orphan_import(session, heartbeat_at=datetime.now(UTC))

    assert await reap_abandoned_confluence_imports(session) == 0

    await session.refresh(job)
    assert job.status == "running"


async def test_startup_sweep_reaps_even_a_freshly_beating_import(
    session: AsyncSession,
) -> None:
    """A worker that has just come up is running nothing.

    Anything still marked running belongs to the process it replaced, so a
    restart - the most common way an import is orphaned - clears its own
    leftovers without waiting out the staleness window.
    """
    job = await _orphan_import(session, heartbeat_at=datetime.now(UTC))

    assert await reap_abandoned_confluence_imports(session, every_running_job=True) == 1

    await session.refresh(job)
    assert job.status == "failed"


COMMENTS_XML = (
    "<hibernate-generic>"
    '<object class="Comment" package="com.atlassian.confluence.pages"><id name="id">c1</id>'
    '<property name="creationDate">2021-03-10 14:22:19.000</property>'
    '<property name="lastModificationDate">2021-03-12 09:00:00.000</property>'
    '<property name="contentStatus">current</property>'
    '<property name="creator" class="ConfluenceUserImpl"><id name="key">k-alice</id></property>'
    '<property name="containerContent" class="ContentEntityObject"><id name="id">p1</id></property>'
    "</object>"
    '<object class="Comment" package="com.atlassian.confluence.pages"><id name="id">c2</id>'
    '<property name="creationDate">2021-03-11 08:00:00.000</property>'
    '<property name="contentStatus">current</property>'
    '<property name="creator" class="ConfluenceUserImpl"><id name="key">k-bob</id></property>'
    '<property name="containerContent" class="ContentEntityObject"><id name="id">p1</id></property>'
    '<property name="parent" class="Comment"><id name="id">c1</id></property>'
    "</object>"
    '<object class="LikeEntity"><id name="id">l1</id>'
    '<property name="content" class="ContentEntityObject"><id name="id">p1</id></property>'
    '<property name="user" class="ConfluenceUserImpl"><id name="key">k-bob</id></property>'
    "</object>"
    '<object class="LikeEntity"><id name="id">l2</id>'
    '<property name="creationDate">2021-03-13 10:00:00.000</property>'
    '<property name="content" class="ContentEntityObject"><id name="id">c1</id></property>'
    '<property name="user" class="ConfluenceUserImpl"><id name="key">k-bob</id></property>'
    "</object>"
    "</hibernate-generic>"
)


class CommentsStorage:
    async def download_to_file(self, _key: str, destination: str, on_progress=None) -> None:
        with zipfile.ZipFile(destination, "w") as archive:
            archive.writestr("entities.xml", COMMENTS_XML)


async def test_confluence_import_brings_comments_replies_and_likes(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.models.comment import CommentLike, PageComment
    from app.models.page import PageLike, WikiPage
    from app.models.user import User
    from app.modules.import_export.confluence import ConfluenceSpaceList

    suffix = uuid.uuid4().hex[:6]
    user = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{suffix}",
            email=f"worker{suffix}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=10,
        sha256=uuid.uuid4().hex * 2,
        status="scanned",
        created_by_id=user.id,
        spaces=[{"key": "CMT", "name": "Comments", "page_count": 1}],
    )
    session.add(archive)
    await session.flush()
    job = ImportJob(
        archive_id=archive.id,
        created_by_id=user.id,
        import_all=True,
        space_keys=[],
        overwrite_existing=False,
        status="queued",
        phase="queued",
        counters={},
    )
    session.add(job)
    await session.flush()
    page = ConfluencePage(
        source_id="p1",
        space_id="s1",
        parent_id=None,
        title="Release notes",
        status="current",
        created_at=None,
        updated_at=None,
        creator=None,
        last_modifier=None,
    )
    scanned = ConfluenceSpaceList(
        [ConfluenceSpace(source_id="s1", key="CMT", name="Comments", pages=[page])],
        user_keys={"k-alice": f"alice{suffix}", "k-bob": f"bob{suffix}"},
    )
    monkeypatch.setattr(import_module, "scan_archive", lambda _path: scanned)
    monkeypatch.setattr(
        import_module,
        "iter_page_bodies",
        lambda _path: [
            ("p1", "<p>Body</p>"),
            ("c1", "<p>Looks <strong>good</strong></p>"),
            ("c2", '<p>Thanks <ac:link><ri:user ri:userkey="k-alice" /></ac:link></p>'),
        ],
    )
    monkeypatch.setattr(import_module, "iter_attachments", lambda _path: [])

    await run_import(session, CommentsStorage(), job.id)
    await session.refresh(job)
    assert job.status == "completed", job.error

    target = await session.scalar(select(WikiPage).where(WikiPage.title == "Release notes"))
    comments = (
        await session.scalars(
            select(PageComment)
            .where(PageComment.page_id == target.id)
            .order_by(PageComment.created_at)
        )
    ).all()
    assert [c.body for c in comments] == ["Looks **good**", f"Thanks @alice{suffix}"]
    first, reply = comments
    assert reply.parent_id == first.id and reply.mentions == [f"alice{suffix}"]
    alice = await session.scalar(select(User).where(User.username == f"alice{suffix}"))
    bob = await session.scalar(select(User).where(User.username == f"bob{suffix}"))
    assert first.author_id == alice.id and reply.author_id == bob.id
    assert first.created_at == datetime(2021, 3, 10, 14, 22, 19, tzinfo=UTC)
    assert first.edited_at is not None and reply.edited_at is None
    assert (
        await session.scalar(
            select(PageLike).where(PageLike.page_id == target.id, PageLike.user_id == bob.id)
        )
    ) is not None
    comment_like = await session.scalar(
        select(CommentLike).where(CommentLike.comment_id == first.id)
    )
    assert comment_like.user_id == bob.id
    assert comment_like.created_at == datetime(2021, 3, 13, 10, 0, tzinfo=UTC)
    assert job.counters["comments_imported"] == 2 and job.counters["likes_imported"] == 2


class _FilesStorage:
    """An archive with two attachments, downloaded in one small step."""

    def __init__(self) -> None:
        self.stored: dict[str, bytes] = {}

    async def download_to_file(self, _key: str, destination: str, on_progress) -> None:
        with zipfile.ZipFile(destination, "w") as archive:
            archive.writestr("entities.xml", "<root />")
            archive.writestr("attachments/a1", b"one")
            archive.writestr("attachments/a2", b"three")
        await on_progress(5)

    async def put(self, key: str, data, *, content_type: str, metadata: dict) -> None:
        self.stored[key] = data.read()


async def test_grants_named_twice_or_of_nobody_are_imported_once_or_not_at_all(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    importer = await AuthService(session).create_user(
        UserCreate(
            username=f"worker{uuid.uuid4().hex[:8]}",
            email=f"worker{uuid.uuid4().hex[:8]}@example.com",
            password="password-1234",
        )
    )
    archive = ImportArchive(
        object_key=f"imports/{uuid.uuid4()}.zip",
        filename="export.zip",
        size_bytes=100,
        sha256=uuid.uuid4().hex * 2,
        status="scanned",
        created_by_id=importer.id,
        spaces=[],
    )
    session.add(archive)
    await session.flush()
    job = ImportJob(
        archive_id=archive.id,
        created_by_id=importer.id,
        import_all=True,
        space_keys=[],
        overwrite_existing=False,
        status="queued",
        phase="queued",
        counters={},
    )
    session.add(job)
    await session.flush()

    internal_id = "8a9e2ef3775bd448017765ec6a120000"  # an id Confluence wrote instead of a name
    closed = ConfluenceSpace(
        source_id="s1",
        key="CLOSED",
        name="Closed",
        pages=[ConfluencePage("p1", "s1", None, "Closed", "current", None, None)],
        permissions=[
            ConfluencePermission("ADMINISTERSPACE", user_name="alice"),
            # What comes after never takes the higher role away, nor does what is no role.
            ConfluencePermission("EDITSPACE", user_name="alice"),
            ConfluencePermission("VIEWSPACE", user_name="alice"),
            ConfluencePermission("EXPORTSPACE", user_name="alice"),
            ConfluencePermission("ADMINISTERSPACE", group_name="Ops"),
            ConfluencePermission("EDITSPACE", group_name="Ops"),
            ConfluencePermission("EXPORTSPACE", group_name="Ops"),
        ],
        restrictions=[
            ConfluencePageRestriction("p1", "view", user_name=internal_id),
            ConfluencePageRestriction("p1", "view", user_name="alice"),
            ConfluencePageRestriction("p1", "view", user_name="Alice"),
            ConfluencePageRestriction("p1", "view", group_name="Nobody"),
            ConfluencePageRestriction("p1", "view", group_name="Ops"),
            ConfluencePageRestriction("p1", "view", group_name="ops"),
        ],
    )
    public = ConfluenceSpace(
        source_id="s2",
        key="PUBLIC",
        name="Public",
        permissions=[
            ConfluencePermission("VIEWSPACE"),  # neither a user nor a group: anyone
            ConfluencePermission("EDITSPACE", user_name="alice"),
        ],
    )
    scanned = ConfluenceSpaceList(
        [closed, public], [ConfluenceGroup("Ops", ["alice", "Alice", internal_id])]
    )
    monkeypatch.setattr(import_module, "scan_archive", lambda _path: scanned)
    monkeypatch.setattr(
        import_module,
        "iter_page_bodies",
        lambda _path: [("p1", "<p>Body</p>"), ("not-imported", "<p>Other</p>")],
    )
    monkeypatch.setattr(
        import_module,
        "iter_attachments",
        lambda _path: [
            (ConfluenceAttachment(f"a{n}", "p1", f"{n}.pdf", "application/pdf"), f"attachments/a{n}")
            for n in (1, 2)
        ],
    )
    storage = _FilesStorage()

    await run_import(session, storage, job.id)

    assert job.status == "completed", job.error
    alice = (await session.scalars(select(User).where(User.username == "alice"))).one()
    ops = (await session.scalars(select(Group).where(Group.name == "Ops"))).one()
    members = await session.scalars(select(GroupMember.user_id).where(GroupMember.group_id == ops.id))
    assert members.all() == [alice.id]
    assert await session.scalar(select(User).where(User.username == internal_id)) is None

    spaces = {space.key: space for space in await session.scalars(select(Space))}
    assert spaces["CLOSED"].visibility == SpaceVisibility.restricted
    assert spaces["PUBLIC"].visibility == SpaceVisibility.open
    role = await session.scalar(
        select(SpaceMember.role).where(
            SpaceMember.space_id == spaces["CLOSED"].id, SpaceMember.user_id == alice.id
        )
    )
    assert role == SpaceRole.admin
    granted = await session.scalars(
        select(SpaceGroupPermission.permission).where(
            SpaceGroupPermission.space_id == spaces["CLOSED"].id,
            SpaceGroupPermission.group_id == ops.id,
        )
    )
    assert sorted(granted.all()) == sorted(ROLE_PERMISSIONS[SpaceRole.admin])

    page = (await session.scalars(select(WikiPage).where(WikiPage.title == "Closed"))).one()
    assert page.content.startswith("<p>Body</p>") and "Other" not in page.content
    by_user = await session.scalars(select(PageUserRestriction))
    by_group = await session.scalars(select(PageGroupRestriction))
    view = PageRestrictionPermission.view
    assert [(r.page_id, r.user_id, r.permission) for r in by_user] == [(page.id, alice.id, view)]
    assert [(r.page_id, r.group_id, r.permission) for r in by_group] == [(page.id, ops.id, view)]

    assert sorted(storage.stored.values()) == [b"one", b"three"]
    assert job.counters["attachments_processed"] == job.counters["attachments_total"] == 2
    # The first report was of 5%; the log moves in steps of ten.
    messages = (await session.scalars(select(ImportLog.message))).all()
    assert "Downloading archive to worker scratch space: 0%." in messages
