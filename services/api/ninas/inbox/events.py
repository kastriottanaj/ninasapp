"""Provider-neutral events produced by the channel adapters."""

from __future__ import annotations

from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime

from .models import Direction, MessageKind


@dataclass(frozen=True)
class Inbound:
    """A message in a conversation: from the guest, or an echo of one the restaurant sent."""

    external_user_id: str
    provider_message_id: str
    sent_at: datetime
    kind: str = MessageKind.TEXT
    body: str = ""
    attachment_types: list[str] = field(default_factory=list)
    direction: str = Direction.INBOUND
    display_name: str = ""
    contact_phone: str = ""


@dataclass(frozen=True)
class Edited:
    provider_message_id: str
    body: str


@dataclass(frozen=True)
class Deleted:
    provider_message_id: str


@dataclass(frozen=True)
class Skipped:
    """A valid event we deliberately ignore (receipts, reactions, typing, statuses...)."""

    reason: str


@dataclass(frozen=True)
class Foreign:
    """Correctly signed, but addressed to an account that is not Nina's."""


@dataclass(frozen=True)
class Verified:
    """The provider confirmed the callback URL (Viber's set_webhook handshake)."""


Event = Inbound | Edited | Deleted | Skipped | Foreign | Verified
# Each item is parsed lazily, so one malformed event never prevents the rest of the batch.
EventThunk = Callable[[], Event]
EventStream = Iterator[EventThunk]


def from_millis(value) -> datetime:
    return datetime.fromtimestamp(int(value) / 1000, tz=UTC)


def from_seconds(value) -> datetime:
    return datetime.fromtimestamp(int(value), tz=UTC)


def clip(text: str | None, limit: int = 4000) -> str:
    return (text or "")[:limit]
