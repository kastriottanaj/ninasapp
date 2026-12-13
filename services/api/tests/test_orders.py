"""Guest ordering: idempotency, revised quotes, validation and receipt privacy."""

import logging
from datetime import timedelta

import pytest
from django.utils import timezone

from ninas.catalog import demo_seed
from ninas.catalog.models import DeliveryZone
from ninas.orders.models import Order, Quote

from .conftest import new_token, quote, submit, two_dishes

pytestmark = pytest.mark.django_db


def test_guest_places_the_9_00_order_without_an_account(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    response, token, _ = submit(guest, q["id"])
    assert response.status_code == 201, response.content
    receipt = response.json()
    assert receipt["status"] == "new" and receipt["payment_method"] == "cash"
    assert (receipt["food_cents"], receipt["delivery_cents"], receipt["total_cents"]) == (750, 150, 900)
    assert receipt["destination"]["address_line"] == "Rr. Garibaldi, 12"
    order = Order.objects.get(number=receipt["number"])
    # Accepted prices, fee, address and pin were saved with the order.
    assert (float(order.lat), float(order.lng)) == (42.6583, 21.1581)
    assert order.customer_phone == "+38344123456" and order.note == "Hyrja B"
    assert [ln.name for ln in order.lines.all()] == ["Pizza Nina’s", "Nina’s Burger"]
    assert token not in order.guest_token_hash  # only a hash is stored


def test_unchanged_fee_uses_the_current_zone_name_on_the_receipt(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    DeliveryZone.objects.filter(name=q["zone_name"]).update(name="Qendër e re")
    response, _, _ = submit(guest, q["id"])
    assert response.status_code == 201
    assert response.json()["destination"]["zone_name"] == "Qendër e re"


def test_retry_after_timeout_returns_the_original_order_and_one_record(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    first, token, key = submit(guest, q["id"])
    retry, _, _ = submit(guest, q["id"], token=token, key=key)
    assert first.status_code == 201 and retry.status_code == 200
    assert retry.json()["number"] == first.json()["number"]
    assert Order.objects.count() == 1


def test_reusing_a_key_for_a_different_order_is_refused(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    _, token, key = submit(guest, q["id"])
    other, _, _ = submit(guest, q["id"], token=token, key=key, note="Pa qepë")
    assert other.status_code == 422 and other.json()["code"] == "idempotency_key_reused"


def test_price_change_between_quote_and_submit_asks_for_acceptance(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    seeded["pizza-ninas"].price_cents = 450
    seeded["pizza-ninas"].save()
    changed, token, _ = submit(guest, q["id"])
    assert changed.status_code == 409
    body = changed.json()
    assert body["code"] == "quote_changed" and body["previous_total_cents"] == 900
    assert body["quote"]["total_cents"] == 950 and Order.objects.count() == 0
    accepted, _, _ = submit(guest, body["quote"]["id"], token=token)
    assert accepted.status_code == 201 and accepted.json()["total_cents"] == 950


def test_availability_change_is_reported_before_ordering(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    seeded["ninas-burger"].is_available = False
    seeded["ninas-burger"].save()
    changed, _, _ = submit(guest, q["id"])
    assert changed.status_code == 409
    assert any(p["code"] == "item_unavailable" for p in changed.json()["quote"]["problems"])


def test_expired_but_unchanged_quote_is_reverified_and_accepted(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    Quote.objects.filter(pk=q["id"]).update(expires_at=timezone.now() - timedelta(minutes=5))
    response, _, _ = submit(guest, q["id"])
    assert response.status_code == 201


def test_out_of_zone_quote_cannot_be_ordered(seeded, guest):
    q = quote(guest, two_dishes(seeded), destination=demo_seed.SAMPLE_OUT_OF_RANGE)
    response, _, _ = submit(guest, q["id"])
    assert response.status_code == 422 and response.json()["code"] == "not_eligible"


def test_a_spent_quote_needs_a_fresh_confirmation(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    submit(guest, q["id"])
    again, _, _ = submit(guest, q["id"])
    assert again.status_code == 409 and Order.objects.count() == 1


def test_pickup_order_is_7_50(seeded, guest):
    q = quote(guest, two_dishes(seeded), fulfillment="pickup", destination=None)
    response, _, _ = submit(guest, q["id"])
    assert response.status_code == 201
    assert response.json()["total_cents"] == 750 and response.json()["pickup"]["name"] == "Nina’s"


@pytest.mark.parametrize(
    "phone,stored",
    [("044 123 456", "+38344123456"), ("+383 49 123 456", "+38349123456"), ("+49 151 23456789", "+4915123456789")],
)
def test_local_and_international_phones(seeded, guest, phone, stored):
    q = quote(guest, two_dishes(seeded))
    response, _, _ = submit(guest, q["id"], phone=phone)
    assert response.status_code == 201
    assert Order.objects.get(number=response.json()["number"]).customer_phone == stored


def test_invalid_phone_and_missing_key_are_rejected(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    bad_phone, _, _ = submit(guest, q["id"], phone="12")
    assert bad_phone.status_code == 400
    no_key = guest.post(
        "/api/v1/orders",
        {"quote_id": q["id"], "guest_token": new_token(), "customer": {"name": "A B", "phone": "044123456"}},
        format="json",
    )
    assert no_key.status_code == 400 and no_key.json()["code"] == "idempotency_key_required"


def test_weak_guest_token_is_rejected(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    response, _, _ = submit(guest, q["id"], token="1234")
    assert response.status_code == 400


def test_receipt_token_reads_only_its_own_order(seeded, guest):
    q1 = quote(guest, two_dishes(seeded))
    first, token_a, _ = submit(guest, q1["id"])
    q2 = quote(guest, two_dishes(seeded))
    second, token_b, _ = submit(guest, q2["id"], name="Dion B.")
    a = guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=token_a)
    b = guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=token_b)
    assert a.json()["number"] == first.json()["number"]
    assert b.json()["number"] == second.json()["number"]
    assert a.json()["customer_name"] == "Arta K."
    assert guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=new_token()).status_code == 404
    assert guest.get("/api/v1/receipt").status_code == 404
    assert a["Cache-Control"] == "no-store, private"


def test_display_number_grants_no_access(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    number = submit(guest, q["id"])[0].json()["number"]
    assert guest.get(f"/api/v1/receipt?number={number}").status_code == 404
    assert guest.get(f"/api/v1/staff/orders/{number}").status_code == 403
    assert guest.get(f"/api/v1/orders/{number}").status_code == 404


def test_personal_data_and_tokens_stay_out_of_logs(seeded, guest, caplog):
    caplog.set_level(logging.DEBUG)
    q = quote(guest, two_dishes(seeded))
    _, token, _ = submit(guest, q["id"], name="Unique Guestname", phone="044 987 654")
    guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=token)
    guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=new_token())  # 404 is logged by Django
    text = caplog.text
    for secret in ("Unique Guestname", "987 654", "38344987654", token, "42.6583"):
        assert secret not in text


def test_retention_erases_old_guest_details_but_keeps_totals(seeded, guest):
    from datetime import timedelta

    from django.core.management import call_command
    from django.utils import timezone

    from ninas.orders.models import Order, Quote

    q = quote(guest, two_dishes(seeded))
    response, token, _ = submit(guest, q["id"])
    number = response.json()["number"]
    fresh_q = quote(guest, two_dishes(seeded))
    fresh, _, _ = submit(guest, fresh_q["id"], phone="044 999 888")
    Order.objects.filter(number=number).update(created_at=timezone.now() - timedelta(days=91))
    Quote.objects.filter(pk=q["id"]).update(expires_at=timezone.now() - timedelta(days=2))

    call_command("purge_guest_data", "--days", "90", stdout=__import__("io").StringIO())

    old = Order.objects.get(number=number)
    assert (old.customer_name, old.customer_phone, old.note, old.address_line, old.lat, old.lng) == ("—", "", "", "", None, None)
    assert old.total_cents == 900 and old.lines.count() == 2 and old.personal_data_erased_at is not None
    kept = Order.objects.get(number=fresh.json()["number"])
    assert kept.customer_phone == "+38344999888" and kept.lat is not None
    assert not Quote.objects.filter(pk=q["id"]).exists() and Quote.objects.filter(pk=fresh_q["id"]).exists()
    receipt = guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=token)
    assert receipt.status_code == 200 and "Garibaldi" not in receipt.content.decode()
