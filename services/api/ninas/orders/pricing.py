"""Server-side pricing. The only place where food subtotals, delivery fees and totals are computed."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.utils import timezone

from ninas.catalog.geo import first_matching_zone
from ninas.catalog.models import DeliveryZone, MenuItem, RestaurantSettings

from .models import Fulfillment, Quote

MAX_QUANTITY_PER_LINE = 20
MAX_LINES = 30


class ProblemCode:
    EMPTY_CART = "empty_cart"
    UNKNOWN_ITEM = "unknown_item"
    ITEM_UNAVAILABLE = "item_unavailable"
    DESTINATION_REQUIRED = "destination_required"
    ADDRESS_REQUIRED = "address_required"
    OUT_OF_ZONE = "out_of_zone"
    CLOSED = "closed"


@dataclass(frozen=True)
class Destination:
    lat: float
    lng: float
    address_line: str = ""
    address_details: str = ""


@dataclass
class Pricing:
    fulfillment: str
    items: list[dict]
    destination: Destination | None
    lines: list[dict] = field(default_factory=list)
    zone: DeliveryZone | None = None
    food_cents: int = 0
    delivery_cents: int | None = None
    problems: list[dict] = field(default_factory=list)

    @property
    def total_cents(self) -> int:
        return self.food_cents + (self.delivery_cents or 0)

    @property
    def eligible(self) -> bool:
        return not self.problems

    def offer_signature(self) -> tuple:
        """What the guest agreed to pay for. Used to detect changes between quote and confirmation."""
        return (
            tuple((ln["menu_item_id"], ln["unit_price_cents"], ln["quantity"]) for ln in self.lines),
            self.food_cents,
            self.delivery_cents,
            self.eligible,
        )


def normalise_items(items: list[dict]) -> list[dict]:
    merged: dict[int, int] = {}
    for item in items:
        merged[int(item["menu_item_id"])] = merged.get(int(item["menu_item_id"]), 0) + int(item["quantity"])
    return [{"menu_item_id": k, "quantity": v} for k, v in sorted(merged.items()) if v > 0]


def price(fulfillment: str, items: list[dict], destination: Destination | None) -> Pricing:
    items = normalise_items(items)
    result = Pricing(fulfillment=fulfillment, items=items, destination=destination)
    restaurant = RestaurantSettings.load()
    if not restaurant.accepting_orders:
        result.problems.append({"code": ProblemCode.CLOSED})
    if not items:
        result.problems.append({"code": ProblemCode.EMPTY_CART})

    menu = MenuItem.objects.in_bulk([i["menu_item_id"] for i in items])
    for item in items:
        dish = menu.get(item["menu_item_id"])
        if dish is None:
            result.problems.append({"code": ProblemCode.UNKNOWN_ITEM, "menu_item_id": item["menu_item_id"]})
            continue
        if not dish.is_available:
            result.problems.append({"code": ProblemCode.ITEM_UNAVAILABLE, "menu_item_id": dish.id, "name": dish.name})
        line_total = dish.price_cents * item["quantity"]
        result.lines.append(
            {
                "menu_item_id": dish.id,
                "name": dish.name,
                "unit_price_cents": dish.price_cents,
                "quantity": item["quantity"],
                "line_total_cents": line_total,
                "available": dish.is_available,
            }
        )
        if dish.is_available:
            result.food_cents += line_total

    if fulfillment == Fulfillment.PICKUP:
        result.delivery_cents = 0
    elif destination is None:
        result.problems.append({"code": ProblemCode.DESTINATION_REQUIRED})
    else:
        zone = first_matching_zone(DeliveryZone.objects.all(), destination.lat, destination.lng)
        if zone is None or not zone.is_active:
            result.problems.append({"code": ProblemCode.OUT_OF_ZONE})
        else:
            result.zone = zone
            result.delivery_cents = zone.fee_cents
        if not destination.address_line.strip():
            result.problems.append({"code": ProblemCode.ADDRESS_REQUIRED})
    return result


def _decimal(value: float | None) -> Decimal | None:
    return None if value is None else Decimal(str(round(value, 6)))


def save_quote(pricing: Pricing) -> Quote:
    dest = pricing.destination
    return Quote.objects.create(
        expires_at=timezone.now() + timedelta(seconds=settings.NINAS["QUOTE_TTL_SECONDS"]),
        fulfillment=pricing.fulfillment,
        items=pricing.items,
        address_line=dest.address_line.strip() if dest else "",
        address_details=dest.address_details.strip() if dest else "",
        lat=_decimal(dest.lat) if dest else None,
        lng=_decimal(dest.lng) if dest else None,
        lines=pricing.lines,
        zone=pricing.zone,
        zone_name=pricing.zone.name if pricing.zone else "",
        food_cents=pricing.food_cents,
        delivery_cents=pricing.delivery_cents,
        total_cents=pricing.total_cents,
        eligible=pricing.eligible,
        problems=pricing.problems,
    )


def create_quote(fulfillment: str, items: list[dict], destination: Destination | None) -> Quote:
    if fulfillment == Fulfillment.PICKUP:
        destination = None  # pickup never stores or requires a delivery address
    return save_quote(price(fulfillment, items, destination))


def destination_of(quote: Quote) -> Destination | None:
    if quote.lat is None or quote.lng is None:
        return None
    return Destination(float(quote.lat), float(quote.lng), quote.address_line, quote.address_details)


def quote_signature(quote: Quote) -> tuple:
    return (
        tuple((ln["menu_item_id"], ln["unit_price_cents"], ln["quantity"]) for ln in quote.lines),
        quote.food_cents,
        quote.delivery_cents,
        quote.eligible,
    )


def reprice(quote: Quote) -> Pricing:
    return price(quote.fulfillment, quote.items, destination_of(quote))
