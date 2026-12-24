"""Over HTTP: signing out ends the session itself, changing a password keeps only this one,
a visitor's address behind a trusted proxy, private page labels, and early holidays."""

from __future__ import annotations

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI, Request
from httpx import ASGITransport, AsyncClient

from app import main
from app.api import deps
from app.api.v1.site_settings import get_acting_site_settings_service
from app.core.config import settings
from app.core.security import create_access_token, decode_token_identity
from app.models.user import User
from app.schemas.site_settings import ActiveSeasonalTheme
from tests.api.conftest import _issue_access_token

ME = "/api/v1/auth/me"


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# ------------------------------------------------------------------- sessions


async def test_signing_out_ends_the_session_not_just_the_cookie(
    client: AsyncClient, api_member_user: User, api_member_access_token: str
) -> None:
    headers = _auth(api_member_access_token)
    assert (await client.get(ME, headers=headers)).status_code == 200

    out = await client.post("/api/v1/auth/logout", headers=headers)

    assert out.status_code == 204
    # A copy of the token no longer works either.
    assert (await client.get(ME, headers=headers)).status_code == 401


async def test_signing_out_with_an_unreadable_token_still_clears_the_cookie(
    client: AsyncClient,
) -> None:
    out = await client.post("/api/v1/auth/logout", headers={"Cookie": "wikihub_access=garbage"})
    assert out.status_code == 204
    assert 'wikihub_access=""' in out.headers["set-cookie"]


async def test_changing_a_password_keeps_only_the_session_that_did_it(
    client: AsyncClient, api_member_user: User, api_member_access_token: str
) -> None:
    elsewhere = await _issue_access_token(api_member_user)

    changed = await client.post(
        "/api/v1/users/me/password",
        headers=_auth(api_member_access_token),
        json={"current_password": "password-1234", "new_password": "Brand-new-1"},
    )

    assert changed.status_code == 200
    assert (await client.get(ME, headers=_auth(api_member_access_token))).status_code == 200
    assert (await client.get(ME, headers=_auth(elsewhere))).status_code == 401


def test_only_a_readable_token_names_a_session() -> None:
    def request(header: str | None) -> Request:
        headers = [(b"authorization", header.encode())] if header else []
        return Request({"type": "http", "headers": headers})

    token, _expires = create_access_token(str(uuid.uuid4()))
    assert deps.get_current_jti(request(f"Bearer {token}")) == decode_token_identity(token).jti
    assert deps.get_current_jti(request("Bearer garbage")) is None
    assert deps.get_current_jti(request(None)) is None


# -------------------------------------------------------------- trusted proxies


@pytest.mark.parametrize(("proxies", "seen"), [(["10.0.0.0/8"], "203.0.113.9"), ([], "10.0.0.2")])
async def test_the_app_only_believes_a_proxy_it_was_told_about(
    monkeypatch: pytest.MonkeyPatch, proxies: list[str], seen: str
) -> None:
    monkeypatch.setattr(settings, "trusted_proxies", proxies)
    app: FastAPI = main.create_app()

    @app.get("/test-client-address")
    async def address(request: Request) -> str | None:
        return deps.get_client_info(request).ip

    transport = ASGITransport(app=app, client=("10.0.0.2", 5000))
    async with AsyncClient(transport=transport, base_url="http://testserver") as visitor:
        response = await visitor.get(
            "/test-client-address", headers={"X-Forwarded-For": "203.0.113.9"}
        )
    assert response.json() == seen


# ---------------------------------------------------------------- page labels


async def test_removing_someone_elses_label_leaves_it_alone(
    client: AsyncClient,
    api_user: User,
    api_access_token: str,
    api_member_user: User,
    api_member_access_token: str,
) -> None:
    owner, member = _auth(api_access_token), _auth(api_member_access_token)
    key = f"L{uuid.uuid4().hex[:6].upper()}"
    space = await client.post("/api/v1/spaces", headers=owner, json={"key": key, "name": "Labels"})
    assert space.status_code == 201
    page = await client.post(
        f"/api/v1/spaces/{key}/pages", headers=owner, json={"title": "Page", "content": "x"}
    )
    labels = f"/api/v1/spaces/{key}/pages/{page.json()['slug']}/labels"
    label = (await client.post(labels, headers=owner, json={"name": "mine"})).json()

    # Labels are private: the answer does not even say that this one exists.
    removed = await client.delete(f"{labels}/{label['id']}", headers=member)

    assert removed.status_code == 204
    kept = await client.get(labels, headers=owner)
    assert [item["name"] for item in kept.json()] == ["mine"]


# ------------------------------------------------------------- early holidays


async def test_an_administrator_starts_and_cancels_a_holiday_early(
    app: FastAPI,
    client: AsyncClient,
    api_user: User,
    api_access_token: str,
    api_member_user: User,
    api_member_access_token: str,
) -> None:
    service = SimpleNamespace(
        start_seasonal_event_early=AsyncMock(
            return_value=ActiveSeasonalTheme(
                preset="christmas", event_id="christmas", source="auto", started_early=True
            )
        ),
        cancel_seasonal_early_start=AsyncMock(return_value=ActiveSeasonalTheme(source="auto")),
    )
    app.dependency_overrides[get_acting_site_settings_service] = lambda: service
    url = "/api/v1/settings/seasonal-theme/early-start"
    admin, member = _auth(api_access_token), _auth(api_member_access_token)
    try:
        refused = await client.post(url, headers=member, json={"event_id": "christmas"})
        assert refused.status_code == 403
        assert (await client.delete(f"{url}/christmas", headers=member)).status_code == 403
        service.start_seasonal_event_early.assert_not_awaited()
        service.cancel_seasonal_early_start.assert_not_awaited()

        started = await client.post(url, headers=admin, json={"event_id": "christmas"})
        assert started.status_code == 200
        assert started.json()["event_id"] == "christmas" and started.json()["started_early"]
        service.start_seasonal_event_early.assert_awaited_once_with("christmas")

        cancelled = await client.delete(f"{url}/christmas", headers=admin)
        assert cancelled.status_code == 200 and cancelled.json()["started_early"] is False
        service.cancel_seasonal_early_start.assert_awaited_once_with("christmas")
    finally:
        app.dependency_overrides.pop(get_acting_site_settings_service, None)
