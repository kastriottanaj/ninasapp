import logging
import re

_PATTERNS = [
    # Webhook verification query strings, as written by access logs (runserver, proxies).
    (re.compile(r"(hub\.(?:verify_token|challenge)=)[^&\s\"]+"), r"\1[redacted]"),
    (re.compile(r"\+?\d[\d \-]{7,}\d"), "[phone]"),  # phone-like digit runs
    (re.compile(r"[A-Za-z0-9_\-]{32,}"), "[secret]"),  # tokens, session ids, signatures
    (re.compile(r"-?\d{1,3}\.\d{4,},\s*-?\d{1,3}\.\d{4,}"), "[coords]"),
]


class RedactSecretsFilter(logging.Filter):
    """Last line of defence: application code never logs PII, and this masks accidental leaks."""

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
        except Exception:  # pragma: no cover - malformed log call
            return True
        redacted = message
        for pattern, replacement in _PATTERNS:
            redacted = pattern.sub(replacement, redacted)
        if redacted != message:
            record.msg, record.args = redacted, ()
        return True
