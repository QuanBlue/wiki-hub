"""Shared FastAPI dependencies: database sessions and the current user."""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AuthenticationError, PermissionDeniedError
from app.core.security import decode_token_identity
from app.db.session import get_session_factory
from app.models.user import User
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import SessionService
from app.modules.permissions.service import PermissionService
from app.services.audit import ClientInfo

#: Name of the httpOnly cookie holding the access token. Cookies ignore the port
#: component, so a token set by the API on :8000 is also sent to the Next.js
#: server on :3000 - which is what lets the frontend middleware gate routes.
ACCESS_COOKIE_NAME = "wikihub_access"
#: Marks a browser that has signed in before; see ``create_device_token``.
DEVICE_COOKIE_NAME = "wikihub_device"


async def get_db() -> AsyncIterator[AsyncSession]:
    """One transaction per request: commit on success, roll back on any error."""
    async with get_session_factory()() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# `scope="function"` ends the dependency - and so runs the commit - before the
# response is sent. FastAPI's default ("request") runs it after, which let a
# client act on a 201 for a row that was not committed yet: `POST
# /confluence-imports/uploads` answered, the browser immediately asked for that
# archive's `upload-parts`, and got a 404 (visible on any server whose disk
# commits slower than the round trip). A failing commit now also surfaces as a
# 500 instead of vanishing after a success had already been reported.
DbSession = Annotated[AsyncSession, Depends(get_db, scope="function")]


def get_auth_service(session: DbSession) -> AuthService:
    """Actor-less service, for paths that only *verify* a token.

    Using this for a mutation would produce audit rows with no actor, so
    mutating endpoints must depend on :data:`ActingAuthServiceDep` instead.
    """
    return AuthService(session)


AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]


def get_client_info(request: Request) -> ClientInfo:
    return ClientInfo(
        ip=request.client.host if request.client else None,
        user_agent=request.headers.get("User-Agent"),
    )


ClientInfoDep = Annotated[ClientInfo, Depends(get_client_info)]


def _extract_token(request: Request) -> str | None:
    """Bearer header first (API clients), then the cookie (browser)."""
    header = request.headers.get("Authorization")
    if header:
        scheme, _, value = header.partition(" ")
        if scheme.lower() == "bearer" and value.strip():
            return value.strip()
    cookie = request.cookies.get(ACCESS_COOKIE_NAME)
    return cookie.strip() if cookie else None


def get_current_jti(request: Request) -> str | None:
    """Id of the session making this request, or ``None`` without a valid token."""
    token = _extract_token(request)
    if not token:
        return None
    try:
        return decode_token_identity(token).jti
    except AuthenticationError:
        return None


CurrentSessionId = Annotated[str | None, Depends(get_current_jti)]


async def get_impersonator(request: Request, service: AuthServiceDep) -> User | None:
    """The administrator behind an impersonated session, if there is one.

    Resolved from the signed ``act`` claim, then re-checked against the
    database: an administrator who has since been deactivated stops being able
    to act, and stops being credited in the audit trail as if they could.
    """
    token = _extract_token(request)
    if not token:
        return None
    identity = decode_token_identity(token)
    if identity.impersonator is None:
        return None
    try:
        return await service.get_active_user(identity.impersonator)
    except AuthenticationError:
        # The token names an administrator who is gone or disabled. Fail the
        # whole request rather than quietly degrading to an unattributed
        # session as the impersonated user.
        raise AuthenticationError(
            "The administrator behind this session is no longer active. Please sign in again."
        ) from None


Impersonator = Annotated[User | None, Depends(get_impersonator)]


async def get_current_user(request: Request, service: AuthServiceDep) -> User:
    token = _extract_token(request)
    if not token:
        raise AuthenticationError("Authentication is required.")
    identity = decode_token_identity(token)
    await SessionService(service.session).require_active(
        user_id=identity.subject, token_jti=identity.jti
    )
    return await service.get_active_user(identity.subject)


CurrentUser = Annotated[User, Depends(get_current_user)]


async def get_current_superuser(user: CurrentUser, session: DbSession) -> User:
    if not await PermissionService(session).is_system_admin(user):
        raise PermissionDeniedError("This action requires administrator privileges.")
    return user


CurrentSuperuser = Annotated[User, Depends(get_current_superuser)]


def get_acting_auth_service(
    session: DbSession,
    user: CurrentUser,
    client: ClientInfoDep,
    impersonator: Impersonator,
) -> AuthService:
    """Auth service bound to the caller, for every mutating endpoint.

    Binding the actor at construction rather than passing it per call is what
    makes audit coverage structural: a service method physically cannot record
    an anonymous mutation - nor an impersonated one that hides who was really
    driving it.
    """
    return AuthService(session, actor=user, client=client, impersonator=impersonator)


ActingAuthServiceDep = Annotated[AuthService, Depends(get_acting_auth_service)]


async def get_optional_user(request: Request, service: AuthServiceDep) -> User | None:
    """Current user when a valid token is present, ``None`` otherwise."""
    if not _extract_token(request):
        return None
    try:
        # Optional authentication must still honour server-side revocation.
        # Without this, a token invalidated by sign-out or a security response
        # could keep granting optional-user behaviour until its JWT expiry.
        return await get_current_user(request, service)
    except AuthenticationError:
        return None


OptionalUser = Annotated[User | None, Depends(get_optional_user)]
