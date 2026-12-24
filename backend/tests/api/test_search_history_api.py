"""The search history endpoints: what a member's own searches look like over HTTP, and that
nobody else can read, pin or remove them."""

from __future__ import annotations

import uuid

from httpx import AsyncClient

from app.models.user import User

HISTORY = "/api/v1/search/history"


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _record(client: AsyncClient, token: str, query: str, **fields: object) -> dict:
    response = await client.post(HISTORY, json={"query": query, **fields}, headers=_auth(token))
    assert response.status_code == 201, response.text
    return response.json()


async def test_a_search_is_recorded_listed_pinned_and_forgotten(
    client: AsyncClient, api_member_user: User, api_member_access_token: str
) -> None:
    token = api_member_access_token
    backup = await _record(client, token, "Backup 100%", mode="exact", case_sensitive=True)
    other = await _record(client, token, "Backup 1000", has_more=True)
    assert backup["mode"] == "exact" and backup["case_sensitive"] is True
    assert backup["run_count"] == 1 and backup["pinned"] is False
    assert other["has_more"] is True

    # A percent sign in the filter is that character, not "anything".
    listed = await client.get(HISTORY, params={"q": " backup 100% "}, headers=_auth(token))
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()["items"]] == [backup["id"]]
    assert listed.json()["total"] == 1

    pinned = await client.patch(
        f"{HISTORY}/{backup['id']}", json={"pinned": True}, headers=_auth(token)
    )
    assert pinned.status_code == 200 and pinned.json()["pinned"] is True
    only_pinned = await client.get(HISTORY, params={"pinned": True}, headers=_auth(token))
    assert [item["id"] for item in only_pinned.json()["items"]] == [backup["id"]]
    not_pinned = await client.get(HISTORY, params={"pinned": False}, headers=_auth(token))
    assert [item["id"] for item in not_pinned.json()["items"]] == [other["id"]]

    # Clearing keeps what was pinned, unless asked for too.
    cleared = await client.delete(HISTORY, headers=_auth(token))
    assert cleared.json() == {"deleted": 1}
    kept = await client.get(HISTORY, headers=_auth(token))
    assert [item["id"] for item in kept.json()["items"]] == [backup["id"]]
    cleared = await client.delete(HISTORY, params={"include_pinned": True}, headers=_auth(token))
    assert cleared.json() == {"deleted": 1}
    assert (await client.get(HISTORY, headers=_auth(token))).json() == {"items": [], "total": 0}


async def test_an_entry_shows_its_results_less_what_is_gone(
    client: AsyncClient, api_member_user: User, api_member_access_token: str
) -> None:
    token = api_member_access_token
    person = {"id": str(api_member_user.id), "username": api_member_user.username}
    gone = {"id": str(uuid.uuid4()), "title": "Gone", "slug": "gone", "space_key": "GONE"}
    entry = await _record(client, token, "runbook", results={"pages": [gone], "users": [person]})
    assert entry["result_count"] == 2

    shown = await client.get(f"{HISTORY}/{entry['id']}", headers=_auth(token))

    assert shown.status_code == 200
    body = shown.json()
    assert body["query"] == "runbook"
    assert body["results"]["pages"] == []
    assert [user["username"] for user in body["results"]["users"]] == [api_member_user.username]
    assert body["hidden_count"] == 1


async def test_one_search_can_be_forgotten(
    client: AsyncClient, api_member_user: User, api_member_access_token: str
) -> None:
    token = api_member_access_token
    entry = await _record(client, token, "typo")

    deleted = await client.delete(f"{HISTORY}/{entry['id']}", headers=_auth(token))

    assert deleted.status_code == 204 and deleted.content == b""
    missing = await client.get(f"{HISTORY}/{entry['id']}", headers=_auth(token))
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "search_history_not_found"


async def test_nobody_else_can_reach_an_entry(
    client: AsyncClient,
    api_member_user: User,
    api_member_access_token: str,
    api_user: User,
    api_access_token: str,
) -> None:
    """Not even an administrator: a search history is private."""
    entry = await _record(client, api_member_access_token, "salary")
    url, admin = f"{HISTORY}/{entry['id']}", _auth(api_access_token)

    assert (await client.get(url, headers=admin)).status_code == 404
    assert (await client.patch(url, json={"pinned": True}, headers=admin)).status_code == 404
    assert (await client.delete(url, headers=admin)).status_code == 404
    assert (await client.get(HISTORY, headers=admin)).json()["total"] == 0
    assert (await client.get(HISTORY)).status_code == 401
    mine = await client.get(url, headers=_auth(api_member_access_token))
    assert mine.json()["pinned"] is False


async def test_a_regex_search_over_http_and_what_is_wrong_with_a_bad_one(
    client: AsyncClient, api_user: User, api_access_token: str
) -> None:
    headers = _auth(api_access_token)
    params = {"mode": "regex", "limit": 100}

    found = await client.get(
        "/api/v1/search", params={**params, "q": rf"\b{api_user.username}\b"}, headers=headers
    )
    assert found.status_code == 200
    (person,) = found.json()["users"]
    assert person["id"] == str(api_user.id)
    assert person["username_ranges"] == [[0, len(api_user.username)]]

    bad = await client.get("/api/v1/search", params={**params, "q": "(open"}, headers=headers)
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "invalid_pattern"
