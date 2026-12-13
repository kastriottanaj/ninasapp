"""
Unified inbox: signed webhooks, durable and de-duplicated ingestion, truthful channel states, and
an admin-only staff API that never links or merges conversations by itself.

Payloads follow the providers' documented webhook shapes (see ninas/inbox/adapters). The test
settings configure the demo account ids, so the same builders serve fixtures and "real" traffic.
"""

import io
import json
import logging
from datetime import timedelta

import pytest
from django.core.management import CommandError, call_command
from django.db import DatabaseError
from django.test import Client
from django.utils import timezone
from rest_framework.test import APIClient

from ninas.inbox import demo_fixtures as fx
from ninas.inbox import ingest
from ninas.inbox.channels import status as channel_status
from ninas.inbox.models import ChannelState, Message, Thread, WebhookDelivery
from ninas.inbox.signatures import meta_signature, viber_signature

from .conftest import quote, submit, two_dishes

pytestmark = pytest.mark.django_db

SECRETS = {"instagram": "test-ig-secret", "whatsapp": "test-wa-secret"}
VIBER_TOKEN = "test-viber-token"
IG = fx.INSTAGRAM_ACCOUNT
GUEST = "1000000000000099"
CHANNELS = ["instagram", "whatsapp", "viber"]
THREADS = "/api/v1/staff/inbox/threads"


def encode(payload) -> bytes:
    return json.dumps(payload, ensure_ascii=False).encode()


def post_meta(channel, payload=None, *, body=None, signature=None):
    """POST like Meta does: no cookies, no CSRF token, X-Hub-Signature-256 over the raw bytes."""
    body = encode(payload) if body is None else body
    headers = {}
    if signature is not False:
        headers["HTTP_X_HUB_SIGNATURE_256"] = signature or meta_signature(body, SECRETS[channel])
    return Client(enforce_csrf_checks=True).post(f"/webhooks/{channel}", data=body, content_type="application/json", **headers)


def post_viber(payload, *, signature=None):
    body = encode(payload)
    headers = {}
    if signature is not False:
        headers["HTTP_X_VIBER_CONTENT_SIGNATURE"] = signature or viber_signature(body, VIBER_TOKEN)
    return Client(enforce_csrf_checks=True).post("/webhooks/viber", data=body, content_type="application/json", **headers)


def ago(minutes=1):
    return timezone.now() - timedelta(minutes=minutes)


def ig_text(text="A keni pica pa gluten?", *, mid="ig_mid_1", sender=GUEST, minutes_ago=1, **message):
    return fx.instagram_payload(fx.instagram_message(sender, IG, mid, ago(minutes_ago), text, **message))


def wa_message(kind, wamid, *, phone="38344000003", user_id="XK.1000000000000000003", minutes_ago=1, **content):
    return {"from": phone, "from_user_id": user_id, "id": wamid, "timestamp": str(int(ago(minutes_ago).timestamp())), "type": kind, **content}


def ms(when) -> int:
    return int(when.timestamp() * 1000)


def load_samples():
    call_command("load_inbox_fixtures", stdout=io.StringIO())


@pytest.fixture
def unconfigured(settings):
    settings.INBOX = {channel: {key: "" for key in cfg} for channel, cfg in settings.INBOX.items()}
    return settings


@pytest.fixture
def conversation():
    assert post_meta("instagram", ig_text("Sekret: hyrja B")).status_code == 200
    return Thread.objects.get()


def place_order(client, menu, phone="044 123 456"):
    response, _, _ = submit(client, quote(client, two_dishes(menu))["id"], phone=phone)
    assert response.status_code == 201
    return response.json()["number"]


# --- Authenticity -----------------------------------------------------------------------------------


def test_signed_instagram_message_is_stored_as_an_unread_conversation():
    response = post_meta("instagram", ig_text())
    assert response.status_code == 200
    thread = Thread.objects.get()
    assert (thread.channel, thread.external_user_id, thread.unread_count) == ("instagram", GUEST, 1)
    assert thread.messages.get().body == "A keni pica pa gluten?"
    assert WebhookDelivery.objects.get().processed_at is not None


@pytest.mark.parametrize("signature", [False, "sha256=" + "0" * 64, "deadbeef", "sha256="])
def test_unsigned_or_wrongly_signed_bodies_are_rejected_and_not_stored(signature):
    response = post_meta("instagram", ig_text(), signature=signature)
    assert response.status_code == 403
    assert not WebhookDelivery.objects.exists() and not Message.objects.exists()
    assert not ChannelState.objects.exists()


def test_signature_is_checked_against_the_raw_bytes():
    payload = ig_text()
    signed = encode(payload)
    same_json_other_bytes = json.dumps(payload, separators=(",", ":")).encode()
    header = meta_signature(signed, SECRETS["instagram"])
    assert post_meta("instagram", body=same_json_other_bytes, signature=header).status_code == 403
    assert post_meta("instagram", body=signed, signature=header).status_code == 200


def test_a_body_signed_with_another_apps_secret_is_rejected():
    body = encode(ig_text())
    assert post_meta("instagram", body=body, signature=meta_signature(body, SECRETS["whatsapp"])).status_code == 403


def test_without_an_app_secret_nothing_is_accepted(unconfigured):
    body = encode(ig_text())
    assert post_meta("instagram", body=body, signature=meta_signature(body, "")).status_code == 403
    assert not WebhookDelivery.objects.exists()


def test_viber_requires_its_content_signature():
    payload = fx.viber_message("viber-guest==", "Luan H.", 5741311803571721001, ago(), "Tung!")
    assert post_viber(payload, signature=False).status_code == 403
    assert post_viber(payload, signature="0" * 64).status_code == 403
    assert post_viber(payload).status_code == 200
    thread = Thread.objects.get()
    assert (thread.channel, thread.display_name, thread.messages.get().body) == ("viber", "Luan H.", "Tung!")


def test_meta_verification_echoes_the_challenge_only_for_the_right_token():
    client = Client()
    ok = client.get("/webhooks/whatsapp", {"hub.mode": "subscribe", "hub.verify_token": "test-wa-verify", "hub.challenge": "1158201444"})
    assert ok.status_code == 200 and ok.content == b"1158201444" and ok["Content-Type"].startswith("text/plain")
    assert ChannelState.objects.get(channel="whatsapp").challenge_verified_at is not None
    assert channel_status("whatsapp") == "awaiting_first_message"  # verification is not a message

    for query in (
        {"hub.mode": "subscribe", "hub.verify_token": "guess", "hub.challenge": "1"},
        {"hub.mode": "unsubscribe", "hub.verify_token": "test-wa-verify", "hub.challenge": "1"},
        {"hub.mode": "subscribe", "hub.verify_token": "test-wa-verify", "hub.challenge": "x" * 300},
    ):
        refused = client.get("/webhooks/whatsapp", query)
        assert refused.status_code == 403 and refused.content == b""


def test_viber_set_webhook_handshake_is_acknowledged_but_is_not_traffic():
    handshake = {"event": "webhook", "timestamp": ms(timezone.now()), "chat_hostname": "SN-376_", "message_token": 4912661846655238145}
    assert post_viber(handshake).status_code == 200
    state = ChannelState.objects.get(channel="viber")
    assert state.challenge_verified_at is not None and state.last_event_at is None
    assert channel_status("viber") == "awaiting_first_message"
    assert Client().get("/webhooks/viber").status_code == 405


def test_bodies_that_are_not_json_objects_are_refused():
    assert post_meta("instagram", body=b"not json").status_code == 400
    assert post_meta("instagram", body=b"[1, 2]").status_code == 400


# --- Durable, idempotent ingestion -------------------------------------------------------------------


def test_provider_retries_never_duplicate_messages():
    payload = ig_text()
    assert post_meta("instagram", payload).status_code == 200
    assert post_meta("instagram", payload).status_code == 200  # identical retry
    resent = ig_text()  # same message id in a new envelope
    resent["entry"][0]["time"] += 5000
    assert post_meta("instagram", resent).status_code == 200
    assert Message.objects.count() == 1 and Thread.objects.get().unread_count == 1
    assert WebhookDelivery.objects.count() == 2


def test_one_bad_event_does_not_lose_the_rest_of_the_batch():
    broken = fx.instagram_message(GUEST, IG, "ig_bad", ago(), "x")
    broken["timestamp"] = "not a time"
    good = fx.instagram_message("1000000000000098", IG, "ig_good", ago(), "Faleminderit")
    assert post_meta("instagram", fx.instagram_payload(broken, good)).status_code == 200
    assert list(Message.objects.values_list("provider_message_id", flat=True)) == ["ig_good"]
    delivery = WebhookDelivery.objects.get()
    assert (delivery.messages_created, delivery.error_count) == (1, 1)

    call_command("reprocess_webhooks", stdout=io.StringIO())  # safe to repeat
    assert Message.objects.count() == 1


def test_a_body_that_cannot_be_stored_is_not_acknowledged(monkeypatch):
    def disk_full(*args, **kwargs):
        raise DatabaseError("disk full")

    monkeypatch.setattr(ingest, "store_delivery", disk_full)
    assert post_meta("instagram", ig_text()).status_code == 503  # the provider will retry


def test_a_stored_body_is_acknowledged_even_if_processing_crashes(monkeypatch):
    monkeypatch.setattr(ingest, "process", lambda delivery: 1 / 0)
    assert post_meta("instagram", ig_text()).status_code == 200
    assert WebhookDelivery.objects.get().processed_at is None and not Message.objects.exists()
    monkeypatch.undo()
    call_command("reprocess_webhooks", stdout=io.StringIO())
    assert Message.objects.count() == 1


def test_purge_removes_old_raw_bodies_but_keeps_messages():
    post_meta("instagram", ig_text())
    WebhookDelivery.objects.update(received_at=timezone.now() - timedelta(days=31), error_count=1)
    post_meta("instagram", ig_text("Edhe një pyetje", mid="ig_mid_2"))
    call_command("purge_webhook_deliveries", "--days", "30", stdout=io.StringIO())
    assert WebhookDelivery.objects.count() == 1 and Message.objects.count() == 2


def test_events_for_another_instagram_account_are_counted_not_stored():
    payload = ig_text()
    payload["entry"][0]["id"] = "17841499999999999"
    assert post_meta("instagram", payload).status_code == 200
    assert not Thread.objects.exists()
    state = ChannelState.objects.get(channel="instagram")
    assert state.foreign_account_events == 1 and state.last_event_at is None
    assert channel_status("instagram") == "awaiting_first_message"


def test_whatsapp_events_for_another_business_number_are_ignored():
    payload = fx.whatsapp_payload([wa_message("text", "wamid.F1", text={"body": "Tung"})], [], phone_id="999999999")
    assert post_meta("whatsapp", payload).status_code == 200
    assert not Message.objects.exists()
    assert ChannelState.objects.get(channel="whatsapp").foreign_account_events == 1


# --- Message kinds -----------------------------------------------------------------------------------


def test_attachments_and_unsupported_messages_keep_an_indicator_but_no_media_urls():
    post_meta("instagram", fx.instagram_payload(
        fx.instagram_message(GUEST, IG, "m_photo", ago(3), attachments=[{"type": "image", "payload": {"url": "https://lookaside.example/p"}}]),
        fx.instagram_message(GUEST, IG, "m_unsupported", ago(2), is_unsupported=True),
        fx.instagram_message(GUEST, IG, "m_reel", ago(1), "Kjo duket mirë", attachments=[{"type": "ig_reel", "payload": {"url": "https://lookaside.example/r"}}]),
    ))
    found = {m.provider_message_id: (m.kind, m.attachment_types, m.body) for m in Message.objects.all()}
    assert found == {
        "m_photo": ("attachment", ["image"], ""),
        "m_unsupported": ("unsupported", [], ""),
        "m_reel": ("attachment", ["reel"], "Kjo duket mirë"),
    }
    thread = Thread.objects.get()
    assert thread.last_message_preview == "Shared reel: Kjo duket mirë" and thread.unread_count == 3
    assert "lookaside" not in json.dumps(list(Message.objects.values()), default=str)
    assert "lookaside" not in json.dumps(WebhookDelivery.objects.get().payload)


def test_replies_sent_from_instagram_itself_appear_as_outgoing_and_mark_the_thread_seen():
    post_meta("instagram", ig_text(minutes_ago=5))
    echo = fx.instagram_message(IG, GUEST, "ig_echo_1", ago(1), "Po, e kemi.", is_echo=True)
    post_meta("instagram", fx.instagram_payload(echo))
    thread = Thread.objects.get()
    assert [m.direction for m in thread.messages.all()] == ["in", "out"]
    assert thread.unread_count == 0 and thread.last_message_preview == "Po, e kemi."


def test_edits_and_unsent_messages_update_the_stored_message():
    post_meta("instagram", ig_text("Dy pica", mid="ig_e1", minutes_ago=3))
    edit = {"sender": {"id": GUEST}, "recipient": {"id": IG}, "timestamp": ms(ago(2)), "message_edit": {"mid": "ig_e1", "text": "Tri pica", "num_edit": 1}}
    post_meta("instagram", fx.instagram_payload(edit))
    message = Message.objects.get()
    assert message.body == "Tri pica" and message.edited_at is not None
    assert Thread.objects.get().last_message_preview == "Tri pica"

    post_meta("instagram", ig_text("", mid="ig_e1", is_deleted=True))
    message.refresh_from_db()
    assert message.body == "" and message.deleted_at is not None
    assert Thread.objects.get().last_message_preview == "Message deleted by the guest"


def test_reactions_reads_and_delivery_statuses_are_acknowledged_without_messages():
    when = ms(timezone.now())
    who = {"sender": {"id": GUEST}, "recipient": {"id": IG}, "timestamp": when}
    instagram = fx.instagram_payload(
        {**who, "reaction": {"mid": "ig_mid_1", "action": "react", "reaction": "love", "emoji": "❤"}},
        {**who, "read": {"mid": "ig_mid_1"}},
    )
    whatsapp = fx.whatsapp_payload([], [], statuses=[{"id": "wamid.OUT", "status": "read", "timestamp": "1765500000", "recipient_id": "38344000003"}])
    seen = {"event": "seen", "timestamp": when, "message_token": 4912661846655238145, "user_id": "viber-guest=="}
    assert post_meta("instagram", instagram).status_code == 200
    assert post_meta("whatsapp", whatsapp).status_code == 200
    assert post_viber(seen).status_code == 200
    assert not Message.objects.exists() and not Thread.objects.exists()


def test_whatsapp_names_numbers_locations_and_unknown_types():
    messages = [
        wa_message("text", "wamid.T1", minutes_ago=3, text={"body": "Ku jeni saktësisht?"}),
        wa_message("location", "wamid.L1", minutes_ago=2, location={"latitude": 42.6629, "longitude": 21.1655, "name": "Shtëpia"}),
        wa_message("unsupported", "wamid.U1", minutes_ago=1, errors=[{"code": 131051, "title": "Message type unknown"}]),
    ]
    contacts = [fx.whatsapp_contact("38344000003", "XK.1000000000000000003", "Drita S.")]
    assert post_meta("whatsapp", fx.whatsapp_payload(messages, contacts)).status_code == 200
    thread = Thread.objects.get()
    assert (thread.external_user_id, thread.display_name, thread.contact_phone) == ("XK.1000000000000000003", "Drita S.", "38344000003")
    assert [(m.kind, m.attachment_types) for m in thread.messages.all()] == [("text", []), ("attachment", ["location"]), ("unsupported", [])]
    assert "42.6629" not in json.dumps(list(Message.objects.values("body", "attachment_types")))
    assert "42.6629" not in json.dumps(WebhookDelivery.objects.get().payload)
    assert thread.last_message_preview == "Unsupported message: open the original app to view it"


def test_conversations_on_different_channels_are_never_merged():
    post_meta("instagram", ig_text(sender="5551"))
    post_viber(fx.viber_message("5551", "Arta", 5741311803571721002, ago(), "Përshëndetje"))
    assert Thread.objects.count() == 2


# --- Truthful channel states -------------------------------------------------------------------------


def test_unconfigured_channels_need_setup_or_show_the_local_demo(settings, unconfigured):
    assert {c: channel_status(c) for c in CHANNELS} == dict.fromkeys(CHANNELS, "setup_needed")
    load_samples()
    assert {c: channel_status(c) for c in CHANNELS} == dict.fromkeys(CHANNELS, "demo")
    settings.NINAS = {**settings.NINAS, "ALLOW_DEMO_FIXTURES": False}
    assert {c: channel_status(c) for c in CHANNELS} == dict.fromkeys(CHANNELS, "setup_needed")


def test_configured_channels_wait_for_a_real_signed_message():
    load_samples()  # sample conversations never count as real traffic
    assert {c: channel_status(c) for c in CHANNELS} == dict.fromkeys(CHANNELS, "awaiting_first_message")
    post_meta("instagram", ig_text())
    assert channel_status("instagram") == "receiving"
    assert channel_status("whatsapp") == channel_status("viber") == "awaiting_first_message"


def test_channels_endpoint_lists_setup_steps_and_never_secret_values(admin_client, unconfigured):
    rows = admin_client.get("/api/v1/staff/inbox/channels").json()
    assert [r["channel"] for r in rows] == CHANNELS
    assert rows[0]["state"] == "setup_needed" and rows[0]["webhook_path"] == "/webhooks/instagram"
    assert rows[0]["missing_settings"] == ["INSTAGRAM_APP_SECRET", "INSTAGRAM_VERIFY_TOKEN", "INSTAGRAM_ACCOUNT_ID"]
    assert rows[2]["missing_settings"] == ["VIBER_AUTH_TOKEN"]


def test_channels_endpoint_does_not_reveal_configured_secrets(admin_client):
    body = admin_client.get("/api/v1/staff/inbox/channels").content.decode()
    for secret in ("test-ig-secret", "test-ig-verify", "test-wa-secret", "test-wa-verify", "test-viber-token"):
        assert secret not in body


# --- Staff API ----------------------------------------------------------------------------------------


@pytest.mark.parametrize("path", [THREADS, THREADS + "/{id}", "/api/v1/staff/inbox/channels"])
def test_signed_out_and_non_admin_users_cannot_read_the_inbox(conversation, non_admin_user, path):
    path = path.format(id=conversation.pk)
    outsider = APIClient()
    outsider.force_login(non_admin_user)
    for response in (APIClient().get(path), outsider.get(path)):
        assert response.status_code == 403 and "Sekret" not in response.content.decode()


def test_only_admins_can_mark_read_label_or_link(conversation, non_admin_user, seeded, guest):
    number = place_order(guest, seeded)
    outsider = APIClient()
    outsider.force_login(non_admin_user)
    for client in (APIClient(), outsider):
        assert client.post(f"{THREADS}/{conversation.pk}/read").status_code == 403
        assert client.post(f"{THREADS}/{conversation.pk}/link", {"order_number": number}, format="json").status_code == 403
        assert client.patch(f"{THREADS}/{conversation.pk}", {"staff_label": "X"}, format="json").status_code == 403
    conversation.refresh_from_db()
    assert (conversation.unread_count, conversation.order_id, conversation.staff_label) == (1, None, "")


def test_inbox_changes_need_the_csrf_token(conversation, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(admin_user)
    assert client.post(f"{THREADS}/{conversation.pk}/read").status_code == 403
    assert Thread.objects.get().unread_count == 1


def test_threads_are_newest_first_with_channel_filter_search_and_unread(admin_client, seeded):
    load_samples()
    rows = admin_client.get(THREADS).json()
    assert [r["display_name"] for r in rows] == ["Arta K.", "Elira M.", "Luan H.", "Dion B.", "Besa R."]
    assert [r["channel"] for r in rows] == ["instagram", "whatsapp", "viber", "instagram", "whatsapp"]
    times = [r["last_message_at"] for r in rows]
    assert times == sorted(times, reverse=True)

    whatsapp = admin_client.get(THREADS, {"channel": "whatsapp"}).json()
    assert [r["display_name"] for r in whatsapp] == ["Elira M.", "Besa R."]
    assert [r["display_name"] for r in admin_client.get(THREADS, {"q": "pikante"}).json()] == ["Luan H."]
    assert [r["display_name"] for r in admin_client.get(THREADS, {"unread": "true"}).json()] == ["Arta K.", "Elira M.", "Luan H."]
    assert admin_client.get("/api/v1/staff/overview").json()["unread_conversations"] == 3


def test_reloading_the_samples_adds_nothing_and_reset_never_touches_real_conversations():
    load_samples()
    load_samples()
    assert (Thread.objects.count(), Message.objects.count()) == (5, 6)
    post_meta("instagram", ig_text())
    Thread.objects.filter(is_fixture=True).update(unread_count=0)
    call_command("load_inbox_fixtures", "--reset", stdout=io.StringIO())
    assert Thread.objects.filter(is_fixture=False).count() == 1
    assert Thread.objects.filter(is_fixture=True, unread_count__gt=0).count() == 3


def test_thread_detail_lists_messages_in_order_and_marking_read_is_explicit(admin_client):
    load_samples()
    arta = Thread.objects.get(staff_label="Arta K.")
    detail = admin_client.get(f"{THREADS}/{arta.pk}").json()
    assert [(m["direction"], m["body"]) for m in detail["messages"]] == [
        ("out", "Përshëndetje Arta! Si mund t’ju ndihmojmë?"),
        ("in", "A mund ta sillni porosinë te hyrja B?"),
    ]
    assert detail["unread_count"] == 1
    assert admin_client.post(f"{THREADS}/{arta.pk}/read").json()["unread_count"] == 0
    assert Thread.objects.get(pk=arta.pk).last_read_at is not None


def test_messages_that_arrive_after_the_admins_screen_stay_unread(admin_client, conversation):
    seen = admin_client.get(f"{THREADS}/{conversation.pk}").json()["messages"][-1]["id"]
    post_meta("instagram", ig_text("Edhe diçka tjetër", mid="ig_mid_late"))
    read = admin_client.post(f"{THREADS}/{conversation.pk}/read", {"through": seen}, format="json").json()
    assert read["unread_count"] == 1
    newest = admin_client.get(f"{THREADS}/{conversation.pk}").json()["messages"][-1]["id"]
    assert admin_client.post(f"{THREADS}/{conversation.pk}/read", {"through": newest}, format="json").json()["unread_count"] == 0


def test_an_admin_label_names_an_instagram_guest(admin_client, conversation):
    assert admin_client.get(THREADS).json()[0]["display_name"] == "Instagram guest ···0099"
    labelled = admin_client.patch(f"{THREADS}/{conversation.pk}", {"staff_label": "  Arta K.  "}, format="json").json()
    assert (labelled["display_name"], labelled["staff_label"]) == ("Arta K.", "Arta K.")


def test_admin_links_and_unlinks_an_order(admin_client, seeded, guest, conversation):
    number = place_order(guest, seeded)
    linked = admin_client.post(f"{THREADS}/{conversation.pk}/link", {"order_number": number}, format="json")
    assert linked.status_code == 200
    assert (linked.json()["order_number"], linked.json()["linked_by"]) == (number, "nina-admin")

    missing = admin_client.post(f"{THREADS}/{conversation.pk}/link", {"order_number": 999999}, format="json")
    assert missing.status_code == 404 and missing.json() == {"code": "order_not_found"}
    assert Thread.objects.get().order.number == number  # a failed attempt changes nothing

    unlinked = admin_client.post(f"{THREADS}/{conversation.pk}/link", {"order_number": None}, format="json").json()
    assert unlinked["order_number"] is None and unlinked["linked_by"] is None


def test_a_matching_whatsapp_number_is_only_a_suggestion(admin_client, seeded, guest):
    number = place_order(guest, seeded, phone="044 123 456")
    phone, user_id = "38344123456", "XK.1000000000000000044"
    payload = fx.whatsapp_payload(
        [wa_message("text", "wamid.S1", phone=phone, user_id=user_id, text={"body": "A u nis porosia?"})],
        [fx.whatsapp_contact(phone, user_id, "Arta K.")],
    )
    post_meta("whatsapp", payload)
    thread = Thread.objects.get()
    detail = admin_client.get(f"{THREADS}/{thread.pk}").json()
    assert detail["suggested_order_numbers"] == [number] and detail["order_number"] is None
    thread.refresh_from_db()
    assert thread.order_id is None and thread.linked_at is None


def test_instagram_conversations_get_no_order_suggestions(admin_client, seeded, guest, conversation):
    place_order(guest, seeded)
    assert admin_client.get(f"{THREADS}/{conversation.pk}").json()["suggested_order_numbers"] == []


def test_sample_conversations_never_show_where_fixtures_are_off(settings, admin_client):
    load_samples()
    sample = Thread.objects.filter(is_fixture=True).first()
    settings.NINAS = {**settings.NINAS, "ALLOW_DEMO_FIXTURES": False}
    assert admin_client.get(THREADS).json() == []
    assert admin_client.get(f"{THREADS}/{sample.pk}").status_code == 404
    with pytest.raises(CommandError):
        load_samples()


# --- Privacy ------------------------------------------------------------------------------------------


def test_logs_never_contain_message_text_or_provider_ids(caplog):
    caplog.set_level(logging.DEBUG)
    broken = fx.instagram_message(GUEST, IG, "ig_private_bad", ago(), "Numri im 044 777 888, hyrja B")
    broken["timestamp"] = None
    fine = fx.instagram_message(GUEST, IG, "ig_private_ok", ago(), "Adresa ime: Rr. Garibaldi 12")
    post_meta("instagram", fx.instagram_payload(broken, fine))
    post_meta("instagram", ig_text("Tjetër"), signature="sha256=" + "0" * 64)
    post_viber(fx.viber_message("viber-private==", "Luan H.", 5741311803571721003, ago(), "Rr. Nëna Terezë 5"))
    logged = caplog.text
    assert "1 failed" in logged  # the failure itself is visible to operators
    for private in ("044 777 888", "Garibaldi", "Terezë", "Luan", GUEST, "viber-private", "ig_private", "test-ig-secret"):
        assert private not in logged


def test_the_log_filter_masks_webhook_verification_tokens():
    from ninas.desk.logging import RedactSecretsFilter

    record = logging.LogRecord("django.server", logging.INFO, __file__, 1, '"GET /webhooks/instagram?hub.mode=subscribe&hub.verify_token=short&hub.challenge=123" 200 3', None, None)
    RedactSecretsFilter().filter(record)
    assert "short" not in record.getMessage() and "hub.verify_token=[redacted]" in record.getMessage()


# ── Connecting the real accounts ─────────────────────────────────────────────────────────────


def wa_echo_payload(echoes, *, account=fx.WHATSAPP_ACCOUNT, phone_id=fx.WHATSAPP_PHONE_ID, metadata=True):
    value = {"messaging_product": "whatsapp", "message_echoes": echoes}
    if metadata:
        value["metadata"] = {"display_phone_number": "38338000000", "phone_number_id": phone_id}
    return {"object": "whatsapp_business_account", "entry": [{"id": account, "changes": [{"field": "smb_message_echoes", "value": value}]}]}


def wa_echo(wamid, *, to="38344000003", to_user_id="XK.1000000000000000003", minutes_ago=0, **content):
    return {
        "from": "38338000000",
        "to": to,
        "to_user_id": to_user_id,
        "id": wamid,
        "timestamp": str(int(ago(minutes_ago).timestamp())),
        **content,
    }


def test_whatsapp_app_replies_with_coexistence_join_the_guests_thread():
    contacts = [fx.whatsapp_contact("38344000003", "XK.1000000000000000003", "Drita S.")]
    asked = fx.whatsapp_payload([wa_message("text", "wamid.Q1", minutes_ago=3, text={"body": "A sillni deri në Dardani?"})], contacts)
    assert post_meta("whatsapp", asked).status_code == 200
    thread = Thread.objects.get(channel="whatsapp")
    assert thread.unread_count == 1

    reply = wa_echo_payload([wa_echo("wamid.R1", type="text", text={"body": "Po, deri në 30 minuta."})])
    assert post_meta("whatsapp", reply).status_code == 200
    thread.refresh_from_db()
    assert Thread.objects.filter(channel="whatsapp").count() == 1  # the same guest, the same thread
    out = Message.objects.get(provider_message_id="wamid.R1")
    assert (out.direction, out.body, out.thread_id) == ("out", "Po, deri në 30 minuta.", thread.id)
    assert thread.unread_count == 0 and thread.display_name == "Drita S."  # a reply from the app means it was seen

    # Retried and non-text echoes behave like the guest's messages.
    assert post_meta("whatsapp", reply).status_code == 200
    assert Message.objects.filter(provider_message_id="wamid.R1").count() == 1
    photo = wa_echo_payload([wa_echo("wamid.R2", type="image", image={"caption": "Menyja e sotme", "id": "media-1"})])
    post_meta("whatsapp", photo)
    sent = Message.objects.get(provider_message_id="wamid.R2")
    assert (sent.kind, sent.body, sent.attachment_types) == ("attachment", "Menyja e sotme", ["image"])


def test_whatsapp_echoes_for_another_account_or_number_are_dropped():
    for payload in (
        wa_echo_payload([wa_echo("wamid.X1", type="text", text={"body": "x"})], account="1111"),
        wa_echo_payload([wa_echo("wamid.X2", type="text", text={"body": "x"})], phone_id="2222"),
    ):
        assert post_meta("whatsapp", payload).status_code == 200
    assert not Message.objects.exists()
    # Without metadata the business account alone decides, and it is Nina's.
    post_meta("whatsapp", wa_echo_payload([wa_echo("wamid.X3", type="text", text={"body": "ok"})], metadata=False))
    assert Message.objects.filter(provider_message_id="wamid.X3", direction="out").exists()


def test_instagram_accepts_either_configured_app_secret(settings):
    settings.INBOX = {**settings.INBOX, "instagram": {**settings.INBOX["instagram"], "app_secret": "insta-app-secret, meta-app-secret"}}
    for n, secret in enumerate(("insta-app-secret", "meta-app-secret")):
        body = encode(ig_text(f"Pyetje {n}", mid=f"ig_two_{n}"))
        assert post_meta("instagram", body=body, signature=meta_signature(body, secret)).status_code == 200
    body = encode(ig_text("x", mid="ig_bad"))
    assert post_meta("instagram", body=body, signature=meta_signature(body, "some-other-secret")).status_code == 403
    assert Message.objects.filter(channel="instagram").count() == 2


def test_purge_inbox_deletes_conversations_after_the_retention_period(settings):
    load_samples()
    old, recent = Thread.objects.order_by("id")[:2]
    Thread.objects.filter(pk=old.pk).update(last_message_at=timezone.now() - timedelta(days=400))
    out = io.StringIO()
    call_command("purge_inbox", stdout=out)
    assert "older than 365 days" in out.getvalue()
    assert not Thread.objects.filter(pk=old.pk).exists() and not Message.objects.filter(thread_id=old.pk).exists()
    assert Thread.objects.filter(pk=recent.pk).exists()

    settings.NINAS = {**settings.NINAS, "INBOX_RETENTION_DAYS": 30}
    Thread.objects.filter(pk=recent.pk).update(last_message_at=timezone.now() - timedelta(days=31))
    call_command("purge_inbox", stdout=io.StringIO())
    assert not Thread.objects.filter(pk=recent.pk).exists()
    with pytest.raises(CommandError):
        call_command("purge_inbox", "--days", "0", stdout=io.StringIO())
