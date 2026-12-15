"""Search endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict

from app.api.deps import CurrentUser, DbSession
from app.modules.search.service import SearchResults, SearchService

router = APIRouter(prefix="/search", tags=["search"])


def get_search_service(session: DbSession) -> SearchService:
    return SearchService(session)


SearchServiceDep = Annotated[SearchService, Depends(get_search_service)]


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


class SearchResultSpaceSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    key: str
    name: str
    description: str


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


class SearchResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    query: str
    pages: list[SearchResultPageSchema]
    spaces: list[SearchResultSpaceSchema]
    users: list[SearchResultUserSchema] = []
    #: Folded (accent-free, lower-case) words and synonyms to highlight in results.
    terms: list[str] = []


@router.get("", response_model=SearchResponseSchema, summary="Search spaces, pages and people")
async def search(
    user: CurrentUser,
    service: SearchServiceDep,
    q: str = Query(default="", description="Search query string"),
    limit: int = Query(default=20, ge=1, le=50),
    scope: Literal["all", "pages"] = Query(
        default="all", description="Restrict search results to all entities or pages only"
    ),
) -> SearchResults:
    return await service.search(q, user, limit, scope=scope)
