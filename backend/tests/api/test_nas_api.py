"""The NAS sharing endpoints over HTTP: permissions, streaming headers, ranges,
public links and the Messenger "From NAS" button - with a fake NAS behind them.

Requires ``WIKIHUB_TEST_DATABASE_URL``; skipped otherwise.
"""

from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import AsyncMock

import pytest
from httpx import AsyncClient

from app.api.v1 import nas as nas_api
from app.models.user import User
from app.modules.nas import client as nas_client
from tests.integration.test_nas_sharing import FakeNas

pytestmark = pytest.mark.integration


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def fake_nas(monkeypatch: pytest.MonkeyPatch) -> Iterator[FakeNas]:
    monkeypatch.setattr(nas_api.rate_limit, "enforce", AsyncMock())
    fake = FakeNas()
    previous = nas_client.get_backend()
    nas_client.set_backend(fake)
    try:
        yield fake
    finally:
        nas_client.set_backend(previous)


async def test_end_to_end_over_http(
    client: AsyncClient,
    api_user: User,
    api_member_user: User,
    api_access_token: str,
    api_member_access_token: str,
    fake_nas: FakeNas,
) -> None:
    owner = _auth(api_access_token)
    member = _auth(api_member_access_token)

    # Only an administrator changes the settings.
    denied = await client.put("/api/v1/admin/nas/settings", json={"enabled": True}, headers=member)
    assert denied.status_code == 403
    settings = await client.put(
        "/api/v1/admin/nas/settings",
        json={"enabled": True, "allowed_hosts": ["10.0.0.0/8", "nas.example.lan"]},
        headers=owner,
    )
    assert settings.status_code == 200, settings.text
    assert settings.json()["allowed_hosts"] == ["10.0.0.0/8", "nas.example.lan"]

    # A member without use_nas sees the feature but cannot connect a NAS.
    status = (await client.get("/api/v1/nas/status", headers=member)).json()
    assert status["enabled"] is True and status["can_use"] is False
    assert (await client.get("/api/v1/nas/connections", headers=member)).status_code == 403

    created = await client.post(
        "/api/v1/nas/connections",
        json={
            "name": "Office NAS",
            "host": "10.1.2.3",
            "share_name": "Data",
            "username": "me",
            "password": "nas-secret",
        },
        headers=owner,
    )
    assert created.status_code == 201, created.text
    connection = created.json()
    assert "password" not in connection and "password_encrypted" not in connection

    listing = await client.get(
        f"/api/v1/nas/connections/{connection['id']}/browse",
        params={"path": "Reports"},
        headers=owner,
    )
    assert listing.status_code == 200
    assert {e["name"] for e in listing.json()["entries"]} == {"q3.pdf", "notes.txt", "page.html"}

    shared = await client.post(
        "/api/v1/nas/shares",
        json={
            "connection_id": connection["id"],
            "path": "Reports",
            "permission": "view",
            "recipients": [{"kind": "user", "id": str(api_member_user.id)}],
        },
        headers=owner,
    )
    assert shared.status_code == 200, shared.text
    item_id = shared.json()["item"]["id"]

    # The recipient previews safely, ranges work, downloads are refused.
    content = await client.get(
        f"/api/v1/nas/items/{item_id}/content", params={"path": "notes.txt"}, headers=member
    )
    assert content.status_code == 200
    assert content.content == b"hello from the NAS"
    assert content.headers["content-type"].startswith("text/plain")
    assert content.headers["content-disposition"].startswith("inline;")
    assert "sandbox" in content.headers["content-security-policy"]
    assert content.headers["x-content-type-options"] == "nosniff"

    ranged = await client.get(
        f"/api/v1/nas/items/{item_id}/content",
        params={"path": "notes.txt"},
        headers={**member, "Range": "bytes=6-9"},
    )
    assert ranged.status_code == 206
    assert ranged.content == b"from"
    assert ranged.headers["content-range"] == "bytes 6-9/18"

    refused = await client.get(
        f"/api/v1/nas/items/{item_id}/content",
        params={"path": "notes.txt", "download": "true"},
        headers=member,
    )
    assert refused.status_code == 403
    assert refused.json()["error"]["code"] == "nas_download_not_allowed"

    escape = await client.get(
        f"/api/v1/nas/items/{item_id}/content",
        params={"path": "../Photos/cat.jpg"},
        headers=member,
    )
    assert escape.status_code == 422

    # The owner's download of active content is an attachment, never rendered.
    html = await client.get(
        f"/api/v1/nas/items/{item_id}/content",
        params={"path": "page.html"},
        headers=owner,
    )
    assert html.status_code == 200
    assert html.headers["content-type"] == "application/octet-stream"
    assert html.headers["content-disposition"].startswith("attachment;")

    # Public link with a password, opened without any account.
    link = await client.post(
        "/api/v1/nas/links",
        json={
            "connection_id": connection["id"],
            "path": "Reports/q3.pdf",
            "kind": "public",
            "permission": "download",
            "password": "open sesame",
        },
        headers=owner,
    )
    assert link.status_code == 201, link.text
    token = link.json()["grants"][0]["link_path"].rsplit("/", 1)[-1]
    locked = (await client.get(f"/api/v1/public/nas/{token}")).json()
    assert locked["has_password"] and not locked["is_password_verified"]
    assert locked["entry"] is None
    wrong = await client.post(f"/api/v1/public/nas/{token}/unlock", json={"password": "nope"})
    assert wrong.status_code == 401
    unlocked = await client.post(
        f"/api/v1/public/nas/{token}/unlock", json={"password": "open sesame"}
    )
    assert unlocked.status_code == 200
    key = unlocked.json()["access_key"]
    assert (await client.get(f"/api/v1/public/nas/{token}/content")).status_code == 401
    pdf = await client.get(
        f"/api/v1/public/nas/{token}/content", params={"key": key, "download": "true"}
    )
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert pdf.headers["content-disposition"].startswith("attachment;")

    # Messenger: the owner drops a NAS file into a direct chat.
    direct = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_member_user.id)},
        headers=owner,
    )
    assert direct.status_code in (200, 201), direct.text
    conversation_id = direct.json()["id"]
    posted = await client.post(
        f"/api/v1/nas/conversations/{conversation_id}/share",
        json={
            "connection_id": connection["id"],
            "path": "Photos/cat.jpg",
            "permission": "download",
            "body": "the cat",
        },
        headers=owner,
    )
    assert posted.status_code == 201, posted.text
    assert posted.json()["nas_share"]["is_owner"] is True
    history = await client.get(
        f"/api/v1/messages/conversations/{conversation_id}/messages", headers=member
    )
    cards = [m["nas_share"] for m in history.json()["items"] if m.get("nas_share")]
    assert any(card["name"] == "cat.jpg" and card["accessible"] for card in cards)

    # A recipient cannot drop the owner's file anywhere.
    stranger = await client.post(
        f"/api/v1/nas/conversations/{conversation_id}/share",
        json={"connection_id": connection["id"], "path": "Photos/cat.jpg"},
        headers=member,
    )
    assert stranger.status_code in (403, 404)

    await client.put(
        "/api/v1/admin/nas/settings", json={"enabled": False, "allowed_hosts": []}, headers=owner
    )
