"""End-to-end API tests for user-to-user messaging (direct, group, media, SSE, permissions)."""

from __future__ import annotations

import asyncio
import json
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import pytest
import pytest_asyncio
from httpx import AsyncClient

from app.api.v1 import messages as messages_api
from app.core.redis import close_redis
from app.core.security import create_access_token, decode_token_identity
from app.db.session import get_session_factory
from app.models.page import WikiPage
from app.models.space import Space, SpaceVisibility
from app.models.user import User
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import SessionService
from app.schemas.site_settings import SiteSettingsUpdate
from app.schemas.user import UserCreate
from app.services.audit import ClientInfo
from app.services.site_settings import SiteSettingsService
from app.services.storage import ObjectStorage


class FakeChatStorage(ObjectStorage):
    """In-memory ObjectStorage stub for message attachments and group avatars."""

    def __init__(self) -> None:
        self.blobs: dict[str, tuple[bytes, str]] = {}
        self.fail_on_key_substr: str | None = None

    async def put(
        self,
        key: str,
        data: bytes | object,
        *,
        content_type: str = "application/octet-stream",
        metadata: dict[str, str] | None = None,
    ):
        if self.fail_on_key_substr and self.fail_on_key_substr in key:
            from app.core.exceptions import ServiceUnavailableError

            raise ServiceUnavailableError("Storage failure simulated.")
        raw = data if isinstance(data, (bytes, bytearray)) else data.read()
        self.blobs[key] = (bytes(raw), content_type)
        from app.services.storage import StoredObject

        return StoredObject(key=key, size=len(raw), content_type=content_type)

    async def get(self, key: str) -> bytes:
        return self.blobs[key][0]

    async def get_stream(self, key: str):  # pragma: no cover - unused here
        data = self.blobs[key][0]

        async def _iter():
            yield data

        return len(data), _iter()

    async def get_range(self, key: str, start: int, end: int):  # pragma: no cover - unused
        data = self.blobs[key][0]

        async def _iter():
            yield data[start : end + 1]

        return len(data), _iter()

    def open_reader(self, key: str):  # pragma: no cover - unused
        import io

        return io.BytesIO(self.blobs[key][0])

    async def delete(self, key: str) -> None:
        self.blobs.pop(key, None)

    async def exists(self, key: str) -> bool:
        return key in self.blobs

    async def list_objects(self, prefix: str = ""):
        return []

    async def upload_part(self, key: str, upload_id: str, part_number: int, data: bytes) -> str:
        return "etag"

    async def download_to_file(self, key: str, path: str, *, on_progress=None) -> None:
        return None

    async def stat(self, key: str) -> int | None:
        return len(self.blobs[key][0]) if key in self.blobs else None

    async def presigned_url(
        self, key: str, *, expires_in: int | None = None, download_as=None
    ) -> str:
        return f"http://fake/{key}"

    async def presigned_internal_url(self, key: str, *, expires_in: int | None = None) -> str:
        return f"http://fake/{key}"

    async def presigned_upload_url(
        self, key: str, *, content_type: str, expires_in: int | None = None
    ) -> str:
        return f"http://fake/{key}"

    async def start_multipart_upload(self, key: str, *, content_type: str) -> str:
        return "up"

    async def list_multipart_parts(self, key: str, upload_id: str) -> list[tuple[int, str]]:
        return []

    async def presigned_upload_part_url(
        self, key: str, upload_id: str, part_number: int, *, expires_in: int | None = None
    ) -> str:
        return "part"

    async def complete_multipart_upload(
        self, key: str, upload_id: str, parts: list[tuple[int, str]]
    ) -> None:
        return None

    async def abort_multipart_upload(self, key: str, upload_id: str) -> None:
        return None

    async def ensure_bucket(self) -> None:
        return None

    async def health(self) -> bool:
        return True


@pytest.fixture
def fake_storage(app) -> FakeChatStorage:
    store = FakeChatStorage()
    app.dependency_overrides[messages_api.get_storage] = lambda: store
    yield store
    app.dependency_overrides.pop(messages_api.get_storage, None)


@pytest_asyncio.fixture(autouse=True)
async def reset_redis_client():
    await close_redis()
    yield
    await close_redis()


@pytest_asyncio.fixture
async def third_user(api_user: User) -> User:
    username = f"api3_{uuid.uuid4().hex[:10]}"
    async with get_session_factory()() as session:
        user = await AuthService(session).create_user(
            UserCreate(
                username=username,
                email=f"{username}@example.com",
                full_name="Third Chatter",
                password="password-1234",
                is_superuser=False,
            )
        )
        await session.commit()
        yield user
        await session.delete(user)
        await session.commit()


async def _token_for(user: User, *, impersonator_id: uuid.UUID | None = None) -> str:
    token, expires_at = create_access_token(
        str(user.id),
        impersonator=str(impersonator_id) if impersonator_id is not None else None,
    )
    identity = decode_token_identity(token)
    async with get_session_factory()() as session:
        await SessionService(session).create(
            user_id=user.id,
            token_jti=identity.jti,
            expires_at=expires_at,
            impersonator_id=impersonator_id,
            client=ClientInfo(ip="127.0.0.1", user_agent="pytest"),
        )
        await session.commit()
    return token


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.integration
@pytest.mark.asyncio
async def test_direct_and_group_chat_full_lifecycle(
    client: AsyncClient,
    api_user: User,
    api_member_user: User,
    third_user: User,
    api_access_token: str,
    api_member_access_token: str,
    fake_storage: FakeChatStorage,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())
    third_token = await _token_for(third_user)

    # Search users excludes self
    r = await client.get(
        "/api/v1/messages/users",
        params={"q": api_member_user.username},
        headers=_auth(api_access_token),
    )
    assert r.status_code == 200
    assert any(u["id"] == str(api_member_user.id) for u in r.json())
    assert all(u["id"] != str(api_user.id) for u in r.json())

    # Reject self-DM and missing user
    r = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_user.id)},
        headers=_auth(api_access_token),
    )
    assert r.status_code == 400
    r = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(uuid.uuid4())},
        headers=_auth(api_access_token),
    )
    assert r.status_code == 404

    # Create DM idempotently
    r1 = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_member_user.id)},
        headers=_auth(api_access_token),
    )
    assert r1.status_code == 200
    dm_id = r1.json()["id"]

    r2 = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_user.id)},
        headers=_auth(api_member_access_token),
    )
    assert r2.status_code == 200
    assert r2.json()["id"] == dm_id

    # Cannot rename or manage members on DM
    assert (
        await client.patch(
            f"/api/v1/messages/conversations/{dm_id}",
            json={"title": "Nope"},
            headers=_auth(api_access_token),
        )
    ).status_code == 400

    # Presence heartbeat
    hb = await client.post(
        "/api/v1/messages/presence/heartbeat",
        json={"active": True},
        headers=_auth(api_access_token),
    )
    assert hb.status_code == 200
    assert hb.json()["is_online"] is True

    # Send JSON message + multipart message with image & file
    m1 = await client.post(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        json={"body": "Hello from WikiHub!"},
        headers=_auth(api_access_token),
    )
    assert m1.status_code == 201
    msg1_id = m1.json()["id"]

    m2 = await client.post(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        data={"body": "Check this screenshot", "reply_to_id": msg1_id},
        files=[
            ("files", ("shot.png", b"\x89PNG\r\n\x1a\n1234", "image/png")),
            ("files", ("notes.txt", b"hello notes", "text/plain")),
        ],
        headers=_auth(api_member_access_token),
    )
    assert m2.status_code == 201
    m2_json = m2.json()
    assert m2_json["reply_to"]["id"] == msg1_id
    assert len(m2_json["attachments"]) == 2
    img_att = next(a for a in m2_json["attachments"] if a["is_image"])
    txt_att = next(a for a in m2_json["attachments"] if not a["is_image"])

    # Read attachments + enforce membership + security headers
    att_ok = await client.get(img_att["content_url"], headers=_auth(api_access_token))
    assert att_ok.status_code == 200
    assert "inline" in att_ok.headers["content-disposition"]
    assert att_ok.headers["x-content-type-options"] == "nosniff"
    assert att_ok.headers["cache-control"] == "private, no-store"
    assert att_ok.headers["content-security-policy"] == "default-src 'none'; sandbox"

    att_txt = await client.get(txt_att["content_url"], headers=_auth(api_access_token))
    assert att_txt.status_code == 200
    assert "attachment" in att_txt.headers["content-disposition"]
    assert att_txt.headers["content-type"].startswith("application/octet-stream")
    assert att_txt.headers["x-content-type-options"] == "nosniff"
    assert att_txt.headers["content-security-policy"] == "default-src 'none'; sandbox"

    att_forbidden = await client.get(img_att["content_url"], headers=_auth(third_token))
    assert att_forbidden.status_code == 403

    # Media endpoint splits images vs files
    media_imgs = await client.get(
        f"/api/v1/messages/conversations/{dm_id}/media?kind=images",
        headers=_auth(api_access_token),
    )
    assert len(media_imgs.json()) == 1
    media_files = await client.get(
        f"/api/v1/messages/conversations/{dm_id}/media?kind=files",
        headers=_auth(api_access_token),
    )
    assert len(media_files.json()) == 1

    # Reject SVG and active HTML uploads in chat
    svg_res = await client.post(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        files=[("files", ("evil.svg", b"<svg/>", "image/svg+xml"))],
        headers=_auth(api_access_token),
    )
    assert svg_res.status_code == 415

    html_res = await client.post(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        files=[("files", ("payload.html", b"<script>alert(1)</script>", "text/html"))],
        headers=_auth(api_access_token),
    )
    assert html_res.status_code == 415

    # Summary & Unread count for api_user (msg2 was sent by api_member_user)
    summary = (await client.get("/api/v1/messages/summary", headers=_auth(api_access_token))).json()
    assert summary["unread_conversations"] >= 1
    assert summary["unread_messages"] >= 1

    # Mute hides conversation from top-bar summary but preserves row unread_count
    muted = await client.patch(
        f"/api/v1/messages/conversations/{dm_id}/mute",
        json={"muted_until": (datetime.now(UTC) + timedelta(hours=1)).isoformat()},
        headers=_auth(api_access_token),
    )
    assert muted.status_code == 200
    assert muted.json()["is_muted"] is True
    muted_summary = (
        await client.get("/api/v1/messages/summary", headers=_auth(api_access_token))
    ).json()
    assert muted_summary["unread_conversations"] == 0

    # Unmute & mark read
    await client.patch(
        f"/api/v1/messages/conversations/{dm_id}/mute",
        json={"muted_until": None},
        headers=_auth(api_access_token),
    )
    await client.post(
        f"/api/v1/messages/conversations/{dm_id}/read",
        json={"message_id": m2_json["id"]},
        headers=_auth(api_access_token),
    )
    # Older read cursor is ignored (monotonicity)
    await client.post(
        f"/api/v1/messages/conversations/{dm_id}/read",
        json={"message_id": msg1_id},
        headers=_auth(api_access_token),
    )
    assert (await client.get("/api/v1/messages/summary", headers=_auth(api_access_token))).json()[
        "unread_messages"
    ] == 0

    # Typing indicator
    assert (
        await client.post(
            f"/api/v1/messages/conversations/{dm_id}/typing",
            json={"is_typing": True},
            headers=_auth(api_access_token),
        )
    ).status_code == 204

    # Edit & Reaction & Unsend
    edited = await client.patch(
        f"/api/v1/messages/messages/{msg1_id}",
        json={"body": "Hello edited!"},
        headers=_auth(api_access_token),
    )
    assert edited.status_code == 200
    assert edited.json()["body"] == "Hello edited!"
    assert edited.json()["edited_at"] is not None

    # Cannot edit someone else's message
    assert (
        await client.patch(
            f"/api/v1/messages/messages/{msg1_id}",
            json={"body": "Hijack"},
            headers=_auth(api_member_access_token),
        )
    ).status_code == 403

    # Reactions: add, switch, remove
    react1 = await client.put(
        f"/api/v1/messages/messages/{msg1_id}/reactions",
        json={"emoji": "👍"},
        headers=_auth(api_member_access_token),
    )
    assert react1.status_code == 200
    assert react1.json()[0]["emoji"] == "👍"

    react2 = await client.put(
        f"/api/v1/messages/messages/{msg1_id}/reactions",
        json={"emoji": "❤️"},
        headers=_auth(api_member_access_token),
    )
    assert react2.json()[0]["emoji"] == "❤️"

    react3 = await client.put(
        f"/api/v1/messages/messages/{msg1_id}/reactions",
        json={"emoji": "❤️"},
        headers=_auth(api_member_access_token),
    )
    assert react3.json() == []

    # Custom standard Unicode emoji accepted (mobile-style full picker)
    custom_react = await client.put(
        f"/api/v1/messages/messages/{msg1_id}/reactions",
        json={"emoji": "💩"},
        headers=_auth(api_access_token),
    )
    assert custom_react.status_code == 200
    assert custom_react.json()[0]["emoji"] == "💩"
    await client.put(
        f"/api/v1/messages/messages/{msg1_id}/reactions",
        json={"emoji": "💩"},
        headers=_auth(api_access_token),
    )

    # Non-emoji / multi-emoji spam rejected
    for bad_emoji in ("not-an-emoji", "👍👍"):
        assert (
            await client.put(
                f"/api/v1/messages/messages/{msg1_id}/reactions",
                json={"emoji": bad_emoji},
                headers=_auth(api_access_token),
            )
        ).status_code == 422

    # React on m2 first so hydrating messages covers reaction rows, then unsend cleans up both
    await client.put(
        f"/api/v1/messages/messages/{m2_json['id']}/reactions",
        json={"emoji": "😂"},
        headers=_auth(api_access_token),
    )

    # Re-read messages after reactions & replies are hydrated
    list_after_react = await client.get(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        headers=_auth(api_access_token),
    )
    assert list_after_react.status_code == 200
    assert any(m["reactions"] for m in list_after_react.json()["items"])

    # Cannot unsend someone else's message
    assert (
        await client.delete(
            f"/api/v1/messages/messages/{m2_json['id']}",
            headers=_auth(api_access_token),
        )
    ).status_code == 403

    # Search messages (both global, per-conversation, and miss)
    hits = (
        await client.get(
            "/api/v1/messages/search",
            params={"q": "edited"},
            headers=_auth(api_access_token),
        )
    ).json()
    assert len(hits) == 1
    assert hits[0]["message"]["id"] == msg1_id

    scoped_hits = (
        await client.get(
            "/api/v1/messages/search",
            params={"q": "edited", "conversation_id": dm_id},
            headers=_auth(api_access_token),
        )
    ).json()
    assert len(scoped_hits) == 1

    no_hits = (
        await client.get(
            "/api/v1/messages/search",
            params={"q": "zzz_no_match_zzz"},
            headers=_auth(api_access_token),
        )
    ).json()
    assert no_hits == []

    # List conversations with filter=all/unread/groups and search query q
    convs_all = (
        await client.get(
            "/api/v1/messages/conversations",
            params={"filter": "all", "q": api_member_user.username},
            headers=_auth(api_access_token),
        )
    ).json()
    assert len(convs_all) == 1
    assert (
        await client.get(
            "/api/v1/messages/conversations",
            params={"filter": "unread"},
            headers=_auth(api_access_token),
        )
    ).json() == []
    assert (
        await client.get(
            "/api/v1/messages/conversations",
            params={"filter": "groups"},
            headers=_auth(api_access_token),
        )
    ).json() == []

    # Unsend message with attachments deletes MinIO blobs
    unsent = await client.delete(
        f"/api/v1/messages/messages/{m2_json['id']}",
        headers=_auth(api_member_access_token),
    )
    assert unsent.status_code == 200
    assert unsent.json()["deleted_at"] is not None
    assert unsent.json()["attachments"] == []
    assert not fake_storage.blobs

    # Group lifecycle: create, rename, avatar upload/read, add member, remove/leave
    grp = await client.post(
        "/api/v1/messages/conversations/group",
        json={"title": "Engineering Team", "member_ids": [str(api_member_user.id)]},
        headers=_auth(api_access_token),
    )
    assert grp.status_code == 201
    grp_id = grp.json()["id"]

    # Member cannot rename group
    assert (
        await client.patch(
            f"/api/v1/messages/conversations/{grp_id}",
            json={"title": "Renamed"},
            headers=_auth(api_member_access_token),
        )
    ).status_code == 403

    # Owner renames & uploads avatar
    renamed = await client.patch(
        f"/api/v1/messages/conversations/{grp_id}",
        json={"title": "Platform Team"},
        headers=_auth(api_access_token),
    )
    assert renamed.json()["title"] == "Platform Team"

    # Avatar 404 before upload, member forbidden to upload, then owner uploads twice (replaces old key)
    assert (
        await client.get(
            f"/api/v1/messages/conversations/{grp_id}/avatar",
            headers=_auth(api_access_token),
        )
    ).status_code == 404
    assert (
        await client.post(
            f"/api/v1/messages/conversations/{grp_id}/avatar",
            files={"file": ("group.png", b"\x89PNG\r\n\x1a\nabc", "image/png")},
            headers=_auth(api_member_access_token),
        )
    ).status_code == 403

    avatar_up = await client.post(
        f"/api/v1/messages/conversations/{grp_id}/avatar",
        files={"file": ("group.png", b"\x89PNG\r\n\x1a\nabc", "image/png")},
        headers=_auth(api_access_token),
    )
    assert avatar_up.status_code == 200
    assert avatar_up.json()["avatar_url"] is not None
    avatar_up2 = await client.post(
        f"/api/v1/messages/conversations/{grp_id}/avatar",
        files={"file": ("group2.png", b"\x89PNG\r\n\x1a\ndef", "image/png")},
        headers=_auth(api_access_token),
    )
    assert avatar_up2.status_code == 200
    avatar_read = await client.get(
        f"/api/v1/messages/conversations/{grp_id}/avatar",
        headers=_auth(api_member_access_token),
    )
    assert avatar_read.status_code == 200
    assert avatar_read.headers["x-content-type-options"] == "nosniff"
    assert avatar_read.headers["cache-control"] == "private, no-store"
    assert avatar_read.headers["content-security-policy"] == "default-src 'none'; sandbox"

    # List group conversations by title filter
    grp_convs = (
        await client.get(
            "/api/v1/messages/conversations",
            params={"filter": "groups", "q": "Platform"},
            headers=_auth(api_access_token),
        )
    ).json()
    assert any(c["id"] == grp_id for c in grp_convs)

    # Member cannot remove someone else; removing non-member -> 404
    assert (
        await client.delete(
            f"/api/v1/messages/conversations/{grp_id}/members/{api_user.id}",
            headers=_auth(api_member_access_token),
        )
    ).status_code == 403
    assert (
        await client.delete(
            f"/api/v1/messages/conversations/{grp_id}/members/{uuid.uuid4()}",
            headers=_auth(api_access_token),
        )
    ).status_code == 404

    # Add third_user, then owner leaves -> auto-promotes remaining member to owner
    added = await client.post(
        f"/api/v1/messages/conversations/{grp_id}/members",
        json={"user_ids": [str(third_user.id)]},
        headers=_auth(api_access_token),
    )
    assert len(added.json()["participants"]) == 3

    leave_res = await client.delete(
        f"/api/v1/messages/conversations/{grp_id}/members/{api_user.id}",
        headers=_auth(api_access_token),
    )
    assert leave_res.status_code == 204

    # Remaining member became owner and can remove third_user, and re-add api_user
    grp_after = (
        await client.get(
            f"/api/v1/messages/conversations/{grp_id}",
            headers=_auth(api_member_access_token),
        )
    ).json()
    roles = {p["user"]["id"]: p["role"] for p in grp_after["participants"]}
    assert "owner" in roles.values()

    new_owner_token = (
        api_member_access_token if roles[str(api_member_user.id)] == "owner" else third_token
    )
    other_id = third_user.id if roles[str(api_member_user.id)] == "owner" else api_member_user.id
    assert (
        await client.delete(
            f"/api/v1/messages/conversations/{grp_id}/members/{other_id}",
            headers=_auth(new_owner_token),
        )
    ).status_code == 204

    # Re-add original owner who left earlier
    re_added = await client.post(
        f"/api/v1/messages/conversations/{grp_id}/members",
        json={"user_ids": [str(api_user.id)]},
        headers=_auth(new_owner_token),
    )
    assert any(p["user"]["id"] == str(api_user.id) for p in re_added.json()["participants"])

    # Pagination: around, before, after
    for idx in range(4):
        await client.post(
            f"/api/v1/messages/conversations/{grp_id}/messages",
            json={"body": f"Page msg {idx}"},
            headers=_auth(new_owner_token),
        )
    page1 = (
        await client.get(
            f"/api/v1/messages/conversations/{grp_id}/messages?limit=3",
            headers=_auth(new_owner_token),
        )
    ).json()
    assert len(page1["items"]) == 3
    assert page1["has_more_before"] is True

    older_page = (
        await client.get(
            f"/api/v1/messages/conversations/{grp_id}/messages",
            params={"before": page1["items"][0]["id"], "limit": 3},
            headers=_auth(new_owner_token),
        )
    ).json()
    assert len(older_page["items"]) >= 1

    newer_page = (
        await client.get(
            f"/api/v1/messages/conversations/{grp_id}/messages",
            params={"after": older_page["items"][0]["id"], "limit": 3},
            headers=_auth(new_owner_token),
        )
    ).json()
    assert len(newer_page["items"]) >= 1

    around_page = (
        await client.get(
            f"/api/v1/messages/conversations/{grp_id}/messages",
            params={"around": page1["items"][0]["id"], "limit": 4},
            headers=_auth(new_owner_token),
        )
    ).json()
    assert any(m["id"] == page1["items"][0]["id"] for m in around_page["items"])


@pytest.mark.integration
@pytest.mark.asyncio
async def test_shared_page_permissions_impersonation_and_site_toggle(
    client: AsyncClient,
    api_user: User,
    api_member_user: User,
    api_access_token: str,
    api_member_access_token: str,
    fake_storage: FakeChatStorage,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())

    # Create a private space visible only to api_user (superuser) and a page inside it
    async with get_session_factory()() as session:
        space = Space(
            key=f"PRIV{uuid.uuid4().hex[:6].upper()}",
            name="Private Ops",
            visibility=SpaceVisibility.restricted,
            created_by_id=api_user.id,
        )
        session.add(space)
        await session.flush()
        page = WikiPage(
            space_id=space.id,
            title="Top Secret Runbook",
            slug=f"secret-{uuid.uuid4().hex[:6]}",
            content="<p>Sensitive operational instructions.</p>",
            created_by_id=api_user.id,
            updated_by_id=api_user.id,
        )
        session.add(page)
        await session.commit()
        page_id = page.id
        space_id = space.id

    try:
        dm_id = (
            await client.post(
                "/api/v1/messages/conversations/direct",
                json={"user_id": str(api_member_user.id)},
                headers=_auth(api_access_token),
            )
        ).json()["id"]

        sent = await client.post(
            f"/api/v1/messages/conversations/{dm_id}/messages",
            json={"body": "See this doc", "shared_page_id": str(page_id)},
            headers=_auth(api_access_token),
        )
        assert sent.status_code == 201
        sent_id = sent.json()["id"]
        assert sent.json()["shared_page"]["accessible"] is True
        assert sent.json()["shared_page"]["title"] == "Top Secret Runbook"

        # Editing a message that carries a shared_page_id broadcasts per-recipient view
        edited_shared = await client.patch(
            f"/api/v1/messages/messages/{sent_id}",
            json={"body": "Updated doc note"},
            headers=_auth(api_access_token),
        )
        assert edited_shared.status_code == 200

        # Cannot share a page you cannot view / non-existent page
        assert (
            await client.post(
                f"/api/v1/messages/conversations/{dm_id}/messages",
                json={"body": "Leak?", "shared_page_id": str(page_id)},
                headers=_auth(api_member_access_token),
            )
        ).status_code == 404

        # Member without permission gets accessible=False and NO title/excerpt leak
        member_msgs = (
            await client.get(
                f"/api/v1/messages/conversations/{dm_id}/messages",
                headers=_auth(api_member_access_token),
            )
        ).json()
        shared = member_msgs["items"][-1]["shared_page"]
        assert shared["accessible"] is False
        assert shared["title"] is None
        assert shared["excerpt"] is None

        # Impersonated session is blocked from messaging
        imp_token = await _token_for(api_member_user, impersonator_id=api_user.id)
        assert (
            await client.get("/api/v1/messages/summary", headers=_auth(imp_token))
        ).status_code == 403
        assert (
            await client.get("/api/v1/messages/stream", headers=_auth(imp_token))
        ).status_code == 403

        # Admin disables chat_enabled -> /meta reflects it and /messages blocks calls
        async with get_session_factory()() as session:
            await SiteSettingsService(session, actor=api_user).update(
                SiteSettingsUpdate(chat_enabled=False)
            )
            await session.commit()

        meta = (await client.get("/api/v1/meta")).json()
        assert meta["chat_enabled"] is False
        assert (
            await client.get("/api/v1/messages/conversations", headers=_auth(api_access_token))
        ).status_code == 403
        assert (
            await client.get("/api/v1/messages/summary", headers=_auth(api_access_token))
        ).json()["chat_enabled"] is False
    finally:
        async with get_session_factory()() as session:
            await SiteSettingsService(session, actor=api_user).update(
                SiteSettingsUpdate(chat_enabled=None)
            )
            p = await session.get(WikiPage, page_id)
            if p is not None:
                await session.delete(p)
            s = await session.get(Space, space_id)
            if s is not None:
                await session.delete(s)
            await session.commit()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_sse_stream_endpoint_connects_and_streams(
    client: AsyncClient,
    api_user: User,
    api_member_user: User,
    api_access_token: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Unauthenticated fails
    assert (await client.get("/api/v1/messages/stream")).status_code == 401

    # Ensure api_user has an active partner so presence broadcast triggers
    await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_member_user.id)},
        headers=_auth(api_access_token),
    )

    monkeypatch.setattr(messages_api, "_STREAM_KEEPALIVE_SECONDS", 0.01)

    async def fast_sub(_user_id: uuid.UUID):
        await asyncio.sleep(0.03)
        yield json.dumps({"type": "typing", "is_typing": True})
        yield "not-json"

    monkeypatch.setattr(messages_api.broker, "subscribe_user", fast_sub)
    monkeypatch.setattr(messages_api.broker, "publish_to_users", AsyncMock())
    monkeypatch.setattr(messages_api.presence, "mark_online", AsyncMock(return_value=True))
    monkeypatch.setattr(messages_api.presence, "refresh_online", AsyncMock())
    monkeypatch.setattr(messages_api.presence, "mark_offline", AsyncMock(return_value=True))

    async with client.stream(
        "GET", "/api/v1/messages/stream", headers=_auth(api_access_token)
    ) as resp:
        assert resp.status_code == 200
        body = (await resp.aread()).decode("utf-8")
    assert "event: connected" in body
    assert ": keepalive" in body
    assert "event: typing" in body
    assert "event: message" in body


@pytest.mark.integration
@pytest.mark.asyncio
async def test_chat_mentions_and_mute_bypass_notifications(
    client: AsyncClient,
    api_user: User,
    api_member_user: User,
    third_user: User,
    api_access_token: str,
    api_member_access_token: str,
) -> None:
    from sqlalchemy import delete, select

    from app.models.notification import Notification

    third_token = await _token_for(third_user)

    # 1. Create a group conversation with api_user, api_member_user, and third_user
    grp = await client.post(
        "/api/v1/messages/conversations/group",
        json={
            "title": "Mention Squad",
            "member_ids": [str(api_member_user.id), str(third_user.id)],
        },
        headers=_auth(api_access_token),
    )
    assert grp.status_code == 201
    conv_id = grp.json()["id"]

    # Member mutes the group forever; mentions must STILL generate a notification
    mute_res = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/mute",
        json={"muted_until": "2099-01-01T00:00:00Z"},
        headers=_auth(api_member_access_token),
    )
    assert mute_res.status_code == 200
    assert mute_res.json()["is_muted"] is True

    # Non-token '@' + unknown handle + self-mention + valid @member in muted group
    await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        json={"body": "Plain @@@ ping without username"},
        headers=_auth(api_access_token),
    )
    sent = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        json={
            "body": (
                f"Hey @{api_member_user.username.upper()} and @{api_user.username} "
                f"and @nonexistent email@example.com!"
            )
        },
        headers=_auth(api_access_token),
    )
    assert sent.status_code == 201
    msg_data = sent.json()
    assert msg_data["mentions"] == [api_member_user.username, api_user.username]
    msg_id = msg_data["id"]

    # Edit without introducing any new mention -> no duplicate notification
    edit_same = await client.patch(
        f"/api/v1/messages/messages/{msg_id}",
        json={"body": f"Updated hey @{api_member_user.username}!"},
        headers=_auth(api_access_token),
    )
    assert edit_same.status_code == 200
    assert edit_same.json()["mentions"] == [api_member_user.username]

    # Edit introducing @third_user -> notifies ONLY third_user (not member again)
    edit_add = await client.patch(
        f"/api/v1/messages/messages/{msg_id}",
        json={"body": f"Hey @{api_member_user.username} and @{third_user.username}!"},
        headers=_auth(api_access_token),
    )
    assert edit_add.status_code == 200
    assert set(edit_add.json()["mentions"]) == {
        api_member_user.username,
        third_user.username,
    }

    # Direct message mention -> kind="chat_mention_direct"; @all in DM does NOT notify
    dm = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_member_user.id)},
        headers=_auth(api_access_token),
    )
    assert dm.status_code in (200, 201)
    dm_id = dm.json()["id"]
    dm_all = await client.post(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        json={"body": "Ping @all should not notify in DM"},
        headers=_auth(api_access_token),
    )
    assert dm_all.status_code == 201
    assert dm_all.json()["mentions"] == []

    dm_sent = await client.post(
        f"/api/v1/messages/conversations/{dm_id}/messages",
        json={"body": f"Ping @{api_member_user.username} in DM"},
        headers=_auth(api_access_token),
    )
    assert dm_sent.status_code == 201
    assert dm_sent.json()["mentions"] == [api_member_user.username]

    # Group @all mentions notify all other members (even when muted) and skip sender
    all_sent = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        json={"body": "Heads up @all check this out"},
        headers=_auth(api_access_token),
    )
    assert all_sent.status_code == 201
    assert all_sent.json()["mentions"] == ["all"]

    # Check Bell API returns the mention notification for third_user
    bell_res = await client.get("/api/v1/notifications", headers=_auth(third_token))
    assert bell_res.status_code == 200
    assert any(item["kind"] == "chat_mention" for item in bell_res.json()["items"])

    # Verify in-app notifications in DB and clean up
    async with get_session_factory()() as session:
        member_notes = list(
            (
                await session.scalars(
                    select(Notification).where(
                        Notification.user_id == api_member_user.id,
                        Notification.kind.in_(("chat_mention", "chat_mention_direct")),
                    )
                )
            ).all()
        )
        assert [n.kind for n in member_notes].count("chat_mention") == 2
        assert [n.kind for n in member_notes].count("chat_mention_direct") == 1
        grp_note = next(n for n in member_notes if n.kind == "chat_mention")
        assert grp_note.link == f"/messages?c={conv_id}"
        assert grp_note.params["conversation"] == "Mention Squad"

        third_notes = list(
            (
                await session.scalars(
                    select(Notification).where(
                        Notification.user_id == third_user.id,
                        Notification.kind == "chat_mention",
                    )
                )
            ).all()
        )
        assert len(third_notes) == 2

        actor_notes = list(
            (
                await session.scalars(
                    select(Notification).where(
                        Notification.user_id == api_user.id,
                        Notification.kind == "chat_mention",
                    )
                )
            ).all()
        )
        assert len(actor_notes) == 0

        await session.execute(
            delete(Notification).where(
                Notification.user_id.in_([api_member_user.id, third_user.id]),
                Notification.kind.in_(("chat_mention", "chat_mention_direct")),
            )
        )
        await session.commit()


@pytest.mark.asyncio
async def test_themes_nicknames_pins_forwarding_seen_at_and_5mb_cap(
    client: AsyncClient,
    api_user: User,
    api_access_token: str,
    api_member_user: User,
    api_member_access_token: str,
    third_user: User,
    fake_storage: FakeChatStorage,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from sqlalchemy import delete

    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())
    monkeypatch.setattr(
        "app.modules.messages.link_preview.fetch_link_preview",
        AsyncMock(return_value=None),
    )

    third_token = await _token_for(third_user)

    # Create a group with api_member_user & third_user
    grp_res = await client.post(
        "/api/v1/messages/conversations/group",
        json={"title": "Design Ops", "member_ids": [str(api_member_user.id), str(third_user.id)]},
        headers=_auth(api_access_token),
    )
    assert grp_res.status_code == 201
    conv_id = grp_res.json()["id"]

    # Any participant can set and reset theme; invalid theme -> 422
    bad_theme = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/theme",
        json={"theme_key": "not_a_theme"},
        headers=_auth(api_member_access_token),
    )
    assert bad_theme.status_code == 422

    set_theme = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/theme",
        json={"theme_key": "pride"},
        headers=_auth(api_member_access_token),
    )
    assert set_theme.status_code == 200
    assert set_theme.json()["theme_key"] == "pride"

    # Setting identical theme again is a clean no-op
    noop_theme = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/theme",
        json={"theme_key": "pride"},
        headers=_auth(api_member_access_token),
    )
    assert noop_theme.status_code == 200

    # Blank theme resets to null
    reset_theme = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/theme",
        json={"theme_key": "   "},
        headers=_auth(api_member_access_token),
    )
    assert reset_theme.status_code == 200
    assert reset_theme.json()["theme_key"] is None

    # Nicknames: set, search by nickname, noop, clear, non-member 404
    set_nick = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/participants/{third_user.id}/nickname",
        json={"nickname": "  Captain Ops  "},
        headers=_auth(api_member_access_token),
    )
    assert set_nick.status_code == 200
    nick_map = {p["user"]["id"]: p["nickname"] for p in set_nick.json()["participants"]}
    assert nick_map[str(third_user.id)] == "Captain Ops"

    search_nick = await client.get(
        "/api/v1/messages/conversations",
        params={"q": "captain ops"},
        headers=_auth(api_access_token),
    )
    assert any(c["id"] == conv_id for c in search_nick.json())

    # Noop nickname & clear nickname
    await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/participants/{third_user.id}/nickname",
        json={"nickname": "Captain Ops"},
        headers=_auth(api_member_access_token),
    )
    clr_nick = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/participants/{third_user.id}/nickname",
        json={"nickname": ""},
        headers=_auth(api_member_access_token),
    )
    assert clr_nick.status_code == 200
    assert all(p["nickname"] is None for p in clr_nick.json()["participants"])

    missing_nick = await client.patch(
        f"/api/v1/messages/conversations/{conv_id}/participants/{uuid.uuid4()}/nickname",
        json={"nickname": "Ghost"},
        headers=_auth(api_access_token),
    )
    assert missing_nick.status_code == 404

    # 5 MB attachment cap enforced even when site settings allow 50 MB
    async with get_session_factory()() as session:
        await SiteSettingsService(session, actor=api_user).update(
            SiteSettingsUpdate(max_upload_size_mb=50)
        )
        await session.commit()

    oversize_res = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        data={"body": "too big"},
        files=[("files", ("large.bin", b"x" * (5 * 1024 * 1024 + 1), "application/octet-stream"))],
        headers=_auth(api_access_token),
    )
    assert oversize_res.status_code == 413

    # Create a restricted space & page (not visible to third_user)
    async with get_session_factory()() as session:
        space = Space(
            key=f"PRIV{uuid.uuid4().hex[:6].upper()}",
            name="Private Space",
            visibility=SpaceVisibility.restricted,
            created_by_id=api_user.id,
        )
        session.add(space)
        await session.flush()
        page = WikiPage(
            space_id=space.id,
            title="Secret Roadmap",
            slug=f"secret-{uuid.uuid4().hex[:6]}",
            content="<p>Top secret plan</p>",
            created_by_id=api_user.id,
            updated_by_id=api_user.id,
        )
        session.add(page)
        await session.commit()
        page_id = page.id
        space_id = space.id

    # Send message with attachment + shared private page
    msg_res = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        data={"body": "Please check this plan", "shared_page_id": str(page_id)},
        files=[("files", ("brief.txt", b"hello brief", "text/plain"))],
        headers=_auth(api_access_token),
    )
    assert msg_res.status_code == 201
    msg_data = msg_res.json()
    msg_id = msg_data["id"]
    orig_att_id = msg_data["attachments"][0]["id"]

    # mark_read populates seen_at
    read_res = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/read",
        json={"message_id": msg_id},
        headers=_auth(api_member_access_token),
    )
    assert read_res.status_code == 204
    conv_after_read = await client.get(
        f"/api/v1/messages/conversations/{conv_id}",
        headers=_auth(api_access_token),
    )
    member_part = next(
        p
        for p in conv_after_read.json()["participants"]
        if p["user"]["id"] == str(api_member_user.id)
    )
    assert member_part["seen_at"] is not None

    # Pin / idempotent re-pin / list / unpin errors & flow
    pin_res = await client.post(
        f"/api/v1/messages/messages/{msg_id}/pin",
        headers=_auth(api_member_access_token),
    )
    assert pin_res.status_code == 201
    assert pin_res.json()["message"]["is_pinned"] is True

    pin_again = await client.post(
        f"/api/v1/messages/messages/{msg_id}/pin",
        headers=_auth(api_access_token),
    )
    assert pin_again.status_code == 201
    assert pin_again.json()["id"] == pin_res.json()["id"]

    pins_list = await client.get(
        f"/api/v1/messages/conversations/{conv_id}/pins",
        headers=_auth(api_access_token),
    )
    assert pins_list.status_code == 200
    assert len(pins_list.json()) == 1

    # Forward message to a second group AND directly to third_user (with attachment copy + permission check)
    grp2_res = await client.post(
        "/api/v1/messages/conversations/group",
        json={"title": "Forward Target", "member_ids": [str(third_user.id)]},
        headers=_auth(api_access_token),
    )
    assert grp2_res.status_code == 201
    conv2_id = grp2_res.json()["id"]

    fwd_res = await client.post(
        f"/api/v1/messages/messages/{msg_id}/forward",
        json={"conversation_ids": [conv2_id], "user_ids": [str(third_user.id)]},
        headers=_auth(api_access_token),
    )
    assert fwd_res.status_code == 201
    fwd_items = fwd_res.json()
    assert len(fwd_items) == 2
    assert all(item["is_forwarded"] is True for item in fwd_items)
    assert fwd_items[0]["attachments"][0]["id"] != orig_att_id
    assert len(fake_storage.blobs) >= 3  # original + 2 forwarded copies

    # Third user cannot see restricted shared page metadata inside forwarded message
    third_msgs = await client.get(
        f"/api/v1/messages/conversations/{conv2_id}/messages",
        headers=_auth(third_token),
    )
    fwd_for_third = next(m for m in third_msgs.json()["items"] if m["id"] == fwd_items[0]["id"])
    assert fwd_for_third["shared_page"]["accessible"] is False
    assert fwd_for_third["shared_page"]["title"] is None

    # Member without access forwarding the message does not retain shared_page_id
    fwd_by_member = await client.post(
        f"/api/v1/messages/messages/{msg_id}/forward",
        json={"conversation_ids": [conv_id]},
        headers=_auth(api_member_access_token),
    )
    assert fwd_by_member.status_code == 201
    assert fwd_by_member.json()[0]["shared_page"] is None

    # Unpin -> 204, then unpin again -> 404
    unpin_res = await client.delete(
        f"/api/v1/messages/messages/{msg_id}/pin",
        headers=_auth(api_access_token),
    )
    assert unpin_res.status_code == 204
    unpin_again = await client.delete(
        f"/api/v1/messages/messages/{msg_id}/pin",
        headers=_auth(api_access_token),
    )
    assert unpin_again.status_code == 404

    # Re-pin then unsend -> pin automatically removed
    await client.post(f"/api/v1/messages/messages/{msg_id}/pin", headers=_auth(api_access_token))
    unsend_res = await client.delete(
        f"/api/v1/messages/messages/{msg_id}",
        headers=_auth(api_access_token),
    )
    assert unsend_res.status_code == 200
    assert (
        await client.get(
            f"/api/v1/messages/conversations/{conv_id}/pins",
            headers=_auth(api_access_token),
        )
    ).json() == []

    # Clean up private page, space & site settings override
    async with get_session_factory()() as session:
        await SiteSettingsService(session, actor=api_user).update(
            SiteSettingsUpdate(max_upload_size_mb=None)
        )
        await session.execute(delete(WikiPage).where(WikiPage.id == page_id))
        await session.execute(delete(Space).where(Space.id == space_id))
        await session.commit()


@pytest.mark.asyncio
async def test_link_preview_unfurl_edit_and_unsend(
    client: AsyncClient,
    api_user: User,
    api_access_token: str,
    api_member_user: User,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.modules.messages import link_preview as lp

    lp.clear_link_preview_cache()
    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())
    monkeypatch.setattr(
        lp,
        "fetch_link_preview",
        AsyncMock(
            return_value={
                "url": "https://example.org/post",
                "title": "Example Post",
                "description": "Summary",
                "image_url": "https://example.org/og.png",
                "site_name": "example.org",
                "favicon_url": "https://example.org/fav.ico",
            }
        ),
    )

    dm = await client.post(
        "/api/v1/messages/conversations/direct",
        json={"user_id": str(api_member_user.id)},
        headers=_auth(api_access_token),
    )
    conv_id = dm.json()["id"]

    # BackgroundTasks runs after response in httpx ASGI transport, populating link_preview
    sent = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        json={"body": "Read https://example.org/post"},
        headers=_auth(api_access_token),
    )
    assert sent.status_code == 201
    msg_id = sent.json()["id"]

    page = await client.get(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        headers=_auth(api_access_token),
    )
    target = next(m for m in page.json()["items"] if m["id"] == msg_id)
    assert target["link_preview"]["title"] == "Example Post"

    # Warm-cache hit when sending a second message with same URL
    lp._store_cache(
        "https://example.org/cached",
        {
            "url": "https://example.org/cached",
            "title": "Cached Title",
            "description": None,
            "image_url": None,
            "site_name": "example.org",
            "favicon_url": None,
        },
    )
    sent2 = await client.post(
        f"/api/v1/messages/conversations/{conv_id}/messages",
        json={"body": "Warm https://example.org/cached"},
        headers=_auth(api_access_token),
    )
    assert sent2.json()["link_preview"]["title"] == "Cached Title"

    # Editing to remove URL clears link_preview; editing to a new URL unfurls new preview
    edited_clear = await client.patch(
        f"/api/v1/messages/messages/{msg_id}",
        json={"body": "Plain text now"},
        headers=_auth(api_access_token),
    )
    assert edited_clear.status_code == 200
    assert edited_clear.json()["link_preview"] is None

    edited_new = await client.patch(
        f"/api/v1/messages/messages/{msg_id}",
        json={"body": "Another https://example.org/post"},
        headers=_auth(api_access_token),
    )
    assert edited_new.status_code == 200
    lp.clear_link_preview_cache()


async def test_a_heartbeat_from_an_inactive_tab_does_not_show_the_person_online(
    client: AsyncClient, api_user: User, api_access_token: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.modules.messages import presence

    refreshed: list[uuid.UUID] = []

    async def refresh(user_id: uuid.UUID) -> None:
        refreshed.append(user_id)

    monkeypatch.setattr(presence, "refresh_online", refresh)

    response = await client.post(
        "/api/v1/messages/presence/heartbeat",
        json={"active": False},
        headers=_auth(api_access_token),
    )

    assert response.status_code == 200
    assert response.json()["is_online"] is False
    assert refreshed == []
