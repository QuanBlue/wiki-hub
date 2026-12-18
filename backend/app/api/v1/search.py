"""Search endpoints: search itself, and each member's search history."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field

from app.api.deps import CurrentUser, DbSession
from app.modules.search.history import SearchHistoryService
from app.modules.search.pattern import MAX_PATTERN_LENGTH, PatternResults, pattern_search
from app.modules.search.service import SearchResults, SearchService

router = APIRouter(prefix="/search", tags=["search"])


def get_search_service(session: DbSession) -> SearchService:
    return SearchService(session)


SearchServiceDep = Annotated[SearchService, Depends(get_search_service)]

SearchModeParam = Literal["smart", "exact", "regex"]
#: ``[start, end)`` offsets of a match in a string, in UTF-16 code units (as in a browser).
Range = tuple[int, int]


class SearchResultPageSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    slug: str
    space_key: str
    space_name: str
    snippet: str
    updated_at: datetime | None = None
    #: When the words are in a file attached to the page rather than on the page itself.
    file_id: uuid.UUID | None = None
    file_name: str | None = None
    #: The title answers the query, rather than only the text of the page or its files.
    title_match: bool = False
    #: Exact and regex search: how many times the page (and its best file) match.
    match_count: int | None = None
    #: Exact and regex search: where the matches are in the title and in the snippet.
    title_ranges: list[Range] | None = None
    snippet_ranges: list[Range] | None = None


class SearchResultSpaceSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    key: str
    name: str
    description: str
    name_ranges: list[Range] | None = None
    description_ranges: list[Range] | None = None


class SearchResultUserSchema(BaseModel):
    """A member whose name answers the query: their public profile's name and picture only."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    full_name: str
    avatar_url: str | None = None
    avatar_content_type: str | None = None
    avatar_crop: dict[str, float] | None = None
    avatar_updated_at: datetime | None = None
    name_ranges: list[Range] | None = None
    username_ranges: list[Range] | None = None


class SearchResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    query: str
    mode: SearchModeParam = "smart"
    pages: list[SearchResultPageSchema]
    spaces: list[SearchResultSpaceSchema]
    users: list[SearchResultUserSchema] = []
    #: Folded (accent-free, lower-case) words and synonyms to highlight in results.
    terms: list[str] = []
    #: More pages match than were listed: raise ``limit`` or narrow the search.
    has_more: bool = False


@router.get("", response_model=SearchResponseSchema, summary="Search spaces, pages and people")
async def search(
    user: CurrentUser,
    service: SearchServiceDep,
    q: str = Query(default="", description="Search query string"),
    limit: int = Query(default=20, ge=1, le=100),
    scope: Literal["all", "pages"] = Query(
        default="all", description="Restrict search results to all entities or pages only"
    ),
    mode: SearchModeParam = Query(
        default="smart",
        description=(
            "smart: ideas, accents and capitals ignored, synonyms; exact: the phrase as typed; "
            "regex: a PostgreSQL regular expression (\\b is read as a word boundary)"
        ),
    ),
    case_sensitive: bool = Query(default=False, description="exact/regex: capitals matter"),
    whole_word: bool = Query(default=False, description="exact/regex: no match inside a word"),
    space: str | None = Query(default=None, max_length=32, description="Only this space's pages"),
) -> SearchResults | PatternResults:
    if mode == "smart":
        # The smart search has always listed at most 50.
        return await service.search(q, user, min(limit, 50), scope=scope, space_key=space)
    return await pattern_search(
        service.session,
        q,
        user,
        limit,
        mode=mode,
        case_sensitive=case_sensitive,
        whole_word=whole_word,
        scope=scope,
        space_key=space,
    )


# ------------------------------------------------------------------- history


def get_history_service(session: DbSession) -> SearchHistoryService:
    return SearchHistoryService(session)


HistoryServiceDep = Annotated[SearchHistoryService, Depends(get_history_service)]


class _Snapshot(BaseModel):
    model_config = ConfigDict(extra="ignore")


class SnapshotPage(_Snapshot):
    id: uuid.UUID
    title: str = Field(max_length=255)
    slug: str = Field(max_length=255)
    space_key: str = Field(max_length=32)
    space_name: str = Field(default="", max_length=255)
    snippet: str = Field(default="", max_length=600)
    updated_at: datetime | None = None
    file_id: uuid.UUID | None = None
    file_name: str | None = Field(default=None, max_length=255)
    title_match: bool = False
    match_count: int | None = None
    title_ranges: list[Range] | None = Field(default=None, max_length=50)
    snippet_ranges: list[Range] | None = Field(default=None, max_length=50)


class SnapshotSpace(_Snapshot):
    id: uuid.UUID
    key: str = Field(max_length=32)
    name: str = Field(max_length=255)
    description: str = Field(default="", max_length=600)
    name_ranges: list[Range] | None = Field(default=None, max_length=50)
    description_ranges: list[Range] | None = Field(default=None, max_length=50)


class SnapshotUser(_Snapshot):
    id: uuid.UUID
    username: str = Field(max_length=255)
    full_name: str = Field(default="", max_length=255)
    avatar_url: str | None = Field(default=None, max_length=1000)
    avatar_content_type: str | None = Field(default=None, max_length=255)
    avatar_crop: dict[str, float] | None = None
    avatar_updated_at: datetime | None = None
    name_ranges: list[Range] | None = Field(default=None, max_length=50)
    username_ranges: list[Range] | None = Field(default=None, max_length=50)


class SnapshotResults(_Snapshot):
    pages: list[SnapshotPage] = Field(default_factory=list, max_length=100)
    spaces: list[SnapshotSpace] = Field(default_factory=list, max_length=20)
    users: list[SnapshotUser] = Field(default_factory=list, max_length=20)
    terms: list[str] = Field(default_factory=list, max_length=50)


class SearchHistoryCreate(BaseModel):
    query: str = Field(min_length=1, max_length=MAX_PATTERN_LENGTH)
    mode: SearchModeParam = "smart"
    case_sensitive: bool = False
    whole_word: bool = False
    space_key: str | None = Field(default=None, max_length=32)
    has_more: bool = False
    results: SnapshotResults = Field(default_factory=SnapshotResults)


class SearchHistoryUpdate(BaseModel):
    pinned: bool


class SearchHistoryItemSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    query: str
    mode: SearchModeParam
    case_sensitive: bool
    whole_word: bool
    space_key: str | None
    result_count: int
    has_more: bool
    pinned: bool
    run_count: int
    searched_at: datetime
    created_at: datetime


class SearchHistoryDetailSchema(SearchHistoryItemSchema):
    results: dict[str, Any]
    #: Results left out of the snapshot because they can no longer be opened.
    hidden_count: int = 0


class SearchHistoryListSchema(BaseModel):
    items: list[SearchHistoryItemSchema]
    total: int


class SearchHistoryClearedSchema(BaseModel):
    deleted: int


@router.get("/history", response_model=SearchHistoryListSchema, summary="List your search history")
async def list_history(
    user: CurrentUser,
    service: HistoryServiceDep,
    limit: int = Query(default=50, ge=1, le=100),
    q: str | None = Query(default=None, max_length=200, description="Only searches holding this"),
    pinned: bool | None = Query(default=None),
) -> SearchHistoryListSchema:
    items, total = await service.entries(user, limit=limit, query=q, pinned=pinned)
    return SearchHistoryListSchema(
        items=[SearchHistoryItemSchema.model_validate(item) for item in items], total=total
    )


@router.post(
    "/history",
    response_model=SearchHistoryItemSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Record a search and what it found",
)
async def record_history(
    payload: SearchHistoryCreate, user: CurrentUser, service: HistoryServiceDep
) -> SearchHistoryItemSchema:
    entry = await service.record(
        user,
        query=payload.query,
        mode=payload.mode,
        case_sensitive=payload.case_sensitive,
        whole_word=payload.whole_word,
        space_key=payload.space_key,
        results=payload.results.model_dump(mode="json"),
        has_more=payload.has_more,
    )
    return SearchHistoryItemSchema.model_validate(entry)


@router.get(
    "/history/{entry_id}",
    response_model=SearchHistoryDetailSchema,
    summary="A past search with the results it found",
)
async def get_history(
    entry_id: uuid.UUID, user: CurrentUser, service: HistoryServiceDep
) -> SearchHistoryDetailSchema:
    entry = await service.get(user, entry_id)
    results, hidden = await service.visible_results(user, entry)
    item = SearchHistoryItemSchema.model_validate(entry).model_dump()
    return SearchHistoryDetailSchema(**item, results=results, hidden_count=hidden)


@router.patch(
    "/history/{entry_id}", response_model=SearchHistoryItemSchema, summary="Pin or unpin a search"
)
async def update_history(
    entry_id: uuid.UUID,
    payload: SearchHistoryUpdate,
    user: CurrentUser,
    service: HistoryServiceDep,
) -> SearchHistoryItemSchema:
    entry = await service.set_pinned(user, entry_id, payload.pinned)
    return SearchHistoryItemSchema.model_validate(entry)


@router.delete(
    "/history/{entry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Forget one search",
)
async def delete_history(
    entry_id: uuid.UUID, user: CurrentUser, service: HistoryServiceDep
) -> Response:
    await service.delete(user, entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/history",
    response_model=SearchHistoryClearedSchema,
    summary="Forget your searches (pinned ones only when asked)",
)
async def clear_history(
    user: CurrentUser,
    service: HistoryServiceDep,
    include_pinned: bool = Query(default=False),
) -> SearchHistoryClearedSchema:
    return SearchHistoryClearedSchema(
        deleted=await service.clear(user, include_pinned=include_pinned)
    )
