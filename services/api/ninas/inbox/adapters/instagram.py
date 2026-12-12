"""
Instagram messaging webhooks (object "instagram"), per Meta's Instagram Platform docs:
entry[].id is the professional account; entry[].messaging[] holds message, message_edit,
reaction, read, postback and referral events. Echoes (is_echo) are messages the restaurant
sent from Instagram itself and are kept as outgoing messages in the thread.
"""

from ..events import Deleted, Edited, EventStream, Foreign, Inbound, Skipped, clip, from_millis
from ..models import Direction, MessageKind

ATTACHMENT_TYPES = {
    "image": "image",
    "video": "video",
    "audio": "audio",
    "file": "file",
    "media": "image",
    "share": "share",
    "ig_post": "post",
    "ig_reel": "reel",
    "reel": "reel",
    "story": "story",
    "ig_story": "story",
    "story_mention": "story_mention",
}
SKIPPED_KEYS = ("reaction", "read", "postback", "referral", "optin", "pass_thread_control")


def events(payload: dict, config: dict) -> EventStream:
    account_id = config["account_id"]
    for entry in payload.get("entry") or []:
        items = entry.get("messaging") or []
        if str(entry.get("id")) != account_id:
            for _ in items or [None]:
                yield lambda: Foreign()
            continue
        if not items:
            yield lambda: Skipped("no messaging items (e.g. a comments change)")
        for item in items:
            yield lambda item=item: parse(item, account_id)


def parse(item: dict, account_id: str) -> Inbound | Edited | Deleted | Skipped | Foreign:
    if "message_edit" in item:
        edit = item["message_edit"]
        return Edited(provider_message_id=str(edit["mid"]), body=clip(edit.get("text")))
    message = item.get("message")
    if message is None:
        kind = next((k for k in SKIPPED_KEYS if k in item), "unknown")
        return Skipped(kind)

    sender, recipient = str(item["sender"]["id"]), str(item["recipient"]["id"])
    mid = str(message["mid"])
    if message.get("is_deleted"):
        return Deleted(provider_message_id=mid)
    if message.get("is_self"):
        return Skipped("test message to the restaurant's own account")
    echo = bool(message.get("is_echo"))
    ours, customer = (sender, recipient) if echo else (recipient, sender)
    if ours != account_id:
        return Foreign()

    attachments = [ATTACHMENT_TYPES.get(a.get("type"), "file") for a in message.get("attachments") or []]
    if message.get("is_unsupported"):
        kind = MessageKind.UNSUPPORTED
    elif attachments:
        kind = MessageKind.ATTACHMENT
    elif message.get("text"):
        kind = MessageKind.TEXT
    else:
        kind = MessageKind.UNSUPPORTED
    return Inbound(
        external_user_id=customer,
        provider_message_id=mid,
        sent_at=from_millis(item["timestamp"]),
        kind=kind,
        body=clip(message.get("text")),
        attachment_types=attachments,
        direction=Direction.OUTBOUND if echo else Direction.INBOUND,
    )
