"""
WhatsApp Cloud API webhooks (object "whatsapp_business_account"), per Meta's messages webhook
reference: entry[].id is the WhatsApp Business Account; changes[].field "messages" carries
value.metadata.phone_number_id, contacts[], messages[] and statuses[]. Users are identified by
their business-scoped user id (user_id / from_user_id) when present, otherwise by phone.
"""

from ..events import EventStream, Foreign, Inbound, Skipped, clip, from_seconds
from ..models import MessageKind

MEDIA_TYPES = {"image": "image", "video": "video", "audio": "audio", "document": "file", "sticker": "sticker"}


def events(payload: dict, config: dict) -> EventStream:
    for entry in payload.get("entry") or []:
        ours = str(entry.get("id")) == config["business_account_id"]
        for change in entry.get("changes") or []:
            if change.get("field") != "messages":
                yield lambda change=change: Skipped(f"field {change.get('field')}")
                continue
            value = change.get("value") or {}
            if not ours or str((value.get("metadata") or {}).get("phone_number_id")) != config["phone_number_id"]:
                for _ in value.get("messages") or [None]:
                    yield lambda: Foreign()
                continue
            contacts = value.get("contacts") or []
            for message in value.get("messages") or []:
                yield lambda message=message: parse(message, contacts)
            for _ in value.get("statuses") or []:
                yield lambda: Skipped("delivery status of an outgoing message")
            for _ in value.get("errors") or []:
                yield lambda: Skipped("provider error notification")


def _contact_for(message: dict, contacts: list[dict]) -> dict:
    for contact in contacts:
        if message.get("from_user_id") and contact.get("user_id") == message.get("from_user_id"):
            return contact
        if message.get("from") and contact.get("wa_id") == message.get("from"):
            return contact
    return contacts[0] if len(contacts) == 1 else {}


def parse(message: dict, contacts: list[dict]) -> Inbound | Skipped:
    kind_name = message.get("type")
    if kind_name == "reaction":
        return Skipped("reaction")
    user = message.get("from_user_id") or message.get("from")
    if not user:
        raise ValueError("message without a sender")
    contact = _contact_for(message, contacts)
    body, attachments, kind = "", [], MessageKind.TEXT

    if kind_name == "text":
        body = (message.get("text") or {}).get("body", "")
    elif kind_name in MEDIA_TYPES:
        attachments = [MEDIA_TYPES[kind_name]]
        body = (message.get(kind_name) or {}).get("caption", "")
        kind = MessageKind.ATTACHMENT
    elif kind_name == "location":
        attachments, kind = ["location"], MessageKind.ATTACHMENT  # coordinates are not stored
    elif kind_name == "contacts":
        attachments, kind = ["contact"], MessageKind.ATTACHMENT
    elif kind_name == "button":
        body = (message.get("button") or {}).get("text", "")
    elif kind_name == "interactive":
        reply = message.get("interactive") or {}
        body = (reply.get("button_reply") or reply.get("list_reply") or {}).get("title", "")
    else:
        kind = MessageKind.UNSUPPORTED  # "unsupported", "unknown", order, system, etc.
    if message.get("errors"):
        kind = MessageKind.UNSUPPORTED
    if kind == MessageKind.TEXT and not body:
        kind = MessageKind.UNSUPPORTED

    return Inbound(
        external_user_id=str(user),
        provider_message_id=str(message["id"]),
        sent_at=from_seconds(message["timestamp"]),
        kind=kind,
        body=clip(body),
        attachment_types=attachments,
        display_name=clip(((contact.get("profile") or {}).get("name")), 120),
        contact_phone=str(message.get("from") or contact.get("wa_id") or "")[:20],
    )
