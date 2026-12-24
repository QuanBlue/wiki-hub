"""Database-backed integration tests for collaborative editing lifecycle & co-authors."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pycrdt
import pytest
from sqlalchemy import select

from app.core.exceptions import BadRequestError, PermissionDeniedError
from app.models.collab import PageCollabState
from app.models.space import SpaceRole, SpaceStatus
from app.modules.auth.service import AuthService
from app.modules.collab.room import collab_hub
from app.modules.collab.service import CollabService
from app.modules.pages.service import PageService
from app.modules.spaces.service import SpaceService
from app.schemas.page import PageCreate, PageUpdate
from app.schemas.site_settings import SiteSettingsUpdate
from app.schemas.space import SpaceCreate, SpaceUpdate
from app.schemas.user import UserCreate
from app.services.site_settings import SiteSettingsService
from app.workers.tasks import cleanup_stale_collab_states
from tests.integration.conftest import unique

pytestmark = pytest.mark.integration


async def _create_user(session, prefix: str, *, is_superuser: bool = False):
    username = unique(prefix)
    return await AuthService(session).create_user(
        UserCreate(
            username=username,
            email=f"{username}@example.com",
            full_name=f"{prefix.title()} Tester",
            password="password-1234",
            is_superuser=is_superuser,
        )
    )


@pytest.mark.asyncio
async def test_collab_status_coauthors_publish_and_discard(session) -> None:
    collab_hub.clear()
    owner = await _create_user(session, "owner", is_superuser=True)
    editor = await _create_user(session, "editor")
    viewer = await _create_user(session, "viewer")

    spaces = SpaceService(session)
    space = await spaces.create(
        SpaceCreate(key=unique("SP").upper()[:12], name="Collab Space", visibility="restricted"),
        owner,
    )
    await spaces.set_member(space, owner, editor.id, SpaceRole.editor)

    pages = PageService(session)
    page = await pages.create(
        space,
        PageCreate(title="Shared Doc", content="<p>Initial</p>", content_format="html"),
        owner,
    )

    collab_svc = CollabService(session)
    with pytest.raises(PermissionDeniedError):
        await collab_svc.get_status(space, page, viewer)

    initial_status = await collab_svc.get_status(space, page, owner)
    assert initial_status.enabled is True
    assert initial_status.has_unpublished_changes is False

    # Seed persisted shared draft authored by both owner and editor
    doc = pycrdt.Doc()
    doc["title"] = pycrdt.Text("Shared Doc v2")
    session.add(
        PageCollabState(
            page_id=page.id,
            yjs_state=doc.get_update(),
            seeded=True,
            has_unpublished_changes=True,
            base_updated_at=page.updated_at,
            contributor_ids=[str(owner.id), str(editor.id)],
            last_editor_id=editor.id,
        )
    )
    await session.flush()

    dirty_status = await collab_svc.get_status(space, page, owner)
    assert dirty_status.has_unpublished_changes is True
    assert {c.user_id for c in dirty_status.contributors} == {owner.id, editor.id}

    # Owner publishes from collab -> revision credits Editor as co-author (publisher excluded)
    published = await pages.update(
        space,
        page,
        PageUpdate(
            title="Shared Doc v2",
            content="<p>Merged</p>",
            content_format="html",
            from_collab=True,
        ),
        owner,
    )
    revs = await pages.list_revisions(published)
    latest = revs[0]
    assert latest.version == 2
    assert len(latest.co_authors) == 1
    assert latest.co_authors[0].username == editor.username

    post_status = await collab_svc.get_status(space, published, owner)
    assert post_status.has_unpublished_changes is False
    assert post_status.contributors == []

    # Re-dirty and discard shared draft
    state_row = await session.scalar(select(PageCollabState).where(PageCollabState.page_id == page.id))
    assert state_row is not None
    state_row.has_unpublished_changes = True
    state_row.contributor_ids = ["not-a-uuid"]
    await session.flush()
    invalid_only_status = await collab_svc.get_status(space, published, owner)
    assert invalid_only_status.contributors == []

    state_row.contributor_ids = [str(editor.id), "not-a-uuid"]
    await session.flush()

    # Overlay from active in-memory room in collab_hub
    room = collab_hub.get_room(page.id)
    room.loaded = True
    room.seeded = True
    room.has_unpublished_changes = True
    room.contributor_ids.add(str(owner.id))
    room.base_updated_at = published.updated_at
    room.updated_at = published.updated_at + timedelta(seconds=5)
    overlay_status = await collab_svc.get_status(space, published, owner)
    assert overlay_status.has_unpublished_changes is True
    assert {c.user_id for c in overlay_status.contributors} == {owner.id, editor.id}
    collab_hub.clear()

    discard_res = await collab_svc.discard_shared_draft(space, published, editor)
    assert discard_res.reset is True
    assert (
        await session.scalar(select(PageCollabState).where(PageCollabState.page_id == page.id))
    ) is None

    # Restore v1 resets any collab state row
    session.add(
        PageCollabState(
            page_id=page.id,
            yjs_state=b"",
            seeded=True,
            has_unpublished_changes=True,
            base_updated_at=published.updated_at,
            contributor_ids=[str(editor.id)],
        )
    )
    await session.flush()
    await pages.restore_revision(space, published, 1, owner)
    assert (
        await session.scalar(select(PageCollabState).where(PageCollabState.page_id == page.id))
    ) is None

    # Archived space rejects collab status/discard
    archived_space = await spaces.update(space, SpaceUpdate(status=SpaceStatus.archived), owner)
    with pytest.raises(BadRequestError):
        await collab_svc.get_status(archived_space, published, owner)


@pytest.mark.asyncio
async def test_site_settings_collab_toggle_and_cleanup_task(session) -> None:
    admin = await _create_user(session, "admin", is_superuser=True)
    svc = SiteSettingsService(session, actor=admin)
    read_before = await svc.read()
    assert read_before.effective.collab_enabled is True

    read_off = await svc.update(SiteSettingsUpdate(collab_enabled=False))
    assert read_off.effective.collab_enabled is False
    assert read_off.overrides.collab_enabled is False


@pytest.mark.asyncio
async def test_cleanup_stale_collab_states_preserves_unpublished(session) -> None:
    owner = await _create_user(session, "cleanowner", is_superuser=True)
    spaces = SpaceService(session)
    space = await spaces.create(
        SpaceCreate(key=unique("CL").upper()[:12], name="Clean Space", visibility="open"),
        owner,
    )
    pages = PageService(session)
    p_stale = await pages.create(space, PageCreate(title="Stale Clean"), owner)
    p_draft = await pages.create(space, PageCreate(title="Old Draft"), owner)

    old_ts = datetime.now(UTC) - timedelta(days=10)
    session.add_all([
        PageCollabState(
            page_id=p_stale.id,
            yjs_state=b"",
            seeded=True,
            has_unpublished_changes=False,
            base_updated_at=p_stale.updated_at,
            updated_at=old_ts,
        ),
        PageCollabState(
            page_id=p_draft.id,
            yjs_state=b"",
            seeded=True,
            has_unpublished_changes=True,
            base_updated_at=p_draft.updated_at,
            updated_at=old_ts,
        ),
    ])
    await session.flush()

    from contextlib import asynccontextmanager
    from unittest.mock import patch

    @asynccontextmanager
    async def scope_ctx():
        yield session

    with patch("app.workers.tasks.session_scope", scope_ctx):
        deleted = await cleanup_stale_collab_states({})
        again = await cleanup_stale_collab_states({})

    assert deleted >= 1
    assert again == 0
    assert (
        await session.scalar(select(PageCollabState).where(PageCollabState.page_id == p_stale.id))
    ) is None
    assert (
        await session.scalar(select(PageCollabState).where(PageCollabState.page_id == p_draft.id))
    ) is not None

async def test_a_live_room_without_dates_or_a_saved_row_still_reports_and_credits(session) -> None:
    """An editing session that was never saved: there is no row to read, and the
    room has not recorded when it changed or which version it started from."""
    collab_hub.clear()
    owner = await _create_user(session, "owner", is_superuser=True)
    editor = await _create_user(session, "editor")
    space = await SpaceService(session).create(
        SpaceCreate(key=unique("SP").upper()[:12], name="Live", visibility="open"), owner
    )
    page = await PageService(session).create(space, PageCreate(title="Live doc"), owner)
    room = collab_hub.get_room(page.id)
    room.loaded = True
    room.has_unpublished_changes = True
    room.contributor_ids = {str(owner.id), str(editor.id)}
    service = CollabService(session)

    try:
        status = await service.get_status(space, page, owner)
        credited = await service.collect_co_authors_for_publish(page, owner)
    finally:
        collab_hub.clear()

    assert status.has_unpublished_changes is True
    assert status.updated_at is None
    assert status.base_updated_at == page.updated_at
    assert [person["username"] for person in credited] == [editor.username]
