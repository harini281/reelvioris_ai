import base64
import hashlib
import hmac
import re
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken

from .config import settings

_ph = PasswordHasher()  # Argon2id with library defaults
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[A-Za-z]{2,}$")
COMMON = {"password", "password1", "123456789", "1234567890", "qwerty123", "reelforge", "letmein123", "iloveyou1"}


def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(hash_: str | None, pw: str) -> bool:
    if not hash_:
        return False
    try:
        return _ph.verify(hash_, pw)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


DUMMY_HASH = _ph.hash("timing-equaliser-not-a-real-password")


def password_problems(pw: str, email: str = "", name: str = "") -> list[str]:
    p = []
    if len(pw) < 10:
        p.append("Use at least 10 characters.")
    if len(pw) > 128:
        p.append("Use at most 128 characters.")
    if pw.lower() in COMMON:
        p.append("This password is too common.")
    local = email.split("@")[0].lower()
    if local and len(local) > 3 and local in pw.lower():
        p.append("Do not include your email name in the password.")
    if sum(bool(re.search(r, pw)) for r in [r"[a-z]", r"[A-Z]", r"\d", r"[^A-Za-z0-9]"]) < 3:
        p.append("Mix at least three of: lowercase, uppercase, numbers, symbols.")
    return p


def new_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def safe_equal(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())


def pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)[:96]
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


class TokenCipher:
    """Fernet (AES 128 CBC + HMAC SHA256) encryption for OAuth tokens at rest."""

    def __init__(self, key: str):
        if not key:
            raise RuntimeError("TOKEN_ENCRYPTION_KEY is not configured. Generate one with: python -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\"")
        self._f = Fernet(key.encode())

    def encrypt(self, value: str) -> str:
        return self._f.encrypt(value.encode()).decode()

    def decrypt(self, value: str) -> str:
        try:
            return self._f.decrypt(value.encode()).decode()
        except InvalidToken as e:
            raise RuntimeError("Stored token could not be decrypted. Was TOKEN_ENCRYPTION_KEY changed?") from e


def cipher() -> TokenCipher:
    return TokenCipher(settings.token_encryption_key)
