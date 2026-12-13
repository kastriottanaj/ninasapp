"""Drop structured attachment data that the replay adapters do not need."""

WHATSAPP_MEDIA = {"image", "video", "audio", "document", "sticker"}


def redact_payload(channel: str, payload: dict) -> bool:
    changed = False
    pending = [payload]
    while pending:
        value = pending.pop()
        if isinstance(value, list):
            pending.extend(value)
            continue
        if not isinstance(value, dict):
            continue

        keys_to_drop = ()
        kind = value.get("type")
        if channel == "instagram":
            attachments = value.get("attachments")
            if isinstance(attachments, list):
                for attachment in attachments:
                    if isinstance(attachment, dict):
                        for key in set(attachment) - {"type"}:
                            del attachment[key]
                            changed = True
        elif channel == "whatsapp" and isinstance(kind, str):
            if kind in WHATSAPP_MEDIA and isinstance(value.get(kind), dict):
                media = value[kind]
                for key in set(media) - {"caption"}:
                    del media[key]
                    changed = True
            elif kind in {"location", "contacts"}:
                keys_to_drop = (kind,)
        elif channel == "viber" and isinstance(kind, str):
            # Viber stores a deliberately shared web link in the same field as media URLs.
            keys_to_drop = ("location", "thumbnail") if kind == "url" else ("location", "thumbnail", "media")

        for key in keys_to_drop:
            if key in value:
                del value[key]
                changed = True
        pending.extend(value.values())
    return changed
