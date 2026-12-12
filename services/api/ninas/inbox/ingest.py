"""
Durable ingestion: a verified body is stored first (WebhookDelivery), then each event is applied
in its own savepoint. A failing event is counted and the rest of the batch continues; a stored
delivery that did not finish can be reprocessed with `manage.py reprocess_webhooks`.
Nothing here logs message content or provider identifiers.
"""

import hashlib
import json
import logging

from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .channels import ADAPTERS, config
from .demo_fixtures import FIXTURE_CONFIG
from .events import Deleted, Edited, Foreign, Inbound, Skipped, Verified
from .models import ChannelState, Direction, Message, MessageKind, Thread, WebhookDelivery

log = logging.getLogger("ninas.inbox")

ATTACHMENT_LABELS = {
    "image": "Photo",
    "video": "Video",
    "audio": "Voice message",
    "file": "File",
    "sticker": "Sticker",
    "location": "Location",
    "contact": "Contact card",
    "link": "Link",
    "share": "Shared post",
    "post": "Shared post",
    "reel": "Shared reel",
    "story": "Story reply",
    "story_mention": "Story mention",
}


def preview_for(kind: str, body: str, attachment_types: list[str], deleted: bool = False) -> str:
    if deleted:
        return "Message deleted by the guest"
    if kind == MessageKind.UNSUPPORTED:
        return "Unsupported message: open the original app to view it"
    if attachment_types:
        label = ATTACHMENT_LABELS.get(attachment_types[0], "Attachment")
        return f"{label}: {body}"[:200] if body else label
    return body[:200]


def store_delivery(channel: str, raw: bytes, payload: dict, *, is_fixture: bool = False) -> tuple[WebhookDelivery, bool]:
    digest = hashlib.sha256(raw).hexdigest()
    try:
        with transaction.atomic():
            return WebhookDelivery.objects.get_or_create(
                channel=channel, body_sha256=digest, defaults={"payload": payload, "is_fixture": is_fixture}
            )
    except IntegrityError:  # the same retry arrived twice at once
        return WebhookDelivery.objects.get(channel=channel, body_sha256=digest), False


def _state(channel: str) -> ChannelState:
    return ChannelState.objects.get_or_create(channel=channel)[0]


def note_rejected(channel: str) -> None:
    _state(channel)
    ChannelState.objects.filter(channel=channel).update(
        rejected_signatures=F("rejected_signatures") + 1, last_rejected_at=timezone.now()
    )


def note_verified(channel: str) -> None:
    _state(channel)
    ChannelState.objects.filter(channel=channel).update(challenge_verified_at=timezone.now())


def _thread_for(channel: str, event: Inbound, is_fixture: bool) -> Thread:
    defaults = {"display_name": event.display_name, "contact_phone": event.contact_phone, "is_fixture": is_fixture}
    try:
        with transaction.atomic():
            thread, _ = Thread.objects.get_or_create(
                channel=channel, external_user_id=event.external_user_id, defaults=defaults
            )
    except IntegrityError:
        thread = Thread.objects.get(channel=channel, external_user_id=event.external_user_id)
    return Thread.objects.select_for_update().get(pk=thread.pk)


def _apply_inbound(channel: str, event: Inbound, delivery: WebhookDelivery) -> str:
    thread = _thread_for(channel, event, delivery.is_fixture)
    message, created = Message.objects.get_or_create(
        channel=channel,
        provider_message_id=event.provider_message_id,
        defaults={
            "thread": thread,
            "direction": event.direction,
            "kind": event.kind,
            "body": event.body,
            "attachment_types": event.attachment_types,
            "sent_at": event.sent_at,
            "delivery": delivery,
            "is_fixture": delivery.is_fixture,
        },
    )
    if not created:
        return "duplicate"
    changed = []
    if event.display_name and event.display_name != thread.display_name:
        thread.display_name = event.display_name
        changed.append("display_name")
    if event.contact_phone and not thread.contact_phone:
        thread.contact_phone = event.contact_phone
        changed.append("contact_phone")
    if thread.last_message_at is None or message.sent_at >= thread.last_message_at:
        thread.last_message_at = message.sent_at
        thread.last_message_preview = preview_for(message.kind, message.body, message.attachment_types)
        changed += ["last_message_at", "last_message_preview"]
    if message.direction == Direction.INBOUND:
        thread.unread_count += 1
        changed.append("unread_count")
    elif thread.unread_count and (thread.last_read_at is None or message.sent_at > thread.last_read_at):
        # The restaurant answered from the provider's own app: the conversation has been seen.
        thread.unread_count, thread.last_read_at = 0, message.sent_at
        changed += ["unread_count", "last_read_at"]
    if changed:
        thread.save(update_fields=changed)
    return "created"


def _refresh_preview(message: Message) -> None:
    thread = message.thread
    latest = thread.messages.order_by("-sent_at", "-id").first()
    if latest and latest.pk == message.pk:
        thread.last_message_preview = preview_for(
            message.kind, message.body, message.attachment_types, deleted=message.deleted_at is not None
        )
        thread.save(update_fields=["last_message_preview"])


def _apply(channel: str, event, delivery: WebhookDelivery) -> str:
    if isinstance(event, Inbound):
        return _apply_inbound(channel, event, delivery)
    if isinstance(event, Edited):
        message = Message.objects.filter(channel=channel, provider_message_id=event.provider_message_id).first()
        if not message or message.deleted_at:
            return "skipped"
        message.body, message.edited_at = event.body, timezone.now()
        message.save(update_fields=["body", "edited_at"])
        _refresh_preview(message)
        return "updated"
    if isinstance(event, Deleted):
        message = Message.objects.filter(channel=channel, provider_message_id=event.provider_message_id).first()
        if not message:
            return "skipped"
        message.body, message.attachment_types, message.deleted_at = "", [], timezone.now()
        message.save(update_fields=["body", "attachment_types", "deleted_at"])
        _refresh_preview(message)
        return "updated"
    if isinstance(event, Verified):
        if not delivery.is_fixture:
            note_verified(channel)
        return "skipped"
    if isinstance(event, Foreign):
        return "foreign"
    if isinstance(event, Skipped):
        return "skipped"
    raise TypeError(f"unknown event {type(event).__name__}")


def process(delivery: WebhookDelivery) -> dict[str, int]:
    channel = delivery.channel
    totals = {"created": 0, "duplicate": 0, "updated": 0, "skipped": 0, "foreign": 0, "errors": 0}
    # Sample payloads are addressed to the demo accounts; real ones must match Nina's settings.
    cfg = FIXTURE_CONFIG[channel] if delivery.is_fixture else config(channel)
    for thunk in ADAPTERS[channel].events(delivery.payload, cfg):
        try:
            with transaction.atomic():
                outcome = _apply(channel, thunk(), delivery)
        except Exception as exc:  # one bad event must not lose the others
            totals["errors"] += 1
            log.warning("inbox: %s event failed in delivery %s (%s)", channel, delivery.pk, type(exc).__name__)
            continue
        totals[outcome] += 1

    WebhookDelivery.objects.filter(pk=delivery.pk).update(
        processed_at=timezone.now(),
        messages_created=F("messages_created") + totals["created"],
        events_skipped=totals["skipped"] + totals["foreign"],
        error_count=totals["errors"],
    )
    if not delivery.is_fixture:
        _state(channel)
        updates = {}
        if totals["created"] or totals["duplicate"] or totals["updated"]:
            updates.update(last_event_at=timezone.now(), events_received=F("events_received") + totals["created"])
        if totals["foreign"]:
            updates["foreign_account_events"] = F("foreign_account_events") + totals["foreign"]
        if updates:
            ChannelState.objects.filter(channel=channel).update(**updates)
    log.info(
        "inbox: %s delivery %s: %s new, %s duplicate, %s skipped, %s foreign, %s failed",
        channel, delivery.pk, totals["created"], totals["duplicate"], totals["skipped"], totals["foreign"], totals["errors"],
    )
    return totals


class NotStored(Exception):
    """The body could not be saved, so the provider must be asked to send it again."""


def parse_body(raw: bytes) -> dict:
    payload = json.loads(raw)  # UnicodeDecodeError and JSONDecodeError are ValueErrors
    if not isinstance(payload, dict):
        raise ValueError("payload is not a JSON object")
    return payload


def receive(channel: str, raw: bytes, *, is_fixture: bool = False) -> dict[str, int] | None:
    """
    Store a verified body, then apply it. Returns None when an identical body was already handled
    or could not be applied (it stays stored for `reprocess_webhooks`). Raises NotStored when the
    body could not be saved at all, and ValueError when it is not a JSON object.
    """
    payload = parse_body(raw)
    try:
        delivery, created = store_delivery(channel, raw, payload, is_fixture=is_fixture)
    except DatabaseError as exc:
        raise NotStored from exc
    if not created and delivery.processed_at and not delivery.error_count:
        return None  # a provider retry of a body we already handled
    try:
        return process(delivery)
    except Exception as exc:  # stored: acknowledged, and reprocessable later
        log.error("inbox: %s delivery %s stored but not processed (%s)", channel, delivery.pk, type(exc).__name__)
        return None
