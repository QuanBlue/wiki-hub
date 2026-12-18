from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest

from app.api.deps import get_current_user
from app.api.v1.search import get_search_service
from app.core.config import Environment, settings
from app.core.middleware import SecurityHeadersMiddleware
from app.main import create_app, lifespan
from app.models.audit import AuditAction
from app.models.permission import Permission
from app.modules.ai.config import OFF
from app.modules.search import service as search_module
from app.modules.search.service import SearchService, extract_snippet
from app.services.audit import AuditService, ClientInfo


def test_extract_snippet_handles_empty_query_and_matches() -> None:
    assert extract_snippet("", "") == ""
    assert extract_snippet("<p>A &amp; B</p>", "") == "A & B"
    assert extract_snippet("x" * 150, "") == ("x" * 140) + "..."
    assert extract_snippet("Nothing here", "needle") == "Nothing here"
    assert extract_snippet("<br><img>", "needle") == ""
    snippet = extract_snippet("prefix " * 20 + "needle" + " suffix" * 20, "NEEDLE")
    assert "needle" in snippet.lower()
    assert snippet.startswith("...") and snippet.endswith("...")


@pytest.mark.asyncio
async def test_search_returns_visible_spaces_and_pages(monkeypatch: pytest.MonkeyPatch) -> None:
    # Spaces are ranked in Python by how well the query names them (see ``names``): one
    # whose description holds the query, one whose name starts with it, and an unrelated one.
    visible_space = SimpleNamespace(
        id="space-1", key="ENG", name="Engineering", description="Runbook library"
    )
    hidden_space = SimpleNamespace(id="space-2", key="OPS", name="Runbooks", description="Ops")
    unrelated = SimpleNamespace(id="space-3", key="HR", name="People", description=None)
    visible_page = SimpleNamespace(
        id="page-1",
        title="Runbook",
        slug="runbook",
        content="<p>Deploy runbook</p>",
        updated_at=datetime.now(UTC),
        space=visible_space,
    )
    hidden_page = SimpleNamespace(
        id="page-2",
        title="Secret",
        slug="secret",
        content="secret",
        updated_at=None,
        space=hidden_space,
    )
    first = Mock(
        scalars=Mock(
            return_value=Mock(all=Mock(return_value=[visible_space, hidden_space, unrelated]))
        )
    )
    second = Mock(
        scalars=Mock(return_value=Mock(all=Mock(return_value=[visible_page, hidden_page])))
    )
    session = Mock(execute=AsyncMock(side_effect=[first, second]))
    # Best match first: "Runbooks" (hidden from this user), then "Engineering".
    permissions = SimpleNamespace(
        effective_permissions=AsyncMock(side_effect=[[], [Permission.view]]),
        can_view_page=AsyncMock(side_effect=[True, False]),
    )
    monkeypatch.setattr(search_module, "PermissionService", lambda _session: permissions)
    # Ranking and the AI gateway are covered by the database-backed tests; here
    # only the visibility filtering of whatever they return is under test.
    monkeypatch.setattr(search_module, "load_config", AsyncMock(return_value=OFF))
    monkeypatch.setattr(
        SearchService,
        "_keyword_pages",
        AsyncMock(return_value=search_module._Ranked(ids=["page-1", "page-2"], weights={})),
    )
    monkeypatch.setattr(SearchService, "_file_hits", AsyncMock(return_value={}))
    monkeypatch.setattr(SearchService, "_named_space_pages", AsyncMock(return_value=[]))
    monkeypatch.setattr(SearchService, "_compact_title_pages", AsyncMock(return_value=[]))
    monkeypatch.setattr(SearchService, "_match_users", AsyncMock(return_value=[]))

    result = await SearchService(session).search(" runbook ", SimpleNamespace(id="u"), limit=5)
    assert result.query == "runbook"
    assert [space.key for space in result.spaces] == ["ENG"]
    assert result.users == []
    assert [page.slug for page in result.pages] == ["runbook"]
    assert "Deploy runbook" in result.pages[0].snippet

    empty = await SearchService(session).search("   ", SimpleNamespace(id="u"))
    assert empty.query == "" and not empty.pages and not empty.spaces


@pytest.mark.asyncio
async def test_search_scope_pages_skips_spaces_and_users(monkeypatch: pytest.MonkeyPatch) -> None:
    session = Mock(execute=AsyncMock())
    match_spaces = AsyncMock(side_effect=AssertionError("_match_spaces should not run"))
    match_users = AsyncMock(side_effect=AssertionError("_match_users should not run"))
    page_hit = search_module.SearchResultPage(
        id=uuid.uuid4(),
        title="Runbook",
        slug="runbook",
        space_key="OPS",
        space_name="Operations",
        snippet="Deploy runbook",
        updated_at=datetime.now(UTC),
        title_match=True,
    )
    search_pages = AsyncMock(return_value=([page_hit], ["runbook"]))
    monkeypatch.setattr(SearchService, "_match_spaces", match_spaces)
    monkeypatch.setattr(SearchService, "_match_users", match_users)
    monkeypatch.setattr(SearchService, "_search_pages", search_pages)

    result = await SearchService(session).search(
        "runbook", SimpleNamespace(id="u"), limit=10, scope="pages"
    )
    assert result.query == "runbook"
    assert result.spaces == []
    assert result.users == []
    assert [p.slug for p in result.pages] == ["runbook"]
    assert result.terms == ["runbook"]
    match_spaces.assert_not_awaited()
    match_users.assert_not_awaited()
    search_pages.assert_awaited_once()


@pytest.mark.asyncio
async def test_search_route_accepts_scope_pages() -> None:
    app = create_app()
    fake_user = SimpleNamespace(id=uuid.uuid4())
    fake_service = Mock(
        search=AsyncMock(
            return_value=search_module.SearchResults(
                query="runbook",
                pages=[],
                spaces=[],
                users=[],
                terms=["runbook"],
            )
        )
    )
    app.dependency_overrides[get_current_user] = lambda: fake_user
    app.dependency_overrides[get_search_service] = lambda: fake_service
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/search?q=runbook&limit=20&scope=pages")
            bad = await client.get("/api/v1/search?q=runbook&scope=invalid")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    assert resp.json()["terms"] == ["runbook"]
    fake_service.search.assert_awaited_once_with(
        "runbook", fake_user, 20, scope="pages", space_key=None
    )
    assert bad.status_code == 422


@pytest.mark.asyncio
async def test_search_route_runs_exact_and_regex_through_the_pattern_search(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.api.v1 import search as search_api
    from app.modules.search.pattern import PatternPage, PatternResults

    app = create_app()
    fake_user = SimpleNamespace(id=uuid.uuid4())
    fake_service = Mock(session=object(), search=AsyncMock(side_effect=AssertionError("smart")))
    page = PatternPage(
        id=uuid.uuid4(),
        title="Ticket INC-1",
        slug="ticket",
        space_key="OPS",
        space_name="Ops",
        snippet="see INC-1",
        updated_at=None,
        title_match=True,
        match_count=2,
        title_ranges=[(7, 12)],
        snippet_ranges=[(4, 9)],
    )
    run = AsyncMock(
        return_value=PatternResults(
            query="INC-\\d", mode="regex", pages=[page], spaces=[], users=[], has_more=True
        )
    )
    monkeypatch.setattr(search_api, "pattern_search", run)
    app.dependency_overrides[get_current_user] = lambda: fake_user
    app.dependency_overrides[get_search_service] = lambda: fake_service
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get(
                "/api/v1/search",
                params={
                    "q": "INC-\\d",
                    "mode": "regex",
                    "case_sensitive": "true",
                    "whole_word": "true",
                    "space": "OPS",
                    "limit": 100,
                },
            )
            bad = await client.get("/api/v1/search?q=x&mode=fuzzy")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    body = resp.json()
    assert body["mode"] == "regex" and body["has_more"] is True
    assert body["pages"][0]["match_count"] == 2
    assert body["pages"][0]["title_ranges"] == [[7, 12]]
    run.assert_awaited_once_with(
        fake_service.session,
        "INC-\\d",
        fake_user,
        100,
        mode="regex",
        case_sensitive=True,
        whole_word=True,
        scope="all",
        space_key="OPS",
    )
    assert bad.status_code == 422


async def test_audit_service_records_scrubbed_entries_and_changes() -> None:
    session = Mock(flush=AsyncMock())
    service = AuditService(
        session,
        client=ClientInfo(ip="127.0.0.1", user_agent="x" * 300),
    )
    entry = await service.record(
        AuditAction.user_created,
        entity_type="user",
        entity_label="x" * 300,
        details={"password": "secret", "name": "ok"},
    )
    assert entry.actor_username == "system"
    assert len(entry.entity_label) == 255
    assert len(entry.user_agent) == 255
    assert service.changes({"a": 1, "b": 2}, {"a": 3, "b": 2}, ["a", "b"]) == {
        "a": {"from": 1, "to": 3}
    }


def test_create_app_and_lifespan(monkeypatch: pytest.MonkeyPatch) -> None:
    app = create_app()
    assert app.title.endswith(" API")
    assert len(app.routes) > 4

    dispose = AsyncMock()
    close_redis = AsyncMock()
    monkeypatch.setattr("app.main.dispose_engine", dispose)
    monkeypatch.setattr("app.main.close_redis", close_redis)

    async def run_lifespan() -> None:
        async with lifespan(app):
            pass

    asyncio.run(run_lifespan())
    dispose.assert_awaited_once()
    close_redis.assert_awaited_once()


def test_production_security_headers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "env", Environment.production)
    middleware = SecurityHeadersMiddleware(lambda *_args: None)
    assert (
        b"strict-transport-security",
        b"max-age=31536000; includeSubDomains",
    ) in middleware._headers
