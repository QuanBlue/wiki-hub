"""The finer rules of NAS sharing, against real PostgreSQL and a fake NAS:
editing connections, who can be shared with, what the pickers and overviews show,
link limits, and what forwarding or unsending a chat card does to access.

Requires ``WIKIHUB_TEST_DATABASE_URL``; skipped otherwise.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AuthenticationError,
    BadRequestError,
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
    ServiceUnavailableError,
    ValidationError,
)
from app.models.audit import AuditLog
from app.models.message import ChatMessage
from app.models.nas import NasConnection, NasSharedItem, NasShareGrant
from app.models.permission import Group, GroupMember
from app.models.user import User
from app.modules.messages.service import MessageService
from app.modules.nas.chat import nas_cards_for, withdraw_message_grant
from app.modules.nas.connections import NasConnectionService
from app.modules.nas.public import PublicNasService
from app.modules.nas.settings import NasSettingsService
from app.modules.nas.sharing import NasAccessResolver
from app.schemas.nas import (
    NasConnectionCreate,
    NasConnectionUpdate,
    NasGrantUpdate,
    NasItemAccessRead,
    NasLinkCreate,
    NasRecipient,
    NasSettingsUpdate,
    NasShareCreate,
    NasShareResult,
)
from app.services.audit import AuditService
from tests.integration.conftest import unique
from tests.integration.test_nas_sharing import (
    FakeNas,
    _audit,
    _connection,
    _enable,
    _setup,
    _sharing,
    _user,
    nas,
)

__all__ = ["nas"]  # the fake NAS fixture

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("nas")]


def _connections(session: AsyncSession, user: User) -> NasConnectionService:
    return NasConnectionService(session, user, _audit(session, user))


async def _share(
    session: AsyncSession,
    owner: User,
    connection_id: uuid.UUID,
    *recipients: tuple[str, uuid.UUID],
    path: str = "Reports/q3.pdf",
    **options: object,
) -> NasShareResult:
    return await _sharing(session, owner).share(
        NasShareCreate(
            connection_id=connection_id,
            path=path,
            recipients=[NasRecipient(kind=k, id=i) for k, i in recipients],  # type: ignore[arg-type]
            **options,  # type: ignore[arg-type]
        )
    )


async def _link(
    session: AsyncSession,
    owner: User,
    connection_id: uuid.UUID,
    *,
    path: str = "Reports/q3.pdf",
    kind: str = "public",
    **options: object,
) -> tuple[NasItemAccessRead, uuid.UUID, str]:
    access = await _sharing(session, owner).create_link(
        NasLinkCreate(connection_id=connection_id, path=path, kind=kind, **options)  # type: ignore[arg-type]
    )
    grant = access.grants[-1]
    assert grant.link_path is not None
    return access, grant.id, grant.link_path.rsplit("/", 1)[-1]


async def _actions(session: AsyncSession, action: str) -> list[dict]:
    rows = await session.scalars(
        select(AuditLog.details).where(AuditLog.action == action).order_by(AuditLog.created_at)
    )
    return list(rows.all())


async def _set(session: AsyncSession, admin: User, **values: object) -> None:
    await NasSettingsService(session).update(
        NasSettingsUpdate(**values),  # type: ignore[arg-type]
        _audit(session, admin),
    )


class TestSettings:
    async def test_hosts_are_cleaned_and_only_real_changes_are_audited(
        self, session: AsyncSession
    ) -> None:
        admin = await _user(session, admin=True)
        service = NasSettingsService(session)
        payload = NasSettingsUpdate(
            enabled=True,
            allowed_hosts=[" 10.0.0.7/8 ", "", "10.0.0.0/8", "NAS.lan"],
            max_public_link_days=7,
            organization_links_enabled=False,
        )
        saved = await service.update(payload, _audit(session, admin))
        assert saved.allowed_hosts == ["10.0.0.0/8", "nas.lan"]
        assert saved.max_public_link_days == 7 and not saved.organization_links_enabled
        assert await service.update(payload, _audit(session, admin)) == saved
        assert len(await _actions(session, "nas_settings_updated")) == 1

    async def test_the_link_limit_can_be_lifted(self, session: AsyncSession) -> None:
        admin = await _enable(session, max_public_link_days=7)
        await _set(session, admin, clear_max_public_link_days=True)
        await _set(session, admin, clear_max_public_link_days=True)
        assert (await NasSettingsService(session).get()).max_public_link_days is None
        changes = await _actions(session, "nas_settings_updated")
        assert changes[1:] == [{"max_public_link_days": None}]

    async def test_a_change_made_by_the_system_keeps_no_editor(self, session: AsyncSession) -> None:
        service = NasSettingsService(session)
        await service.update(NasSettingsUpdate(enabled=True), AuditService(session))
        row = await service.row()
        assert row is not None and row.enabled and row.updated_by_id is None

    async def test_everything_stops_while_the_feature_is_off(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        assert await NasSettingsService(session).can_use(owner)

        await _set(session, owner, enabled=False)
        assert not await NasSettingsService(session).can_use(owner)
        with pytest.raises(ServiceUnavailableError) as caught:
            await _connections(session, owner).list()
        assert caught.value.code == "nas_disabled"
        with pytest.raises(ServiceUnavailableError):
            await _sharing(session, alice).shared_with_me()
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item.id, None)


class TestEditingConnections:
    async def test_names_are_required_and_unique_per_person(self, session: AsyncSession) -> None:
        owner, _ = await _setup(session)
        create = NasConnectionCreate(
            name="   ", host="10.0.0.6", share_name="Data", username="me", password="nas-secret"
        )
        with pytest.raises(ValidationError) as blank:
            await _connections(session, owner).create(create)
        assert blank.value.code == "nas_name_required"
        with pytest.raises(ConflictError) as taken:
            await _connections(session, owner).create(
                create.model_copy(update={"name": "Home NAS"})
            )
        assert taken.value.code == "nas_name_taken"

    async def test_a_new_name_must_be_free_and_not_blank(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, first = await _setup(session)
        row = await session.get(NasConnection, first)
        assert row is not None
        row.name = "Attic"
        await _connection(session, owner)  # takes the name "Home NAS" again
        service = _connections(session, owner)
        checks = len(nas.passwords_seen)
        for name, error, code in (
            ("  ", ValidationError, "nas_name_required"),
            (" Home NAS ", ConflictError, "nas_name_taken"),
        ):
            with pytest.raises(error) as caught:
                await service.update(first, NasConnectionUpdate(name=name))
            assert caught.value.code == code
        assert len(nas.passwords_seen) == checks  # a new label needs no new check

    async def test_saving_the_form_unchanged_does_nothing(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        nas.passwords_seen.clear()
        saved = await _connections(session, owner).update(
            connection_id,
            NasConnectionUpdate(
                name=" Home NAS ",
                host="10.0.0.5",
                port=445,
                share_name="/Data/",
                base_path="/",
                domain=" ",
                username="me",
                password="",
                require_encryption=False,
                is_active=True,
            ),
        )
        assert (saved.name, saved.share_name, saved.base_path) == ("Home NAS", "Data", "")
        assert nas.passwords_seen == []
        assert await _actions(session, "nas_connection_updated") == []

    async def test_details_that_do_not_work_are_refused(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        with pytest.raises(BadRequestError) as caught:
            await _connections(session, owner).update(
                connection_id, NasConnectionUpdate(password="typo")
            )
        assert caught.value.code == "nas_auth_failed"

    async def test_a_paused_connection_reaches_nothing(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        row = await session.get(NasConnection, connection_id)
        assert row is not None
        row.is_active = False
        await session.flush()
        nas.passwords_seen.clear()

        service = _connections(session, owner)
        for attempt in (
            service.browse(connection_id, None),
            service.open_content(connection_id, "Reports/q3.pdf", download=False),
            _share(session, owner, connection_id, ("user", alice.id)),
        ):
            with pytest.raises(BadRequestError) as caught:
                await attempt
            assert caught.value.code == "nas_connection_paused"
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item.id, None)
        assert nas.passwords_seen == []

    async def test_someone_elses_connection_does_not_exist(self, session: AsyncSession) -> None:
        _, connection_id = await _setup(session)
        stranger = await _user(session, use_nas=True)
        service = _connections(session, stranger)
        for attempt in (
            service.check(connection_id),
            service.browse(connection_id, None),
            service.delete(connection_id),
            _sharing(session, stranger).lookup(connection_id, "Reports"),
            _share(session, stranger, connection_id, ("user", stranger.id)),
        ):
            with pytest.raises(NotFoundError):
                await attempt

    async def test_checking_reports_and_remembers_the_outcome(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        service = _connections(session, owner)
        assert (await service.check(connection_id)).ok

        nas.down = True
        offline = await service.check(connection_id)
        assert (offline.ok, offline.code) == (False, "nas_unreachable")
        assert (await service.list())[0].last_error == offline.message

        nas.down = False
        await _set(session, owner, allowed_hosts=["192.168.0.0/16"])
        refused = await service.check(connection_id)
        assert (refused.ok, refused.code) == (False, "nas_host_not_allowed")
        assert (await service.list())[0].last_error == refused.message

        await _set(session, owner, allowed_hosts=["10.0.0.0/8"])
        assert (await service.check(connection_id)).ok
        assert (await service.list())[0].last_error is None

    async def test_an_unreadable_saved_password_asks_for_it_again(
        self, session: AsyncSession
    ) -> None:
        owner, connection_id = await _setup(session)
        row = await session.get(NasConnection, connection_id)
        assert row is not None
        row.password_encrypted = "v1:encrypted-with-a-lost-key"
        result = await _connections(session, owner).check(connection_id)
        assert (result.ok, result.code) == (False, "nas_credentials_unreadable")

    async def test_opening_files_from_my_own_nas(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, connection_id = await _setup(session)
        service = _connections(session, owner)
        for path, download, inline in (
            ("Reports/notes.txt", False, True),
            ("Reports/notes.txt", True, False),
            ("Reports/page.html", False, False),
        ):
            _, entry, shown = await service.open_content(connection_id, path, download=download)
            assert (entry.path, shown) == (path, inline)
        for path, code in (("Reports", "nas_is_a_directory"), ("nope.txt", "nas_not_found")):
            with pytest.raises(BadRequestError) as caught:
                await service.open_content(connection_id, path, download=True)
            assert caught.value.code == code
        nas.down = True
        with pytest.raises(BadRequestError) as caught:
            await service.browse(connection_id, None)
        assert caught.value.code == "nas_unreachable"


class TestRecipients:
    async def test_unsuitable_recipients_are_skipped_and_named(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice, gone, bob = [await _user(session) for _ in range(3)]
        gone.is_active = False
        closed = Group(name=unique("closed"), owner_id=owner.id, is_active=False)
        session.add(closed)
        await session.flush()
        foreign = await MessageService(session).create_group(
            alice, title="Not yours", member_ids=[bob.id]
        )
        unknown = uuid.uuid4()
        unsuitable = [
            ("user", owner.id),
            ("user", gone.id),
            ("user", unknown),
            ("group", closed.id),
            ("conversation", foreign.id),
        ]
        result = await _share(
            session, owner, connection_id, ("user", alice.id), ("user", alice.id), *unsuitable
        )
        assert [g.principal.id for g in result.item.grants if g.principal] == [alice.id]
        assert result.skipped == [str(i) for _, i in unsuitable]

        with pytest.raises(ValidationError) as caught:
            await _share(session, owner, connection_id, *unsuitable, path="Photos/cat.jpg")
        assert caught.value.code == "nas_no_recipients"

    async def test_a_missing_file_cannot_be_shared(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        with pytest.raises(BadRequestError) as caught:
            await _share(session, owner, connection_id, ("user", owner.id), path="gone.txt")
        assert caught.value.code == "nas_not_found"

    @pytest.mark.parametrize("chat", ["off", "refuses"])
    async def test_sharing_works_even_when_the_chat_message_cannot_be_sent(
        self, session: AsyncSession, monkeypatch: pytest.MonkeyPatch, chat: str
    ) -> None:
        owner, connection_id = await _setup(session)
        alice, bob = await _user(session), await _user(session)
        project = await MessageService(session).create_group(
            owner, title="Project", member_ids=[bob.id]
        )
        if chat == "off":
            monkeypatch.setattr(MessageService, "is_enabled", AsyncMock(return_value=False))
        else:
            refuse = AsyncMock(side_effect=PermissionDeniedError("No."))
            monkeypatch.setattr(MessageService, "send_message", refuse)
        result = await _share(
            session, owner, connection_id, ("user", alice.id), ("conversation", project.id)
        )
        assert result.skipped == []
        for reader in (alice, bob):
            assert (await _sharing(session, reader).view(result.item.id, None)).available
        cards = await session.scalars(
            select(ChatMessage).where(ChatMessage.nas_share_grant_id.is_not(None))
        )
        assert cards.all() == []

    async def test_the_picker_finds_people_groups_and_my_group_chats(
        self, session: AsyncSession
    ) -> None:
        owner, _ = await _setup(session)
        tag = unique("zq")
        ann, ben, other = [await _user(session) for _ in range(3)]
        ann.full_name, ann.avatar_url = f"Ann {tag}", "https://img.example/ann.png"
        ben.full_name, ben.avatar_object_key = f"Ben {tag}", "avatars/ben"
        other.full_name = f"{tag} gone"
        other.is_active = False
        team = Group(name=f"Team {tag}", owner_id=owner.id)
        session.add_all([team, Group(name=f"Old {tag}", owner_id=owner.id, is_active=False)])
        await session.flush()
        session.add(GroupMember(group_id=team.id, user_id=ann.id))
        messages = MessageService(session)
        chat = await messages.create_group(owner, title=f"Chat {tag}", member_ids=[ann.id])
        await messages.create_group(owner, title="Unrelated", member_ids=[ann.id])
        await messages.create_group(ann, title=f"Private {tag}", member_ids=[ben.id])
        await messages.get_or_create_direct(owner, ben.id)

        found = await _sharing(session, owner).candidates(f" {tag.upper()} ")
        assert [(c.kind, c.id, c.name, c.detail) for c in found] == [
            ("user", ann.id, f"Ann {tag}", f"@{ann.username}"),
            ("user", ben.id, f"Ben {tag}", f"@{ben.username}"),
            ("group", team.id, f"Team {tag}", "1"),
            ("conversation", chat.id, f"Chat {tag}", ""),
        ]
        assert found[0].avatar_url == "https://img.example/ann.png"
        assert (found[1].avatar_url or "").endswith(f"/users/{ben.id}/avatar")

        by_handle = await _sharing(session, owner).candidates(f"@{ann.username}")
        assert [c.id for c in by_handle] == [ann.id]
        assert await _sharing(session, owner).candidates("100%") == []  # not a wildcard

        everything = await _sharing(session, owner).candidates("")
        assert {c.name for c in everything if c.kind == "conversation"} == {
            f"Chat {tag}",
            "Unrelated",
        }
        assert owner.id not in {c.id for c in everything}

    async def test_the_picker_without_any_group_or_chat(self, session: AsyncSession) -> None:
        owner, _ = await _setup(session)
        alice = await _user(session)
        found = await _sharing(session, owner).candidates("")
        assert alice.id in {c.id for c in found}
        assert {c.kind for c in found} == {"user"}


class TestOverviews:
    async def test_what_i_share(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        service = _sharing(session, owner)
        ben = await _user(session)
        direct = await MessageService(session).get_or_create_direct(owner, ben.id)
        assert await service.shared_by_me() == []
        assert await service.lookup(connection_id, "Reports/q3.pdf") is None

        item = (await _share(session, owner, connection_id, ("conversation", direct.id))).item
        (mine,) = await service.shared_by_me()
        assert (mine.id, mine.path, mine.connection_name) == (item.id, "Reports/q3.pdf", "Home NAS")
        # A direct chat has no title of its own: it goes by the other person.
        assert mine.grants[0].principal is not None
        assert mine.grants[0].principal.name == ben.full_name
        assert await service.lookup(connection_id, "\\Reports\\q3.pdf") == mine

    async def test_stopping_ends_every_way_in(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        _, grant_id, token = await _link(session, owner, connection_id)
        await _sharing(session, owner).stop_sharing(item.id)

        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item.id, None)
        with pytest.raises(NotFoundError):
            await PublicNasService(session).view(token, None)
        with pytest.raises(NotFoundError):
            await _sharing(session, owner).revoke_grant(grant_id)
        assert await _sharing(session, owner).shared_by_me() == []
        assert (await _actions(session, "nas_share_revoked")) == [{"all": True, "count": 2}]
        # Stopping twice is harmless.
        await _sharing(session, owner).stop_sharing(item.id)

    async def test_shared_with_me_combines_every_route_in(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        assert await _sharing(session, alice).shared_with_me() == []
        team = Group(name=unique("team"), owner_id=owner.id)
        session.add(team)
        await session.flush()
        session.add(GroupMember(group_id=team.id, user_id=alice.id))
        await session.flush()
        await _share(
            session, owner, connection_id, ("user", alice.id), permission="view", expires_in_days=1
        )
        await _share(session, owner, connection_id, ("group", team.id), expires_in_days=5)

        (row,) = await _sharing(session, alice).shared_with_me()
        assert row.permission == "download"
        assert row.via == ["direct", f"group:{team.name}"]
        assert row.expires_at is not None
        assert row.expires_at > datetime.now(UTC) + timedelta(days=4)

    async def test_nobody_in_particular_gets_nothing(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        access, _, token = await _link(session, owner, connection_id, kind="organization")
        item = await session.get(NasSharedItem, access.id)
        assert item is not None
        assert await NasAccessResolver(session).permission(item, None, link_token=token) == (
            None,
            [],
        )


class TestOpening:
    async def test_the_whole_nas_can_be_shared(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id), path="/")).item
        assert (item.name, item.is_dir) == ("Data", True)
        reader = _sharing(session, alice)
        top = await reader.view(item.id, None)
        assert top.listing is not None
        assert {e.path for e in top.listing.entries} == {"Photos", "Reports"}
        file = await reader.view(item.id, "Photos/cat.jpg")
        assert file.entry is not None and file.entry.path == "Photos/cat.jpg"
        assert file.current_size is None

    async def test_a_shared_file_has_nothing_inside(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item.id, "../notes.txt".removeprefix("../"))
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(uuid.uuid4(), None)

    async def test_a_folder_cannot_be_streamed(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (
            await _share(session, owner, connection_id, ("user", alice.id), path="Reports")
        ).item
        with pytest.raises(BadRequestError) as caught:
            await _sharing(session, alice).open_content(item.id, None, download=True)
        assert caught.value.code == "nas_is_a_directory"

    async def test_an_address_no_longer_allowed_is_reported(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        await _set(session, owner, allowed_hosts=["192.168.0.0/16"])
        view = await _sharing(session, alice).view(item.id, None)
        assert (view.available, view.unavailable_reason) == (False, "nas_host_not_allowed")

    async def test_downloads_are_audited_and_previews_are_not(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        await _sharing(session, alice).open_content(item.id, None, download=False)
        assert await _actions(session, "nas_file_downloaded") == []
        await _sharing(session, alice).open_content(item.id, None, download=True)
        assert await _actions(session, "nas_file_downloaded") == [
            {"path": "Reports/q3.pdf", "owner": owner.username}
        ]

    async def test_a_videos_folder_is_only_visible_when_the_folder_is_shared(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        nas.files["Videos/movie.mkv"] = b"mkv"
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        file = (
            await _share(session, owner, connection_id, ("user", alice.id), path="Videos/movie.mkv")
        ).item
        folder = (
            await _share(session, owner, connection_id, ("user", alice.id), path="Videos")
        ).item
        reader = _sharing(session, alice)
        _, entry, siblings = await reader.open_media(file.id, None)
        assert (entry.name, siblings) == ("movie.mkv", False)
        _, entry, siblings = await reader.open_media(folder.id, "movie.mkv")
        assert (entry.name, siblings) == ("movie.mkv", True)


class TestOrganisationLinks:
    async def test_turned_off_by_the_administrator(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        colleague = await _user(session)
        access, _, token = await _link(session, owner, connection_id, kind="organization")
        reader = _sharing(session, colleague)
        assert (await reader.view_link(token, None)).available
        await reader.open_content(access.id, None, download=False, link_token=token)

        await _set(session, owner, organization_links_enabled=False)
        for attempt in (
            reader.view_link(token, None),
            reader.view(access.id, None, link_token=token),
            reader.open_content(access.id, None, download=False, link_token=token),
            reader.open_media(access.id, None, link_token=token),
        ):
            with pytest.raises(NotFoundError):
                await attempt
        with pytest.raises(PermissionDeniedError) as caught:
            await _link(session, owner, connection_id, kind="organization")
        assert caught.value.code == "nas_organization_disabled"

    async def test_turning_links_off_keeps_what_was_shared_directly(
        self, session: AsyncSession
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        access, _, token = await _link(session, owner, connection_id, kind="organization")
        await _share(session, owner, connection_id, ("user", alice.id), path=access.path)
        await _set(session, owner, organization_links_enabled=False)
        reader = _sharing(session, alice)
        assert (await reader.view(access.id, None, link_token=token)).available
        await reader.open_content(access.id, None, download=False, link_token=token)

    async def test_revoked_or_made_up(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        _, grant_id, token = await _link(session, owner, connection_id, kind="organization")
        await _sharing(session, owner).revoke_grant(grant_id)
        for dead in (token, "made-up"):
            with pytest.raises(NotFoundError):
                await _sharing(session, owner).view_link(dead, None)

    async def test_cannot_have_a_password(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        with pytest.raises(ValidationError) as caught:
            await _link(session, owner, connection_id, kind="organization", password="secret")
        assert caught.value.code == "nas_password_not_allowed"
        _, grant_id, _ = await _link(session, owner, connection_id, kind="organization")
        with pytest.raises(ValidationError) as caught:
            await _sharing(session, owner).update_grant(grant_id, NasGrantUpdate(password="secret"))
        assert caught.value.code == "nas_password_not_allowed"


class TestItemRemovedWhileTheLinkIsOpening:
    async def test_every_way_in_says_the_link_is_gone(
        self, session: AsyncSession, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """The item can be deleted between reading the grant and the item."""
        owner, connection_id = await _setup(session)
        _, _, token = await _link(session, owner, connection_id)
        public = PublicNasService(session)
        key = (await public.view(token, None)).access_key
        assert key

        async def gone(*_: object, **__: object) -> None:
            return None

        monkeypatch.setattr(session, "get", gone)
        for attempt in (
            lambda: public.view(token, None),
            lambda: public.open_media(token, None, key=key),
            lambda: public.open_content(
                token, None, key=key, download=False, audit=_audit(session, owner)
            ),
        ):
            with pytest.raises(NotFoundError) as caught:
                await attempt()
            assert caught.value.code == "nas_link_unavailable"


class TestChangingAShare:
    async def test_permission_and_expiry(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        grant_id = (
            (await _share(session, owner, connection_id, ("user", alice.id))).item.grants[0].id
        )
        service = _sharing(session, owner)

        (grant,) = (
            await service.update_grant(
                grant_id, NasGrantUpdate(permission="view", expires_in_days=3)
            )
        ).grants
        assert grant.permission == "view" and grant.expires_at is not None
        assert grant.expires_at > datetime.now(UTC) + timedelta(days=2)
        (grant,) = (
            await service.update_grant(grant_id, NasGrantUpdate(clear_expiration=True))
        ).grants
        assert grant.expires_at is None
        await service.update_grant(grant_id, NasGrantUpdate(permission="view"))  # no change
        recorded = [
            {k: v for k, v in details.items() if k not in ("grant", "kind")}
            for details in await _actions(session, "nas_share_updated")
        ]
        assert recorded == [{"permission": "view", "expires_in_days": 3}, {"expires_at": None}]

    async def test_public_links_stay_within_the_limit(self, session: AsyncSession) -> None:
        await _enable(session, max_public_link_days=7)
        owner = await _user(session, use_nas=True)
        connection_id = await _connection(session, owner)
        access, grant_id, _ = await _link(session, owner, connection_id, expires_in_days=2)
        assert access.grants[0].expires_at is not None
        assert access.grants[0].expires_at < datetime.now(UTC) + timedelta(days=3)
        service = _sharing(session, owner)
        for change in (NasGrantUpdate(clear_expiration=True), NasGrantUpdate(expires_in_days=30)):
            with pytest.raises(ValidationError) as caught:
                await service.update_grant(grant_id, change)
            assert caught.value.code == "nas_link_too_long"

    async def test_a_password_can_be_removed_but_not_blanked(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        _, grant_id, token = await _link(session, owner, connection_id, password="open sesame")
        service = _sharing(session, owner)
        (grant,) = (await service.update_grant(grant_id, NasGrantUpdate(password="   "))).grants
        assert grant.has_password
        (grant,) = (
            await service.update_grant(grant_id, NasGrantUpdate(clear_password=True))
        ).grants
        assert not grant.has_password
        assert (await PublicNasService(session).view(token, None)).is_password_verified


class TestPublicLinks:
    async def test_without_a_password_it_opens_and_counts_visits(
        self, session: AsyncSession
    ) -> None:
        owner, connection_id = await _setup(session)
        _, grant_id, token = await _link(session, owner, connection_id, path="Reports")
        public = PublicNasService(session)
        opened = await public.view(token, None)
        assert opened.is_password_verified and opened.access_key
        assert opened.listing is not None and len(opened.listing.entries) == 3
        await public.view(token, "notes.txt")  # moving around inside is one visit
        grant = await session.get(NasShareGrant, grant_id)
        assert grant is not None and grant.view_count == 1

        _, entry, inline = await public.open_content(
            token, "notes.txt", key=opened.access_key, download=False, audit=AuditService(session)
        )
        assert entry.name == "notes.txt" and inline
        assert await _actions(session, "nas_file_downloaded") == []

    async def test_a_key_opens_only_its_own_link(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        _, _, protected = await _link(session, owner, connection_id, password="open sesame")
        _, _, other = await _link(session, owner, connection_id, path="Photos/cat.jpg")
        public = PublicNasService(session)
        foreign = (await public.view(other, None)).access_key
        own = (await public.view(protected, None, password="open sesame")).access_key

        again = await public.view(protected, None, key=own)
        assert again.is_password_verified and again.access_key == own
        for bad in (foreign, "not-a-key", None):
            assert not (await public.view(protected, None, key=bad)).is_password_verified
            with pytest.raises(AuthenticationError):
                await public.open_media(protected, None, key=bad)

    async def test_revoked_or_made_up(self, session: AsyncSession) -> None:
        owner, connection_id = await _setup(session)
        _, grant_id, token = await _link(session, owner, connection_id)
        await _sharing(session, owner).revoke_grant(grant_id)
        for dead in (token, "made-up"):
            with pytest.raises(NotFoundError) as caught:
                await PublicNasService(session).view(dead, None)
            assert caught.value.code == "nas_link_unavailable"

    async def test_media_shows_neighbours_only_for_a_shared_folder(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        nas.files["Videos/movie.mkv"] = b"mkv"
        owner, connection_id = await _setup(session)
        public = PublicNasService(session)
        for path, sub_path, siblings in (
            ("Videos", "movie.mkv", True),
            ("Videos/movie.mkv", None, False),
        ):
            _, _, token = await _link(session, owner, connection_id, path=path)
            key = (await public.view(token, None)).access_key
            _, entry, shown = await public.open_media(token, sub_path, key=key)
            assert (entry.path, shown) == ("Videos/movie.mkv", siblings)


class TestChatCards:
    async def _posted(
        self, session: AsyncSession, **options: object
    ) -> tuple[User, User, uuid.UUID, ChatMessage]:
        """The owner shared a file into a group chat with one colleague."""
        owner, connection_id = await _setup(session)
        carol = await _user(session)
        chat = await MessageService(session).create_group(
            owner, title="Project", member_ids=[carol.id]
        )
        await _share(session, owner, connection_id, ("conversation", chat.id), **options)
        message = (
            await session.scalars(
                select(ChatMessage).where(ChatMessage.nas_share_grant_id.is_not(None))
            )
        ).one()
        return owner, carol, connection_id, message

    async def _forward(
        self, session: AsyncSession, owner: User, message: ChatMessage, to: uuid.UUID
    ) -> None:
        await MessageService(session).forward_message(
            owner,
            message.id,
            conversation_ids=[to],
            user_ids=[],
            storage=None,  # type: ignore[arg-type]
        )

    async def _unsend(self, session: AsyncSession, owner: User, message: ChatMessage) -> None:
        await MessageService(session).unsend_message(owner, message.id, storage=None)  # type: ignore[arg-type]

    async def _card(self, session: AsyncSession, message: ChatMessage, viewer: User):  # type: ignore[no-untyped-def]
        page = await MessageService(session).list_messages(viewer, message.conversation_id)
        return next(m.nas_share for m in page.items if m.id == message.id)

    async def test_forwarding_lets_the_new_chat_in_on_the_same_terms(
        self, session: AsyncSession
    ) -> None:
        owner, _, _, message = await self._posted(session, permission="view", expires_in_days=3)
        erin = await _user(session)
        other = await MessageService(session).create_group(
            owner, title="Other", member_ids=[erin.id]
        )
        source = await session.get(NasShareGrant, message.nas_share_grant_id)
        assert source is not None
        with pytest.raises(NotFoundError):
            await _sharing(session, erin).view(source.item_id, None)

        await self._forward(session, owner, message, other.id)
        assert (await _sharing(session, erin).view(source.item_id, None)).permission == "view"

        # Forwarding again after a change updates that chat instead of adding to it.
        source.permission = "download"
        await self._forward(session, owner, message, other.id)
        (copy,) = (
            await session.scalars(
                select(NasShareGrant).where(NasShareGrant.conversation_id == other.id)
            )
        ).all()
        assert (copy.permission, copy.expires_at) == ("download", source.expires_at)

        # Both cards must be gone before that chat loses access.
        cards = (
            await session.scalars(
                select(ChatMessage).where(ChatMessage.conversation_id == other.id)
            )
        ).all()
        cards = [m for m in cards if m.nas_share_grant_id == copy.id]
        assert len(cards) == 2
        await self._unsend(session, owner, cards[0])
        assert (await _sharing(session, erin).view(source.item_id, None)).available
        await self._unsend(session, owner, cards[1])
        with pytest.raises(NotFoundError):
            await _sharing(session, erin).view(source.item_id, None)

    async def test_an_ended_share_cannot_be_forwarded(self, session: AsyncSession) -> None:
        owner, _, _, message = await self._posted(session)
        assert message.nas_share_grant_id is not None
        await _sharing(session, owner).revoke_grant(message.nas_share_grant_id)
        with pytest.raises(BadRequestError) as caught:
            await self._forward(session, owner, message, message.conversation_id)
        assert caught.value.code == "nas_share_ended"

    async def test_nobody_posts_a_card_for_a_share_that_is_not_theirs(
        self, session: AsyncSession
    ) -> None:
        _, carol, _, message = await self._posted(session)
        for grant_id in (message.nas_share_grant_id, uuid.uuid4()):
            with pytest.raises(NotFoundError):
                await MessageService(session).send_message(
                    carol, message.conversation_id, nas_share_grant_id=grant_id
                )

    async def test_unsending_a_direct_card_keeps_the_persons_own_access(
        self, session: AsyncSession
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        message = (
            await session.scalars(
                select(ChatMessage).where(ChatMessage.nas_share_grant_id == item.grants[0].id)
            )
        ).one()
        await self._unsend(session, owner, message)
        assert (await _sharing(session, alice).view(item.id, None)).available

    async def test_only_the_owners_unsend_withdraws_access(self, session: AsyncSession) -> None:
        _, carol, _, message = await self._posted(session)
        await withdraw_message_grant(session, carol, message)
        grant = await session.get(NasShareGrant, message.nas_share_grant_id)
        assert grant is not None and grant.revoked_at is None

    @pytest.mark.parametrize("state", ["revoked", "expired", "unavailable"])
    async def test_a_closed_card_says_why_and_hides_the_file(
        self, session: AsyncSession, state: str
    ) -> None:
        owner, carol, _, message = await self._posted(session, expires_in_days=1)
        grant = await session.get(NasShareGrant, message.nas_share_grant_id)
        assert grant is not None
        assert (await self._card(session, message, carol)).name == "q3.pdf"
        if state == "revoked":
            await _sharing(session, owner).revoke_grant(grant.id)
        elif state == "expired":
            grant.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        else:
            owner.is_active = False
        await session.flush()
        card = await self._card(session, message, carol)
        assert (card.accessible, card.state, card.name, card.owner_name) == (
            False,
            state,
            None,
            None,
        )

    async def test_cards_for_the_same_file_and_for_a_deleted_share(
        self, session: AsyncSession
    ) -> None:
        owner, carol, connection_id, message = await self._posted(session, permission="view")
        shared = (await _share(session, owner, connection_id, ("user", carol.id))).item
        grant_ids = [grant.id for grant in shared.grants]
        deleted = uuid.uuid4()
        cards = await nas_cards_for(session, [*grant_ids, deleted], carol)
        # One file, one answer per reader: the best permission they hold.
        assert len(grant_ids) == 2 and message.nas_share_grant_id in grant_ids
        assert [cards[g].permission for g in grant_ids] == ["download", "download"]
        assert (cards[deleted].accessible, cards[deleted].state) == (False, "unavailable")
