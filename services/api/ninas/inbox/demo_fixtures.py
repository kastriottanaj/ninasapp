"""
Provider-shaped sample payloads (development and tests only). They follow the documented
webhook formats, so loading them exercises the same adapters as real traffic. All people and
numbers are fictional; the account ids are the demo ids below, never Nina's real accounts.
"""

from datetime import datetime, timedelta

from django.utils import timezone

from .models import Channel

INSTAGRAM_ACCOUNT = "17841400000000001"
WHATSAPP_ACCOUNT = "102290129340398"
WHATSAPP_PHONE_ID = "106540352242922"

FIXTURE_CONFIG = {
    Channel.INSTAGRAM: {"account_id": INSTAGRAM_ACCOUNT},
    Channel.WHATSAPP: {"business_account_id": WHATSAPP_ACCOUNT, "phone_number_id": WHATSAPP_PHONE_ID},
    Channel.VIBER: {},
}


def _ms(t: datetime) -> int:
    return int(t.timestamp() * 1000)


def instagram_message(sender: str, recipient: str, mid: str, at: datetime, text: str = "", **extra) -> dict:
    message = {"mid": mid, **({"text": text} if text else {}), **extra}
    return {"sender": {"id": sender}, "recipient": {"id": recipient}, "timestamp": _ms(at), "message": message}


def instagram_payload(*messaging: dict, account: str = INSTAGRAM_ACCOUNT, at: datetime | None = None) -> dict:
    return {"object": "instagram", "entry": [{"id": account, "time": _ms(at or timezone.now()), "messaging": list(messaging)}]}


def whatsapp_payload(messages: list[dict], contacts: list[dict], statuses: list[dict] | None = None,
                     account: str = WHATSAPP_ACCOUNT, phone_id: str = WHATSAPP_PHONE_ID) -> dict:
    value = {
        "messaging_product": "whatsapp",
        "metadata": {"display_phone_number": "38338000000", "phone_number_id": phone_id},
        "contacts": contacts,
        "messages": messages,
    }
    if statuses:
        value["statuses"] = statuses
    return {"object": "whatsapp_business_account", "entry": [{"id": account, "changes": [{"field": "messages", "value": value}]}]}


def whatsapp_text(phone: str, user_id: str, wamid: str, at: datetime, body: str) -> dict:
    return {"from": phone, "from_user_id": user_id, "id": wamid, "timestamp": str(int(at.timestamp())), "type": "text", "text": {"body": body}}


def whatsapp_contact(phone: str, user_id: str, name: str) -> dict:
    return {"profile": {"name": name}, "wa_id": phone, "user_id": user_id}


def viber_message(user_id: str, name: str, token: int, at: datetime, text: str) -> dict:
    return {
        "event": "message",
        "timestamp": _ms(at),
        "message_token": token,
        "sender": {"id": user_id, "name": name, "language": "sq", "country": "XK", "api_version": 10},
        "message": {"type": "text", "text": text},
    }


def demo_deliveries(now: datetime) -> list[tuple[str, dict]]:
    """The five conversations of the desk prototype, timed relative to `now`."""
    ago = lambda minutes: now - timedelta(minutes=minutes)  # noqa: E731
    arta, dion = "1000000000000001", "1000000000000002"
    elira = ("38344000001", "XK.1000000000000000001")
    besa = ("38349000002", "XK.1000000000000000002")
    return [
        (Channel.INSTAGRAM, instagram_payload(
            instagram_message(INSTAGRAM_ACCOUNT, arta, "demo_ig_arta_1", ago(12), "Përshëndetje Arta! Si mund t’ju ndihmojmë?", is_echo=True),
            instagram_message(arta, INSTAGRAM_ACCOUNT, "demo_ig_arta_2", ago(7), "A mund ta sillni porosinë te hyrja B?"),
            at=now,
        )),
        (Channel.INSTAGRAM, instagram_payload(
            instagram_message(dion, INSTAGRAM_ACCOUNT, "demo_ig_dion_1", ago(17), "Do të vij ta marr vetë. Faleminderit!"),
            at=now,
        )),
        (Channel.WHATSAPP, whatsapp_payload(
            [whatsapp_text(*elira, "wamid.DEMO_ELIRA_1", ago(10), "Përshëndetje! A është nisur porosia ime?")],
            [whatsapp_contact(*elira, "Elira M.")],
        )),
        (Channel.WHATSAPP, whatsapp_payload(
            [whatsapp_text(*besa, "wamid.DEMO_BESA_1", ago(25), "Jam te dera e parë.")],
            [whatsapp_contact(*besa, "Besa R.")],
            statuses=[{"id": "wamid.DEMO_OUT_1", "status": "delivered", "timestamp": str(int(ago(24).timestamp())), "recipient_id": besa[0]}],
        )),
        (Channel.VIBER, viber_message("demo-viber-luan==", "Luan H.", 5741311803571721087, ago(14), "A mund të shtoni pak salcë pikante?")),
    ]


# Instagram webhooks carry no names; in the demo the desk shows labels an admin would have set.
DEMO_LABELS = {(Channel.INSTAGRAM, "1000000000000001"): "Arta K.", (Channel.INSTAGRAM, "1000000000000002"): "Dion B."}
DEMO_READ = {(Channel.INSTAGRAM, "1000000000000002"), (Channel.WHATSAPP, "XK.1000000000000000002")}
