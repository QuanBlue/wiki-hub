import uuid
from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import AsyncMock
from xml.etree.ElementTree import Element

import pytest

from app.models.attachment import PageAttachment
from app.models.backup_job import BackupJob
from app.models.page import WikiPage
from app.models.space import Space
from app.modules.backup.confluence_export import _property, write_confluence_dc_export
from app.modules.backup.service import ExportCancelled
from app.modules.import_export.confluence import iter_attachments, iter_page_bodies, scan_archive


def test_property():
    e = Element("root")
    _property(e, "test_none", None)
    assert len(e) == 0
    
    _property(e, "test_str", "hello")
    assert len(e) == 1
    assert e[0].tag == "property"
    assert e[0].attrib["name"] == "test_str"
    assert e[0].text == "hello"

@pytest.mark.asyncio
async def test_write_confluence_dc_export(tmp_path):
    storage = AsyncMock()
    path = str(tmp_path / "export.zip")
    
    s = Space(id=uuid.uuid4(), key="TEST", name="Test", description="test desc")
    p = WikiPage(id=uuid.uuid4(), space_id=s.id, title="P1", slug="p1", created_at=datetime.now(UTC), updated_at=datetime.now(UTC))
    a = PageAttachment(id=uuid.uuid4(), page_id=p.id, filename="att.png", content_type="image/png", size_bytes=100, object_key="o/b.png")
    
    # invalid profile
    with pytest.raises(ValueError, match="supported Confluence Data Center profile is required"):
        await write_confluence_dc_export(path, storage, profile="invalid", spaces=[s], pages=[p], attachments=[a])
        
    storage.get = AsyncMock(return_value=b"pngdata")
    await write_confluence_dc_export(path, storage, profile="dc-8", spaces=[s], pages=[p], attachments=[a])
    
    import zipfile
    with zipfile.ZipFile(path, "r") as zf:
        xml = zf.read("entities.xml").decode()
        assert "TEST" in xml
        assert "P1" in xml
        
        # Attachment should be in there
        atts = [info for info in zf.infolist() if "attachments/" in info.filename]
        assert len(atts) == 1


@pytest.mark.asyncio
async def test_write_confluence_dc_export_round_trips_through_the_real_reader(tmp_path):
    """Regression test for a real bug: object primary keys and cross-object
    references (Page.space/parent, BodyContent.content, Attachment's
    containerContent) used to be written as plain attribute/property text.
    Confluence's own Hibernate-generic format - and our own reader in
    `import_export/confluence.py`, already validated against real Confluence
    exports - expects each to be a nested `<id>` element instead
    (`element.findtext("id")` for an object's own key, `property_element.
    find("id")` for a reference). With the old shape, `scan_archive` found
    *zero* spaces at all: the Space object's own id never resolved, so
    nothing else could either. Feeding our own export back through our own
    reader is the strongest check available without a licensed Confluence
    instance to import into directly.
    """
    storage = AsyncMock()
    storage.get = AsyncMock(return_value=b"pngdata")
    path = str(tmp_path / "export.zip")

    space_id = uuid.uuid4()
    parent_id = uuid.uuid4()
    child_id = uuid.uuid4()

    s = Space(id=space_id, key="ENG", name="Engineering", description="desc")
    parent = WikiPage(
        id=parent_id, space_id=space_id, title="Parent", slug="parent",
        content="<p>parent body</p>", created_at=datetime.now(UTC), updated_at=datetime.now(UTC),
    )
    child = WikiPage(
        id=child_id, space_id=space_id, parent_id=parent_id, title="Child", slug="child",
        content="<p>child body</p>", created_at=datetime.now(UTC), updated_at=datetime.now(UTC),
    )
    att = PageAttachment(
        id=uuid.uuid4(), page_id=child_id, filename="pic.png", content_type="image/png",
        size_bytes=100, object_key="o/pic.png",
    )

    await write_confluence_dc_export(
        path, storage, profile="dc-8", spaces=[s], pages=[parent, child], attachments=[att]
    )

    spaces = scan_archive(path)
    assert len(spaces) == 1
    eng = spaces[0]
    assert eng.key == "ENG"
    assert eng.attachment_count == 1
    parent_page = next(p for p in eng.pages if p.title == "Parent")
    child_page = next(p for p in eng.pages if p.title == "Child")
    assert child_page.parent_id == parent_page.source_id

    bodies = dict(iter_page_bodies(Path(path)))
    assert bodies[parent_page.source_id] == "<p>parent body</p>"
    assert bodies[child_page.source_id] == "<p>child body</p>"

    resolved_attachments = list(iter_attachments(Path(path)))
    assert len(resolved_attachments) == 1
    resolved, entry = resolved_attachments[0]
    assert resolved.page_id == child_page.source_id
    assert entry.endswith("pic.png")


@pytest.mark.asyncio
async def test_write_confluence_dc_export_checkpoints_during_page_serialisation(tmp_path):
    """25 pages (the checkpoint cadence) with no job/session tracking - the
    page loop's own periodic `_checkpoint()` call (distinct from the
    attachment loop's) still has to run and no-op cleanly rather than error.
    """
    storage = AsyncMock()
    path = str(tmp_path / "export.zip")

    s = Space(id=uuid.uuid4(), key="TEST", name="Test", description="test desc")
    pages = [
        WikiPage(
            id=uuid.uuid4(),
            space_id=s.id,
            title=f"P{i}",
            slug=f"p{i}",
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
        )
        for i in range(25)
    ]

    await write_confluence_dc_export(
        path, storage, profile="dc-8", spaces=[s], pages=pages, attachments=[]
    )

    import zipfile
    with zipfile.ZipFile(path, "r") as zf:
        xml = zf.read("entities.xml").decode()
        assert "P24" in xml


@pytest.mark.asyncio
async def test_write_confluence_dc_export_reports_progress(tmp_path):
    storage = AsyncMock()
    storage.get = AsyncMock(return_value=b"pngdata")
    session = AsyncMock()
    path = str(tmp_path / "export.zip")

    s = Space(id=uuid.uuid4(), key="TEST", name="Test", description="test desc")
    p = WikiPage(id=uuid.uuid4(), space_id=s.id, title="P1", slug="p1", created_at=datetime.now(UTC), updated_at=datetime.now(UTC))
    attachments = [
        PageAttachment(id=uuid.uuid4(), page_id=p.id, filename=f"att-{i}.png", content_type="image/png", size_bytes=100, object_key=f"o/b{i}.png")
        for i in range(2)
    ]
    job = BackupJob(id=uuid.uuid4(), kind="confluence_export", status="running", counters={}, cancel_requested=False)

    await write_confluence_dc_export(
        path, storage, profile="dc-8", spaces=[s], pages=[p], attachments=attachments,
        session=session, job=job,
    )

    assert job.counters["items_total"] == 2
    assert job.counters["items_processed"] == 2
    # Two attachments is under the 25-item cadence, so the only progress-bearing
    # checkpoint is the forced one on the final item. The rest come from the
    # phase boundaries around XML serialisation, which exist to keep the
    # heartbeat fresh through work that reports nothing.
    assert job.heartbeat_at is not None
    assert session.refresh.await_count >= 1
    assert session.commit.await_count == session.refresh.await_count


@pytest.mark.asyncio
async def test_write_confluence_dc_export_cancelled_mid_run(tmp_path):
    storage = AsyncMock()
    storage.get = AsyncMock(return_value=b"pngdata")
    session = AsyncMock()
    path = str(tmp_path / "export.zip")

    s = Space(id=uuid.uuid4(), key="TEST", name="Test", description="test desc")
    p = WikiPage(id=uuid.uuid4(), space_id=s.id, title="P1", slug="p1", created_at=datetime.now(UTC), updated_at=datetime.now(UTC))
    attachments = [
        PageAttachment(id=uuid.uuid4(), page_id=p.id, filename=f"att-{i}.png", content_type="image/png", size_bytes=100, object_key=f"o/b{i}.png")
        for i in range(2)
    ]
    job = BackupJob(id=uuid.uuid4(), kind="confluence_export", status="running", counters={}, cancel_requested=False)

    async def cancel_on_refresh(_obj):
        job.cancel_requested = True

    session.refresh.side_effect = cancel_on_refresh

    with pytest.raises(ExportCancelled):
        await write_confluence_dc_export(
            path, storage, profile="dc-8", spaces=[s], pages=[p], attachments=attachments,
            session=session, job=job,
        )


@pytest.mark.asyncio
async def test_write_confluence_dc_export_detects_cancel_mid_plateau(tmp_path):
    """Regression test for a real bug: the reported percent is capped at 99
    (`min(99, ...)`), so once processing crosses that cap every remaining item
    reports the same percent. Gating the cancellation check on "percent
    changed" (the original implementation) meant `cancel_requested` was never
    observed again for the rest of a large export once it hit 99% - a Cancel
    export click during that stretch silently did nothing until the whole
    (potentially huge) remainder finished on its own.

    The fix checks on a fixed item cadence instead. With 3000 total items, two
    of those fixed checkpoints (item 2975 and the final item 3000) fall inside
    the 99%-plateau; flipping the flag at the earlier one proves it is caught
    there rather than only once every last item has already been processed.
    """
    storage = AsyncMock()
    storage.get = AsyncMock(return_value=b"pngdata")
    session = AsyncMock()
    path = str(tmp_path / "export.zip")

    s = Space(id=uuid.uuid4(), key="TEST", name="Test", description="test desc")
    p = WikiPage(id=uuid.uuid4(), space_id=s.id, title="P1", slug="p1", created_at=datetime.now(UTC), updated_at=datetime.now(UTC))
    total = 10_000
    attachments = [
        PageAttachment(id=uuid.uuid4(), page_id=p.id, filename=f"att-{i}.png", content_type="image/png", size_bytes=100, object_key=f"o/b{i}.png")
        for i in range(total)
    ]
    job = BackupJob(id=uuid.uuid4(), kind="confluence_export", status="running", counters={}, cancel_requested=False)

    # Items 9900..10000 all report percent 99 (the cap). Request cancellation
    # once the checkpoint at item 9900 has been recorded, so the next one at
    # 9925 sees an unchanged percent - precisely the condition under which the
    # old implementation stopped looking at `cancel_requested`.
    async def cancel_once_inside_the_plateau(_obj):
        if job.counters.get("items_processed", 0) >= 9900:
            job.cancel_requested = True

    session.refresh.side_effect = cancel_once_inside_the_plateau

    with pytest.raises(ExportCancelled):
        await write_confluence_dc_export(
            path, storage, profile="dc-8", spaces=[s], pages=[p], attachments=attachments,
            session=session, job=job,
        )
    # Stopped at 9925, short of the final item - so this was caught by a
    # mid-plateau checkpoint, not by the guaranteed last-item one.
    assert storage.get.await_count == 9925
    assert job.counters["items_processed"] == 9900


async def test_write_confluence_dc_export_carries_access_and_skips_unresolvable_rows(tmp_path):
    """Owners, per-user/group roles, group membership and page allow-lists are
    written by name; anything that cannot be resolved to a real account/group
    (or is an explicit block, which Confluence has no equivalent for) is left
    out rather than emitted as something it is not."""
    from app.models.permission import Group, GroupMember, Permission, SpaceGroupPermission, SpaceUserPermission
    from app.models.restriction import (
        PageGroupRestriction,
        PageRestrictionPermission,
        PageUserRestriction,
    )
    from app.models.space import SpaceOwner, SpaceVisibility
    from app.models.user import User

    import zipfile

    storage = AsyncMock()
    path = str(tmp_path / "export.zip")
    now = datetime.now(UTC)

    open_space = Space(
        id=uuid.uuid4(), key="OPEN", name="Open", description="", visibility=SpaceVisibility.open,
        created_at=now,
    )
    closed_space = Space(
        id=uuid.uuid4(), key="SHUT", name="Closed", description="", visibility=SpaceVisibility.restricted
    )
    page = WikiPage(
        id=uuid.uuid4(), space_id=open_space.id, title="Guarded", slug="guarded",
        content="<p>x</p>", created_at=now, updated_at=now,
    )
    alice = User(id=uuid.uuid4(), username="alice")
    bob = User(id=uuid.uuid4(), username="bob")
    page.created_by_id, page.updated_by_id = alice.id, bob.id
    ghost_id = uuid.uuid4()
    team = Group(id=uuid.uuid4(), name="Team")
    unused = Group(id=uuid.uuid4(), name="Unused")
    ghost_group_id = uuid.uuid4()

    await write_confluence_dc_export(
        path,
        storage,
        profile="dc-8",
        spaces=[open_space, closed_space],
        pages=[page],
        attachments=[],
        users=[alice, bob],
        groups=[team, unused],
        group_members=[
            GroupMember(group_id=team.id, user_id=alice.id),
            GroupMember(group_id=team.id, user_id=ghost_id),  # unknown account
            GroupMember(group_id=unused.id, user_id=bob.id),  # group is not referenced
        ],
        space_owners=[SpaceOwner(space_id=open_space.id, user_id=alice.id)],
        space_user_permissions=[
            SpaceUserPermission(space_id=open_space.id, user_id=bob.id, permission=Permission.view),
            # A lone Export grant maps to no Confluence role at all.
            SpaceUserPermission(space_id=closed_space.id, user_id=bob.id, permission=Permission.export),
            SpaceUserPermission(space_id=closed_space.id, user_id=ghost_id, permission=Permission.view),
        ],
        space_group_permissions=[
            SpaceGroupPermission(space_id=open_space.id, group_id=team.id, permission=Permission.add),
            SpaceGroupPermission(space_id=closed_space.id, group_id=team.id, permission=Permission.export),
            SpaceGroupPermission(space_id=closed_space.id, group_id=ghost_group_id, permission=Permission.view),
        ],
        page_user_restrictions=[
            PageUserRestriction(
                page_id=page.id, user_id=alice.id, permission=PageRestrictionPermission.view, denied=False
            ),
            PageUserRestriction(  # a block has no Confluence equivalent
                page_id=page.id, user_id=bob.id, permission=PageRestrictionPermission.edit, denied=True
            ),
            PageUserRestriction(  # page is not part of the export
                page_id=uuid.uuid4(), user_id=alice.id, permission=PageRestrictionPermission.view, denied=False
            ),
            PageUserRestriction(  # unknown account
                page_id=page.id, user_id=ghost_id, permission=PageRestrictionPermission.view, denied=False
            ),
        ],
        page_group_restrictions=[
            PageGroupRestriction(
                page_id=page.id, group_id=team.id, permission=PageRestrictionPermission.edit, denied=False
            ),
            PageGroupRestriction(
                page_id=page.id, group_id=unused.id, permission=PageRestrictionPermission.view, denied=True
            ),
            PageGroupRestriction(
                page_id=uuid.uuid4(), group_id=team.id, permission=PageRestrictionPermission.view, denied=False
            ),
            PageGroupRestriction(  # unknown group
                page_id=page.id, group_id=ghost_group_id, permission=PageRestrictionPermission.view, denied=False
            ),
        ],
    )

    with zipfile.ZipFile(path) as archive:
        xml = archive.read("entities.xml").decode()

    assert "alice" in xml and "bob" in xml
    assert 'name="groupName">Team<' in xml
    # Only the group something actually references becomes a Group object.
    assert 'name="name">Team<' in xml
    assert 'name="name">Unused<' not in xml
    # The Open space also gets the anonymous "can view" grant.
    assert xml.count('name="type">VIEWSPACE<') >= 2
    # Allow-list entries survive as ContentPermissionSets; blocks do not.
    assert xml.count('<object class="ContentPermissionSet"') == 2
    assert "ghost" not in xml

async def test_write_confluence_dc_export_leaves_out_other_spaces_grants_and_unknown_dates(tmp_path):
    """The caller hands over every grant on the site; only the exported space's
    are written, and a page whose dates are unknown gets no made-up ones."""
    import zipfile

    from app.models.permission import (
        Group,
        Permission,
        SpaceGroupPermission,
        SpaceUserPermission,
    )
    from app.models.space import SpaceOwner, SpaceVisibility
    from app.models.user import User

    path = str(tmp_path / "export.zip")
    space = Space(
        id=uuid.uuid4(), key="SHUT", name="Closed", description="",
        visibility=SpaceVisibility.restricted,
    )
    elsewhere = uuid.uuid4()
    page = WikiPage(
        id=uuid.uuid4(), space_id=space.id, title="Undated", slug="undated", content="<p>x</p>"
    )
    alice, mallory = User(id=uuid.uuid4(), username="alice"), User(id=uuid.uuid4(), username="mallory")
    outsiders = Group(id=uuid.uuid4(), name="Outsiders")

    await write_confluence_dc_export(
        path,
        AsyncMock(),
        profile="dc-8",
        spaces=[space],
        pages=[page],
        attachments=[],
        users=[alice, mallory],
        groups=[outsiders],
        group_members=[],
        space_owners=[
            SpaceOwner(space_id=space.id, user_id=alice.id),
            SpaceOwner(space_id=elsewhere, user_id=mallory.id),
        ],
        space_user_permissions=[
            SpaceUserPermission(space_id=elsewhere, user_id=mallory.id, permission=Permission.view)
        ],
        space_group_permissions=[
            SpaceGroupPermission(
                space_id=elsewhere, group_id=outsiders.id, permission=Permission.view
            )
        ],
        page_user_restrictions=[],
        page_group_restrictions=[],
    )

    with zipfile.ZipFile(path) as archive:
        xml = archive.read("entities.xml").decode()
    assert 'name="userName">alice<' in xml
    assert "mallory" not in xml and "Outsiders" not in xml
    assert 'name="title">Undated<' in xml
    assert "creationDate" not in xml and "lastModificationDate" not in xml
