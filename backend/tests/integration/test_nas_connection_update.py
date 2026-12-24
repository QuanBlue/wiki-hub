"""Editing a saved NAS connection, against real PostgreSQL and a fake NAS.

Requires ``WIKIHUB_TEST_DATABASE_URL``; skipped otherwise.
"""

from __future__ import annotations

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.schemas.nas import NasConnectionUpdate
from tests.integration.test_nas_access_rules import _actions, _connections, _share
from tests.integration.test_nas_sharing import FakeNas, _setup, _sharing, _user, nas

__all__ = ["nas"]  # the fake NAS fixture

pytestmark = pytest.mark.integration


class TestEditingConnections:
    async def test_renaming(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, connection_id = await _setup(session)
        checks = len(nas.passwords_seen)
        saved = await _connections(session, owner).update(
            connection_id, NasConnectionUpdate(name=" Attic ")
        )
        assert saved.name == "Attic"
        assert len(nas.passwords_seen) == checks  # a new label needs no new check

    async def test_changing_everything_checks_the_new_details(
        self, session: AsyncSession, nas: FakeNas
    ) -> None:
        owner, connection_id = await _setup(session)
        nas.passwords_seen.clear()
        payload = NasConnectionUpdate(
            host="10.0.0.9",
            port=1445,
            share_name="/Media/",
            base_path="Team\\2026",
            domain=" CORP ",
            username=" you ",
            password="nas-secret",
            require_encryption=True,
        )
        saved = await _connections(session, owner).update(connection_id, payload)
        assert (saved.host, saved.port, saved.share_name, saved.base_path) == (
            "10.0.0.9",
            1445,
            "Media",
            "Team/2026",
        )
        assert (saved.domain, saved.username, saved.require_encryption) == ("CORP", "you", True)
        assert nas.passwords_seen == ["nas-secret"]
        (details,) = await _actions(session, "nas_connection_updated")
        assert details["changed"] == [
            "host",
            "port",
            "share_name",
            "base_path",
            "domain",
            "username",
            "password",
            "require_encryption",
        ]

        # Saving the same form again changes, checks and records nothing.
        await _connections(session, owner).update(
            connection_id, payload.model_copy(update={"password": ""})
        )
        assert nas.passwords_seen == ["nas-secret"]
        assert len(await _actions(session, "nas_connection_updated")) == 1

    async def test_pausing_and_resuming(self, session: AsyncSession, nas: FakeNas) -> None:
        owner, connection_id = await _setup(session)
        alice = await _user(session)
        item = (await _share(session, owner, connection_id, ("user", alice.id))).item
        service = _connections(session, owner)
        nas.passwords_seen.clear()
        paused = await service.update(connection_id, NasConnectionUpdate(is_active=False))
        assert not paused.is_active and nas.passwords_seen == []
        with pytest.raises(NotFoundError):
            await _sharing(session, alice).view(item.id, None)

        await service.update(connection_id, NasConnectionUpdate(is_active=True))
        assert nas.passwords_seen == ["nas-secret"]
        assert (await _sharing(session, alice).view(item.id, None)).available
