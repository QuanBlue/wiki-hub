"""Targeted coverage tests for AI draft HTML, slide generation, deep clarify, and route wiring."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from bs4 import BeautifulSoup

from app.api.v1 import ai as ai_routes
from app.core.exceptions import ServiceUnavailableError
from app.modules.ai import page_context
from app.modules.ai import service as service_module
from app.modules.ai.config import AIConfig
from app.modules.ai.draft_html import _inject_toggles, draft_to_html
from app.modules.ai.page_context import parse_deep_clarify
from app.modules.ai.service import AIService, _parse_slide_deck
from app.schemas.ai import (
    ChatCompactRequest,
    ChatCompactResult,
    ChatMessage,
    ChatTitleRequest,
    ChatTitleResult,
    PageSlideDeck,
    SlideDeckItem,
)
from tests.unit.ai_fakes import fake_chat


def test_draft_html_fences_and_toggle_edge_cases() -> None:
    md = (
        "````markdown\n"
        "```python\n"
        "print('nested')\n"
        "```\n"
        ":::toggle Ignored inside fence\n"
        "Body\n"
        ":::\n"
        "````\n\n"
        "Line right before toggle\n"
        ":::toggle Empty toggle\n"
        ":::\n\n"
        ":::toggle[open] Unclosed summary\n"
        "Preserved line\n"
    )
    html = draft_to_html(md, "en", notice=False)

    assert ":::toggle Ignored inside fence" in html
    assert "<p>Line right before toggle</p>" in html
    assert 'data-type="toggle"' in html
    assert '<div data-type="toggle-content"><p></p></div>' in html
    assert ":::toggle[open] Unclosed summary" in html
    assert "Preserved line" in html

    unclosed_plain = draft_to_html(":::toggle\nStill here", "en", notice=False)
    assert ":::toggle\nStill here" in unclosed_plain


def test_inject_toggles_ignores_missing_placeholder() -> None:
    soup = BeautifulSoup("<p>Regular content</p>", "html.parser")
    _inject_toggles(soup, [("Summary", True, "Inner body")])
    assert str(soup) == "<p>Regular content</p>"


def test_draft_html_callout_and_badge_edge_cases() -> None:
    md = (
        "> [!INFO] *Alert* title  \n"
        "> Body line\n\n"
        "> [!TIP] **Bold** heading\n"
        "> Tip body\n\n"
        "> [!WARNING] **Already bold**\n"
        "> Warning body\n\n"
        "> [!NOTE] Single line note\n\n"
        "> [!INFO] Title only\n"
        "> &#32;\n\n"
        "> [!INFO]\n"
        ">\n"
        "> Second paragraph\n\n"
        "> [!NOTE] Multi-block title\n"
        ">\n"
        "> Following paragraph\n\n"
        "> [!INFO]\n\n"
        "> - List item inside blockquote\n\n"
        "> **Bold only blockquote**\n\n"
        "> *Lead* [!INFO] not at start\n\n"
        "Unmatched [badge:unknown|NOPE]\n\n"
        "Empty [badge:blue|   ] and valid [badge:green|OK] trailing\n"
    )
    html = draft_to_html(md, "en", notice=False)
    parsed = BeautifulSoup(html, "html.parser")

    callouts = parsed.find_all("div", attrs={"data-type": "callout"})
    assert len(callouts) == 8

    # Hard break split preserves inline emphasis inside bold title and separates body.
    assert "<strong><em>Alert</em> title</strong>" in html
    assert [p.get_text().strip() for p in callouts[0].find_all("p")] == [
        "Alert title",
        "Body line",
    ]

    # Bold prefix before newline is extracted into the bold title paragraph.
    assert "<strong><strong>Bold</strong> heading</strong>" in html
    assert "<p>Tip body</p>" in html

    # Already-bold callout title is not double-wrapped in <strong>.
    assert "<strong><strong>Already bold</strong></strong>" not in html
    assert "<p><strong>Already bold</strong></p>" in html

    # Multi-block callout bolds standalone first block.
    assert "<p><strong>Multi-block title</strong></p>" in html

    # Empty callout gets a fallback empty paragraph inside the callout node.
    empty_callout = callouts[7]
    assert empty_callout.find("p") is not None

    # Non-callout blockquotes remain plain blockquotes.
    blockquotes = parsed.find_all("blockquote")
    assert len(blockquotes) == 3

    # Badge parsing skips invalid / blank labels while preserving trailing text.
    assert "[badge:unknown|NOPE]" in html
    assert "[badge:blue|   ]" in html
    assert 'data-type="statusBadge"' in html
    assert "trailing" in html


def test_parse_slide_deck_handles_unwrapped_json_and_invalid_entries() -> None:
    raw = (
        "Here are the slides:\n"
        '{"slides": ["bad-entry", {"title": "   "}, '
        '{"title": "System Rollout", "bullets": ["Step 1", "  "], "layout": "unknown"}]}\n'
        "Done."
    )
    slides = _parse_slide_deck(raw, "Fallback")

    assert len(slides) == 1
    assert slides[0].title == "System Rollout"
    assert slides[0].bullets == ["Step 1"]
    assert slides[0].layout == "bullets"

    fallback = _parse_slide_deck('{"slides": [{"title": ""}]}', "Fallback")
    assert fallback == [
        SlideDeckItem(title="Fallback", bullets=['{"slides": [{"title": ""}]}'], layout="bullets")
    ]


class _MemoryRedis:
    def __init__(self) -> None:
        self.data: dict[str, str] = {}
        self.deleted: list[tuple[str, ...]] = []

    async def get(self, key: str) -> str | None:
        return self.data.get(key)

    async def set(self, key: str, value: str, ex: int | None = None) -> None:
        self.data[key] = value

    async def delete(self, *keys: str) -> None:
        self.deleted.append(keys)
        for key in keys:
            self.data.pop(key, None)


def _slide_harness(
    monkeypatch: pytest.MonkeyPatch,
    *,
    ready: bool = True,
    content: str = "<p>Long enough page body. " + ("Architecture details. " * 6) + "</p>",
    updated_at: datetime | None = datetime(2026, 11, 1, tzinfo=UTC),
) -> tuple[AIService, _MemoryRedis, list[list[dict[str, str]]], list[str]]:
    redis = _MemoryRedis()
    prompts: list[list[dict[str, str]]] = []
    charges: list[str] = []
    page = SimpleNamespace(
        id=uuid.uuid4(),
        title="Deployment Guide",
        content=content,
        updated_at=updated_at,
    )

    async def load_cfg(_session: object) -> AIConfig:
        return AIConfig(ready, "http://gateway.test/v1", "k", "m")

    async def chat(_cfg: AIConfig, messages: list[dict[str, str]], **_kw: object) -> str:
        prompts.append(messages)
        return json.dumps(
            {
                "slides": [
                    {
                        "title": "Deployment Overview",
                        "bullets": ["Zero downtime rollout"],
                        "layout": "hero",
                    }
                ]
            }
        )

    async def enforce(key: str, _rule: str) -> None:
        charges.append(key)

    async def rate() -> str:
        return "60/hour"

    monkeypatch.setattr(service_module, "load_config", load_cfg)
    monkeypatch.setattr(service_module, "get_redis", lambda: redis)
    fake_chat(monkeypatch, chat)
    monkeypatch.setattr(service_module.rate_limit, "enforce", enforce)
    monkeypatch.setattr(service_module, "ai_rate_limit", rate)
    monkeypatch.setattr(AIService, "_visible_page", AsyncMock(return_value=page))

    service = AIService.__new__(AIService)
    service.session = None  # type: ignore[assignment]
    service.user = SimpleNamespace(id="u-slides")  # type: ignore[assignment]
    return service, redis, prompts, charges


@pytest.mark.asyncio
async def test_generate_slide_deck_requires_enabled_ai(monkeypatch: pytest.MonkeyPatch) -> None:
    service, _, prompts, charges = _slide_harness(monkeypatch, ready=False)
    with pytest.raises(ServiceUnavailableError, match="not enabled"):
        await service.generate_slide_deck("ENG", "deploy")
    assert prompts == []
    assert charges == []


@pytest.mark.asyncio
async def test_generate_slide_deck_returns_too_short_without_charging(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    service, _, prompts, charges = _slide_harness(monkeypatch, content="<p>Short text</p>")
    result = await service.generate_slide_deck("ENG", "deploy")
    assert result == PageSlideDeck(slides=[], cached=False, too_short=True)
    assert prompts == []
    assert charges == []


@pytest.mark.asyncio
async def test_generate_slide_deck_caches_handles_corrupt_cache_and_refreshes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    service, redis, prompts, charges = _slide_harness(
        monkeypatch,
        content="<p>Password=hunter2. " + ("Detailed deployment architecture steps. " * 5) + "</p>",
    )

    first = await service.generate_slide_deck("ENG", "deploy", lang="vi")
    assert first.cached is False
    assert first.too_short is False
    assert [s.title for s in first.slides] == ["Deployment Overview"]
    assert len(prompts) == 1
    assert "hunter2" not in prompts[0][1]["content"]
    assert charges == ["ai:u-slides"]

    # Second call serves directly from Redis cache without calling the model or charging quota.
    second = await service.generate_slide_deck("ENG", "deploy", lang="vi")
    assert second.cached is True
    assert [s.title for s in second.slides] == ["Deployment Overview"]
    assert len(prompts) == 1
    assert len(charges) == 1

    # Corrupt cache entry is ignored and regenerated cleanly.
    cache_key = next(iter(redis.data))
    redis.data[cache_key] = "{not-valid-json"
    third = await service.generate_slide_deck("ENG", "deploy", lang="vi")
    assert third.cached is False
    assert len(prompts) == 2

    # Refresh invalidates cached keys and regenerates; unknown language falls back to base key.
    fourth = await service.generate_slide_deck("ENG", "deploy", refresh=True, lang="xx")
    assert fourth.cached is False
    assert len(redis.deleted) == 1
    assert len(prompts) == 3


@pytest.mark.asyncio
async def test_generate_slide_deck_handles_missing_updated_at(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    service, redis, prompts, _ = _slide_harness(monkeypatch, updated_at=None)
    result = await service.generate_slide_deck("ENG", "deploy")
    assert result.cached is False
    assert len(prompts) == 1
    assert any(":0:" in key for key in redis.data)


def test_parse_deep_clarify_edge_cases(monkeypatch: pytest.MonkeyPatch) -> None:
    # Invalid JSON inside braces falls back to done.
    assert parse_deep_clarify("{not valid json}") == (True, "", [])

    # Valid JSON that does not decode to a dict falls back to done.
    monkeypatch.setattr(page_context, "json", SimpleNamespace(loads=lambda _s: ["not", "dict"]))
    assert parse_deep_clarify('{"done": false}') == (True, "", [])
    monkeypatch.undo()

    # Uses `questions` list fallback, skips invalid / single-option entries, keeps first valid one.
    reply_with_questions_list = json.dumps(
        {
            "done": False,
            "summary": "Scope captured",
            "questions": [
                {"invalid": True},
                {
                    "header": "Single",
                    "question": "Too few options",
                    "options": [{"label": "Only one"}],
                },
                {
                    "header": "Target",
                    "question": "Which environment?",
                    "options": [
                        {"label": "Staging", "recommended": False},
                        {"label": "Production", "recommended": True},
                    ],
                },
            ],
        }
    )
    done, summary, questions = parse_deep_clarify(reply_with_questions_list)
    assert done is False
    assert summary == "Scope captured"
    assert len(questions) == 1
    assert [opt.label for opt in questions[0].options] == ["Production", "Staging"]

    # When no candidate in `questions` is usable, interview completes with summary.
    exhausted = json.dumps(
        {
            "done": False,
            "summary": "Ready enough",
            "questions": [
                {"invalid": True},
                {"header": "Single", "question": "Q", "options": [{"label": "One"}]},
            ],
        }
    )
    assert parse_deep_clarify(exhausted) == (True, "Ready enough", [])


@pytest.mark.asyncio
async def test_ai_route_handlers_forward_chat_thread_and_slides(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    session, user = Mock(), Mock()
    title_payload = ChatTitleRequest(question="How do I deploy?", answer="Use docker compose.")
    compact_payload = ChatCompactRequest(
        summary="Prior",
        messages=[ChatMessage(role="user", content="Next step?")],
    )
    thread_service = SimpleNamespace(
        title=AsyncMock(return_value=ChatTitleResult(title="Deployment guide")),
        compact=AsyncMock(return_value=ChatCompactResult(summary="Compacted summary")),
    )
    created_with: list[tuple[object, object]] = []

    def make_thread_service(s: object, u: object) -> SimpleNamespace:
        created_with.append((s, u))
        return thread_service

    monkeypatch.setattr(ai_routes, "ChatThreadService", make_thread_service)

    title_res = await ai_routes.chat_title(title_payload, session, user)
    compact_res = await ai_routes.chat_compact(compact_payload, session, user)

    assert title_res == ChatTitleResult(title="Deployment guide")
    assert compact_res == ChatCompactResult(summary="Compacted summary")
    assert created_with == [(session, user), (session, user)]
    thread_service.title.assert_awaited_once_with(title_payload)
    thread_service.compact.assert_awaited_once_with(compact_payload)

    deck = PageSlideDeck(slides=[SlideDeckItem(title="Overview", bullets=["Point 1"])])
    ai_service = SimpleNamespace(generate_slide_deck=AsyncMock(return_value=deck))
    slide_res = await ai_routes.generate_slide_deck(
        "ENG", "home", ai_service, refresh=True, lang="vi"
    )
    assert slide_res == deck
    ai_service.generate_slide_deck.assert_awaited_once_with("ENG", "home", refresh=True, lang="vi")


def test_a_callout_may_have_no_title_or_a_formatted_body() -> None:
    untitled = draft_to_html("> [!INFO]  \n> Only a body", "en", notice=False)
    formatted = draft_to_html("> [!TIP] Title\n> **bold** body", "en", notice=False)

    parsed = BeautifulSoup(untitled, "html.parser")
    assert [p.get_text().strip() for p in parsed.find_all("p")] == ["Only a body"]
    assert "<p><strong>Title</strong></p><p><strong>bold</strong> body</p>" in formatted


def test_badges_side_by_side_at_the_start_of_a_line_keep_their_order() -> None:
    html = draft_to_html("[badge:green|Done][badge:red|Late] today", "en", notice=False)

    badges = BeautifulSoup(html, "html.parser").find_all(attrs={"data-type": "statusBadge"})
    assert [badge.get_text() for badge in badges] == ["Done", "Late"]
    assert html.index("Late") < html.index("today")


def test_only_mermaid_code_becomes_a_diagram() -> None:
    html = draft_to_html(
        "```python\nprint(1)\n```\n\n```mermaid\ngraph TD; A-->B\n```", "en", notice=False
    )

    assert html.count('data-type="diagram"') == 1
    assert "print(1)" in html and "<pre>" in html


def test_a_deck_whose_slides_are_not_a_list_falls_back_to_one_slide() -> None:
    [slide] = _parse_slide_deck('{"slides": "none"}', "Page title")

    assert slide.title == "Page title"


def test_an_unfinished_interview_with_no_question_in_it_is_over() -> None:
    assert parse_deep_clarify('{"done": false, "summary": "Clear"}') == (True, "Clear", [])
