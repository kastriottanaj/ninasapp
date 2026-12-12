"""
Viber REST Bot API callbacks, per the official docs: one event per request. "webhook" is the
set_webhook handshake; "message" carries sender{id,name} and message{type,text,...}. Delivery,
seen, subscription and conversation-start events are acknowledged and ignored.
"""

from ..events import EventStream, Inbound, Skipped, Verified, clip, from_millis
from ..models import MessageKind

ATTACHMENT_TYPES = {
    "picture": "image",
    "video": "video",
    "file": "file",
    "sticker": "sticker",
    "contact": "contact",
    "location": "location",
    "url": "link",
}


def events(payload: dict, config: dict) -> EventStream:
    yield lambda: parse(payload)


def parse(payload: dict) -> Inbound | Skipped | Verified:
    event = payload.get("event")
    if event == "webhook":
        return Verified()
    if event != "message":
        return Skipped(f"event {event}")
    sender = payload["sender"]
    message = payload.get("message") or {}
    kind_name = message.get("type")
    if kind_name == "text":
        kind, attachments = MessageKind.TEXT, []
    elif kind_name in ATTACHMENT_TYPES:
        kind, attachments = MessageKind.ATTACHMENT, [ATTACHMENT_TYPES[kind_name]]
    else:
        kind, attachments = MessageKind.UNSUPPORTED, []
    if kind_name == "url":
        body = message.get("media") or ""  # the shared link itself
    else:
        body = message.get("text") if kind_name in ("text", "picture", "video") else ""
    return Inbound(
        external_user_id=str(sender["id"]),
        provider_message_id=str(payload["message_token"]),
        sent_at=from_millis(payload["timestamp"]),
        kind=kind,
        body=clip(body),
        attachment_types=attachments,
        display_name=clip(sender.get("name"), 120),
    )
