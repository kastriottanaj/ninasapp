"""Phone validation for guest checkout: local Kosovo formats and international numbers."""

import phonenumbers

DEFAULT_REGION = "XK"  # Kosovo, +383


class InvalidPhone(ValueError):
    pass


def normalise_phone(raw: str) -> str:
    """Return the number in E.164 (e.g. +38344123456) or raise InvalidPhone.

    Accepts "044 123 456", "+383 44 123 456", "00383 44 123 456" and foreign numbers such as
    "+49 151 23456789" (diaspora guests ordering for family).
    """
    text = (raw or "").strip()
    if not text:
        raise InvalidPhone("empty")
    if text.startswith("00"):
        text = "+" + text[2:]
    try:
        parsed = phonenumbers.parse(text, DEFAULT_REGION)
    except phonenumbers.NumberParseException as exc:
        raise InvalidPhone(str(exc)) from exc
    if not phonenumbers.is_valid_number(parsed):
        raise InvalidPhone("invalid")
    return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
