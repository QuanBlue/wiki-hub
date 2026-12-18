"""Exact and regular-expression search.

The ordinary (``smart``) search reads a query as a handful of ideas: accents, capitals,
word order and synonyms do not matter. Sometimes that is exactly wrong - an error code,
a config key, a log line, a phrase in a contract. These two modes match the text itself:

``exact``
    The phrase as typed, accents kept, no synonyms, words in that order. Capitals are
    ignored unless ``case_sensitive``; ``whole_word`` refuses a match inside a longer word.
``regex``
    A regular expression (PostgreSQL's flavour, close to Perl's: ``\\d \\w \\s``,
    ``[[:alpha:]]``, ``(?:...)``, lookahead and lookbehind, ``{n,m}``). ``\\b`` and ``\\B``
    are read as word boundaries, as in most other flavours.

Both run in the database - one engine decides what matches, what is counted and what is
highlighted - under a statement timeout, so a pathological expression costs a few seconds
and an error message, never a stuck worker. Page titles, page text (markup removed), the
text read from attached files, space names and people's names are searched.
"""

from __future__ import annotations

import re
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal

import sqlalchemy as sa
from sqlalchemy import bindparam, select, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError
from app.models.page import WikiPage
from app.models.permission import Permission
from app.models.space import Space, SpaceStatus
from app.models.user import User
from app.modules.permissions.service import PermissionService

SearchMode = Literal["smart", "exact", "regex"]

#: Longest query accepted in exact or regex mode.
MAX_PATTERN_LENGTH = 500
#: How long one pattern search may run in the database before it is cancelled.
PATTERN_TIMEOUT_MS = 8000
#: Matching pages read before access is checked; past it the list says "more".
_CANDIDATE_CAP = 1000
#: Access is checked on this many candidate pages at a time.
_PERMISSION_BATCH = 100
#: Characters of text shown before the first match in a snippet, and in all.
_SNIPPET_LEAD = 60
_SNIPPET_CHARS = 220
_ELLIPSIS = "..."
#: Highlighted matches per string, at most.
_MAX_RANGES = 30
SPACE_LIMIT = 6
USER_LIMIT = 5

#: Characters with a meaning in a PostgreSQL regular expression.
_META = frozenset("\\^$.|?*+()[]{}")
#: Embedded options at the very start of an expression, e.g. ``(?i)``: they must stay first.
_LEADING_OPTIONS = re.compile(r"^(?:\*\*\*:)?(?:\(\?[bceimnpqstwx]+\))?")
#: Not preceded / not followed by a letter, a digit or ``_``: a whole word.
_WORD_BEFORE = "(?<![[:alnum:]_])"
_WORD_AFTER = "(?![[:alnum:]_])"

#: SQLSTATEs worth a clear answer instead of a server error.
_INVALID_REGEX = "2201B"
_QUERY_CANCELED = "57014"

_UUIDS = ARRAY(PgUUID(as_uuid=True))

type Range = tuple[int, int]


def plain_sql(column: str) -> str:
    """SQL turning the markup in ``column`` into one line of plain text.

    Mirrors ``query.plain_text``: tags become spaces, the common entities their character,
    runs of white space one space - so "A &amp; B" is found by typing "A & B", and a phrase
    is found across a line break. ``&amp;`` is decoded last, so "&amp;lt;" stays "&lt;".
    """
    expr = f"regexp_replace({column}, '<[^>]+>', ' ', 'g')"
    for entity, char in (
        ("&nbsp;", " "),
        ("&#160;", " "),
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&quot;", '"'),
        ("&#39;", "''"),
        ("&#x27;", "''"),
        ("&amp;", "&"),
    ):
        expr = f"replace({expr}, '{entity}', '{char}')"
    return f"btrim(regexp_replace({expr}, '\\s+', ' ', 'g'))"


@dataclass(frozen=True, slots=True)
class Pattern:
    """A query compiled for PostgreSQL: the expression and the ``regexp_*`` flags."""

    regex: str
    #: ``i`` (capitals ignored) or ``c`` (capitals matter).
    flags: str


def _escape(literal: str) -> str:
    """``literal`` as an expression matching itself; a run of spaces matches any white space."""
    out: list[str] = []
    for chunk in re.split(r"(\s+)", literal):
        if not chunk:
            continue
        if chunk.isspace():
            out.append("\\s+")
        else:
            out.append("".join(f"\\{c}" if c in _META else c for c in chunk))
    return "".join(out)


def _bracket_end(expression: str, start: int) -> int:
    """The index just past the bracket expression opening at ``start`` (a ``[``)."""
    n = len(expression)
    j = start + 1
    if j < n and expression[j] == "^":
        j += 1
    if j < n and expression[j] == "]":  # a literal "]" first: "[]a]", "[^]a]"
        j += 1
    while j < n:
        c = expression[j]
        if c == "[" and j + 1 < n and expression[j + 1] in ":.=":
            close = expression.find(expression[j + 1] + "]", j + 2)
            if close < 0:
                return n
            j = close + 2
            continue
        if c == "\\" and j + 1 < n:
            j += 2
            continue
        if c == "]":
            return j + 1
        j += 1
    return n


def translate_regex(expression: str) -> str:
    """Spell word boundaries the way PostgreSQL does.

    ``\\b`` is a backspace to PostgreSQL, whose word boundary is ``\\y``; people type ``\\b``
    (and ``\\B`` for ``\\Y``). Inside a bracket expression nothing is changed.
    """
    out: list[str] = []
    i = 0
    n = len(expression)
    while i < n:
        c = expression[i]
        if c == "\\" and i + 1 < n:
            nxt = expression[i + 1]
            out.append({"b": "\\y", "B": "\\Y"}.get(nxt, c + nxt))
            i += 2
        elif c == "[":
            end = _bracket_end(expression, i)
            out.append(expression[i:end])
            i = end
        else:
            out.append(c)
            i += 1
    return "".join(out)


def build_pattern(
    query: str, mode: SearchMode, *, case_sensitive: bool = False, whole_word: bool = False
) -> Pattern:
    """The PostgreSQL expression for an ``exact`` or ``regex`` query."""
    if mode == "smart":
        raise ValueError("smart search has no pattern")
    if len(query) > MAX_PATTERN_LENGTH:
        raise BadRequestError(
            f"The search is longer than {MAX_PATTERN_LENGTH} characters.",
            code="pattern_too_long",
        )
    body = _escape(query.strip()) if mode == "exact" else translate_regex(query)
    if whole_word:
        lead = _LEADING_OPTIONS.match(body)
        options = lead.group(0) if lead else ""
        body = f"{options}{_WORD_BEFORE}(?:{body[len(options) :]}){_WORD_AFTER}"
    return Pattern(regex=body, flags="c" if case_sensitive else "i")


def utf16_ranges(value: str, ranges: list[Range]) -> list[Range]:
    """Code-point ranges in ``value`` as the UTF-16 offsets a browser's strings use."""
    if not ranges or value.isascii():
        return ranges

    def at(index: int) -> int:
        return len(value[:index].encode("utf-16-le")) // 2

    return [(at(start), at(end)) for start, end in ranges]


# ---------------------------------------------------------------------- results


@dataclass(slots=True)
class PatternPage:
    id: uuid.UUID
    title: str
    slug: str
    space_key: str
    space_name: str
    snippet: str
    updated_at: datetime | None
    title_match: bool
    #: Matches in the page's text plus those in its best matching file.
    match_count: int
    file_id: uuid.UUID | None = None
    file_name: str | None = None
    title_ranges: list[Range] | None = None
    snippet_ranges: list[Range] | None = None


@dataclass(slots=True)
class PatternSpace:
    id: uuid.UUID
    key: str
    name: str
    description: str
    name_ranges: list[Range] | None = None
    description_ranges: list[Range] | None = None


@dataclass(slots=True)
class PatternUser:
    id: uuid.UUID
    username: str
    full_name: str
    avatar_url: str | None = None
    avatar_content_type: str | None = None
    avatar_crop: dict[str, float] | None = None
    avatar_updated_at: datetime | None = None
    name_ranges: list[Range] | None = None
    username_ranges: list[Range] | None = None


@dataclass(slots=True)
class _Candidate:
    id: uuid.UUID
    title_hit: bool
    body_hits: int
    file_id: uuid.UUID | None
    file_name: str | None
    file_hits: int


@dataclass(slots=True)
class _Window:
    """The stretch of text shown for a page, and whether text was cut on either side."""

    text: str
    cut_start: bool
    cut_end: bool
    from_file: bool


def _sqlstate(error: DBAPIError) -> str | None:
    orig = error.orig
    for source in (orig, getattr(orig, "__cause__", None)):
        code = getattr(source, "sqlstate", None) or getattr(source, "pgcode", None)
        if code:
            return str(code)
    return None


def _pg_message(error: DBAPIError) -> str:
    """The database's own words for what is wrong with the expression."""
    orig = error.orig
    message = str(getattr(orig, "__cause__", None) or orig).split("\n", 1)[0]
    # "<class 'asyncpg....InvalidRegularExpressionError'>: invalid regular expression: ..."
    if ">: " in message:
        message = message.split(">: ", 1)[1]
    return message.strip()


class PatternSearch:
    """Exact and regular-expression search for one request (see the module docstring)."""

    def __init__(self, session: AsyncSession, pattern: Pattern) -> None:
        self.session = session
        self.pattern = pattern
        self._params: dict[str, object] = {"pat": pattern.regex, "flags": pattern.flags}

    async def run[T](self, work: Callable[[], Awaitable[T]]) -> T:
        """Run ``work`` under the timeout, turning a bad expression into a 400.

        A savepoint holds it: a failed query must not abort the request's transaction, and
        the timeout, set local to the transaction, is put back before the savepoint ends.
        """
        try:
            async with self.session.begin_nested():
                previous = (
                    await self.session.execute(text("SELECT current_setting('statement_timeout')"))
                ).scalar_one()
                await self.session.execute(
                    text("SELECT set_config('statement_timeout', :ms, true)"),
                    {"ms": str(PATTERN_TIMEOUT_MS)},
                )
                await self._validate()
                result = await work()
                await self.session.execute(
                    text("SELECT set_config('statement_timeout', :ms, true)"),
                    {"ms": str(previous)},
                )
                return result
        except DBAPIError as error:
            state = _sqlstate(error)
            if state == _INVALID_REGEX:
                raise BadRequestError(
                    f"Invalid regular expression: {_pg_message(error)}",
                    code="invalid_pattern",
                ) from error
            if state == _QUERY_CANCELED:
                raise BadRequestError(
                    "The search took too long. Make the expression more specific.",
                    code="pattern_timeout",
                ) from error
            raise

    async def _validate(self) -> None:
        """Compile the expression, and refuse one matching an empty text (every page)."""
        empty = (
            await self.session.execute(text("SELECT regexp_like('', :pat, :flags)"), self._params)
        ).scalar()
        if empty:
            raise BadRequestError(
                "The expression matches an empty text, so it would list every page.",
                code="pattern_matches_empty",
            )

    # ------------------------------------------------------------------ pages

    async def pages(
        self,
        user: User,
        limit: int,
        space_ids: list[uuid.UUID],
        permissions: PermissionService,
    ) -> tuple[list[PatternPage], bool]:
        """The pages ``user`` may read that match, best first, and whether there are more.

        A match in the title comes first, then the most matches (page text and its best
        file together), then the most recently edited.
        """
        if not space_ids:
            return [], False
        candidates = await self._candidates(space_ids)
        visible: list[tuple[_Candidate, WikiPage]] = []
        more = len(candidates) >= _CANDIDATE_CAP
        full = False
        for start in range(0, len(candidates), _PERMISSION_BATCH):
            batch = candidates[start : start + _PERMISSION_BATCH]
            loaded = {
                page.id: page
                for page in (
                    await self.session.execute(
                        select(WikiPage).where(WikiPage.id.in_([c.id for c in batch]))
                    )
                )
                .scalars()
                .all()
            }
            for candidate in batch:
                page = loaded.get(candidate.id)
                if page is None or not await permissions.can_view_page(page, user):
                    continue
                if len(visible) >= limit:
                    more = full = True
                    break
                visible.append((candidate, page))
            if full:
                break
        if not visible:
            return [], more

        spaces = {
            space.id: space
            for space in (
                await self.session.execute(
                    select(Space).where(Space.id.in_({page.space_id for _, page in visible}))
                )
            )
            .scalars()
            .all()
        }
        windows = await self._windows(visible)
        texts = [windows[page.id].text for _, page in visible]
        ranges = await self.ranges([page.title for _, page in visible] + texts)
        results: list[PatternPage] = []
        for index, (candidate, page) in enumerate(visible):
            space = spaces.get(page.space_id)
            window = windows[page.id]
            lead = _ELLIPSIS if window.cut_start else ""
            snippet = lead + window.text + (_ELLIPSIS if window.cut_end else "")
            shift = len(lead)
            snippet_ranges = [(s + shift, e + shift) for s, e in ranges[len(visible) + index]]
            results.append(
                PatternPage(
                    id=page.id,
                    title=page.title,
                    slug=page.slug,
                    space_key=space.key if space else "",
                    space_name=space.name if space else "",
                    snippet=snippet,
                    updated_at=page.updated_at,
                    title_match=candidate.title_hit,
                    match_count=candidate.body_hits + candidate.file_hits,
                    file_id=candidate.file_id if window.from_file else None,
                    file_name=candidate.file_name if window.from_file else None,
                    title_ranges=utf16_ranges(page.title, ranges[index]),
                    snippet_ranges=utf16_ranges(snippet, snippet_ranges),
                )
            )
        return results, more

    async def _candidates(self, space_ids: list[uuid.UUID]) -> list[_Candidate]:
        """Every matching page in ``space_ids`` (up to the cap), best first; access unchecked."""
        statement = text(
            f"""
            WITH docs AS (
                SELECT p.id, p.title, p.updated_at, {plain_sql("p.content")} AS body
                FROM pages p
                WHERE p.deleted_at IS NULL AND p.space_id = ANY(:space_ids)
            ),
            hits AS (
                SELECT d.id, d.updated_at,
                       regexp_like(d.title, :pat, :flags) AS title_hit,
                       regexp_count(d.body, :pat, 1, :flags) AS body_hits
                FROM docs d
            ),
            file_text AS (
                SELECT a.page_id, a.attachment_id, a.filename,
                       {plain_sql("a.content")} AS body
                FROM attachment_texts a
                JOIN docs d ON d.id = a.page_id
                WHERE a.status = 'ok'
            ),
            file_hits AS (
                SELECT f.page_id, f.attachment_id, f.filename,
                       regexp_count(f.body, :pat, 1, :flags) AS hits,
                       regexp_like(f.filename, :pat, :flags) AS name_hit
                FROM file_text f
            ),
            files AS (
                SELECT DISTINCT ON (page_id) page_id, attachment_id, filename, hits
                FROM file_hits
                WHERE hits > 0 OR name_hit
                ORDER BY page_id, hits DESC, filename
            )
            SELECT h.id, h.title_hit, h.body_hits, f.attachment_id, f.filename,
                   coalesce(f.hits, 0)
            FROM hits h
            LEFT JOIN files f ON f.page_id = h.id
            WHERE h.title_hit OR h.body_hits > 0 OR f.page_id IS NOT NULL
            ORDER BY h.title_hit DESC, h.body_hits + coalesce(f.hits, 0) DESC,
                     h.updated_at DESC NULLS LAST, h.id
            LIMIT :cap
            """  # noqa: S608 - the interpolated SQL is built from constants only
        ).bindparams(bindparam("space_ids", type_=_UUIDS))
        rows = (
            await self.session.execute(
                statement, {**self._params, "space_ids": space_ids, "cap": _CANDIDATE_CAP}
            )
        ).all()
        return [
            _Candidate(
                id=row[0],
                title_hit=bool(row[1]),
                body_hits=int(row[2] or 0),
                file_id=row[3],
                file_name=row[4],
                file_hits=int(row[5] or 0),
            )
            for row in rows
        ]

    async def _windows(
        self, visible: list[tuple[_Candidate, WikiPage]]
    ) -> dict[uuid.UUID, _Window]:
        """``page id -> the text shown under its title``: what surrounds the first match.

        From the page when its text matches, else from its matching file; a page matched by
        its title (or a file's name) alone shows how it begins.
        """
        in_text = [page.id for c, page in visible if c.body_hits > 0]
        in_file = {
            c.file_id: page.id
            for c, page in visible
            if c.body_hits == 0 and c.file_id is not None and c.file_hits > 0
        }
        rest = [
            page.id
            for c, page in visible
            if page.id not in in_text and page.id not in in_file.values()
        ]
        page_source = (
            f"SELECT p.id AS key, {plain_sql('p.content')} AS body "  # noqa: S608 - constants
            "FROM pages p WHERE p.id = ANY(:ids)"
        )
        file_source = (
            f"SELECT a.attachment_id AS key, {plain_sql('a.content')} AS body "  # noqa: S608
            "FROM attachment_texts a WHERE a.attachment_id = ANY(:ids)"
        )
        out: dict[uuid.UUID, _Window] = {}
        for ids, source, at_match, from_file in (
            (in_text, page_source, True, False),
            (list(in_file), file_source, True, True),
            (rest, page_source, False, False),
        ):
            if not ids:
                continue
            position = "regexp_instr(body, :pat, 1, 1, 0, :flags)" if at_match else "1"
            statement = text(
                f"""
                SELECT key, substr(body, start, {_SNIPPET_CHARS}), start > 1,
                       length(body) >= start + {_SNIPPET_CHARS}
                FROM (
                    SELECT key, body, greatest(1, {position} - {_SNIPPET_LEAD}) AS start
                    FROM ({source}) AS s
                ) AS w
                """  # noqa: S608 - constants only
            ).bindparams(bindparam("ids", type_=_UUIDS))
            params = {**self._params, "ids": ids} if at_match else {"ids": ids}
            for key, snippet, cut_start, cut_end in (
                await self.session.execute(statement, params)
            ).all():
                page_id = in_file.get(key, key) if from_file else key
                out[page_id] = _Window(snippet or "", bool(cut_start), bool(cut_end), from_file)
        for _, page in visible:
            out.setdefault(page.id, _Window("", False, False, False))
        return out

    async def ranges(self, values: list[str]) -> list[list[Range]]:
        """Where the expression matches in each of ``values`` (code-point offsets)."""
        found: list[list[Range]] = [[] for _ in values]
        if not values:
            return found
        statement = text(
            f"""
            SELECT u.idx,
                   regexp_instr(u.value, :pat, 1, n, 0, :flags),
                   regexp_instr(u.value, :pat, 1, n, 1, :flags)
            FROM unnest(:values) WITH ORDINALITY AS u(value, idx)
            CROSS JOIN LATERAL generate_series(
                1, least(regexp_count(u.value, :pat, 1, :flags), {_MAX_RANGES})
            ) AS n
            ORDER BY u.idx, n
            """  # noqa: S608 - constants only
        ).bindparams(bindparam("values", type_=ARRAY(sa.Text())))
        rows = (await self.session.execute(statement, {**self._params, "values": values})).all()
        for idx, start, end in rows:
            if start and end and end > start:
                found[int(idx) - 1].append((int(start) - 1, int(end) - 1))
        return found

    # --------------------------------------------------------- spaces, people

    def _like(self, column: Any) -> sa.ColumnElement[bool]:
        return sa.func.regexp_like(column, self.pattern.regex, self.pattern.flags)

    async def spaces(
        self, user: User, permissions: PermissionService, limit: int = SPACE_LIMIT
    ) -> list[PatternSpace]:
        """Active spaces ``user`` may see whose name, key or description matches."""
        name_hit = self._like(Space.name)
        rows = (
            (
                await self.session.execute(
                    select(Space)
                    .where(
                        Space.status == SpaceStatus.active,
                        sa.or_(name_hit, self._like(Space.key), self._like(Space.description)),
                    )
                    .order_by(name_hit.desc(), sa.func.lower(Space.name))
                    .limit(_CANDIDATE_CAP)
                )
            )
            .scalars()
            .all()
        )
        found: list[Space] = []
        for space in rows:
            if Permission.view not in await permissions.effective_permissions(space, user):
                continue
            found.append(space)
            if len(found) >= limit:
                break
        ranges = await self.ranges([s.name for s in found] + [s.description or "" for s in found])
        return [
            PatternSpace(
                id=space.id,
                key=space.key,
                name=space.name,
                description=space.description or "",
                name_ranges=utf16_ranges(space.name, ranges[i]),
                description_ranges=utf16_ranges(space.description or "", ranges[len(found) + i]),
            )
            for i, space in enumerate(found)
        ]

    async def users(self, limit: int = USER_LIMIT) -> list[PatternUser]:
        """Active members whose name or username matches (their public profile only)."""
        rows = list(
            (
                await self.session.execute(
                    select(User)
                    .where(
                        User.is_active.is_(True),
                        sa.or_(
                            self._like(sa.func.coalesce(User.full_name, "")),
                            self._like(User.username),
                        ),
                    )
                    .order_by(sa.func.lower(sa.func.coalesce(User.full_name, User.username)))
                    .limit(limit)
                )
            )
            .scalars()
            .all()
        )
        ranges = await self.ranges([u.full_name or "" for u in rows] + [u.username for u in rows])
        return [
            PatternUser(
                id=member.id,
                username=member.username,
                full_name=member.full_name or "",
                avatar_url=member.avatar_url,
                avatar_content_type=member.avatar_content_type,
                avatar_crop=member.avatar_crop,
                avatar_updated_at=member.avatar_updated_at,
                name_ranges=utf16_ranges(member.full_name or "", ranges[i]),
                username_ranges=utf16_ranges(member.username, ranges[len(rows) + i]),
            )
            for i, member in enumerate(rows)
        ]


@dataclass(slots=True)
class PatternResults:
    """What an exact or regex search found; shaped like ``SearchResults`` for the API."""

    query: str
    mode: SearchMode
    pages: list[PatternPage]
    spaces: list[PatternSpace]
    users: list[PatternUser]
    #: More pages match than were listed.
    has_more: bool = False
    terms: list[str] = field(default_factory=list)


async def pattern_search(
    session: AsyncSession,
    query: str,
    user: User,
    limit: int,
    *,
    mode: SearchMode,
    case_sensitive: bool = False,
    whole_word: bool = False,
    scope: Literal["all", "pages"] = "all",
    space_key: str | None = None,
) -> PatternResults:
    """Pages, spaces and people matching ``query`` in ``mode`` that ``user`` may see.

    ``space_key`` keeps the search to one space (and then lists no spaces or people).
    """
    if not query.strip():
        return PatternResults(query=query, mode=mode, pages=[], spaces=[], users=[])
    search = PatternSearch(
        session,
        build_pattern(query, mode, case_sensitive=case_sensitive, whole_word=whole_word),
    )
    permissions = PermissionService(session)
    stmt = select(Space).where(Space.status == SpaceStatus.active)
    if space_key:
        stmt = stmt.where(sa.func.lower(Space.key) == space_key.lower())
    space_ids = [
        space.id
        for space in (await session.execute(stmt)).scalars().all()
        if Permission.view in await permissions.effective_permissions(space, user)
    ]
    listing_others = scope == "all" and not space_key

    async def work() -> PatternResults:
        pages, more = await search.pages(user, limit, space_ids, permissions)
        spaces = await search.spaces(user, permissions) if listing_others else []
        users = await search.users() if listing_others else []
        return PatternResults(
            query=query, mode=mode, pages=pages, spaces=spaces, users=users, has_more=more
        )

    return await search.run(work)
