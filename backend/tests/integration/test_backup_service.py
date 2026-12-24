"""Instance backup and restore.

The headline behaviours: a round trip must reproduce the instance, a dry run
must change nothing yet predict the real run exactly, conflicts must be skipped
rather than overwritten, and a backup must never be able to introduce a
protected account.
"""

from __future__ import annotations

import hashlib
import json
import uuid
import zipfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from typing import cast
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import delete, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AuthenticationError, BadRequestError
from app.models.attachment import PageAttachment
from app.models.backup_job import BackupJob
from app.models.comment import CommentLike, PageComment
from app.models.draft import PageDraft
from app.models.issue import Issue, IssueAttachment, IssueNote
from app.models.page import PageLike, UserPagePin, WikiPage
from app.models.permission import (
    GlobalPermission,
    Group,
    GroupGlobalPermission,
    GroupMember,
    GroupOwner,
    Permission,
    SpaceGroupPermission,
    UserGlobalPermissionOverride,
)
from app.models.restriction import (
    PageGroupRestriction,
    PageRestrictionPermission,
    PageUserRestriction,
)
from app.models.revision import PageRevision
from app.models.share import PageShare
from app.models.space import Space, SpaceOwner, SpaceRole, SpaceStatus, SpaceVisibility
from app.models.user import User
from app.models.user_page_label import UserPageLabel
from app.models.user_tag import UserTag
from app.modules.auth.service import AuthService
from app.modules.backup.jobs import create_export_job, reap_abandoned_export_jobs, run_backup_job
from app.modules.backup.service import STALE_JOB_AFTER, STALE_RESTORE_JOB_AFTER, BackupService
from app.modules.pages.service import PageService
from app.modules.permissions.service import PermissionService
from app.modules.spaces.service import SpaceService
from app.schemas.backup import BACKUP_VERSION, BackupDocument, BackupSpaceOwner
from app.schemas.page import PageCreate
from app.schemas.space import SpaceCreate
from app.schemas.user import UserCreate
from app.services.storage import ObjectStorage
from tests.integration.conftest import unique

pytestmark = pytest.mark.integration


async def _seed_instance(session: AsyncSession) -> dict[str, object]:
    """Two users, one protected admin, one space with a member and a favourite."""
    auth = AuthService(session)
    spaces = SpaceService(session)

    admin, _created, _rotated, _changed = await auth.ensure_bootstrap_admin(
        username="admin", password="admin123", email="admin@wikihub.local", full_name="Admin"
    )
    alice = await auth.create_user(
        UserCreate(
            username="alice", email="alice@example.com", full_name="Alice", password="alice-pass-1"
        )
    )
    bob = await auth.create_user(
        UserCreate(username="bob", email="bob@example.com", full_name="Bob", password="bob-pass-12")
    )

    space = await spaces.create(SpaceCreate(key="ENG", name="Engineering"), alice)
    await spaces.set_member(space, alice, bob.id, SpaceRole.editor)
    await spaces.set_favorite(space, alice, True)

    return {"admin": admin, "alice": alice, "bob": bob, "space": space}


async def _count(session: AsyncSession, model: type) -> int:
    return len((await session.execute(select(model))).scalars().all())


async def _wipe(session: AsyncSession) -> None:
    """Empty the instance, child tables first."""
    for table in (
        "issue_attachments",
        "issue_notes",
        "issues",
        "page_group_restrictions",
        "page_user_restrictions",
        "page_likes",
        "page_revisions",
        "pages",
        "space_group_permissions",
        "space_user_permissions",
        "group_global_permissions",
        "group_members",
        "groups",
        "space_favorites",
        "space_members",
        "spaces",
        "users",
    ):
        await session.execute(text(f"DELETE FROM {table}"))
    await session.flush()
    session.expunge_all()


class TestExport:
    async def test_excludes_password_hashes_by_default(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        service = BackupService(session, actor=seeded["admin"])  # type: ignore[arg-type]

        doc = await service.export_document()

        assert doc.wikihub_backup.includes_credentials is False
        assert all(u.password_hash is None for u in doc.users)
        # Belt and braces: no hash may survive anywhere in the serialised file.
        assert "$argon2" not in doc.model_dump_json()

    async def test_includes_hashes_when_opted_in(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        service = BackupService(session, actor=seeded["admin"])  # type: ignore[arg-type]

        doc = await service.export_document(include_credentials=True)

        assert doc.wikihub_backup.includes_credentials is True
        assert any(u.password_hash and u.password_hash.startswith("$argon2") for u in doc.users)

    async def test_counts_match_the_payload(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]

        counts = doc.wikihub_backup.counts
        assert counts["users"] == len(doc.users) == 3
        assert counts["spaces"] == len(doc.spaces) == 1
        assert counts["space_members"] == len(doc.space_members)
        assert counts["space_favorites"] == len(doc.space_favorites) == 1

    async def test_document_scopes_to_selected_spaces(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        eng: Space = seeded["space"]  # type: ignore[assignment]
        sales = await SpaceService(session).create(SpaceCreate(key="SALES", name="Sales"), alice)
        session.add(WikiPage(space_id=eng.id, title="Eng Home", slug="home", content="<p>eng</p>"))
        session.add(
            WikiPage(space_id=sales.id, title="Sales Home", slug="home", content="<p>sales</p>")
        )
        await session.flush()

        service = BackupService(session, actor=seeded["admin"])  # type: ignore[arg-type]
        doc = await service.export_document(space_keys=["ENG"])

        assert [s.key for s in doc.spaces] == ["ENG"]
        assert {p.space_key for p in doc.pages} == {"ENG"}
        assert doc.wikihub_backup.space_keys == ["ENG"]
        # Users/groups stay fully included regardless of the space scope -
        # a restore into a fresh instance still needs the whole identity
        # graph for the included space's permissions to resolve.
        assert len(doc.users) == 3

        unscoped = await service.export_document()
        assert {s.key for s in unscoped.spaces} == {"ENG", "SALES"}
        assert unscoped.wikihub_backup.space_keys == []


class TestRoundTrip:
    async def test_full_zip_restores_attachment_and_internal_avatar(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        page = WikiPage(space_id=space.id, title="Files", slug="files", content="<p>files</p>")
        session.add(page)
        await session.flush()
        session.add(
            PageAttachment(
                page_id=page.id,
                filename="guide.txt",
                content_type="text/plain",
                object_key="attachments/source-guide.txt",
            )
        )
        alice.avatar_object_key = "avatars/source-alice.png"
        alice.avatar_content_type = "image/png"
        alice.avatar_url = "/api/v1/users/source/avatar"
        alice.avatar_updated_at = datetime(2026, 11, 3, 8, 30, tzinfo=UTC)
        alice.cover_object_key = "covers/source-alice.png"
        alice.cover_content_type = "image/png"
        alice.cover_url = "/api/v1/users/source/cover"
        alice.cover_updated_at = datetime(2026, 11, 4, 9, 45, tzinfo=UTC)
        objects = {
            "attachments/source-guide.txt": b"important file bytes",
            "avatars/source-alice.png": b"avatar bytes",
            "covers/source-alice.png": b"cover bytes",
        }

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete))
        archive = str(tmp_path / "full.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]
        await _wipe(session)

        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)
        restored_page = (
            await session.execute(select(WikiPage).where(WikiPage.slug == "files"))
        ).scalar_one()
        restored_attachment = (
            await session.execute(
                select(PageAttachment).where(PageAttachment.page_id == restored_page.id)
            )
        ).scalar_one()
        restored_alice = await AuthService(session).users.get_by_username("alice")
        assert objects[restored_attachment.object_key] == b"important file bytes"
        assert restored_alice is not None
        assert restored_alice.avatar_object_key is not None
        assert objects[restored_alice.avatar_object_key] == b"avatar bytes"
        assert restored_alice.avatar_updated_at == datetime(2026, 11, 3, 8, 30, tzinfo=UTC)
        assert restored_alice.cover_object_key is not None
        assert objects[restored_alice.cover_object_key] == b"cover bytes"
        assert restored_alice.cover_updated_at == datetime(2026, 11, 4, 9, 45, tzinfo=UTC)
        assert report.created["attachment"] == 1
        assert report.created["avatar"] == 1
        assert report.created["cover"] == 1

    async def test_replacing_a_space_repairs_content_whose_attachment_links_are_stale(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """The end state of an instance restored by a build without attachment

        id preservation: the page content still names the *original* ids while
        the attachment rows carry freshly minted ones. Every export taken from
        that instance inherits the mismatch, so restoring one - however
        faithfully - reproduces broken links. Replacing the space has to
        rebuild the linkage from each reference's filename, not copy it.
        """
        seeded = await _seed_instance(session)
        space: Space = seeded["space"]  # type: ignore[assignment]
        # A link pointing at an id no attachment has ever had, exactly as the
        # broken instance stores it.
        orphaned_id = uuid.uuid4()
        page = WikiPage(
            space_id=space.id,
            title="Resources",
            slug="resources",
            content=(
                '<a class="attachment-link" data-attachment="guide.pdf" '
                f'href="/api/v1/attachments/{orphaned_id}/content">guide.pdf</a>'
            ),
        )
        session.add(page)
        await session.flush()
        session.add(
            PageAttachment(
                page_id=page.id,
                filename="guide.pdf",
                content_type="application/pdf",
                object_key="attachments/source-guide.pdf",
            )
        )
        objects = {"attachments/source-guide.pdf": b"pdf bytes"}

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete_object(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete_object))
        archive = str(tmp_path / "stale-links.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]

        # The archive is internally inconsistent, which is the whole point.
        with zipfile.ZipFile(archive) as bundle:
            exported = json.loads(bundle.read("data/workspace.json"))
        exported_ids = {entry["id"] for entry in exported["attachments"]}
        assert str(orphaned_id) not in exported_ids

        # The space already exists, so this is the "Replace and restore" path.
        report = await BackupService(session).restore_full_package(
            archive, storage, dry_run=False, overwrite_space_keys={"ENG"}
        )

        restored_page = (
            await session.execute(
                select(WikiPage).where(WikiPage.space_id == space.id, WikiPage.slug == "resources")
            )
        ).scalar_one()
        restored_attachment = (
            await session.execute(
                select(PageAttachment).where(PageAttachment.page_id == restored_page.id)
            )
        ).scalar_one()
        assert f"/api/v1/attachments/{restored_attachment.id}/content" in restored_page.content
        assert str(orphaned_id) not in restored_page.content
        assert report.created["relinked_page"] == 1
        assert objects[restored_attachment.object_key] == b"pdf bytes"

    async def test_overwrite_restore_observes_cancellation_without_committing(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """The file-copy phase of an overwrite restore runs inside a still-open
        SAVEPOINT (see `restore_savepoint` above `_report_progress`), so it
        cannot checkpoint the normal way - a commit there would release the
        savepoint early. It still has to notice a cancel request, just via a
        plain read instead. This exercises that read succeeding (not
        cancelled) with a job tracking the restore, which only happens once
        there is at least one attachment/avatar to copy.
        """
        seeded = await _seed_instance(session)
        space: Space = seeded["space"]  # type: ignore[assignment]
        page = WikiPage(space_id=space.id, title="Files", slug="files", content="<p>files</p>")
        session.add(page)
        await session.flush()
        session.add(
            PageAttachment(
                page_id=page.id,
                filename="guide.pdf",
                content_type="application/pdf",
                object_key="attachments/source-guide.pdf",
            )
        )
        objects = {"attachments/source-guide.pdf": b"pdf bytes"}

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete_object(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete_object))
        archive = str(tmp_path / "overwrite-with-job.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]

        job = BackupJob(
            kind="full_import", status="running", phase="restoring", cancel_requested=False
        )
        session.add(job)
        await session.flush()

        report = await BackupService(session).restore_full_package(
            archive, storage, dry_run=False, overwrite_space_keys={"ENG"}, job=job
        )

        assert report.created["attachment"] == 1

    async def test_full_zip_restore_leaves_already_valid_attachment_links_untouched(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """The repair pass must be inert on a consistent archive.

        Only a reference that fails to resolve is rebuilt, so a healthy round
        trip reproduces the content exactly and never reports a relink.
        """
        seeded = await _seed_instance(session)
        space: Space = seeded["space"]  # type: ignore[assignment]
        page = WikiPage(
            space_id=space.id, title="Resources", slug="resources", content="<p>placeholder</p>"
        )
        session.add(page)
        await session.flush()
        attachment = PageAttachment(
            page_id=page.id,
            filename="guide.pdf",
            content_type="application/pdf",
            object_key="attachments/source-guide.pdf",
        )
        session.add(attachment)
        await session.flush()
        # A correctly-linked page, the way the editor writes one.
        page.content = (
            '<a class="attachment-link" data-attachment="guide.pdf" '
            f'href="/api/v1/attachments/{attachment.id}/content">guide.pdf</a>'
        )
        original_content = page.content
        objects = {"attachments/source-guide.pdf": b"pdf bytes"}

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete_object(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete_object))
        archive = str(tmp_path / "healthy.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]
        await _wipe(session)

        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)

        restored_page = (
            await session.execute(select(WikiPage).where(WikiPage.slug == "resources"))
        ).scalar_one()
        assert restored_page.content == original_content
        assert "relinked_page" not in report.created

    async def test_full_zip_restores_attachment_when_source_space_key_is_lowercase(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """Restoring a space recreates its key upper-cased (``_apply`` does

        ``key.strip().upper()``), but a source space's key isn't guaranteed
        to already be upper-case - ``SpaceCreate`` normalises it on that
        path, but a space created outside it (Confluence import inserts
        ``Space`` rows directly, preserving whatever case the source system
        used) can carry a lowercase key. The attachment-restore lookup must
        match the two case-insensitively or every attachment on such a space
        silently fails to re-attach, even though its page restores fine.
        """
        seeded = await _seed_instance(session)
        lower_space = Space(
            key="devsecops",
            name="DevSecOps",
            description="",
            icon="",
            status=SpaceStatus.active,
            visibility=SpaceVisibility.open,
            created_by_id=seeded["alice"].id,  # type: ignore[union-attr]
        )
        session.add(lower_space)
        await session.flush()
        page = WikiPage(
            space_id=lower_space.id, title="Files", slug="files", content="<p>files</p>"
        )
        session.add(page)
        await session.flush()
        session.add(
            PageAttachment(
                page_id=page.id,
                filename="guide.txt",
                content_type="text/plain",
                object_key="attachments/source-guide.txt",
            )
        )
        objects = {"attachments/source-guide.txt": b"important file bytes"}

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete))
        archive = str(tmp_path / "full.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]
        await _wipe(session)

        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)
        restored_space = (
            await session.execute(select(Space).where(Space.key == "DEVSECOPS"))
        ).scalar_one()
        restored_page = (
            await session.execute(
                select(WikiPage).where(
                    WikiPage.space_id == restored_space.id, WikiPage.slug == "files"
                )
            )
        ).scalar_one()
        restored_attachment = (
            await session.execute(
                select(PageAttachment).where(PageAttachment.page_id == restored_page.id)
            )
        ).scalar_one()
        assert objects[restored_attachment.object_key] == b"important file bytes"
        assert report.created["attachment"] == 1

    async def test_full_zip_scoped_to_selected_spaces_restores_only_that_space(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        eng: Space = seeded["space"]  # type: ignore[assignment]
        sales = await SpaceService(session).create(SpaceCreate(key="SALES", name="Sales"), alice)
        eng_page = WikiPage(space_id=eng.id, title="Eng Home", slug="home", content="<p>eng</p>")
        sales_page = WikiPage(
            space_id=sales.id, title="Sales Home", slug="home", content="<p>sales</p>"
        )
        session.add_all([eng_page, sales_page])
        await session.flush()
        session.add_all(
            [
                PageAttachment(
                    page_id=eng_page.id,
                    filename="eng.txt",
                    content_type="text/plain",
                    object_key="attachments/eng.txt",
                ),
                PageAttachment(
                    page_id=sales_page.id,
                    filename="sales.txt",
                    content_type="text/plain",
                    object_key="attachments/sales.txt",
                ),
            ]
        )
        objects = {
            "attachments/eng.txt": b"eng bytes",
            "attachments/sales.txt": b"sales bytes",
        }

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete))
        archive = str(tmp_path / "scoped.zip")

        manifest = await BackupService(session, actor=seeded["admin"]).export_full_package(  # type: ignore[arg-type]
            archive, storage, space_keys=["ENG"]
        )
        assert manifest["counts"]["spaces"] == 1
        # SpaceService.create() auto-creates a "eng"-slug home page for ENG,
        # so scoping to ENG carries that page plus the "home" one added above
        # - both are ENG's, so 2 is the correct scoped count (SALES's own
        # auto page + "home" page, 2 more, are correctly excluded).
        assert manifest["counts"]["pages"] == 2
        assert manifest["counts"]["attachments"] == 1

        await _wipe(session)
        await BackupService(session).restore_full_package(archive, storage, dry_run=False)

        restored_spaces = (await session.execute(select(Space))).scalars().all()
        assert [s.key for s in restored_spaces] == ["ENG"]
        restored_pages = (await session.execute(select(WikiPage))).scalars().all()
        assert len(restored_pages) == 2
        restored_home = next(p for p in restored_pages if p.slug == "home")
        restored_attachment = (
            await session.execute(
                select(PageAttachment).where(PageAttachment.page_id == restored_home.id)
            )
        ).scalar_one()
        assert objects[restored_attachment.object_key] == b"eng bytes"
        # The full identity graph still restores even though only one space
        # was exported.
        restored_users = (await session.execute(select(User))).scalars().all()
        assert len(restored_users) == 3

    async def test_full_zip_restore_scoped_to_selected_spaces_skips_the_rest(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """Restore-side scoping (the "select spaces to restore" picker), as

        opposed to `test_full_zip_scoped_to_selected_spaces_restores_only_
        that_space` above, which scopes on export instead - here the archive
        carries every space and restore itself is asked to only apply one.
        """
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        eng: Space = seeded["space"]  # type: ignore[assignment]
        sales = await SpaceService(session).create(SpaceCreate(key="SALES", name="Sales"), alice)
        eng_page = WikiPage(space_id=eng.id, title="Eng Home", slug="home", content="<p>eng</p>")
        sales_page = WikiPage(
            space_id=sales.id, title="Sales Home", slug="home", content="<p>sales</p>"
        )
        session.add_all([eng_page, sales_page])
        await session.flush()
        session.add_all(
            [
                PageAttachment(
                    page_id=eng_page.id,
                    filename="eng.txt",
                    content_type="text/plain",
                    object_key="attachments/eng.txt",
                ),
                PageAttachment(
                    page_id=sales_page.id,
                    filename="sales.txt",
                    content_type="text/plain",
                    object_key="attachments/sales.txt",
                ),
            ]
        )
        objects = {
            "attachments/eng.txt": b"eng bytes",
            "attachments/sales.txt": b"sales bytes",
        }

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete))
        archive = str(tmp_path / "full.zip")

        # Unscoped export: the archive carries both ENG and SALES.
        manifest = await BackupService(session, actor=seeded["admin"]).export_full_package(  # type: ignore[arg-type]
            archive, storage
        )
        assert manifest["counts"]["spaces"] == 2

        await _wipe(session)
        report = await BackupService(session).restore_full_package(
            archive,
            storage,
            dry_run=False,
            space_keys={"eng"},  # lowercase: keys are matched case-insensitively
        )

        restored_spaces = (await session.execute(select(Space))).scalars().all()
        assert [s.key for s in restored_spaces] == ["ENG"]
        restored_pages = (await session.execute(select(WikiPage))).scalars().all()
        assert len(restored_pages) == 2  # ENG's auto-home page + the "home" page added above.
        assert {p.slug for p in restored_pages} == {"eng", "home"}
        restored_attachments = (await session.execute(select(PageAttachment))).scalars().all()
        assert len(restored_attachments) == 1
        assert objects[restored_attachments[0].object_key] == b"eng bytes"
        assert (
            report.skipped.get("space", 0) == 0
        )  # never created, not "skipped" - it just wasn't offered.

        # The identity graph (users) still restores in full regardless of scope.
        restored_users = (await session.execute(select(User))).scalars().all()
        assert len(restored_users) == 3

    async def test_full_zip_restore_reports_conflicting_space_keys(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """Drives the frontend's "these spaces already exist - overwrite?"

        prompt: a plain restore (no ``overwrite_space_keys``) must skip the
        already-existing space and report exactly which key conflicted, with
        nothing else about that space touched.
        """
        seeded = await _seed_instance(session)
        space: Space = seeded["space"]  # type: ignore[assignment]
        objects: dict[str, bytes] = {}

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete))
        archive = str(tmp_path / "conflict.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]

        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)

        assert report.conflicting_space_keys == ["ENG"]
        assert report.skipped["space"] == 1
        # The follow-up overwrite call the frontend makes with exactly this
        # key must be accepted - proving these two are the same currency.
        followup = await BackupService(session).restore_full_package(
            archive,
            storage,
            dry_run=True,
            overwrite_space_keys=set(report.conflicting_space_keys),
        )
        assert followup.dry_run is True
        # Space itself is still the original row (overwrite replaces its
        # pages, never the space identity/membership).
        assert (await session.get(Space, space.id)) is not None

    async def test_full_zip_overwrite_replaces_pages_but_keeps_space_membership(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        space: Space = seeded["space"]  # type: ignore[assignment]
        source_page = WikiPage(
            space_id=space.id, title="Source", slug="home", content="source content"
        )
        session.add(source_page)
        await session.flush()
        session.add(
            PageAttachment(
                page_id=source_page.id,
                filename="source.txt",
                content_type="text/plain",
                object_key="attachments/source.txt",
            )
        )
        objects = {"attachments/source.txt": b"source"}

        async def get(key: str) -> bytes:
            return objects[key]

        async def put(key: str, data: bytes, **_kwargs: object) -> None:
            # Restore now streams attachment/avatar bytes via `archive.open()`
            # handles rather than materialising them first, so this fake
            # storage - unlike the real S3-backed one, which reads any
            # file-like `Body` itself - has to read the handle the same way.
            objects[key] = data.read() if hasattr(data, "read") else data

        async def delete_object(key: str) -> None:
            objects.pop(key, None)

        storage = cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete_object))
        archive = str(tmp_path / "overwrite.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]

        await session.execute(
            delete(PageAttachment).where(PageAttachment.page_id == source_page.id)
        )
        await session.execute(delete(WikiPage).where(WikiPage.id == source_page.id))
        target_page = WikiPage(
            space_id=space.id, title="Target", slug="home", content="target content"
        )
        session.add(target_page)
        await session.flush()
        session.add(
            PageAttachment(
                page_id=target_page.id,
                filename="old.txt",
                content_type="text/plain",
                object_key="attachments/old.txt",
            )
        )
        objects["attachments/old.txt"] = b"old"

        await BackupService(session).restore_full_package(
            archive, storage, dry_run=False, overwrite_space_keys={"ENG"}
        )
        restored = (
            await session.execute(
                select(WikiPage).where(WikiPage.space_id == space.id, WikiPage.slug == "home")
            )
        ).scalar_one()
        assert restored.content == "source content"
        assert await SpaceService(session).role_of(space, seeded["bob"]) is SpaceRole.editor  # type: ignore[arg-type]
        attachment = (
            await session.execute(
                select(PageAttachment).where(PageAttachment.page_id == restored.id)
            )
        ).scalar_one()
        assert objects[attachment.object_key] == b"source"
        assert "attachments/old.txt" not in objects

    async def test_restores_pages_groups_permissions_and_profile_fields(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space = seeded["space"]
        space.visibility = SpaceVisibility.restricted
        alice.bio = "Knowledge keeper"
        alice.pronouns = "she/her"
        alice.profile_url = "https://example.com/alice"
        alice.social_links = ["https://example.com/alice/social"]
        alice.company = "WikiHub"

        group = Group(name="Authors", description="Writers", owner_id=alice.id)
        session.add(group)
        await session.flush()
        session.add_all(
            [
                GroupMember(group_id=group.id, user_id=bob.id),
                GroupGlobalPermission(group_id=group.id, permission=GlobalPermission.manage_groups),
                SpaceGroupPermission(
                    space_id=space.id, group_id=group.id, permission=Permission.view
                ),
            ]
        )
        # Deliberately far in the past, so a restore that silently re-stamps
        # them to "now" (e.g. the parent-linking pass overwriting `updated_at`
        # via its `onupdate`) is easy to catch below.
        parent_created_at = datetime(2020, 1, 1, tzinfo=UTC)
        parent_updated_at = datetime(2020, 3, 15, tzinfo=UTC)
        child_created_at = datetime(2021, 6, 1, tzinfo=UTC)
        child_updated_at = datetime(2021, 6, 15, tzinfo=UTC)
        parent = WikiPage(
            space_id=space.id,
            title="Overview",
            slug="overview",
            content="Parent content",
            created_by_id=alice.id,
            updated_by_id=alice.id,
            created_at=parent_created_at,
            updated_at=parent_updated_at,
        )
        session.add(parent)
        await session.flush()
        child = WikiPage(
            space_id=space.id,
            parent_id=parent.id,
            title="Child",
            slug="child",
            content="Child content",
            created_by_id=bob.id,
            updated_by_id=bob.id,
            created_at=child_created_at,
            updated_at=child_updated_at,
        )
        session.add(child)
        await session.flush()
        session.add_all(
            [
                PageRevision(
                    page_id=child.id,
                    version=1,
                    title="Child",
                    content="Child content",
                    created_by_id=bob.id,
                    change_summary="Initial version",
                ),
                PageLike(page_id=child.id, user_id=alice.id),
                PageGroupRestriction(
                    page_id=child.id,
                    group_id=group.id,
                    permission=PageRestrictionPermission.view,
                ),
            ]
        )
        await session.flush()

        document = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert document.wikihub_backup.version == BACKUP_VERSION
        assert len(document.pages) >= 2
        assert document.groups[0].name == "Authors"
        await _wipe(session)

        report = await BackupService(session).import_document(document, dry_run=False)

        restored_alice = await AuthService(session).users.get_by_username("alice")
        assert restored_alice is not None and restored_alice.bio == "Knowledge keeper"
        restored_bob = await AuthService(session).users.get_by_username("bob")
        assert restored_bob is not None
        restored_space = await SpaceService(session).get_by_key("ENG")
        assert restored_space.visibility is SpaceVisibility.restricted
        restored_child = (
            await session.execute(select(WikiPage).where(WikiPage.slug == "child"))
        ).scalar_one()
        restored_parent = (
            await session.execute(select(WikiPage).where(WikiPage.slug == "overview"))
        ).scalar_one()
        assert restored_child.parent_id == restored_parent.id
        # The child goes through the restore's second, parent-linking pass -
        # exactly the UPDATE whose `onupdate` would silently re-stamp
        # `updated_at` to restore time if the importer didn't reapply it.
        assert restored_parent.created_at == parent_created_at
        assert restored_parent.updated_at == parent_updated_at
        assert restored_child.created_at == child_created_at
        assert restored_child.updated_at == child_updated_at
        assert restored_parent.created_by_id == restored_alice.id
        assert restored_parent.updated_by_id == restored_alice.id
        assert restored_child.created_by_id == restored_bob.id
        assert restored_child.updated_by_id == restored_bob.id
        assert report.created["group"] == 1
        assert report.created["page"] == len(document.pages)
        assert report.created["page_revision"] == 1
        assert report.created["page_like"] == 1
        assert report.created["page_group_restriction"] == 1

    async def test_restores_space_owners(self, session: AsyncSession) -> None:
        """`SpaceOwner` (Space Owner - independent of `SpaceMember`/legacy
        roles and of the additive permission tables) must round-trip through
        both the single-document export/import path and the full zip
        export/restore path, including a space with *more than one* explicit
        Owner - not just the one `SpaceService.create` adds automatically for
        its creator."""
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        permissions = PermissionService(session)

        # `_seed_instance` already makes alice the sole Owner (she created
        # the space) - add bob as a second, explicit Owner.
        await permissions.set_space_owners(space, [alice.id, bob.id], alice)

        document = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        exported_usernames = {
            entry.username for entry in document.space_owners if entry.space_key == "ENG"
        }
        assert exported_usernames == {"alice", "bob"}
        await _wipe(session)

        report = await BackupService(session).import_document(document, dry_run=False)
        assert report.created["space_owner"] == 2

        restored_space = await SpaceService(session).get_by_key("ENG")
        restored_owners = await PermissionService(session).list_space_owners(restored_space)
        assert {owner.username for owner in restored_owners} == {"alice", "bob"}

        # Re-importing the same document a second time must not duplicate
        # the (space, user) rows `SpaceOwner`'s unique constraint protects.
        second_report = await BackupService(session).import_document(document, dry_run=False)
        assert second_report.skipped["space_owner"] == 2
        assert len((await session.execute(select(SpaceOwner))).scalars().all()) == 2

    async def test_a_page_in_the_trash_comes_back_still_in_the_trash(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        pages = PageService(session)
        await pages.create(space, PageCreate(title="Kept"), alice)
        binned = await pages.create(space, PageCreate(title="Binned", content="Old notes"), alice)
        await pages.trash(space, binned, alice)

        document = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        exported = {entry.slug: entry for entry in document.pages}
        assert exported["kept"].deleted_at is None
        assert exported["binned"].deleted_at is not None
        assert exported["binned"].deleted_by_username == "alice"
        # Its history travels with it, so the archive restores cleanly.
        assert any(rev.page_slug == "binned" for rev in document.page_revisions)
        await _wipe(session)

        await BackupService(session).import_document(document, dry_run=False)
        restored_space = await SpaceService(session).get_by_key("ENG")
        restored_alice = (
            await session.execute(select(User).where(User.username == "alice"))
        ).scalar_one()
        fresh = PageService(session)
        assert (await fresh.get_by_slug(restored_space, "kept")).title == "Kept"
        trash = await fresh.list_trash(restored_space, restored_alice)
        assert [item.slug for item in trash.items] == ["binned"]
        assert trash.items[0].deleted_by_username == "alice"
        assert (
            await fresh.restore(restored_space, trash.items[0].id, restored_alice)
        ).slug == "binned"
        assert (await fresh.get_by_slug(restored_space, "binned")).content == "Old notes"

    async def test_full_zip_restores_space_owners(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        """Same guarantee as `test_restores_space_owners`, through the full
        zip export/restore path (`export_full_package`/`restore_full_package`)
        rather than the single-document one - the two paths build the backup
        document independently and must not drift apart."""
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        await PermissionService(session).set_space_owners(space, [alice.id, bob.id], alice)

        storage = cast(
            ObjectStorage,
            SimpleNamespace(get=AsyncMock(), put=AsyncMock(), delete=AsyncMock()),
        )
        archive = str(tmp_path / "space-owners.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]
        await _wipe(session)

        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)
        assert report.created["space_owner"] == 2

        restored_space = await SpaceService(session).get_by_key("ENG")
        restored_owners = await PermissionService(session).list_space_owners(restored_space)
        assert {owner.username for owner in restored_owners} == {"alice", "bob"}

    async def _restriction_fixture(self, session: AsyncSession):
        """A restricted parent, a child with its own list (still inheriting)
        and a child that stopped inheriting - plus a per-user block."""
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        pages = PageService(session)
        parent = await pages.create(space, PageCreate(title="Locked parent"), alice)
        child = await pages.create(space, PageCreate(title="Own list", parent_id=parent.id), alice)
        loose = await pages.create(space, PageCreate(title="Loose", parent_id=parent.id), alice)
        permissions = PermissionService(session)
        edit = PageRestrictionPermission.edit
        await permissions.set_page_restriction(
            parent, alice.id, edit, alice, group=False, present=True
        )
        await permissions.set_page_restriction(
            child, bob.id, edit, alice, group=False, present=True
        )
        await permissions.set_page_inheritance(loose, alice, inherit=False)
        await session.flush()
        return seeded

    async def _assert_restrictions_restored(self, session: AsyncSession) -> None:
        pages = {page.slug: page for page in (await session.execute(select(WikiPage))).scalars()}
        assert pages["locked-parent"].view_restricted is True
        assert pages["own-list"].view_restricted is True  # its own list, not Open
        assert pages["own-list"].inherit_restrictions is True
        assert pages["loose"].inherit_restrictions is False
        users = {user.username: user for user in (await session.execute(select(User))).scalars()}
        bob_page = pages["own-list"]
        permissions = PermissionService(session)
        assert await permissions.can_edit_page(bob_page, users["bob"])  # the own list is honoured

    async def test_page_restrictions_keep_their_switches_and_blocks_through_a_restore(
        self, session: AsyncSession
    ) -> None:
        seeded = await self._restriction_fixture(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert {p.slug: p.view_restricted for p in doc.pages}["own-list"] is True
        assert {p.slug: p.inherit_restrictions for p in doc.pages}["loose"] is False

        await _wipe(session)
        await BackupService(session).import_document(doc, dry_run=False)
        await self._assert_restrictions_restored(session)

    async def test_blocks_are_not_restored_as_grants(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        page = await PageService(session).create(space, PageCreate(title="Blocked page"), alice)
        session.add(
            PageUserRestriction(
                page_id=page.id,
                user_id=bob.id,
                permission=PageRestrictionPermission.view,
                denied=True,
            )
        )
        await session.flush()

        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert [(r.username, r.denied) for r in doc.page_user_restrictions] == [("bob", True)]

        await _wipe(session)
        await BackupService(session).import_document(doc, dry_run=False)
        row = (await session.execute(select(PageUserRestriction))).scalar_one()
        assert row.denied is True
        restored_page = (await session.execute(select(WikiPage))).scalars().all()[-1]
        assert restored_page.view_restricted is False  # a block does not close the page

    async def test_full_zip_keeps_page_restriction_switches(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await self._restriction_fixture(session)
        storage = cast(
            ObjectStorage,
            SimpleNamespace(get=AsyncMock(), put=AsyncMock(), delete=AsyncMock()),
        )
        archive = str(tmp_path / "restrictions.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]
        await _wipe(session)

        await BackupService(session).restore_full_package(archive, storage, dry_run=False)
        await self._assert_restrictions_restored(session)

    async def test_an_archive_without_the_restricted_flag_still_comes_back_closed(
        self, session: AsyncSession
    ) -> None:
        """Archives written before `view_restricted` was exported have the
        allow-list rows but no switch; the page must not come back Open."""
        seeded = await self._restriction_fixture(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        for entry in doc.pages:
            entry.view_restricted = None

        await _wipe(session)
        await BackupService(session).import_document(doc, dry_run=False)

        flags = {
            page.slug: page.view_restricted
            for page in (await session.execute(select(WikiPage))).scalars()
        }
        assert flags["locked-parent"] is True
        assert flags["own-list"] is True
        # `loose` stopped inheriting with a copy of the parent's list, so it too
        # carries allow-list rows and must come back closed.
        assert flags["loose"] is True

    async def test_owner_rows_that_cannot_be_restored_are_reported_not_fatal(
        self, session: AsyncSession, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """A backup can name an Owner who no longer exists, name the same Owner
        twice, or point at a space that vanished mid-restore - each is skipped
        with a reason instead of failing the whole restore."""
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        document = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert any(entry.username == "alice" for entry in document.space_owners)
        document.space_owners = [
            *document.space_owners,
            BackupSpaceOwner(space_key="ENG", username="nobody-at-all"),
            BackupSpaceOwner(space_key="ENG", username=alice.username),
            BackupSpaceOwner(space_key=" eng ", username=alice.username),
        ]
        await _wipe(session)

        service = BackupService(session)
        real_get_by_key = service.spaces.get_by_key

        async def get_by_key(key: str):
            # The space exists (its normalised key is in this run's created
            # set) but the lookup by the entry's own spelling finds nothing,
            # as it would if the space were removed concurrently.
            return None if key == " eng " else await real_get_by_key(key)

        monkeypatch.setattr(service.spaces, "get_by_key", get_by_key)
        report = await service.import_document(document, dry_run=False)

        restored_space = await SpaceService(session).get_by_key("ENG")
        owners = await PermissionService(session).list_space_owners(restored_space)
        assert "alice" in {owner.username for owner in owners}
        skipped_reasons = {item.reason for item in report.entries if item.kind == "space_owner"}
        assert {"missing_user", "already_owner", "missing_space"} <= skipped_reasons

    async def test_restored_pages_fall_back_to_created_at_when_updated_at_is_absent(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        space: Space = seeded["space"]  # type: ignore[assignment]
        alice: User = seeded["alice"]  # type: ignore[assignment]
        created = datetime(2019, 5, 1, tzinfo=UTC)
        parent = WikiPage(
            space_id=space.id,
            title="Root",
            slug="root-page",
            content="r",
            created_by_id=alice.id,
            updated_by_id=alice.id,
            created_at=created,
            updated_at=created,
        )
        session.add(parent)
        await session.flush()
        session.add(
            WikiPage(
                space_id=space.id,
                parent_id=parent.id,
                title="Leaf",
                slug="leaf-page",
                content="l",
                created_by_id=alice.id,
                updated_by_id=alice.id,
                created_at=created,
                updated_at=created,
            )
        )
        await session.flush()

        document = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        for entry in document.pages:
            entry.updated_at = None
        await _wipe(session)

        await BackupService(session).import_document(document, dry_run=False)

        for slug in ("root-page", "leaf-page"):
            page = (
                await session.execute(select(WikiPage).where(WikiPage.slug == slug))
            ).scalar_one()
            assert page.created_at == created
            assert page.updated_at == created

    async def test_restores_into_an_empty_instance(self, session: AsyncSession) -> None:
        """The behaviour the whole feature exists for."""
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document(  # type: ignore[arg-type]
            include_credentials=True
        )
        original_space_id = doc.spaces[0].id

        # Wipe everything, then restore from the document.
        await _wipe(session)

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert report.created["user"] == 3
        assert report.created["space"] == 1
        assert report.created["space_favorite"] == 1

        auth = AuthService(session)
        restored_alice = await auth.users.get_by_username("alice")
        assert restored_alice is not None
        # Identity is preserved, so an operator's existing references still line up.
        spaces = SpaceService(session)
        restored_space = await spaces.get_by_key("ENG")
        assert restored_space.id == original_space_id
        # Membership survived, resolved through natural keys.
        assert await spaces.role_of(restored_space, restored_alice) is SpaceRole.admin

    async def test_restores_pins_drafts_tags_and_page_labels(self, session: AsyncSession) -> None:
        """The per-user data _apply applies but nothing else exercises against a
        real database - every other case in this file covers it only with a
        mocked session (test_service_apply.py) or checks it made it into the
        *exported* document (test_service_export.py), never that a wipe-and-
        restore round trip actually lands it back in Postgres."""
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]

        page = WikiPage(
            space_id=space.id,
            title="Runbook",
            slug="runbook",
            content="<p>steps</p>",
            created_by_id=alice.id,
            updated_by_id=alice.id,
        )
        session.add(page)
        await session.flush()
        session.add_all(
            [
                UserPagePin(page_id=page.id, user_id=alice.id),
                PageDraft(
                    page_id=page.id,
                    user_id=bob.id,
                    content="<p>in progress</p>",
                    content_format="html",
                    edit_mode="normal",
                    base_updated_at=page.updated_at,
                ),
                UserTag(user_id=alice.id, name="on-call"),
                UserPageLabel(page_id=page.id, user_id=bob.id, name="needs-review"),
            ]
        )
        await session.flush()

        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert doc.wikihub_backup.counts["page_pins"] == 1
        assert doc.wikihub_backup.counts["page_drafts"] == 1
        assert doc.wikihub_backup.counts["user_tags"] == 1
        assert doc.wikihub_backup.counts["user_page_labels"] == 1

        await _wipe(session)

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert report.created["page_pin"] == 1
        assert report.created["page_draft"] == 1
        assert report.created["user_tag"] == 1
        assert report.created["user_page_label"] == 1

        restored_alice = await AuthService(session).users.get_by_username("alice")
        restored_bob = await AuthService(session).users.get_by_username("bob")
        restored_page = (
            await session.execute(select(WikiPage).where(WikiPage.slug == "runbook"))
        ).scalar_one()

        pin = await session.get(
            UserPagePin, {"page_id": restored_page.id, "user_id": restored_alice.id}
        )
        assert pin is not None

        draft = (
            await session.execute(
                select(PageDraft).where(
                    PageDraft.page_id == restored_page.id, PageDraft.user_id == restored_bob.id
                )
            )
        ).scalar_one()
        assert draft.content == "<p>in progress</p>"

        tag = (
            await session.execute(select(UserTag).where(UserTag.user_id == restored_alice.id))
        ).scalar_one()
        assert tag.name == "on-call"

        page_label = (
            await session.execute(
                select(UserPageLabel).where(UserPageLabel.page_id == restored_page.id)
            )
        ).scalar_one()
        assert page_label.name == "needs-review"
        assert page_label.user_id == restored_bob.id

    async def test_restores_the_comment_tree_with_likes_and_is_idempotent(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]

        page = WikiPage(
            space_id=space.id,
            title="Runbook",
            slug="runbook",
            content="<p>x</p>",
            created_by_id=alice.id,
            updated_by_id=alice.id,
        )
        session.add(page)
        await session.flush()
        root = PageComment(
            page_id=page.id,
            author_id=alice.id,
            body="root",
            mentions=["bob"],
            created_at=datetime(2026, 1, 1, tzinfo=UTC),
        )
        session.add(root)
        await session.flush()
        reply = PageComment(
            page_id=page.id,
            parent_id=root.id,
            author_id=bob.id,
            body="reply",
            created_at=datetime(2026, 1, 2, tzinfo=UTC),
        )
        session.add(reply)
        await session.flush()
        session.add(CommentLike(comment_id=reply.id, user_id=alice.id))
        await session.flush()
        root_id, reply_id = root.id, reply.id

        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert doc.wikihub_backup.counts["page_comments"] == 2
        scoped = await BackupService(session).export_document(space_keys=["NOPE"])
        assert scoped.page_comments == []

        await _wipe(session)
        report = await BackupService(session).import_document(doc, dry_run=False)
        assert report.created["page_comment"] == 2

        restored = {row.id: row for row in (await session.execute(select(PageComment))).scalars()}
        assert set(restored) == {root_id, reply_id}
        assert restored[reply_id].parent_id == root_id
        assert restored[root_id].mentions == ["bob"]
        assert restored[reply_id].created_at == datetime(2026, 1, 2, tzinfo=UTC)
        assert await _count(session, CommentLike) == 1

        again = await BackupService(session).import_document(doc, dry_run=False)
        assert again.created.get("page_comment", 0) == 0
        assert await _count(session, PageComment) == 2
        assert await _count(session, CommentLike) == 1

    async def test_restores_page_shares_once_and_keeps_a_removed_sharer_share(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        bob: User = seeded["bob"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        page = WikiPage(
            space_id=space.id,
            title="Runbook",
            slug="runbook",
            content="<p>x</p>",
            created_by_id=alice.id,
            updated_by_id=alice.id,
        )
        session.add(page)
        await session.flush()
        shared = PageShare(
            page_id=page.id,
            shared_by_id=alice.id,
            recipient_id=bob.id,
            created_at=datetime(2026, 1, 3, tzinfo=UTC),
        )
        orphan = PageShare(page_id=page.id, shared_by_id=None, recipient_id=bob.id)
        session.add_all([shared, orphan])
        await session.flush()
        shared_id = shared.id

        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert doc.wikihub_backup.counts["page_shares"] == 2
        scoped = await BackupService(session).export_document(space_keys=[space.key])
        assert len(scoped.page_shares) == 2
        elsewhere = await BackupService(session).export_document(space_keys=["NOPE"])
        assert elsewhere.page_shares == []

        await _wipe(session)
        report = await BackupService(session).import_document(doc, dry_run=False)
        assert report.created["page_share"] == 2
        restored = await session.get(PageShare, shared_id)
        assert restored is not None
        assert restored.created_at == datetime(2026, 1, 3, tzinfo=UTC)
        assert {
            row.shared_by_id is None for row in (await session.execute(select(PageShare))).scalars()
        } == {True, False}

        again = await BackupService(session).import_document(doc, dry_run=False)
        assert again.created.get("page_share", 0) == 0
        assert await _count(session, PageShare) == 2

        # A share to someone the backup does not carry cannot be restored.
        ghost = doc.model_copy(
            update={
                "page_shares": [
                    doc.page_shares[0].model_copy(
                        update={"id": uuid.uuid4(), "recipient_username": "ghost"}
                    )
                ]
            }
        )
        missing = await BackupService(session).import_document(ghost, dry_run=False)
        reasons = {(e.kind, e.reason) for e in missing.entries if e.outcome == "skipped"}
        assert ("page_share", "missing_reference") in reasons
        assert await _count(session, PageShare) == 2

    async def test_credentials_survive_when_exported(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document(  # type: ignore[arg-type]
            include_credentials=True
        )
        await _wipe(session)

        await BackupService(session).import_document(doc, dry_run=False)

        assert (
            await AuthService(session).authenticate("alice", "alice-pass-1", accept_privacy=True)
        ).username == "alice"

    async def test_restored_user_without_a_hash_cannot_sign_in_until_reset(
        self, session: AsyncSession
    ) -> None:
        """The documented consequence of the credential-free default."""
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert "alice" in report.users_without_password

        auth = AuthService(session)
        with pytest.raises(AuthenticationError):
            await auth.authenticate("alice", "alice-pass-1", accept_privacy=True)

        # The admin reset endpoint is the recovery path.
        restored = await auth.users.get_by_username("alice")
        assert restored is not None
        await auth.reset_password(restored.id, "a-fresh-password-1")
        assert (
            await auth.authenticate("alice", "a-fresh-password-1", accept_privacy=True)
        ).id == restored.id


class TestDryRun:
    async def test_late_restore_error_rolls_back_every_written_row(
        self, session: AsyncSession, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        seeded = await _seed_instance(session)
        document = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)
        service = BackupService(session)

        async def write_then_fail(*_args: object) -> None:
            session.add(
                User(
                    username="partial",
                    email="partial@example.com",
                    full_name="Partial",
                    is_active=True,
                    is_superuser=False,
                    is_protected=False,
                )
            )
            await session.flush()
            raise RuntimeError("forced late restore failure")

        monkeypatch.setattr(service, "_apply", write_then_fail)
        with pytest.raises(RuntimeError, match="forced late restore failure"):
            await service.import_document(document, dry_run=False)

        assert await _count(session, User) == 0

    async def test_changes_nothing(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)

        report = await BackupService(session).import_document(doc, dry_run=True)

        assert report.created["user"] == 3
        # ...but nothing was actually written.
        assert await _count(session, User) == 0

    async def test_predicts_the_real_run_exactly(self, session: AsyncSession) -> None:
        """What makes the preview trustworthy."""
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)

        preview = await BackupService(session).import_document(doc, dry_run=True)
        applied = await BackupService(session).import_document(doc, dry_run=False)

        assert preview.created == applied.created
        assert preview.skipped == applied.skipped
        assert preview.errors == applied.errors


class TestConflicts:
    async def test_existing_username_is_skipped_not_overwritten(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document(  # type: ignore[arg-type]
            include_credentials=True
        )

        auth = AuthService(session)
        before = await auth.users.get_by_username("alice")
        assert before is not None
        original_hash, original_email = before.password_hash, before.email

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert report.skipped["user"] == 3
        assert "user" not in report.created
        after = await auth.users.get_by_username("alice")
        assert after is not None
        assert after.password_hash == original_hash
        assert after.email == original_email

    async def test_existing_space_key_is_skipped(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert report.skipped["space"] == 1
        reasons = {e.reason for e in report.entries if e.kind == "space"}
        assert reasons == {"key_exists"}
        assert report.conflicting_space_keys == ["ENG"]


class TestProtectedAccountShielding:
    async def test_backup_user_never_becomes_protected(self, session: AsyncSession) -> None:
        """The single most important guarantee in the importer."""
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]

        # A hostile/foreign document claiming a protected account.
        rogue = doc.users[0].model_copy(
            update={
                "username": unique("rogue"),
                "email": f"{unique('rogue')}@example.com",
                "is_protected": True,
                "is_superuser": True,
                "id": uuid.uuid4(),
            }
        )
        doc.users = [rogue]

        await BackupService(session).import_document(doc, dry_run=False)

        created = await AuthService(session).users.get_by_username(rogue.username)
        assert created is not None
        assert created.is_protected is False

    async def test_collision_with_the_local_protected_admin_is_skipped(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        admin: User = seeded["admin"]  # type: ignore[assignment]
        original_hash = admin.password_hash

        doc = await BackupService(session, actor=admin).export_document(include_credentials=True)

        report = await BackupService(session).import_document(doc, dry_run=False)

        reasons = {e.reason for e in report.entries if e.label == "admin"}
        assert reasons == {"conflicts_with_protected_account"}
        # The local protected account is untouched.
        assert admin.password_hash == original_hash
        assert admin.is_protected is True


class TestMalformedInput:
    async def test_unsupported_version_is_rejected(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        payload = json.loads(doc.model_dump_json())
        payload["wikihub_backup"]["version"] = 99

        # Version is a Literal, so the schema itself refuses to build.
        with pytest.raises(Exception) as excinfo:
            BackupDocument.model_validate(payload)
        assert "version" in str(excinfo.value)

    async def test_service_rejects_a_mismatched_version(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        # Bypass schema validation to reach the service-level guard.
        object.__setattr__(doc.wikihub_backup, "version", 99)

        with pytest.raises(BadRequestError, match="Unsupported backup version"):
            await BackupService(session).import_document(doc, dry_run=True)


class TestReapAbandonedExportJobs:
    """Regression test: a real overwrite restore (43 spaces, ~3,000 pages) went
    quiet for just over `STALE_JOB_AFTER` while inside `restore_full_package`'s
    checkpoint-free SAVEPOINT phase, got marked "failed" by the minute-ly
    reaper while it was still correctly running, and finished successfully a
    few minutes later with that stale error still sitting on its row. A
    restore gets a much longer grace window than every other job kind for
    exactly this reason.
    """

    async def test_a_restore_past_the_export_cutoff_but_within_its_own_is_left_running(
        self, session: AsyncSession
    ) -> None:
        stale_for_export = datetime.now(UTC) - STALE_JOB_AFTER - timedelta(seconds=1)
        restore = BackupJob(
            kind="full_import",
            status="running",
            phase="restoring",
            heartbeat_at=stale_for_export,
        )
        session.add(restore)
        await session.flush()

        assert await reap_abandoned_export_jobs(session) == 0
        await session.refresh(restore)
        assert restore.status == "running"
        assert restore.error is None

    async def test_a_restore_past_its_own_longer_cutoff_is_reaped(
        self, session: AsyncSession
    ) -> None:
        stale_for_restore = datetime.now(UTC) - STALE_RESTORE_JOB_AFTER - timedelta(seconds=1)
        restore = BackupJob(
            kind="full_import",
            status="running",
            phase="restoring",
            heartbeat_at=stale_for_restore,
        )
        session.add(restore)
        await session.flush()

        assert await reap_abandoned_export_jobs(session) == 1
        await session.refresh(restore)
        assert restore.status == "failed"
        assert restore.error == "The export worker stopped before this job finished."

    async def test_an_export_still_uses_the_short_cutoff(self, session: AsyncSession) -> None:
        """The wider grace period is specific to restores - an export never
        enters the checkpoint-free phase, so its own stale worker should keep
        being caught quickly rather than borrowing the restore's patience."""
        stale_for_export = datetime.now(UTC) - STALE_JOB_AFTER - timedelta(seconds=1)
        export = BackupJob(
            kind="full_export",
            status="running",
            phase="exporting",
            heartbeat_at=stale_for_export,
        )
        session.add(export)
        await session.flush()

        assert await reap_abandoned_export_jobs(session) == 1
        await session.refresh(export)
        assert export.status == "failed"


class TestRunBackupJobPersistsOutput:
    """Regression test: `checkpoint_backup_job()` opens with
    `session.refresh(job)`, which - with `autoflush` off on this session -
    discards any assignment on `job` made since the last commit before it is
    ever flushed. Calling it again right after setting `output_key`/
    `output_filename` silently wiped them: the job still finished "complete",
    just with nothing a download link could ever point at. A mocked session
    (as `test_run_backup_job_complete` in the unit suite uses) cannot catch
    this - its `.refresh()` is a no-op - so this needs a real one.
    """

    async def test_a_completed_export_keeps_its_output_filename(
        self, session: AsyncSession
    ) -> None:
        objects: dict[str, bytes] = {}

        async def put(key: str, data: object, **_kwargs: object) -> None:
            objects[key] = data.read() if hasattr(data, "read") else data

        storage = cast(ObjectStorage, SimpleNamespace(put=put))

        job = BackupJob(kind="full_export", status="queued", phase="queued")
        session.add(job)
        await session.flush()

        await run_backup_job(session, storage, job.id)

        await session.refresh(job)
        assert job.status == "complete"
        assert job.output_key and job.output_filename
        assert job.output_key in objects

    async def test_a_completed_automated_export_lands_in_the_mounted_directory(
        self, session: AsyncSession, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        # The automated path never calls storage.put() at all - os.replace()
        # moves the file straight into the host-mounted directory instead
        # (see run_backup_job's own comment on why: object storage would
        # make the automated-backups panel's download/delete routes, which
        # read straight off that directory, unable to find it).
        monkeypatch.setattr(
            "app.modules.backup.automated.configured_directory",
            AsyncMock(return_value=tmp_path),
        )
        storage = cast(ObjectStorage, SimpleNamespace(put=AsyncMock()))
        job = BackupJob(kind="full_export", status="queued", phase="queued", automated=True)
        session.add(job)
        await session.flush()

        await run_backup_job(session, storage, job.id)

        await session.refresh(job)
        assert job.status == "complete"
        assert job.local_filename and job.output_filename == job.local_filename
        assert (tmp_path / job.local_filename).is_file()
        # Nothing left behind under its original temp name.
        assert list(tmp_path.iterdir()) == [tmp_path / job.local_filename]

    async def test_an_automated_job_is_named_from_the_moment_it_is_created(
        self, session: AsyncSession
    ) -> None:
        """The history table used to have nothing to show for a scheduled
        backup until it finished - or, for one cancelled mid-run, ever - and
        fell back to a bare timestamp instead. The name is a pure function of
        `created_at`, so `create_export_job` sets it immediately rather than
        waiting for the export to actually produce a file."""
        job = await create_export_job(session, actor_id=None, kind="full_export", automated=True)

        assert job.output_filename == f"wikihub-auto-backup-{job.created_at:%d%m%Y-%H%M%S}.zip"
        # Distinct from `local_filename`, which means "a file exists on disk
        # under this name" and must stay unset until the export actually
        # writes one.
        assert job.local_filename is None

    async def test_a_manual_job_is_not_pre_named(self, session: AsyncSession) -> None:
        job = await create_export_job(session, actor_id=None, kind="full_export")

        assert job.output_filename is None

    async def test_export_checkpoints_progress_while_streaming_revisions(
        self, session: AsyncSession
    ) -> None:
        # Distinct from the two tests above: those run against an empty
        # instance, so the revision-streaming loop's own per-batch
        # `checkpoint_backup_job()` call never actually runs. A page needs at
        # least one revision for that loop to have anything to iterate.
        seeded = await _seed_instance(session)
        space = cast(Space, seeded["space"])
        alice = cast(User, seeded["alice"])
        page = WikiPage(
            space_id=space.id,
            title="Doc",
            slug="doc",
            content="Body",
            created_by_id=alice.id,
            updated_by_id=alice.id,
        )
        session.add(page)
        await session.flush()
        session.add(
            PageRevision(
                page_id=page.id,
                version=1,
                title="Doc",
                content="Body",
                created_by_id=alice.id,
                change_summary="Initial version",
            )
        )
        await session.flush()

        objects: dict[str, bytes] = {}

        async def put(key: str, data: object, **_kwargs: object) -> None:
            objects[key] = data.read() if hasattr(data, "read") else data

        storage = cast(ObjectStorage, SimpleNamespace(put=put))
        job = BackupJob(kind="full_export", status="queued", phase="queued")
        session.add(job)
        await session.flush()

        await run_backup_job(session, storage, job.id)

        await session.refresh(job)
        assert job.status == "complete"
        assert job.heartbeat_at is not None


# ---------------------------------------------------------------------------
# Issues are part of the instance, so they must survive a backup and a restore.
# ---------------------------------------------------------------------------


def _fake_storage(objects: dict[str, bytes]) -> ObjectStorage:
    async def get(key: str) -> bytes:
        return objects[key]

    async def put(key: str, data: object, **_kwargs: object) -> None:
        objects[key] = data.read() if hasattr(data, "read") else data  # type: ignore[assignment,union-attr]

    async def delete(key: str) -> None:
        objects.pop(key, None)

    return cast(ObjectStorage, SimpleNamespace(get=get, put=put, delete=delete))


async def _seed_issue(session: AsyncSession, seeded: dict[str, object]) -> Issue:
    """Alice reported an issue Bob took and closed, with a note and a screenshot."""
    alice: User = seeded["alice"]  # type: ignore[assignment]
    bob: User = seeded["bob"]  # type: ignore[assignment]
    admin: User = seeded["admin"]  # type: ignore[assignment]
    closed_at = datetime(2026, 10, 2, 8, 30, tzinfo=UTC)
    issue = Issue(
        reporter_id=alice.id,
        title="Page will not save",
        description="I click **save** and nothing happens.",
        status="done",
        assignee_id=bob.id,
        labels=["bug", "question"],
        page_url="/spaces/ENG",
        resolved_at=closed_at,
    )
    issue.created_at = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
    issue.updated_at = closed_at
    session.add(issue)
    await session.flush()
    internal = IssueNote(issue_id=issue.id, author_id=bob.id, body="Reproduced on staging.")
    internal.created_at = datetime(2026, 10, 1, 10, 0, tzinfo=UTC)
    public = IssueNote(
        issue_id=issue.id, author_id=admin.id, body="Fixed in the next release.", public=True
    )
    public.created_at = closed_at
    session.add_all([internal, public])
    session.add(
        IssueAttachment(
            issue_id=issue.id,
            filename="shot.png",
            content_type="image/png",
            object_key=f"issues/{issue.id}/source/shot.png",
            size_bytes=9,
        )
    )
    await session.flush()
    return issue


class TestIssues:
    async def test_document_export_carries_issues_with_notes(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        issue = await _seed_issue(session, seeded)

        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]

        assert doc.wikihub_backup.counts["issues"] == 1
        [entry] = doc.issues
        assert entry.id == issue.id
        assert (entry.reporter_username, entry.assignee_username) == ("alice", "bob")
        assert entry.labels == ["bug", "question"]
        assert entry.status == "done" and entry.resolved_at is not None
        assert [(n.author_username, n.public) for n in entry.notes] == [
            ("bob", False),
            ("admin", True),
        ]

    async def test_a_backup_scoped_to_some_spaces_still_carries_every_issue(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        await _seed_issue(session, seeded)

        doc = await BackupService(session, actor=seeded["admin"]).export_document(  # type: ignore[arg-type]
            space_keys=["ENG"]
        )

        assert [issue.title for issue in doc.issues] == ["Page will not save"]
        assert doc.wikihub_backup.counts["issues"] == 1

    async def test_full_zip_round_trip_restores_issue_notes_and_screenshot(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        issue = await _seed_issue(session, seeded)
        issue_id = issue.id
        objects = {f"issues/{issue_id}/source/shot.png": b"png-bytes"}
        storage = _fake_storage(objects)
        archive = str(tmp_path / "issues.zip")

        manifest = await BackupService(session, actor=seeded["admin"]).export_full_package(  # type: ignore[arg-type]
            archive, storage
        )
        assert manifest["counts"]["issues"] == 1
        assert manifest["counts"]["issue_attachments"] == 1
        assert any(e["path"].startswith("objects/issue-attachments/") for e in manifest["entries"])

        await _wipe(session)
        objects.clear()
        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)

        assert report.created["issue"] == 1
        assert report.created["issue_note"] == 2
        assert report.created["issue_attachment"] == 1
        restored = (await session.execute(select(Issue))).scalar_one()
        # Same id, text, labels, status and timestamps as before.
        assert restored.id == issue_id
        assert restored.title == "Page will not save"
        assert restored.description == "I click **save** and nothing happens."
        assert restored.labels == ["bug", "question"]
        assert restored.status == "done"
        assert restored.page_url == "/spaces/ENG"
        assert restored.created_at == datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
        assert restored.resolved_at == datetime(2026, 10, 2, 8, 30, tzinfo=UTC)
        users = AuthService(session).users
        alice, bob = await users.get_by_username("alice"), await users.get_by_username("bob")
        assert alice is not None and bob is not None
        assert (restored.reporter_id, restored.assignee_id) == (alice.id, bob.id)
        notes = list(
            (await session.execute(select(IssueNote).order_by(IssueNote.created_at))).scalars()
        )
        assert [(n.body, n.public) for n in notes] == [
            ("Reproduced on staging.", False),
            ("Fixed in the next release.", True),
        ]
        shot = (await session.execute(select(IssueAttachment))).scalar_one()
        assert shot.issue_id == restored.id and shot.filename == "shot.png"
        assert objects[shot.object_key] == b"png-bytes"

    async def test_restoring_twice_does_not_duplicate_issues_or_screenshots(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        issue = await _seed_issue(session, seeded)
        objects = {f"issues/{issue.id}/source/shot.png": b"png-bytes"}
        storage = _fake_storage(objects)
        archive = str(tmp_path / "twice.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(  # type: ignore[arg-type]
            archive, storage
        )

        # Everything is already here: the issue is skipped, and so is its file.
        report = await BackupService(session).restore_full_package(archive, storage, dry_run=False)

        assert report.skipped["issue"] == 1
        assert "issue" not in report.created
        assert "issue_attachment" not in report.created
        assert await _count(session, Issue) == 1
        assert await _count(session, IssueAttachment) == 1
        assert await _count(session, IssueNote) == 2

    async def test_dry_run_predicts_issues_and_writes_nothing(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        await _seed_issue(session, seeded)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)

        preview = await BackupService(session).import_document(doc, dry_run=True)
        assert await _count(session, Issue) == 0
        applied = await BackupService(session).import_document(doc, dry_run=False)

        assert preview.created == applied.created
        assert applied.created["issue"] == 1
        assert await _count(session, Issue) == 1

    async def test_an_issue_whose_reporter_is_missing_is_skipped_and_reported(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        await _seed_issue(session, seeded)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)
        # Users are restored from the document, so remove the reporter from it.
        doc = doc.model_copy(update={"users": [u for u in doc.users if u.username != "alice"]})

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert report.skipped["issue"] == 1
        assert any(e.kind == "issue" and e.reason == "missing_reporter" for e in report.entries)
        assert await _count(session, Issue) == 0

    async def test_unknown_labels_and_status_are_cleaned_on_restore(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_instance(session)
        await _seed_issue(session, seeded)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)
        doc.issues[0].labels = ["bug", "wontfix", "made-up"]
        doc.issues[0].status = "exploded"

        await BackupService(session).import_document(doc, dry_run=False)

        restored = (await session.execute(select(Issue))).scalar_one()
        assert restored.labels == ["bug"]
        assert restored.status == "open"

    async def test_old_backups_without_issues_still_restore(self, session: AsyncSession) -> None:
        seeded = await _seed_instance(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        payload = json.loads(doc.model_dump_json())
        payload.pop("issues")
        await _wipe(session)

        report = await BackupService(session).import_document(
            BackupDocument.model_validate(payload), dry_run=False
        )

        assert report.created["user"] == 3
        assert "issue" not in report.created

    async def test_a_tampered_issue_screenshot_is_rejected_before_anything_is_written(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        issue = await _seed_issue(session, seeded)
        objects = {f"issues/{issue.id}/source/shot.png": b"png-bytes"}
        storage = _fake_storage(objects)
        archive = tmp_path / "tamper.zip"
        await BackupService(session, actor=seeded["admin"]).export_full_package(  # type: ignore[arg-type]
            str(archive), storage
        )
        # Replace the screenshot's bytes inside the archive: the checksum no longer matches.
        broken = tmp_path / "broken.zip"
        with zipfile.ZipFile(archive) as source, zipfile.ZipFile(broken, "w") as target:
            for item in source.infolist():
                data = source.read(item.filename)
                if item.filename.startswith("objects/issue-attachments/"):
                    data = b"tampered!"
                target.writestr(item.filename, data)
        await _wipe(session)

        with pytest.raises(BadRequestError):
            await BackupService(session).restore_full_package(str(broken), storage, dry_run=False)
        assert await _count(session, Issue) == 0


# --- comments and every kind of permission, through both backup paths --------


async def _seed_permissions_and_discussion(session: AsyncSession) -> dict[str, object]:
    """One of everything a restore must bring back for access and discussion:
    a Restricted space with direct, group and owner grants; a group with two
    owners and a global permission; a user's own global-permission overrides
    (one grant, one denial); a page restricted to a group with a per-user
    block, a child following it and a child that stopped inheriting; a
    comment thread with a like, and a page like."""
    seeded = await _seed_instance(session)
    alice: User = seeded["alice"]  # type: ignore[assignment]
    bob: User = seeded["bob"]  # type: ignore[assignment]
    carol = await AuthService(session).create_user(
        UserCreate(
            username="carol", email="carol@example.com", full_name="Carol", password="carol-pass-1"
        )
    )
    permissions = PermissionService(session)

    space = await SpaceService(session).create(
        SpaceCreate(key="SEC", name="Secured", visibility=SpaceVisibility.restricted), alice
    )
    team = Group(name="team-sec", description="Security", owner_id=alice.id)
    session.add(team)
    await session.flush()
    session.add_all(
        [
            GroupOwner(group_id=team.id, user_id=alice.id),
            GroupOwner(group_id=team.id, user_id=bob.id),
            GroupMember(group_id=team.id, user_id=carol.id),
            GroupGlobalPermission(group_id=team.id, permission=GlobalPermission.manage_groups),
            UserGlobalPermissionOverride(
                user_id=bob.id, permission=GlobalPermission.manage_users, enabled=True
            ),
            UserGlobalPermissionOverride(
                user_id=carol.id, permission=GlobalPermission.manage_groups, enabled=False
            ),
        ]
    )
    await session.flush()
    await permissions.set_space_permission(
        space, team.id, Permission.add, alice, group=True, present=True
    )
    await permissions.set_space_permission(
        space, bob.id, Permission.view, alice, group=False, present=True
    )
    await permissions.set_space_owners(space, [alice.id], alice)

    pages = PageService(session)
    locked = await pages.create(space, PageCreate(title="Locked"), alice)
    follows = await pages.create(space, PageCreate(title="Follows", parent_id=locked.id), alice)
    loose = await pages.create(space, PageCreate(title="Loose", parent_id=locked.id), alice)
    view = PageRestrictionPermission.view
    await permissions.set_page_restriction(
        locked, team.id, PageRestrictionPermission.edit, alice, group=True, present=True
    )
    await permissions.set_page_restriction(locked, bob.id, view, alice, group=False, present=True)
    await permissions.set_page_permission_denial(
        locked, carol.id, view, alice, group=False, denied=True
    )
    await permissions.set_page_inheritance(loose, alice, inherit=False)

    root = PageComment(page_id=follows.id, author_id=alice.id, body="root @bob", mentions=["bob"])
    session.add(root)
    await session.flush()
    reply = PageComment(page_id=follows.id, parent_id=root.id, author_id=bob.id, body="reply")
    session.add(reply)
    await session.flush()
    session.add_all(
        [
            CommentLike(comment_id=reply.id, user_id=alice.id),
            PageLike(page_id=follows.id, user_id=bob.id),
        ]
    )
    await session.flush()
    return {**seeded, "carol": carol}


async def _assert_permissions_and_discussion(session: AsyncSession) -> None:
    session.expunge_all()
    users = {u.username: u for u in (await session.execute(select(User))).scalars()}
    alice, bob, carol = users["alice"], users["bob"], users["carol"]
    permissions = PermissionService(session)

    team = (await session.execute(select(Group).where(Group.name == "team-sec"))).scalar_one()
    owner_ids = set(
        (
            await session.execute(select(GroupOwner.user_id).where(GroupOwner.group_id == team.id))
        ).scalars()
    )
    assert owner_ids == {alice.id, bob.id}
    assert (
        await permissions.has_global(carol, GlobalPermission.manage_groups) is False
    )  # denial kept
    assert await permissions.has_global(bob, GlobalPermission.manage_users) is True  # grant kept

    space = await SpaceService(session).get_by_key("SEC")
    assert space.visibility is SpaceVisibility.restricted
    assert {o.username for o in await permissions.list_space_owners(space)} == {"alice"}
    assert Permission.add in await permissions.effective_permissions(space, carol)  # via the group
    assert Permission.add not in await permissions.effective_permissions(
        space, bob
    )  # direct View only

    pages = {p.slug: p for p in (await session.execute(select(WikiPage))).scalars()}
    locked, follows, loose = pages["locked"], pages["follows"], pages["loose"]
    assert locked.view_restricted is True and loose.inherit_restrictions is False
    # Same effective access as before the backup.
    assert await permissions.can_view_page(follows, bob)
    assert not await permissions.can_edit_page(follows, bob)
    assert not await permissions.can_view_page(locked, carol)  # the block survives
    assert await permissions.can_edit_page(follows, alice)

    comments = list((await session.execute(select(PageComment))).scalars())
    assert len(comments) == 2
    replies = [c for c in comments if c.parent_id is not None]
    assert len(replies) == 1 and replies[0].body == "reply"
    assert await _count(session, CommentLike) == 1
    assert await _count(session, PageLike) == 1


class TestPermissionsAndCommentsRoundTrip:
    async def test_document_restore_keeps_every_permission_and_comment(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_permissions_and_discussion(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        assert {g.name: sorted(g.owner_usernames) for g in doc.groups}["team-sec"] == [
            "alice",
            "bob",
        ]
        assert {
            (o.username, o.permission.value, o.enabled)
            for o in doc.user_global_permission_overrides
        } == {
            ("bob", "manage_users", True),
            ("carol", "manage_groups", False),
        }

        await _wipe(session)
        report = await BackupService(session).import_document(doc, dry_run=False)
        assert report.created["user_global_permission_override"] == 2
        await _assert_permissions_and_discussion(session)

        # Restoring again over the result changes nothing.
        again = await BackupService(session).import_document(doc, dry_run=False)
        assert again.created.get("user_global_permission_override", 0) == 0
        assert again.created.get("page_comment", 0) == 0
        await _assert_permissions_and_discussion(session)

    async def test_full_zip_restore_keeps_every_permission_and_comment(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_permissions_and_discussion(session)
        storage = cast(
            ObjectStorage,
            SimpleNamespace(get=AsyncMock(), put=AsyncMock(), delete=AsyncMock()),
        )
        archive = str(tmp_path / "permissions.zip")
        await BackupService(session, actor=seeded["admin"]).export_full_package(archive, storage)  # type: ignore[arg-type]
        await _wipe(session)

        await BackupService(session).restore_full_package(archive, storage, dry_run=False)
        await _assert_permissions_and_discussion(session)

    async def test_an_older_archive_without_owner_list_keeps_the_primary_owner(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_permissions_and_discussion(session)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        for group in doc.groups:
            group.owner_usernames = []
        doc.user_global_permission_overrides = []

        await _wipe(session)
        await BackupService(session).import_document(doc, dry_run=False)
        team = (await session.execute(select(Group).where(Group.name == "team-sec"))).scalar_one()
        owner_names = set(
            (
                await session.execute(
                    select(User.username)
                    .join(GroupOwner, GroupOwner.user_id == User.id)
                    .where(GroupOwner.group_id == team.id)
                )
            ).scalars()
        )
        assert owner_names == {"alice"}


class TestRestoreEdges:
    async def test_entries_that_point_nowhere_are_skipped_and_reported(
        self, session: AsyncSession
    ) -> None:
        seeded = await _seed_permissions_and_discussion(session)
        await _seed_issue(session, seeded)
        doc = await BackupService(session, actor=seeded["admin"]).export_document()  # type: ignore[arg-type]
        await _wipe(session)
        root, reply = sorted(doc.page_comments, key=lambda c: c.parent_id is not None)
        [issue] = doc.issues
        [override] = doc.user_global_permission_overrides[:1]
        doc = doc.model_copy(
            update={
                "page_comments": [
                    root.model_copy(update={"liked_by": [*root.liked_by, "ghost"]}),
                    reply,
                    reply.model_copy(update={"id": uuid.uuid4(), "parent_id": uuid.uuid4()}),
                    reply.model_copy(update={"id": uuid.uuid4(), "page_slug": "gone"}),
                ],
                "user_global_permission_overrides": [
                    *doc.user_global_permission_overrides,
                    override.model_copy(update={"username": "ghost"}),
                ],
                # Without a creation time an issue can only be matched by its id.
                "issues": [issue.model_copy(update={"created_at": None})],
            }
        )

        report = await BackupService(session).import_document(doc, dry_run=False)

        reasons = {(e.kind, e.reason) for e in report.entries if e.outcome == "skipped"}
        assert ("page_comment", "missing_parent") in reasons
        assert ("page_comment", "missing_reference") in reasons
        assert ("user_global_permission_override", "missing_user") in reasons
        assert report.created["page_comment"] == 2
        # The like from an account the backup does not carry is dropped.
        assert await _count(session, CommentLike) == 1
        assert report.created["issue"] == 1

    async def test_an_issue_screenshot_the_manifest_does_not_vouch_for_is_rejected(
        self, session: AsyncSession, tmp_path: Path
    ) -> None:
        seeded = await _seed_instance(session)
        issue = await _seed_issue(session, seeded)
        storage = _fake_storage({f"issues/{issue.id}/source/shot.png": b"png-bytes"})
        archive = tmp_path / "source.zip"
        await BackupService(session, actor=seeded["admin"]).export_full_package(  # type: ignore[arg-type]
            str(archive), storage
        )
        # Rewrite the workspace data so its screenshot checksum is wrong, and
        # re-sign that file in the manifest: every file is intact, but the
        # data no longer agrees with the manifest about the screenshot.
        forged = tmp_path / "forged.zip"
        with zipfile.ZipFile(archive) as source, zipfile.ZipFile(forged, "w") as target:
            document = json.loads(source.read("data/workspace.json"))
            document["issues"][0]["attachments"][0]["sha256"] = "0" * 64
            data = json.dumps(document).encode()
            manifest = json.loads(source.read("manifest.json"))
            for entry in manifest["entries"]:
                if entry["path"] == "data/workspace.json":
                    entry["sha256"] = hashlib.sha256(data).hexdigest()
                    entry["size_bytes"] = len(data)
            for item in source.infolist():
                if item.filename == "data/workspace.json":
                    target.writestr(item.filename, data)
                elif item.filename == "manifest.json":
                    target.writestr(item.filename, json.dumps(manifest))
                else:
                    target.writestr(item.filename, source.read(item.filename))
        await _wipe(session)

        with pytest.raises(BadRequestError) as caught:
            await BackupService(session).restore_full_package(str(forged), storage, dry_run=False)

        assert caught.value.code == "backup_checksum_failed"
        assert await _count(session, Issue) == 0


class TestOldArchivesAndLateRows:
    async def test_an_old_archive_whose_ids_are_taken_gets_new_ids_and_dates(
        self, session: AsyncSession
    ) -> None:
        """An archive from another instance: its ids belong to other rows here,
        and it is old enough to carry no timestamps. Everything still comes in,
        and nothing already here is touched."""
        seeded = await _seed_permissions_and_discussion(session)
        alice: User = seeded["alice"]  # type: ignore[assignment]
        space: Space = seeded["space"]  # type: ignore[assignment]
        group = (await session.execute(select(Group))).scalars().first()
        page = (await session.execute(select(WikiPage))).scalars().first()
        assert group is not None and page is not None
        comment_id, share_id = uuid.uuid4(), uuid.uuid4()
        doc = BackupDocument.model_validate(
            {
                "wikihub_backup": {
                    "version": BACKUP_VERSION,
                    "exported_at": datetime(2020, 1, 1, tzinfo=UTC),
                    "app_version": "old",
                    "site_name": "Old",
                    "includes_credentials": False,
                },
                "users": [{"id": alice.id, "username": "olduser", "email": "old@example.com"}],
                "spaces": [{"id": space.id, "key": "OLD", "name": "Old space"}],
                "groups": [{"id": group.id, "name": "old-team", "owner_username": "olduser"}],
                "pages": [{"id": page.id, "space_key": "OLD", "slug": "old", "title": "Old page"}],
                "page_comments": [
                    {
                        "id": comment_id,
                        "page_space_key": "OLD",
                        "page_slug": "old",
                        "author_username": "olduser",
                        "body": "still here",
                    }
                ],
                "page_shares": [
                    {
                        "id": share_id,
                        "page_space_key": "OLD",
                        "page_slug": "old",
                        "recipient_username": "olduser",
                    }
                ],
                "issues": [
                    {
                        "reporter_username": "olduser",
                        "title": "Old issue",
                        "notes": [{"author_username": "olduser", "body": "noted"}],
                    }
                ],
            }
        )
        names = (alice.username, space.key, group.name, page.title)
        started = datetime.now(UTC) - timedelta(minutes=5)

        report = await BackupService(session).import_document(doc, dry_run=False)

        assert report.errors == {}
        for kind in ("user", "space", "group", "page", "page_comment", "page_share", "issue"):
            assert report.created[kind] == 1, kind
        old_user = await AuthService(session).users.get_by_username("olduser")
        old_space = await SpaceService(session).get_by_key("OLD")
        old_group = (
            await session.execute(select(Group).where(Group.name == "old-team"))
        ).scalar_one()
        old_page = (
            await session.execute(select(WikiPage).where(WikiPage.slug == "old"))
        ).scalar_one()
        assert old_user is not None and old_user.id != alice.id
        assert old_space.id != space.id
        assert old_group.id != group.id and old_group.owner_id == old_user.id
        assert old_page.id != page.id and old_page.space_id == old_space.id
        assert (alice.username, space.key, group.name, page.title) == names
        # With no dates in the archive, the restore's own time is used.
        restored = [
            old_space,
            old_page,
            await session.get(PageComment, comment_id),
            await session.get(PageShare, share_id),
            (await session.execute(select(Issue))).scalar_one(),
            (await session.execute(select(IssueNote))).scalar_one(),
        ]
        for row in restored:
            await session.refresh(row)
            assert row.created_at >= started  # type: ignore[union-attr]

    async def test_a_restore_the_database_refuses_raises_its_own_error(
        self, session: AsyncSession, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """The database already closed the savepoint; rolling it back again would
        hide the reason the restore failed."""
        await _seed_instance(session)
        await session.commit()
        service = BackupService(session)

        async def clash(*_args: object) -> None:
            session.add(User(username="alice", email="another@example.com", full_name="Twin"))
            await session.flush()

        monkeypatch.setattr(service, "_apply", clash)
        empty = await BackupService(session).export_document()
        with pytest.raises(IntegrityError):
            await service.import_document(empty, dry_run=False)

        await session.rollback()
        assert await _count(session, User) == 3

    async def test_an_account_made_during_the_export_is_left_out_of_owners_and_likes(
        self, session: AsyncSession, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """Accounts are read first. One made a moment later can already own a group
        or like a comment by the time those are read, and the archive must not
        name someone it does not carry."""
        seeded = await _seed_permissions_and_discussion(session)
        bob: User = seeded["bob"]  # type: ignore[assignment]
        root = (
            await session.execute(select(PageComment).where(PageComment.parent_id.is_(None)))
        ).scalar_one()
        session.add(CommentLike(comment_id=root.id, user_id=bob.id))
        await session.flush()
        real_execute = session.execute

        async def execute(statement, *args, **kwargs):
            result = await real_execute(statement, *args, **kwargs)
            columns = getattr(statement, "column_descriptions", None) or [{}]
            if len(columns) == 1 and columns[0].get("expr") is User:
                people = [user for user in result.scalars() if user.username != "bob"]
                return SimpleNamespace(scalars=lambda: people)
            return result

        monkeypatch.setattr(session, "execute", execute)
        service = BackupService(session, actor=seeded["admin"])  # type: ignore[arg-type]

        doc = await service.export_document()
        archive = tmp_path / "late.zip"
        await service.export_full_package(str(archive), _fake_storage({}))
        with zipfile.ZipFile(archive) as package:
            packaged = json.loads(package.read("data/workspace.json"))

        [team] = doc.groups
        assert team.owner_usernames == ["alice"]
        assert [comment.liked_by for comment in doc.page_comments] == [[], ["alice"]]
        [team_entry] = packaged["groups"]
        assert team_entry["owner_usernames"] == ["alice"]
        assert [comment["liked_by"] for comment in packaged["page_comments"]] == [[], ["alice"]]
