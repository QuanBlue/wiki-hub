"""Authentication and user-account business rules.

Everything that decides *who may do what to an account* lives here, so the API
layer stays a thin translation of HTTP to domain calls and the same rules apply
to the seed script and future admin tooling.
"""

from __future__ import annotations

import math
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit
from app.core.exceptions import (
    AuthenticationError,
    BadRequestError,
    ConflictError,
    NotFoundError,
    PermissionDeniedError,
    RateLimitedError,
    ServiceUnavailableError,
)
from app.core.logging import get_logger
from app.core.security import hash_password, needs_rehash, verify_password
from app.models.audit import AuditAction
from app.models.permission import GlobalPermission
from app.models.user import User
from app.modules.admin_mail.crypto import CredentialUnreadableError
from app.modules.admin_mail.service import AdminMailService, is_deliverable_address
from app.modules.auth.sessions import SessionService
from app.modules.auth.totp import (
    EMAIL_OTP_MAX_ATTEMPTS,
    EMAIL_OTP_RESEND_COOLDOWN_SECONDS,
    EMAIL_OTP_TTL_SECONDS,
    build_otpauth_uri,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_email_otp,
    generate_recovery_codes,
    generate_totp_secret,
    hash_email_otp,
    hash_recovery_codes,
    mask_email,
    verify_and_consume_recovery_code,
    verify_email_otp_hash,
    verify_totp_code,
)
from app.modules.notifications.service import IMPERSONATION_NOTICE_KIND, notify
from app.repositories.user import UserRepository
from app.schemas.user import SelfProfileUpdate, UserCreate, UserUpdate
from app.services.audit import AuditService, ClientInfo

logger = get_logger(__name__)

#: Why the bootstrap administrator is immutable, phrased for the API consumer.
PROTECTED_ACCOUNT_MESSAGE = (
    "The built-in administrator account is protected: it cannot be modified, "
    "deactivated or deleted. This guarantees there is always a way back into "
    "the instance."
)

#: Fields worth recording in the audit trail when an account changes. An
#: explicit allowlist - `password_hash` must never appear in a diff.
#: `username` is included for `ensure_bootstrap_admin`'s sake: it is the only
#: write path in the app that can ever change it.
AUDITED_USER_FIELDS = (
    "username",
    "email",
    "full_name",
    "avatar_url",
    "bio",
    "pronouns",
    "profile_url",
    "social_links",
    "company",
    "status_emoji",
    "status_text",
    "status_expires_at",
    "welcome_effect",
    "welcome_message",
    "is_active",
    "is_superuser",
    "receive_admin_emails",
)


class AuthService:
    def __init__(
        self,
        session: AsyncSession,
        *,
        actor: User | None = None,
        client: ClientInfo | None = None,
        impersonator: User | None = None,
    ) -> None:
        self.session = session
        self.users = UserRepository(session)
        #: Who is performing the operation. Optional so the seed script and the
        #: token-verification path can build a service without one.
        self.actor = actor
        #: The administrator behind ``actor`` when this request runs under
        #: impersonation. Passed straight through to the audit trail.
        self.impersonator = impersonator
        self.audit = AuditService(session, actor=actor, client=client, impersonator=impersonator)

    # -- guards ------------------------------------------------------------
    @staticmethod
    def assert_mutable(user: User) -> None:
        """Reject any write against the protected bootstrap administrator."""
        if user.is_protected:
            raise PermissionDeniedError(PROTECTED_ACCOUNT_MESSAGE, code="account_protected")

    async def assert_peer_admin_editable(self, target: User) -> None:
        """Reject a write to another Administrator account unless the actor
        is the protected super administrator.

        An ordinary Administrator (``is_superuser``, not ``is_protected``)
        can manage every Member, but not a peer Administrator - only the
        one account this instance can never lock itself out of may touch
        those, the same way only it may touch a protected account at all.
        Without this, any Administrator could silently demote, deactivate,
        delete or reset the password of any other - including one senior to
        them - since ``manage_users`` alone does not otherwise distinguish
        between the two.

        Excludes the actor's own account: editing yourself is governed by
        the self-lock guards (``_assert_not_self``/``_assert_superuser_remains``)
        instead, not this one. Also excludes a system-level call with no
        actor at all (the seed script, a token-verification path), which
        this was never meant to constrain.

        An account can also hold administrator (or any other global) power
        through a group or an override, without ``is_superuser``. Someone
        with only ``manage_users`` must not take such an account over either -
        resetting its password would hand them power they do not hold.
        """
        if self.actor is None or self.actor.id == target.id:
            return
        if self.actor.is_protected:
            return
        if not target.is_superuser:
            from app.modules.permissions.service import PermissionService

            permissions = PermissionService(self.session)
            if await permissions.is_system_admin(self.actor):
                return
            held = set(await permissions.global_permissions(self.actor))
            if set(await permissions.global_permissions(target)) <= held:
                return
            raise PermissionDeniedError(
                "This account holds permissions you do not have, so only a System "
                "Administrator can modify it.",
                code="peer_admin_protected",
            )
        raise PermissionDeniedError(
            "Only the built-in super administrator can modify another "
            "administrator's account.",
            code="peer_admin_protected",
        )

    async def assert_actor_is_system_admin(self, action: str) -> None:
        """Reject `action` unless the actor is a system administrator.

        `manage_users` alone lets someone create, delete, reset the password
        of, and manage the group memberships of an ordinary Member - but it
        must never let them hand out (or take away) power they do not
        themselves hold. Both a Role change and a Global Access override are
        exactly that lever (an override can grant `system_admin` just as
        surely as flipping Role would), so both stay system-administrator-
        only here - the only way to gain either is to actually be promoted,
        never a side door through someone else's `manage_users` grant.

        Skipped when there is no actor at all (the seed script, a
        token-verification path) - this was never meant to constrain those.
        """
        if self.actor is None:
            return
        from app.modules.permissions.service import PermissionService

        if not await PermissionService(self.session).is_system_admin(self.actor):
            raise PermissionDeniedError(
                f"Only a System Administrator can {action}.",
                code="system_admin_required",
            )

    def _assert_not_self(self, target: User, *, code: str, message: str) -> None:
        """Block an action an administrator would regret performing on itself.

        409 rather than 403: the actor *does* have permission, but the end state
        they asked for would lock them out of the instance.
        """
        if self.actor is not None and self.actor.id == target.id:
            raise ConflictError(message, code=code)

    async def _assert_superuser_remains(self, target: User) -> None:
        """Refuse a change that would leave the instance with no active admin.

        The count includes the protected bootstrap account, so in a normally
        seeded instance this never fires - correctly, because that account
        genuinely is the way back in. It fires in the install where it matters:
        one where ``scripts.seed`` was never run.
        """
        if not (target.is_active and target.is_superuser):
            return  # This change cannot reduce the count.
        if await self.users.count_active_superusers() <= 1:
            raise ConflictError(
                "This is the only active administrator. Promote another account "
                "before removing this one.",
                code="last_superuser",
            )

    # -- authentication ----------------------------------------------------
    async def authenticate(
        self, identifier: str, password: str, *, accept_privacy: bool = False
    ) -> User:
        """Verify credentials and return the user.

        Unknown accounts and invalid credentials share one generic error. Once
        credentials have been verified, an inactive account receives a clear
        recovery message so its owner knows to contact an administrator.
        """
        invalid = AuthenticationError("Incorrect username or password.")

        user = await self.users.get_by_identifier(identifier)
        if user is None:
            # Still run a hash comparison so timing does not leak existence.
            verify_password(password, None)
            raise invalid

        if not verify_password(password, user.password_hash):
            logger.info("login_failed", username=user.username, reason="bad_password")
            raise invalid

        if not user.is_active:
            logger.info("login_failed", username=user.username, reason="inactive")
            raise AuthenticationError(
                "This account has been deactivated. Contact your workspace "
                "administrator to reactivate it.",
                code="account_inactive",
            )

        # Only reached with valid credentials, so this never reveals whether an
        # unknown account exists. Nothing is written until consent is given.
        if user.privacy_accepted_at is None and not accept_privacy:
            logger.info("login_refused", username=user.username, reason="privacy_consent")
            raise PermissionDeniedError(
                "You must accept the personal-data policy to sign in.",
                code="privacy_consent_required",
            )

        # Transparently upgrade the stored hash when Argon2 parameters change.
        if user.password_hash and needs_rehash(user.password_hash):
            user.password_hash = hash_password(password)

        now = datetime.now(UTC)
        if user.privacy_accepted_at is None:
            user.privacy_accepted_at = now
        user.last_login_at = now
        await self.session.flush()
        logger.info("login_succeeded", username=user.username)
        return user

    async def search_users(
        self,
        *,
        q: str | None = None,
        status: str | None = None,
        role: str | None = None,
        sort: str | None = None,
        order: str = "desc",
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[User], int]:
        """Filtered, paginated user listing. Returns ``(page, total)``."""
        users, total = await self.users.search(
            q=q, status=status, role=role, sort=sort, order=order, limit=limit, offset=offset
        )
        return list(users), total

    async def get_active_user(self, user_id: uuid.UUID) -> User:
        user = await self.users.get(user_id)
        if user is None or not user.is_active:
            raise AuthenticationError("Your account is no longer active.")
        return user

    # -- impersonation -----------------------------------------------------
    async def begin_impersonation(self, target_id: uuid.UUID) -> User:
        """Authorise an administrator to act as ``target_id``.

        Returns the target; minting the token is the API layer's job. Every
        refusal below is a rule that must not be relaxed casually:

        * **Superuser only.** Impersonation reads and writes everything the
          target can, so it is exactly as privileged as administration itself.
        * **Not the protected account.** That account is documented as
          unmodifiable and is the guaranteed way back into the instance;
          borrowing its identity would be a way around that promise.
        * **Not already impersonating.** A token can carry one actor, so a
          nested session would have no path back to the real human.
        * **Not yourself**, and not an inactive account - deactivation must
          actually keep someone out.
        """
        actor = self.actor
        if actor is None or not actor.is_superuser:
            raise PermissionDeniedError(
                "Impersonation requires administrator privileges.",
                code="impersonation_forbidden",
            )
        if self.impersonator is not None:
            raise ConflictError(
                "You are already viewing WikiHub as another user. Return to your own "
                "account before switching again.",
                code="impersonation_nested",
            )

        target = await self.users.get(target_id)
        if target is None:
            raise NotFoundError("User not found.")
        if target.id == actor.id:
            raise ConflictError(
                "You are already signed in as this account.", code="impersonation_self"
            )
        if target.is_protected:
            raise PermissionDeniedError(PROTECTED_ACCOUNT_MESSAGE, code="account_protected")
        if not actor.is_protected:
            # Acting as a peer administrator would turn every "only their own
            # account may do this" rule into something any administrator can do.
            from app.modules.permissions.service import PermissionService

            if await PermissionService(self.session).is_system_admin(target):
                raise PermissionDeniedError(
                    "Only the built-in super administrator can view WikiHub as another "
                    "administrator.",
                    code="peer_admin_protected",
                )
        if not target.is_active:
            raise ConflictError(
                f"{target.username} is deactivated. Activate the account before "
                "viewing WikiHub as this user.",
                code="user_inactive",
            )

        await self.audit.record(
            AuditAction.impersonation_started,
            entity_type="user",
            entity_id=target.id,
            entity_label=target.username,
            details={"target_is_superuser": target.is_superuser},
        )
        # The person is told an administrator used their account. The bell hides this
        # kind from the impersonated session itself (see NotificationService), so the
        # administrator cannot read it away before its owner sees it.
        await notify(self.session, target.id, IMPERSONATION_NOTICE_KIND, actor=actor)
        logger.info("impersonation_started", actor=actor.username, target=target.username)
        return target

    async def end_impersonation(self) -> User:
        """Hand the session back to the administrator behind it."""
        if self.impersonator is None:
            raise ConflictError(
                "This session is not impersonating anyone.", code="impersonation_absent"
            )

        # Re-read rather than trusting the token: an administrator whose account
        # was deactivated or deleted mid-session must not be handed a fresh
        # token for it.
        admin = await self.users.get(self.impersonator.id)
        if admin is None or not admin.is_active:
            raise AuthenticationError(
                "Your administrator account is no longer active. Please sign in again."
            )

        await self.audit.record(
            AuditAction.impersonation_stopped,
            entity_type="user",
            entity_id=self.actor.id if self.actor else None,
            entity_label=self.actor.username if self.actor else "",
        )
        logger.info("impersonation_stopped", actor=admin.username)
        return admin

    # -- account management ------------------------------------------------
    async def create_user(
        self,
        payload: UserCreate,
        *,
        is_protected: bool = False,
        audit_details: dict[str, object] | None = None,
    ) -> User:
        # Same rule as promoting an existing account (see
        # `assert_actor_is_system_admin`): a `manage_users`-only actor may
        # create new Members freely, but not mint a new Administrator - that
        # still takes an actual system administrator.
        if payload.is_superuser:
            await self.assert_actor_is_system_admin("create a new account as Administrator")
        if await self.users.get_by_username(payload.username):
            raise ConflictError(
                f"Username '{payload.username}' is already taken.", code="username_taken"
            )
        if await self.users.get_by_email(payload.email):
            raise ConflictError(
                f"E-mail '{payload.email}' is already registered.", code="email_taken"
            )

        user = User(
            username=payload.username.strip(),
            email=str(payload.email).strip().lower(),
            full_name=payload.full_name.strip(),
            password_hash=hash_password(payload.password),
            is_active=True,
            is_superuser=payload.is_superuser or is_protected,
            is_protected=is_protected,
            receive_admin_emails=payload.receive_admin_emails,
        )
        self.users.add(user)
        await self.session.flush()
        logger.info("user_created", username=user.username, protected=is_protected)
        details: dict[str, object] = {
            "email": user.email,
            "full_name": user.full_name,
            "is_superuser": user.is_superuser,
            "protected": is_protected,
            "source": "manual",
        }
        if audit_details:
            details.update(audit_details)
        await self.audit.record(
            AuditAction.user_created,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
            details=details,
        )
        return user

    async def update_user(self, user_id: uuid.UUID, payload: UserUpdate) -> User:
        user = await self.users.get(user_id)
        if user is None:
            raise NotFoundError("User not found.")

        data = payload.model_dump(exclude_unset=True)

        # The protected account is immutable for structural/identity changes
        # (role, status, deletion, demotion, username, overrides). Toggling email
        # notification preference (`receive_admin_emails`) alone is permitted for
        # administrators (including the protected bootstrap administrator) so that
        # executive/supervisor accounts can opt out of notification emails.
        structural_keys = set(data.keys()) - {"receive_admin_emails"}
        if structural_keys:
            self.assert_mutable(user)
            await self.assert_peer_admin_editable(user)
        if "receive_admin_emails" in data:
            await self.assert_actor_is_system_admin(
                "change administrator email notification preferences"
            )

        # Both a Role change and a Global Access override can hand out power
        # the actor may not themselves hold (an override can grant
        # `system_admin` just as surely as flipping Role would) - see
        # `assert_actor_is_system_admin`. Checked before anything else below,
        # including the self-lock guards, so a `manage_users`-only actor
        # never gets a misleading "you'd lock yourself out" message for an
        # action they were never allowed to attempt in the first place.
        if data.get("is_superuser") is not None:
            await self.assert_actor_is_system_admin("change a user's Administrator role")
        if data.get("global_permission_overrides"):
            await self.assert_actor_is_system_admin(
                "change a user's Global Access permissions"
            )
            self._assert_not_self(
                user,
                code="self_permission_change",
                message="You cannot change your own Global Access overrides.",
            )
        if "welcome_effect" in data or "welcome_message" in data:
            await self.assert_actor_is_system_admin(
                "change a user's welcome effect"
            )

        # Guard the two ways an administrator can lock themselves out, before
        # anything is mutated.
        if data.get("is_active") is False:
            self._assert_not_self(
                user,
                code="self_deactivation",
                message="You cannot deactivate your own account.",
            )
            await self._assert_superuser_remains(user)
            from app.modules.permissions.service import PermissionService

            await PermissionService(self.session).assert_user_can_be_removed(user)
        if data.get("is_superuser") is False:
            self._assert_not_self(
                user,
                code="self_demotion",
                message="You cannot remove your own administrator role.",
            )
            await self._assert_superuser_remains(user)

        before = {field: getattr(user, field, None) for field in AUDITED_USER_FIELDS}
        if "email" in data and data["email"] is not None:
            email = str(data["email"]).strip().lower()
            existing = await self.users.get_by_email(email)
            if existing and existing.id != user.id:
                raise ConflictError(f"E-mail '{email}' is already registered.", code="email_taken")
            if user.email != email:
                self._clear_email_otp(user, clear_sent_at=True)
            user.email = email
        if data.get("full_name") is not None:
            user.full_name = str(data["full_name"]).strip()
        if data.get("is_active") is not None:
            user.is_active = bool(data["is_active"])
        if data.get("is_superuser") is not None:
            user.is_superuser = bool(data["is_superuser"])
        if "receive_admin_emails" in data and data["receive_admin_emails"] is not None:
            user.receive_admin_emails = bool(data["receive_admin_emails"])
        if "welcome_effect" in data and data["welcome_effect"] is not None:
            user.welcome_effect = str(data["welcome_effect"])
            if not user.welcome_effect and "welcome_message" not in data:
                user.welcome_message = ""
        if "welcome_message" in data:
            user.welcome_message = (
                str(data["welcome_message"]).strip() if data["welcome_message"] else ""
            )

        overrides = data.get("global_permission_overrides")
        changed_overrides: dict[GlobalPermission, bool | None] = {}
        if overrides:
            from app.modules.permissions.service import PermissionService

            changed_overrides = await PermissionService(
                self.session
            ).set_user_permission_overrides(user, overrides)

        await self.session.flush()

        after = {field: getattr(user, field, None) for field in AUDITED_USER_FIELDS}
        diff = AuditService.changes(before, after, AUDITED_USER_FIELDS)

        # Emit the specific intent alongside the generic update, so the log can
        # be filtered by "who was deactivated" without diffing every row.
        if "is_active" in diff:
            await self.audit.record(
                AuditAction.user_activated if user.is_active else AuditAction.user_deactivated,
                entity_type="user",
                entity_id=user.id,
                entity_label=user.username,
            )
        # Tell the person, in their own bell, about what changed for them.
        if "is_active" in diff and user.is_active:
            await notify(self.session, user.id, "account_enabled", actor=self.actor)
        if "is_superuser" in diff:
            await notify(
                self.session,
                user.id,
                "role_changed",
                params={"role": "admin" if user.is_superuser else "member"},
                actor=self.actor,
            )
        if changed_overrides:
            await notify(self.session, user.id, "global_permissions_changed", actor=self.actor)
        if "is_superuser" in diff:
            await self.audit.record(
                AuditAction.user_role_changed,
                entity_type="user",
                entity_id=user.id,
                entity_label=user.username,
                details={"is_superuser": user.is_superuser},
            )
        if changed_overrides:
            await self.audit.record(
                AuditAction.user_permissions_changed,
                entity_type="user",
                entity_id=user.id,
                entity_label=user.username,
                details={"overrides": {k.value: v for k, v in changed_overrides.items()}},
            )
        if diff:
            await self.audit.record(
                AuditAction.user_updated,
                entity_type="user",
                entity_id=user.id,
                entity_label=user.username,
                details={"changes": diff},
            )
        return user

    async def update_own_profile(self, user_id: uuid.UUID, payload: SelfProfileUpdate) -> User:
        """Change presentation and contact fields for the signed-in account.

        This deliberately does not call ``assert_mutable``: a protected account
        must remain impossible to disable, delete, rename or demote, but its
        owner may update profile details.
        """
        user = await self.users.get(user_id)
        if user is None:
            raise NotFoundError("User not found.")
        if self.actor is None or self.actor.id != user.id:
            raise PermissionDeniedError(
                "You can only edit your own profile.", code="profile_forbidden"
            )

        data = payload.model_dump(exclude_unset=True)
        before = {field: getattr(user, field, None) for field in AUDITED_USER_FIELDS}
        if "email" in data and data["email"] is not None:
            email = str(data["email"]).strip().lower()
            existing = await self.users.get_by_email(email)
            if existing and existing.id != user.id:
                raise ConflictError(f"E-mail '{email}' is already registered.", code="email_taken")
            if user.email != email:
                self._clear_email_otp(user, clear_sent_at=True)
            user.email = email
        if "full_name" in data and data["full_name"] is not None:
            user.full_name = str(data["full_name"]).strip()
        if "avatar_url" in data:
            user.avatar_url = str(data["avatar_url"]) if data["avatar_url"] else None
        for field in ("bio", "pronouns", "profile_url", "company"):
            if field in data:
                setattr(user, field, str(data[field]).strip() if data[field] else "")
        if data.get("clear_status"):
            user.status_emoji = ""
            user.status_text = ""
            user.status_expires_at = None
        elif (
            "status_emoji" in data
            or "status_text" in data
            or "status_expires_at" in data
        ):
            if "status_emoji" in data:
                user.status_emoji = (
                    str(data["status_emoji"]).strip() if data["status_emoji"] else ""
                )
            if "status_text" in data:
                user.status_text = (
                    str(data["status_text"]).strip() if data["status_text"] else ""
                )
            if not user.status_emoji and not user.status_text:
                user.status_expires_at = None
            elif "status_expires_at" in data:
                user.status_expires_at = data["status_expires_at"]
            else:
                user.status_expires_at = datetime.now(UTC) + timedelta(hours=24)
        if "social_links" in data and data["social_links"] is not None:
            user.social_links = [
                str(link).strip() for link in data["social_links"] if str(link).strip()
            ]
        if "receive_admin_emails" in data and data["receive_admin_emails"] is not None:
            user.receive_admin_emails = bool(data["receive_admin_emails"])
        if "welcome_effect" in data or "welcome_message" in data:
            from app.models.permission import GlobalPermission
            from app.modules.permissions.service import PermissionService

            if not await PermissionService(self.session).has_global(
                user, GlobalPermission.customize_profile_welcome
            ):
                raise PermissionDeniedError(
                    "You do not have permission to customize your welcome effect.",
                    code="welcome_effect_forbidden",
                )
            if "welcome_effect" in data and data["welcome_effect"] is not None:
                user.welcome_effect = str(data["welcome_effect"])
                if not user.welcome_effect and "welcome_message" not in data:
                    user.welcome_message = ""
            if "welcome_message" in data:
                user.welcome_message = (
                    str(data["welcome_message"]).strip() if data["welcome_message"] else ""
                )

        await self.session.flush()
        after = {field: getattr(user, field, None) for field in AUDITED_USER_FIELDS}
        diff = AuditService.changes(before, after, AUDITED_USER_FIELDS)
        if diff:
            await self.audit.record(
                AuditAction.user_updated,
                entity_type="user",
                entity_id=user.id,
                entity_label=user.username,
                details={"changes": diff},
            )
        return user

    async def change_password(
        self,
        user_id: uuid.UUID,
        current_password: str,
        new_password: str,
        *,
        current_jti: str | None = None,
    ) -> User:
        """Change a password knowing the old one, and sign out everywhere else.

        ``current_jti`` is the session making the request; it stays signed in.
        """
        user = await self.users.get(user_id)
        if user is None:
            raise NotFoundError("User not found.")

        # Checked before the current-password comparison so the protected
        # account gives the same answer regardless of what was submitted.
        if user.is_protected and (self.actor is None or self.actor.id != user.id):
            self.assert_mutable(user)

        if not verify_password(current_password, user.password_hash):
            raise AuthenticationError("Your current password is incorrect.")

        user.password_hash = hash_password(new_password)
        await self.session.flush()
        # Changing a password is how someone locks out whoever knew the old one.
        await SessionService(self.session).revoke_for_credential_change(
            user_id=user.id, keep_jti=current_jti
        )
        logger.info("password_changed", username=user.username)
        await self.audit.record(
            AuditAction.user_password_changed,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
            details={"email": user.email, "self_service": True},
        )
        return user

    async def reset_password(
        self,
        user_id: uuid.UUID,
        new_password: str,
        *,
        audit_details: dict[str, object] | None = None,
        current_jti: str | None = None,
    ) -> User:
        """Set a user's password without knowing the old one (administrator).

        This is the recovery path for a forgotten password, and the only way to
        give a sign-in credential to an account restored from a backup that was
        exported without credentials.

        The protected bootstrap administrator is excluded like every other write
        path - its password is fixed at creation by design.
        """
        user = await self.users.get(user_id)
        if user is None:
            raise NotFoundError("User not found.")

        self.assert_mutable(user)
        await self.assert_peer_admin_editable(user)

        user.password_hash = hash_password(new_password)
        await self.session.flush()
        # The recovery path for a compromised account has to end the sessions
        # opened with the old password. Only an administrator resetting their own
        # account keeps the one session they are using.
        own_account = self.actor is not None and self.actor.id == user.id
        await SessionService(self.session).revoke_for_credential_change(
            user_id=user.id, keep_jti=current_jti if own_account else None
        )
        logger.info("password_reset", username=user.username)
        # An administrator changing it for them is worth a line in their bell
        # (a person resetting their own is not - `notify` skips that).
        await notify(self.session, user.id, "password_reset_by_admin", actor=self.actor)
        details: dict[str, object] = {
            "email": user.email,
            "self_service": bool(self.actor and self.actor.id == user.id),
            "source": "manual",
        }
        if audit_details:
            details.update(audit_details)
        await self.audit.record(
            AuditAction.user_password_reset,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
            # The password itself is never recorded, here or anywhere.
            details=details,
        )
        return user

    # -- two-factor authentication (TOTP) ----------------------------------
    async def begin_2fa_setup(self, user: User, *, issuer: str) -> tuple[str, str]:
        """Generate and persist an encrypted pending TOTP secret for ``user``."""
        if user.totp_enabled:
            raise ConflictError(
                "Two-factor authentication is already enabled.",
                code="2fa_already_enabled",
            )
        secret = generate_totp_secret()
        user.totp_pending_secret_encrypted = encrypt_totp_secret(secret)
        await self.session.flush()
        account_label = user.email or user.username
        return secret, build_otpauth_uri(secret, account_label, issuer)

    async def begin_2fa_reconfigure(
        self, user: User, *, password: str, code: str, issuer: str
    ) -> tuple[str, str]:
        """Verify current password + TOTP/recovery code and stage a new pending TOTP secret.

        The existing TOTP secret stays active until :meth:`confirm_2fa_setup`
        succeeds so cancelling mid-way never leaves the account unprotected or
        locked out.
        """
        if not user.totp_enabled or not user.totp_secret_encrypted:
            raise ConflictError(
                "Two-factor authentication is not enabled.",
                code="2fa_not_enabled",
            )
        if not verify_password(password, user.password_hash):
            raise AuthenticationError("Your current password is incorrect.")

        try:
            current_secret: str | None = decrypt_totp_secret(user.totp_secret_encrypted)
        except CredentialUnreadableError:
            current_secret = None

        code_valid = current_secret is not None and verify_totp_code(current_secret, code)
        if not code_valid:
            matched, remaining = verify_and_consume_recovery_code(
                code, list(user.totp_recovery_codes or [])
            )
            if matched:
                user.totp_recovery_codes = remaining
                code_valid = True
        if not code_valid:
            raise AuthenticationError("Invalid verification code.", code="2fa_invalid_code")

        secret = generate_totp_secret()
        user.totp_pending_secret_encrypted = encrypt_totp_secret(secret)
        await self.session.flush()
        account_label = user.email or user.username
        return secret, build_otpauth_uri(secret, account_label, issuer)

    async def confirm_2fa_setup(self, user: User, code: str) -> list[str]:
        """Verify ``code`` against the pending secret, enable/rotate 2FA, and return codes."""
        reconfiguring = bool(user.totp_enabled and user.totp_pending_secret_encrypted)
        if user.totp_enabled and not reconfiguring:
            raise ConflictError(
                "Two-factor authentication is already enabled.",
                code="2fa_already_enabled",
            )
        if not user.totp_pending_secret_encrypted:
            raise BadRequestError(
                "No pending two-factor setup found. Start setup again.",
                code="2fa_setup_not_started",
            )
        try:
            secret = decrypt_totp_secret(user.totp_pending_secret_encrypted)
        except CredentialUnreadableError as exc:
            raise BadRequestError(
                "Pending two-factor setup could not be read. Start setup again.",
                code="2fa_setup_unreadable",
            ) from exc

        if not verify_totp_code(secret, code):
            raise AuthenticationError("Invalid verification code.", code="2fa_invalid_code")

        recovery_codes = generate_recovery_codes()
        user.totp_secret_encrypted = user.totp_pending_secret_encrypted
        user.totp_pending_secret_encrypted = None
        user.totp_enabled = True
        user.totp_enabled_at = datetime.now(UTC)
        user.totp_recovery_codes = hash_recovery_codes(recovery_codes)
        await self.session.flush()
        logger.info("two_factor_enabled", username=user.username, reconfigured=reconfiguring)
        await self.audit.record(
            AuditAction.two_factor_enabled,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
            details={"reconfigured": True} if reconfiguring else None,
        )
        return recovery_codes

    @staticmethod
    def _clear_email_otp(user: User, *, clear_sent_at: bool = True) -> None:
        user.totp_email_otp_hash = None
        user.totp_email_otp_expires_at = None
        user.totp_email_otp_attempts = 0
        if clear_sent_at:
            user.totp_email_otp_sent_at = None

    @staticmethod
    def _normalize_utc(dt: datetime) -> datetime:
        return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt

    async def request_2fa_email_otp(
        self,
        user: User,
        *,
        mail_service: AdminMailService,
        client_ip: str | None = None,
    ) -> tuple[str, int, int]:
        """Generate, email, and persist a one-time 2FA verification code."""
        if not user.totp_enabled or not user.totp_secret_encrypted:
            raise AuthenticationError(
                "Two-factor authentication is not enabled for this account.",
                code="2fa_not_enabled",
            )
        if not is_deliverable_address(user.email):
            raise BadRequestError(
                "Your account does not have a valid email address configured.",
                code="2fa_email_not_configured",
            )

        now = datetime.now(UTC)
        sent_at = getattr(user, "totp_email_otp_sent_at", None)
        if sent_at is not None:
            elapsed = (now - self._normalize_utc(sent_at)).total_seconds()
            if elapsed < EMAIL_OTP_RESEND_COOLDOWN_SECONDS:
                remaining = max(1, math.ceil(EMAIL_OTP_RESEND_COOLDOWN_SECONDS - elapsed))
                raise RateLimitedError(
                    f"Please wait {remaining} seconds before requesting another email code.",
                    code="2fa_email_otp_cooldown",
                    details={"retry_after_seconds": remaining},
                )

        if not await mail_service.has_working_mailboxes():
            raise ServiceUnavailableError(
                "Email delivery is not configured for this workspace.",
                code="2fa_email_unavailable",
            )

        code = generate_email_otp()
        otp_hash = hash_email_otp(user.id, code)
        result = await mail_service.send_2fa_email_otp(
            to_user=user,
            code=code,
            expires_minutes=EMAIL_OTP_TTL_SECONDS // 60,
            ip_address=client_ip,
        )
        if not result.email_sent:
            # Persist the failed AdminMailLog and mailbox health update before
            # the request dependency rolls back on the raised exception.
            await self.session.flush()
            await self.session.commit()
            raise ServiceUnavailableError(
                "Could not send the verification email. Please try again or use your "
                "authenticator app or a recovery code.",
                code="2fa_email_send_failed",
            )

        user.totp_email_otp_hash = otp_hash
        user.totp_email_otp_expires_at = now + timedelta(seconds=EMAIL_OTP_TTL_SECONDS)
        user.totp_email_otp_sent_at = now
        user.totp_email_otp_attempts = 0
        await self.session.flush()
        return (
            mask_email(user.email),
            EMAIL_OTP_TTL_SECONDS,
            EMAIL_OTP_RESEND_COOLDOWN_SECONDS,
        )

    async def verify_2fa_login(
        self,
        user: User,
        code: str,
        *,
        method: str | None = None,
    ) -> None:
        """Verify a TOTP, email OTP, or recovery code during login."""
        if not user.totp_enabled or not user.totp_secret_encrypted:
            raise AuthenticationError(
                "Two-factor authentication is not enabled for this account.",
                code="2fa_not_enabled",
            )

        if method == "email":
            otp_hash = getattr(user, "totp_email_otp_hash", None)
            expires_at = getattr(user, "totp_email_otp_expires_at", None)
            attempts = int(getattr(user, "totp_email_otp_attempts", 0) or 0)
            if not otp_hash or not expires_at:
                raise AuthenticationError(
                    "No email verification code is active. Request a new code.",
                    code="2fa_email_otp_missing",
                )
            if self._normalize_utc(expires_at) <= datetime.now(UTC):
                self._clear_email_otp(user, clear_sent_at=False)
                await self.session.flush()
                await self.session.commit()
                raise AuthenticationError(
                    "Your email verification code has expired. Request a new code.",
                    code="2fa_email_otp_expired",
                )
            if attempts >= EMAIL_OTP_MAX_ATTEMPTS:
                self._clear_email_otp(user, clear_sent_at=False)
                await self.session.flush()
                await self.session.commit()
                raise AuthenticationError(
                    "Too many incorrect email verification codes. Request a new code.",
                    code="2fa_email_otp_attempts_exceeded",
                )
            if verify_email_otp_hash(user.id, code, otp_hash):
                self._clear_email_otp(user, clear_sent_at=True)
                await self.session.flush()
                logger.info("two_factor_email_otp_used", username=user.username)
                await self.audit.record(
                    AuditAction.two_factor_email_otp_used,
                    entity_type="user",
                    entity_id=user.id,
                    entity_label=user.username,
                    details={"masked_email": mask_email(user.email)},
                )
                return

            attempts += 1
            user.totp_email_otp_attempts = attempts
            if attempts >= EMAIL_OTP_MAX_ATTEMPTS:
                user.totp_email_otp_hash = None
                user.totp_email_otp_expires_at = None
                await self.session.flush()
                await self.session.commit()
                raise AuthenticationError(
                    "Too many incorrect email verification codes. Request a new code.",
                    code="2fa_email_otp_attempts_exceeded",
                )
            await self.session.flush()
            await self.session.commit()
            raise AuthenticationError("Invalid verification code.", code="2fa_invalid_code")

        try:
            secret = decrypt_totp_secret(user.totp_secret_encrypted)
        except CredentialUnreadableError as exc:
            raise AuthenticationError(
                "Stored two-factor secret cannot be read. Contact an administrator to reset 2FA.",
                code="2fa_secret_unreadable",
            ) from exc

        if method != "recovery" and verify_totp_code(secret, code):
            # A code stays valid for about 90 seconds; without this, one read over
            # someone's shoulder could be used again within that time.
            digits = "".join(ch for ch in code if ch.isdigit())
            if not await rate_limit.claim_once(f"totp-used:{user.id}:{digits}", 180):
                raise AuthenticationError(
                    "This code has already been used. Wait for the next one.",
                    code="2fa_invalid_code",
                )
            if (
                getattr(user, "totp_email_otp_hash", None) is not None
                or getattr(user, "totp_email_otp_sent_at", None) is not None
            ):
                self._clear_email_otp(user, clear_sent_at=True)
                await self.session.flush()
            return

        if method != "totp":
            matched, remaining = verify_and_consume_recovery_code(
                code, list(user.totp_recovery_codes or [])
            )
            if matched:
                user.totp_recovery_codes = remaining
                self._clear_email_otp(user, clear_sent_at=True)
                await self.session.flush()
                logger.info(
                    "two_factor_recovery_used",
                    username=user.username,
                    remaining_codes=len(remaining),
                )
                await self.audit.record(
                    AuditAction.two_factor_recovery_used,
                    entity_type="user",
                    entity_id=user.id,
                    entity_label=user.username,
                    details={"remaining_codes": len(remaining)},
                )
                return

        raise AuthenticationError("Invalid verification code.", code="2fa_invalid_code")

    async def disable_2fa(
        self,
        user: User,
        *,
        password: str,
        code: str,
        enforced: bool,
    ) -> User:
        """Disable 2FA for ``user`` after verifying password and TOTP/recovery code."""
        if enforced:
            raise PermissionDeniedError(
                "Two-factor authentication is required by workspace policy and cannot be disabled.",
                code="2fa_enforced",
            )
        if not user.totp_enabled or not user.totp_secret_encrypted:
            raise ConflictError(
                "Two-factor authentication is not enabled.",
                code="2fa_not_enabled",
            )
        if not verify_password(password, user.password_hash):
            raise AuthenticationError("Your current password is incorrect.")

        try:
            secret: str | None = decrypt_totp_secret(user.totp_secret_encrypted)
        except CredentialUnreadableError:
            secret = None

        code_valid = secret is not None and verify_totp_code(secret, code)
        if not code_valid:
            code_valid, _ = verify_and_consume_recovery_code(
                code, list(user.totp_recovery_codes or [])
            )
        if not code_valid:
            raise AuthenticationError("Invalid verification code.", code="2fa_invalid_code")

        user.totp_secret_encrypted = None
        user.totp_pending_secret_encrypted = None
        user.totp_enabled = False
        user.totp_enabled_at = None
        user.totp_recovery_codes = []
        self._clear_email_otp(user, clear_sent_at=True)
        await self.session.flush()
        logger.info("two_factor_disabled", username=user.username)
        await self.audit.record(
            AuditAction.two_factor_disabled,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
        )
        return user

    async def regenerate_recovery_codes(
        self, user: User, *, password: str, code: str
    ) -> list[str]:
        """Replace ``user``'s 10 recovery codes after verifying password + current TOTP code."""
        if not user.totp_enabled or not user.totp_secret_encrypted:
            raise ConflictError(
                "Two-factor authentication is not enabled.",
                code="2fa_not_enabled",
            )
        if not verify_password(password, user.password_hash):
            raise AuthenticationError("Your current password is incorrect.")

        try:
            secret = decrypt_totp_secret(user.totp_secret_encrypted)
        except CredentialUnreadableError as exc:
            raise AuthenticationError(
                "Stored two-factor secret cannot be read. Contact an administrator to reset 2FA.",
                code="2fa_secret_unreadable",
            ) from exc

        if not verify_totp_code(secret, code):
            raise AuthenticationError("Invalid verification code.", code="2fa_invalid_code")

        recovery_codes = generate_recovery_codes()
        user.totp_recovery_codes = hash_recovery_codes(recovery_codes)
        await self.session.flush()
        logger.info("two_factor_recovery_regenerated", username=user.username)
        return recovery_codes

    async def reset_2fa(self, user_id: uuid.UUID) -> User:
        """Clear a user's 2FA configuration (administrator recovery path)."""
        user = await self.users.get(user_id)
        if user is None:
            raise NotFoundError("User not found.")

        self.assert_mutable(user)
        await self.assert_peer_admin_editable(user)

        user.totp_secret_encrypted = None
        user.totp_pending_secret_encrypted = None
        user.totp_enabled = False
        user.totp_enabled_at = None
        user.totp_recovery_codes = []
        self._clear_email_otp(user, clear_sent_at=True)
        await self.session.flush()
        logger.info("two_factor_reset", username=user.username)
        await self.audit.record(
            AuditAction.two_factor_reset,
            entity_type="user",
            entity_id=user.id,
            entity_label=user.username,
        )
        return user

    async def delete_user(self, user_id: uuid.UUID) -> None:
        user = await self.users.get(user_id)
        if user is None:
            raise NotFoundError("User not found.")

        self.assert_mutable(user)
        await self.assert_peer_admin_editable(user)
        self._assert_not_self(
            user,
            code="self_deletion",
            message="You cannot delete your own account.",
        )
        await self._assert_superuser_remains(user)
        from app.modules.permissions.service import PermissionService

        await PermissionService(self.session).assert_user_can_be_removed(user)

        # Captured before the row goes away: the audit entry has to outlive it.
        username, user_uuid = user.username, user.id

        await self.session.delete(user)
        await self.session.flush()
        logger.info("user_deleted", username=username)
        await self.audit.record(
            AuditAction.user_deleted,
            entity_type="user",
            entity_id=user_uuid,
            entity_label=username,
        )

    # -- bootstrap ---------------------------------------------------------
    async def ensure_bootstrap_admin(
        self, username: str, password: str, email: str, full_name: str
    ) -> tuple[User, bool, bool, bool]:
        """Create the protected superadmin if it does not exist yet, and keep
        its whole identity in sync with .env on every restart.

        Idempotent: returns ``(user, created, password_rotated, profile_changed)``.
        An existing protected account has its username/email/full_name
        resynced to whatever ``WIKIHUB_ADMIN_*`` is currently configured, and
        its password re-hashed whenever it no longer matches. This is
        deliberate: the whole point of a *protected* account - no other write
        path in the app can rename it, change its e-mail, or touch its
        password (see ``TestProtectedAccountIsImmutable`` /
        ``TestBootstrapAdmin``) - is that its entire identity can still be
        fixed by editing .env and restarting, with no DB access needed.
        Re-seeding with unchanged values every normal restart is still a true
        no-op: nothing is rewritten, nothing is logged.

        A username or e-mail that would collide with a *different* account is
        left untouched rather than failing the whole bootstrap; a warning is
        logged so the clash is visible without ever blocking startup.
        """
        existing = await self.users.get_protected()
        if existing is not None:
            before = {field: getattr(existing, field, None) for field in AUDITED_USER_FIELDS}

            new_username = username.strip()
            if new_username and new_username.lower() != existing.username.lower():
                clash = await self.users.get_by_username(new_username)
                if clash is not None and clash.id != existing.id:
                    logger.warning(
                        "bootstrap_admin_username_clash",
                        wanted=new_username,
                        kept=existing.username,
                    )
                else:
                    existing.username = new_username

            new_email = email.strip().lower()
            if new_email and new_email != existing.email.lower():
                clash = await self.users.get_by_email(new_email)
                if clash is not None and clash.id != existing.id:
                    logger.warning(
                        "bootstrap_admin_email_clash", wanted=new_email, kept=existing.email
                    )
                else:
                    existing.email = new_email

            new_full_name = full_name.strip()
            if new_full_name and new_full_name != existing.full_name:
                existing.full_name = new_full_name

            rotated = False
            if not verify_password(password, existing.password_hash):
                existing.password_hash = hash_password(password)
                rotated = True

            after = {field: getattr(existing, field, None) for field in AUDITED_USER_FIELDS}
            diff = AuditService.changes(before, after, AUDITED_USER_FIELDS)

            if diff or rotated:
                await self.session.flush()
                if rotated:
                    await SessionService(self.session).revoke_for_credential_change(
                        user_id=existing.id
                    )
                logger.info(
                    "bootstrap_admin_synced",
                    username=existing.username,
                    changed_fields=sorted(diff),
                    password_rotated=rotated,
                )
                # No HTTP actor exists at seed time - AuditService already
                # falls back to "system" for that, which is exactly right
                # here: this happens because a WIKIHUB_ADMIN_* value changed,
                # not because anyone signed in and edited a profile.
                if diff:
                    await self.audit.record(
                        AuditAction.user_updated,
                        entity_type="user",
                        entity_id=existing.id,
                        entity_label=existing.username,
                        details={
                            "changes": diff,
                            "source": "bootstrap admin synced from configuration",
                        },
                    )
                if rotated:
                    await self.audit.record(
                        AuditAction.user_password_reset,
                        entity_type="user",
                        entity_id=existing.id,
                        entity_label=existing.username,
                        details={"reason": "bootstrap admin password rotated from configuration"},
                    )
            return existing, False, rotated, bool(diff)

        # A non-protected account may already own the username (e.g. an older
        # install); promote it rather than failing the whole bootstrap. Its
        # password is left alone - unlike the protected-account path above,
        # this account was not necessarily meant to be the admin credential.
        clash = await self.users.get_by_username(username)
        if clash is not None:
            clash.is_protected = True
            clash.is_superuser = True
            clash.is_active = True
            await self.session.flush()
            logger.info("bootstrap_admin_promoted", username=clash.username)
            return clash, False, False, False

        # Built directly rather than through UserCreate: the bootstrap address is
        # an internal one (``admin@wikihub.local``) and must not be subject to
        # public e-mail deliverability rules.
        user = User(
            username=username.strip(),
            email=email.strip().lower(),
            full_name=full_name.strip(),
            password_hash=hash_password(password),
            is_active=True,
            is_superuser=True,
            is_protected=True,
        )
        self.users.add(user)
        await self.session.flush()
        logger.info("bootstrap_admin_created", username=user.username)
        return user, True, False, False
