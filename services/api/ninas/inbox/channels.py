"""Channel configuration and the truthful status shown in the desk's Channels dialog."""

from django.conf import settings

from .adapters import instagram, viber, whatsapp
from .models import Channel, ChannelState, Message

ADAPTERS = {Channel.INSTAGRAM: instagram, Channel.WHATSAPP: whatsapp, Channel.VIBER: viber}

# Settings each channel needs before it can accept real events, with their environment names.
REQUIRED = {
    Channel.INSTAGRAM: {
        "app_secret": "INSTAGRAM_APP_SECRET",
        "verify_token": "INSTAGRAM_VERIFY_TOKEN",
        "account_id": "INSTAGRAM_ACCOUNT_ID",
    },
    Channel.WHATSAPP: {
        "app_secret": "WHATSAPP_APP_SECRET",
        "verify_token": "WHATSAPP_VERIFY_TOKEN",
        "business_account_id": "WHATSAPP_BUSINESS_ACCOUNT_ID",
        "phone_number_id": "WHATSAPP_PHONE_NUMBER_ID",
    },
    Channel.VIBER: {"auth_token": "VIBER_AUTH_TOKEN"},
}

WEBHOOK_PATHS = {
    Channel.INSTAGRAM: "/webhooks/instagram",
    Channel.WHATSAPP: "/webhooks/whatsapp",
    Channel.VIBER: "/webhooks/viber",
}

DEMO = "demo"
SETUP_NEEDED = "setup_needed"
AWAITING = "awaiting_first_message"
RECEIVING = "receiving"
STATES = [DEMO, SETUP_NEEDED, AWAITING, RECEIVING]


def config(channel: str) -> dict:
    return {key: str(value or "") for key, value in settings.INBOX[channel].items()}


def missing_settings(channel: str) -> list[str]:
    cfg = config(channel)
    return [env for key, env in REQUIRED[channel].items() if not cfg.get(key)]


def demo_allowed() -> bool:
    return bool(settings.NINAS["ALLOW_DEMO_FIXTURES"])


def status(channel: str) -> str:
    """
    Demo: not configured, showing local sample conversations (development only).
    Setup needed: not configured.
    Awaiting first message: configured, but no signed message for Nina's account has arrived.
    Receiving: a signed message for Nina's account has arrived.
    """
    if missing_settings(channel):
        if demo_allowed() and Message.objects.filter(channel=channel, is_fixture=True).exists():
            return DEMO
        return SETUP_NEEDED
    state = ChannelState.objects.filter(channel=channel).first()
    return RECEIVING if state and state.last_event_at else AWAITING
