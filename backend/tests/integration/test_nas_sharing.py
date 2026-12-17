"""Sharing files from a NAS, against real PostgreSQL and a fake NAS.

What matters is who can open what: specific people, group members and chat
participants get in on the terms they were given and lose access the moment
they should; links work only with their token (and password); nobody can climb
out of a shared folder; and an owner who goes away takes every share with them.

Requires ``WIKIHUB_TEST_DATABASE_URL``; skipped otherwise.
"""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Iterator
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AuthenticationError,
    BadRequestError,
    NotFoundError,
    PermissionDeniedError,
    ValidationError,
)
from app.models.message import ChatMessage
from app.models.nas import NasConnection, NasShareGrant
from app.models.notification import Notification
from app.models.permission import (
    GlobalPermission,
    Group,
    GroupMember,
    UserGlobalPermissionOverride,
)
from app.models.user import User
from app.modules.auth.service import AuthService
from app.modules.messages.service import MessageService
from app.modules.nas import client as nas_client
from app.modules.nas.client import NasEntry, NasError, NasListing, NasTarget, iter_bytes
from app.modules.nas.connections import NasConnectionService
from app.modules.nas.crypto import decrypt_password
from app.modules.nas.public import PublicNasService
from app.modules.nas.settings import NasSettingsService
from app.modules.nas.sharing import NasSharingService
from app.schemas.nas import (
    NasConnectionCreate,
    NasGrantUpdate,
    NasLinkCreate,
    NasRecipient,
    NasSettingsUpdate,
    NasShareCreate,
)
from app.schemas.user import UserCreate
from app.services.audit import AuditService
from tests.integration.conftest import unique

pytestmark = pytest.mark.integration

_MTIME = datetime(2026, 12, 1, tzinfo=UTC)


class FakeNas:
    """An in-memory share: ``files`` by path, every parent folder implied."""

    def __init__(self) -> None:
        self.files: dict[str, bytes] = {
            "Reports/q3.pdf": b"%PDF-1.7 quarterly",
            "Reports/notes.txt": b"hello from the NAS",
            "Reports/page.html": b"<script>alert(1)</script>",
            "Photos/cat.jpg": b"\xff\xd8\xff jpeg",
        }
        self.down = False
        self.passwords_seen: list[str] = []

    def _dirs(self) -> set[str]:
        dirs = {""}
        for path in self.files:
            parts = path.split("/")
            for i in range(1, len(parts)):
                dirs.add("/".join(parts[:i]))
        return dirs

    def _guard(self, target: NasTarget) -> None:
        self.passwords_seen.append(target.password)
        if self.down:
            raise NasError("unreachable", "The NAS could not be reached.")
        if target.password != "nas-secret":
            raise NasError("auth_failed", "The NAS rejected the username or password.")

    async def check(self, target: NasTarget) -> None:
        self._guard(target)

    async def stat(self, target: NasTarget, path: str) -> NasEntry:
        self._guard(target)
        if path in self.files:
            return NasEntry(path.rsplit("/", 1)[-1], path, False, len(self.files[path]), _MTIME)
        if path in self._dirs():
            return NasEntry(path.rsplit("/", 1)[-1], path, True, 0, _MTIME)
        raise NasError("not_found", "The file or folder no longer exists on the NAS.")

    async def list_dir(self, target: NasTarget, path: str) -> NasListing:
        entry = await self.stat(target, path)
        if not entry.is_dir:
            raise NasError("not_a_directory", "That item is a file, not a folder.")
        prefix = f"{path}/" if path else ""
        names: dict[str, NasEntry] = {}
        for candidate in sorted(self._dirs() | set(self.files)):
            if candidate and candidate.startswith(prefix) and "/" not in candidate[len(prefix) :]:
                names[candidate] = await self.stat(target, candidate)
        return NasListing(entries=list(names.values()), truncated=False)

    async def read(
        self, target: NasTarget, path: str, start: int = 0, end: int | None = None
    ) -> AsyncIterator[bytes]:
        self._guard(target)
        for chunk in iter_bytes(self.files[path], start, end):
            yield chunk


@pytest.fixture
def nas() -> Iterator[FakeNas]:
    fake = FakeNas()
    previous = nas_client.get_backend()
    nas_client.set_backend(fake)
    try:
        yield fake
    finally:
        nas_client.set_backend(previous)


async def _user(session: AsyncSession, *, use_nas: bool = False, admin: bool = False) -> User:
    username = unique("n")
    user = await AuthService(session).create_user(
        UserCreate(
            username=username,
            email=f"{username}@example.org",
            full_name=f"Full {username}",
            password="password-1234",
        )
    )
    if admin:
        user.is_superuser = True
    if use_nas:
        session.add(
            UserGlobalPermissionOverride(
                user_id=user.id, permission=GlobalPermission.use_nas, enabled=True
            )
        )
    await session.flush()
    return user


def _audit(session: AsyncSession, user: User) -> AuditService:
    return AuditService(session, actor=user)


async def _enable(session: AsyncSession, **overrides: object) -> User:
    admin = await _user(session, admin=True)
    payload = NasSettingsUpdate(enabled=True, allowed_hosts=["10.0.0.0/8"], **overrides)
    await NasSettingsService(session).update(payload, _audit(session, admin))
    return admin


async def _connection(session: AsyncSession, owner: User) -> uuid.UUID:
    created = await NasConnectionService(session, owner, _audit(session, owner)).create(
        NasConnectionCreate(
            name="Home NAS",
            host="10.0.0.5",
            share_name="Data",
            username="me",
            password="nas-secret",
        )
    )
    return created.id


def _sharing(session: AsyncSession, user: User) -> NasSharingService:
    return NasSharingService(session, user, _audit(session, user))


async def _setup(session: AsyncSession) -> tuple[User, uuid.UUID]:
    await _enable(session)
    owner = await _user(session, use_nas=True)
    return owner, await _connection(session, owner)


class TestConnections:
    async def test_password_is_encrypted_and_never_returned(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        row = await session.get(NasConnection, connection_id)
        assert row is not None
        assert "nas-secret" not in row.password_encrypted
        assert decrypt_password(row.password_encrypted) == "nas-secret"
        listed = await NasConnectionService(session, owner, _audit(session, owner)).list()
        assert "password" not in listed[0].model_dump()

    async def test_a_connection_that_does_not_work_is_not_saved(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        await _enable(session)
        owner = await _user(session, use_nas=True)
        service = NasConnectionService(session, owner, _audit(session, owner))
        with pytest.raises(BadRequestError) as caught:
            await service.create(
                NasConnectionCreate(
                    name="Typo", host="10.0.0.5", share_name="Data", username="me", password="x"
                )
            )
        assert caught.value.code == "nas_auth_failed"
        assert await service.list() == []

    async def test_hosts_outside_the_allowlist_are_refused(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        await _enable(session)
        owner = await _user(session, use_nas=True)
        service = NasConnectionService(session, owner, _audit(session, owner))
        for host in ("192.168.1.10", "127.0.0.1"):
            with pytest.raises(ValidationError) as caught:
                await service.create(
                    NasConnectionCreate(
                        name=host,
                        host=host,
                        share_name="Data",
                        username="me",
                        password="nas-secret",
                    )
                )
            assert caught.value.code == "nas_host_not_allowed"
        assert nas.passwords_seen == []  # never even contacted

    async def test_people_without_the_permission_cannot_connect(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        await _enable(session)
        someone = await _user(session)
        with pytest.raises(PermissionDeniedError):
            await NasConnectionService(session, someone, _audit(session, someone)).list()

    async def test_switched_off_means_off(self, session: AsyncSession, nas: FakeNas) -> None:
        owner = await _user(session, use_nas=True)
        status = await NasSettingsService(session).status(owner)
        assert status.enabled is False and status.can_use is False

    async def test_browse_marks_what_is_already_shared(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                recipients=[NasRecipient(kind="user", id=alice.id)],
            )
        )
        listing = await NasConnectionService(session, owner, _audit(session, owner)).browse(
            connection_id, "Reports"
        )
        shared = {entry.name: entry.shared_item_id for entry in listing.entries}
        assert shared["q3.pdf"] is not None
        assert shared["notes.txt"] is None


class TestSharingWithPeople:
    async def test_user_group_and_conversation_recipients(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice, bob, carol, dave = [await _user(session) for _ in range(4)]
        group = Group(name=unique("team"), owner_id=owner.id)
        session.add(group)
        await session.flush()
        session.add(GroupMember(group_id=group.id, user_id=bob.id))
        chat = await MessageService(session).create_group(
            owner, title="Project", member_ids=[carol.id]
        )
        await session.flush()

        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                permission="download",
                message="Here are the numbers",
                recipients=[
                    NasRecipient(kind="user", id=alice.id),
                    NasRecipient(kind="group", id=group.id),
                    NasRecipient(kind="conversation", id=chat.id),
                ],
            )
        )
        item_id = result.item.id
        assert {g.kind for g in result.item.grants} == {"user", "group", "conversation"}

        for reader in (alice, bob, carol):
            view = await _sharing(session, reader).view(item_id, None)
            assert view.available and view.permission == "download"
            assert view.item.path == ""  # recipients never see where it lives on the NAS
            mine = await _sharing(session, reader).shared_with_me()
            assert [row.id for row in mine] == [item_id]
        with pytest.raises(NotFoundError):
            await _sharing(session, dave).view(item_id, None)

        notified = set(
            (
                await session.scalars(
                    select(Notification.user_id).where(Notification.kind == "nas_shared")
                )
            ).all()
        )
        assert {alice.id, bob.id} <= notified

        # The chat card is computed per reader.
        page = await MessageService(session).list_messages(carol, chat.id)
        cards = [m.nas_share for m in page.items if m.nas_share is not None]
        assert cards and cards[0].accessible and cards[0].name == "q3.pdf"
        assert cards[0].permission == "download" and not cards[0].is_owner

    async def test_sharing_again_updates_rather_than_duplicates(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        service = _sharing(session, owner)
        for permission in ("download", "view"):
            result = await service.share(
                NasShareCreate(
                    connection_id=connection_id,
                    path="Reports/q3.pdf",
                    permission=permission,  # type: ignore[arg-type]
                    recipients=[NasRecipient(kind="user", id=alice.id)],
                )
            )
        assert [(g.kind, g.permission) for g in result.item.grants] == [("user", "view")]

    async def test_view_only_means_no_download_and_no_unsafe_preview(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports",
                permission="view",
                recipients=[NasRecipient(kind="user", id=alice.id)],
            )
        )
        reader = _sharing(session, alice)
        _, entry, inline = await reader.open_content(result.item.id, "notes.txt", download=False)
        assert inline and entry.name == "notes.txt"
        with pytest.raises(PermissionDeniedError) as caught:
            await reader.open_content(result.item.id, "notes.txt", download=True)
        assert caught.value.code == "nas_download_not_allowed"
        with pytest.raises(PermissionDeniedError) as caught:
            await reader.open_content(result.item.id, "page.html", download=False)
        assert caught.value.code == "nas_preview_unavailable"

        # The owner gets the HTML - but only ever as a download, never rendered.
        _, _, inline = await _sharing(session, owner).open_content(
            result.item.id, "page.html", download=False
        )
        assert inline is False

    async def test_nobody_climbs_out_of_a_shared_folder(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports",
                recipients=[NasRecipient(kind="user", id=alice.id)],
            )
        )
        reader = _sharing(session, alice)
        view = await reader.view(result.item.id, None)
        assert view.listing is not None
        assert {e.path for e in view.listing.entries} == {"notes.txt", "page.html", "q3.pdf"}
        for escape in ("../Photos/cat.jpg", "..\\Photos\\cat.jpg", "notes.txt:secret"):
            with pytest.raises(ValidationError):
                await reader.open_content(result.item.id, escape, download=True)
        # An absolute-looking path is still read *inside* the shared folder.
        with pytest.raises(BadRequestError):
            await reader.open_content(result.item.id, "/Photos/cat.jpg", download=True)


class TestLosingAccess:
    async def _shared(
        self, session: AsyncSession, **share: object
    ) -> tuple[User, uuid.UUID, User, uuid.UUID]:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                recipients=[NasRecipient(kind="user", id=alice.id)],
                **share,  # type: ignore[arg-type]
            )
        )
        return owner, connection_id, alice, result.item.id

    async def test_revoking(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, _, alice, item_id = await self._shared(session)
        access = await _sharing(session, owner).access_of(item_id)
        await _sharing(session, owner).revoke_grant(access.grants[0].id)
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item_id, None)
        assert await _sharing(session, alice).shared_with_me() == []

    async def test_expiry(self, session: AsyncSession, nas: FakeNas) -> None:
        _, _, alice, item_id = await self._shared(session, expires_in_days=1)
        grant = (
            await session.scalars(select(NasShareGrant).where(NasShareGrant.item_id == item_id))
        ).one()
        grant.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        await session.flush()
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item_id, None)

    async def test_leaving_the_group(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, connection_id = await _setup(session)
        bob = await _user(session)
        group = Group(name=unique("g"), owner_id=owner.id)
        session.add(group)
        await session.flush()
        session.add(GroupMember(group_id=group.id, user_id=bob.id))
        await session.flush()
        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                recipients=[NasRecipient(kind="group", id=group.id)],
            )
        )
        assert (await _sharing(session, bob).view(result.item.id, None)).available
        await session.execute(delete(GroupMember).where(GroupMember.user_id == bob.id))
        with pytest.raises(NotFoundError):
            await _sharing(session, bob).view(result.item.id, None)

    async def test_owner_deactivated(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, _, alice, item_id = await self._shared(session)
        owner.is_active = False
        await session.flush()
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item_id, None)
        assert await _sharing(session, alice).shared_with_me() == []

    async def test_owner_loses_the_permission(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, _, alice, item_id = await self._shared(session)
        await session.execute(
            delete(UserGlobalPermissionOverride).where(
                UserGlobalPermissionOverride.user_id == owner.id
            )
        )
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item_id, None)

    async def test_connection_deleted(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, connection_id, alice, item_id = await self._shared(session)
        await NasConnectionService(session, owner, _audit(session, owner)).delete(connection_id)
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item_id, None)

    async def test_nas_offline_is_reported_not_hidden(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        _, _, alice, item_id = await self._shared(session)
        nas.down = True
        view = await _sharing(session, alice).view(item_id, None)
        assert view.available is False and view.unavailable_reason == "unreachable"

    async def test_changed_file_is_flagged(self, session: AsyncSession, nas: FakeNas) -> None:
        _, _, alice, item_id = await self._shared(session)
        nas.files["Reports/q3.pdf"] = b"%PDF-1.7 a longer, revised report"
        view = await _sharing(session, alice).view(item_id, None)
        assert view.changed_since_shared is True


class TestOnlyTheOwnerManages:
    async def test_recipients_cannot_see_or_change_access(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session, use_nas=True)
        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                recipients=[NasRecipient(kind="user", id=alice.id)],
            )
        )
        grant_id = result.item.grants[0].id
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).access_of(result.item.id)
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).revoke_grant(grant_id)
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).update_grant(grant_id, NasGrantUpdate(permission="view"))

    async def test_chat_cards_cannot_be_forwarded_by_recipients(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        carol, erin = await _user(session), await _user(session)
        chat = await MessageService(session).create_group(
            owner, title="Project", member_ids=[carol.id, erin.id]
        )
        await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                recipients=[NasRecipient(kind="conversation", id=chat.id)],
            )
        )
        message = (
            await session.scalars(
                select(ChatMessage).where(
                    ChatMessage.conversation_id == chat.id,
                    ChatMessage.nas_share_grant_id.is_not(None),
                )
            )
        ).one()
        with pytest.raises(BadRequestError) as caught:
            await MessageService(session).forward_message(
                carol,
                message.id,
                conversation_ids=[],
                user_ids=[erin.id],
                storage=None,  # type: ignore[arg-type]
            )
        assert caught.value.code == "nas_forward_not_allowed"

    async def test_unsending_the_card_ends_the_chats_access(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        carol = await _user(session)
        chat = await MessageService(session).create_group(
            owner, title="Project", member_ids=[carol.id]
        )
        result = await _sharing(session, owner).share(
            NasShareCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                recipients=[NasRecipient(kind="conversation", id=chat.id)],
            )
        )
        message = (
            await session.scalars(
                select(ChatMessage).where(ChatMessage.nas_share_grant_id.is_not(None))
            )
        ).one()

        class _NoStorage:
            async def delete(self, key: str) -> None:  # pragma: no cover - no attachments
                raise AssertionError(key)

        await MessageService(session).unsend_message(owner, message.id, storage=_NoStorage())  # type: ignore[arg-type]
        with pytest.raises(NotFoundError):
            await _sharing(session, carol).view(result.item.id, None)


class TestLinks:
    async def test_organisation_link_needs_the_token(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        colleague = await _user(session)
        access = await _sharing(session, owner).create_link(
            NasLinkCreate(connection_id=connection_id, path="Reports/q3.pdf", kind="organization")
        )
        (grant,) = access.grants
        assert grant.link_path and grant.link_path.startswith("/nas/link/")
        token = grant.link_path.rsplit("/", 1)[-1]
        with pytest.raises(NotFoundError):
            await _sharing(session, colleague).view(access.id, None)
        view = await _sharing(session, colleague).view_link(token, None)
        assert view.available and view.permission == "view"

    async def test_public_link_with_password(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, connection_id = await _setup(session)
        access = await _sharing(session, owner).create_link(
            NasLinkCreate(
                connection_id=connection_id,
                path="Reports/q3.pdf",
                kind="public",
                permission="download",
                password="open sesame",
            )
        )
        (grant,) = access.grants
        token = grant.link_path.rsplit("/", 1)[-1]  # type: ignore[union-attr]
        public = PublicNasService(session)
        audit = AuditService(session)

        locked = await public.view(token, None)
        assert locked.has_password and not locked.is_password_verified and locked.entry is None
        with pytest.raises(AuthenticationError):
            await public.view(token, None, password="wrong")
        with pytest.raises(AuthenticationError):
            await public.open_content(token, None, key=None, download=True, audit=audit)

        unlocked = await public.view(token, None, password="open sesame")
        assert unlocked.is_password_verified and unlocked.access_key
        _, entry, _ = await public.open_content(
            token, None, key=unlocked.access_key, download=True, audit=audit
        )
        assert entry.name == "q3.pdf"

        # Changing the password invalidates keys already handed out.
        await _sharing(session, owner).update_grant(grant.id, NasGrantUpdate(password="new one"))
        with pytest.raises(AuthenticationError):
            await public.open_content(
                token, None, key=unlocked.access_key, download=True, audit=audit
            )

    async def test_public_links_respect_the_admin_switch_and_limit(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        admin = await _enable(session, max_public_link_days=7)
        owner = await _user(session, use_nas=True)
        connection_id = await _connection(session, owner)
        service = _sharing(session, owner)
        with pytest.raises(ValidationError):
            await service.create_link(
                NasLinkCreate(
                    connection_id=connection_id, path="Reports", kind="public", expires_in_days=30
                )
            )
        access = await service.create_link(
            NasLinkCreate(connection_id=connection_id, path="Reports", kind="public")
        )
        (grant,) = access.grants
        assert grant.expires_at is not None  # defaulted to the maximum
        token = grant.link_path.rsplit("/", 1)[-1]  # type: ignore[union-attr]

        await NasSettingsService(session).update(
            NasSettingsUpdate(public_links_enabled=False), _audit(session, admin)
        )
        with pytest.raises(NotFoundError):
            await PublicNasService(session).view(token, None)
        with pytest.raises(PermissionDeniedError):
            await service.create_link(
                NasLinkCreate(connection_id=connection_id, path="Reports", kind="public")
            )
