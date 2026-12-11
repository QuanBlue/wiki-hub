"""Schemas for collaborative editing status and actions."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class CollabContributorRead(BaseModel):
    user_id: uuid.UUID
    username: str
    full_name: str
    avatar_url: str | None = None


class CollabStatusRead(BaseModel):
    enabled: bool
    has_unpublished_changes: bool
    active_editors_count: int
    contributors: list[CollabContributorRead] = []
    updated_at: datetime | None = None
    base_updated_at: datetime | None = None


class CollabDiscardResult(BaseModel):
    reset: bool
    active_editors_notified: int
