"""Order accuracy: the brief's pricing scenarios, all computed on the server."""

import pytest

from ninas.catalog import demo_seed
from ninas.catalog.geo import contains, first_matching_zone
from ninas.catalog.models import DeliveryZone
from ninas.parsers import BoundedJSONParser

from .conftest import cart, quote, two_dishes

pytestmark = pytest.mark.django_db


def test_delivery_to_qender_is_7_50_plus_1_50_equals_9_00(seeded, guest):
    q = quote(guest, two_dishes(seeded))
    assert (q["food_cents"], q["delivery_cents"], q["total_cents"]) == (750, 150, 900)
    assert q["zone_name"] == "Qendër" and q["eligible"] is True and q["problems"] == []


def test_same_cart_for_pickup_is_7_50_without_an_address(seeded, guest):
    q = quote(guest, two_dishes(seeded), fulfillment="pickup", destination=demo_seed.SAMPLE_QENDER)
    assert (q["food_cents"], q["delivery_cents"], q["total_cents"]) == (750, 0, 750)
    assert q["destination"] is None  # pickup never keeps the delivery address


def test_quote_json_budget_is_checked_before_loading_the_cart(guest, monkeypatch):
    monkeypatch.setattr(BoundedJSONParser, "max_body_bytes", 16)
    response = guest.post("/api/v1/quotes", {"fulfillment": "pickup", "items": []}, format="json")
    assert response.status_code == 413 and response.json()["code"] == "request_too_large"


def test_second_zone_quote_is_10_00(seeded, guest):
    q = quote(guest, two_dishes(seeded), destination=demo_seed.SAMPLE_PERIFERI)
    assert (q["zone_name"], q["delivery_cents"], q["total_cents"]) == ("Periferi", 250, 1000)


def test_out_of_range_address_is_not_eligible(seeded, guest):
    q = quote(guest, two_dishes(seeded), destination=demo_seed.SAMPLE_OUT_OF_RANGE)
    assert q["eligible"] is False
    assert {"code": "out_of_zone"} in q["problems"]
    assert q["delivery_cents"] is None and q["total_cents"] == 750


def test_delivery_without_pin_shows_subtotal_only(seeded, guest):
    q = quote(guest, two_dishes(seeded), destination=None)
    assert q["delivery_cents"] is None and q["eligible"] is False
    assert {"code": "destination_required"} in q["problems"]


def test_street_is_required_for_delivery(seeded, guest):
    q = quote(guest, two_dishes(seeded), destination={**demo_seed.SAMPLE_QENDER, "address_line": " "})
    assert {"code": "address_required"} in q["problems"] and q["delivery_cents"] == 150


def test_client_cannot_choose_a_cheaper_zone_or_price(seeded, guest):
    body = {
        "fulfillment": "delivery",
        "items": [{"menu_item_id": seeded["pizza-ninas"].id, "quantity": 1, "price_cents": 1}],
        "destination": {**demo_seed.SAMPLE_PERIFERI, "zone": "Qendër", "fee_cents": 0},
        "delivery_cents": 0,
    }
    q = guest.post("/api/v1/quotes", body, format="json").json()
    assert (q["food_cents"], q["delivery_cents"], q["zone_name"]) == (400, 250, "Periferi")


def test_unavailable_dish_blocks_the_quote(seeded, guest):
    seeded["ninas-burger"].is_available = False
    seeded["ninas-burger"].save()
    q = quote(guest, two_dishes(seeded))
    assert q["eligible"] is False
    assert any(p["code"] == "item_unavailable" for p in q["problems"])


def test_duplicate_lines_are_merged_and_quantities_bounded(seeded, guest):
    q = quote(guest, cart(seeded, **{"twister": 2}) + cart(seeded, **{"twister": 1}))
    assert q["lines"][0]["quantity"] == 3 and q["food_cents"] == 900
    bad = guest.post(
        "/api/v1/quotes",
        {"fulfillment": "pickup", "items": [{"menu_item_id": seeded["twister"].id, "quantity": 99}]},
        format="json",
    )
    assert bad.status_code == 400


def test_boundary_handling_is_deterministic(seeded):
    square = [[0.0, 0.0], [0.0, 1.0], [1.0, 1.0], [1.0, 0.0]]
    assert contains(square, (0.5, 0.5))
    assert contains(square, (0.0, 0.5))  # on an edge counts as inside
    assert contains(square, (1.0, 1.0))  # on a vertex counts as inside
    assert not contains(square, (1.0000001, 0.5))
    # A point on Qendër's own vertex sits inside both polygons; priority always picks Qendër.
    lat, lng = demo_seed.QENDER[0]
    zones = DeliveryZone.objects.filter(is_active=True)
    assert first_matching_zone(zones, lat, lng).name == "Qendër"


# ── All of Kosovo ────────────────────────────────────────────────────────────────────────────

KOSOVO_TOWNS = {
    "Prizren": (42.2139, 20.7397),
    "Pejë": (42.6593, 20.2883),
    "Gjakovë": (42.3803, 20.4308),
    "Mitrovicë": (42.8914, 20.8660),
    "Ferizaj": (42.3702, 21.1553),
    "Gjilan": (42.4635, 21.4694),
    "Dragash": (42.0625, 20.6533),
}
OUTSIDE = {"Skopje": (41.9973, 21.4280), "Tirana": (41.3275, 19.8187), "Niš": (43.3209, 21.8958), "Kukës": (42.0769, 20.4219)}


@pytest.mark.parametrize("town", sorted(KOSOVO_TOWNS))
def test_every_town_in_kosovo_gets_a_delivery_quote(seeded, guest, town):
    lat, lng = KOSOVO_TOWNS[town]
    q = quote(guest, two_dishes(seeded), destination={"lat": lat, "lng": lng, "address_line": town})
    assert q["eligible"], q["problems"]
    assert (q["zone_name"], q["delivery_cents"], q["total_cents"]) == ("Kosovë", 250, 1000)


@pytest.mark.parametrize("place", sorted(OUTSIDE))
def test_places_outside_kosovo_stay_out_of_range(seeded, guest, place):
    lat, lng = OUTSIDE[place]
    q = quote(guest, two_dishes(seeded), destination={"lat": lat, "lng": lng, "address_line": place})
    assert not q["eligible"] and [p["code"] for p in q["problems"]] == ["out_of_zone"]


def test_the_city_centre_keeps_its_own_fee_inside_kosovo(seeded, guest):
    q = quote(guest, two_dishes(seeded), destination=demo_seed.SAMPLE_QENDER)
    assert (q["zone_name"], q["delivery_cents"]) == ("Qendër", 150)


def test_set_kosovo_zone_creates_then_updates_the_fee(db):
    from io import StringIO

    from django.core.management import CommandError, call_command

    from ninas.catalog.models import DeliveryZone

    call_command("set_kosovo_zone", "--fee", "3,00", stdout=StringIO())
    zone = DeliveryZone.objects.get(name="Kosovë")
    assert (zone.fee_cents, zone.priority, zone.is_active, len(zone.polygon)) == (300, 100, True, 270)
    call_command("set_kosovo_zone", "--fee", "2.50", "--priority", "40", stdout=StringIO())
    zone.refresh_from_db()
    assert (zone.fee_cents, zone.priority) == (250, 40) and DeliveryZone.objects.filter(name="Kosovë").count() == 1
    for args in (
        ("--fee", "free"),
        ("--fee", "2.555"),
        ("--fee", "NaN"),
        ("--fee", "0", "--name", " "),
        ("--fee", "0", "--priority", "-1"),
    ):
        with pytest.raises(CommandError):
            call_command("set_kosovo_zone", *args, stdout=StringIO())
    zone.refresh_from_db()
    assert (zone.fee_cents, zone.priority) == (250, 40) and DeliveryZone.objects.count() == 1
