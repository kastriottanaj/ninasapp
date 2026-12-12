"""Webhook authenticity checks. Always computed over the raw request bytes, before any parsing."""

import hashlib
import hmac


def _hex_hmac(secret: str, raw: bytes) -> str:
    return hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()


def valid_meta_signature(raw: bytes, header: str | None, app_secret: str) -> bool:
    """Instagram and WhatsApp: X-Hub-Signature-256: sha256=<hex HMAC-SHA256 of the body, app secret>."""
    if not app_secret or not header or not header.startswith("sha256="):
        return False
    return hmac.compare_digest(_hex_hmac(app_secret, raw), header[len("sha256=") :].strip().lower())


def valid_viber_signature(raw: bytes, header: str | None, auth_token: str) -> bool:
    """Viber: X-Viber-Content-Signature: <hex HMAC-SHA256 of the body, bot auth token>."""
    if not auth_token or not header:
        return False
    return hmac.compare_digest(_hex_hmac(auth_token, raw), header.strip().lower())


def meta_signature(raw: bytes, app_secret: str) -> str:
    """Builds the header value; used by tests and by the development fixture loader."""
    return "sha256=" + _hex_hmac(app_secret, raw)


def viber_signature(raw: bytes, auth_token: str) -> str:
    return _hex_hmac(auth_token, raw)
