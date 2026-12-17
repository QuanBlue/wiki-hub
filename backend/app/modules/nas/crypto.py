"""Reversible encryption for the NAS passwords people save.

Same scheme as the admin-mail mailbox passwords (``admin_mail/crypto.py``): a
password that has to be *presented* to an SMB server cannot be hashed, so it is
encrypted with ``WIKIHUB_NAS_ENCRYPTION_KEY`` or, when that is blank, a key
derived from ``WIKIHUB_SECRET_KEY`` with HKDF under its own label - a leaked
mailbox key therefore does not also open the NAS passwords.
"""

from __future__ import annotations

import base64

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.core.config import settings

_PREFIX = "v1:"
_HKDF_INFO = b"wikihub-nas-credentials-v1"


class CredentialUnreadableError(Exception):
    """A stored password cannot be decrypted (wrong or rotated key)."""


def _fernet() -> Fernet:
    configured = settings.nas_encryption_key.strip()
    if configured:
        return Fernet(configured.encode())
    derived = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=None,
        info=_HKDF_INFO,
    ).derive(settings.secret_key.encode())
    return Fernet(base64.urlsafe_b64encode(derived))


def encrypt_password(password: str) -> str:
    return _PREFIX + _fernet().encrypt(password.encode()).decode()


def decrypt_password(token: str) -> str:
    if not token.startswith(_PREFIX):
        raise CredentialUnreadableError("Unrecognised stored password format.")
    try:
        return _fernet().decrypt(token[len(_PREFIX) :].encode()).decode()
    except (InvalidToken, ValueError) as exc:
        raise CredentialUnreadableError(
            "The saved NAS password could not be decrypted; enter it again."
        ) from exc
