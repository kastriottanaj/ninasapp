"""Order placement and status changes. Every mutation from the app and the desk goes through here."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass

from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from .models import NEXT_STATUS, Order, OrderEvent, OrderLine, OrderStatus, Quote
from .pricing import MAX_QUANTITY_PER_LINE, Pricing, quote_signature, reprice, save_quote


class OrderError(Exception):
    code = "order_error"


class QuoteNotFound(OrderError):
    code = "quote_not_found"


class IdempotencyMismatch(OrderError):
    """The same Idempotency-Key was reused for a different order body."""

    code = "idempotency_key_reused"


class GuestTokenReused(OrderError):
    code = "guest_token_reused"


class QuoteChanged(OrderError):
    """Prices, availability or the delivery fee changed: the guest must accept the revised quote."""

    code = "quote_changed"

    def __init__(self, quote: Quote, previous: Quote):
        super().__init__(self.code)
        self.quote = quote
        self.previous = previous


class NotEligible(OrderError):
    code = "not_eligible"

    def __init__(self, quote: Quote):
        super().__init__(self.code)
        self.quote = quote


class InvalidTransition(OrderError):
    code = "invalid_transition"


class StaleVersion(OrderError):
    """Another desk session changed the order first."""

    code = "stale_version"

    def __init__(self, order: Order):
        super().__init__(self.code)
        self.order = order


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _fingerprint(**fields) -> str:
    return hashlib.sha256(json.dumps(fields, sort_keys=True, default=str).encode()).hexdigest()


@dataclass
class PlaceResult:
    order: Order
    created: bool


def _next_number() -> int:
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval('orders_order_number_seq')")
        return cursor.fetchone()[0]


def place_order(
    *,
    idempotency_key: str,
    quote_id,
    guest_token: str,
    customer_name: str,
    customer_phone: str,
    note: str,
) -> PlaceResult:
    token_hash = hash_token(guest_token)
    fingerprint = _fingerprint(
        quote=str(quote_id), name=customer_name, phone=customer_phone, note=note, token=token_hash
    )

    existing = Order.objects.filter(idempotency_key=idempotency_key).first()
    if existing is not None:
        if existing.request_fingerprint != fingerprint:
            raise IdempotencyMismatch(IdempotencyMismatch.code)
        return PlaceResult(existing, created=False)

    quote = Quote.objects.filter(pk=quote_id).first()
    if quote is None:
        raise QuoteNotFound(QuoteNotFound.code)
    if any(item["quantity"] > MAX_QUANTITY_PER_LINE for item in quote.items):
        # Quotes created before the aggregate limit was enforced need to be replaced.
        raise QuoteNotFound(QuoteNotFound.code)

    fresh: Pricing = reprice(quote)
    already_used = Order.objects.filter(quote=quote).exists()
    if already_used or fresh.offer_signature() != quote_signature(quote):
        # Price, availability, fee or eligibility moved since the guest saw the quote (or the quote
        # was already spent). Expiry alone is not a change: the offer is re-verified right here.
        raise QuoteChanged(save_quote(fresh), previous=quote)
    if not fresh.eligible:
        raise NotEligible(quote)

    try:
        with transaction.atomic():
            order = Order.objects.create(
                number=_next_number(),
                fulfillment=quote.fulfillment,
                customer_name=customer_name,
                customer_phone=customer_phone,
                note=note,
                address_line=quote.address_line,
                address_details=quote.address_details,
                lat=quote.lat,
                lng=quote.lng,
                zone_name=fresh.zone.name if fresh.zone else "",
                food_cents=fresh.food_cents,
                delivery_cents=fresh.delivery_cents or 0,
                total_cents=fresh.total_cents,
                quote=quote,
                idempotency_key=idempotency_key,
                request_fingerprint=fingerprint,
                guest_token_hash=token_hash,
            )
            OrderLine.objects.bulk_create(
                OrderLine(
                    order=order,
                    menu_item_id=ln["menu_item_id"],
                    name=ln["name"],
                    unit_price_cents=ln["unit_price_cents"],
                    quantity=ln["quantity"],
                    line_total_cents=ln["line_total_cents"],
                )
                for ln in fresh.lines
            )
            OrderEvent.objects.create(order=order, from_status="", to_status=OrderStatus.NEW)
    except IntegrityError:
        # A concurrent retry with the same key won the race: return that order.
        winner = Order.objects.filter(idempotency_key=idempotency_key).first()
        if winner is not None and winner.request_fingerprint == fingerprint:
            return PlaceResult(winner, created=False)
        if winner is not None:
            raise IdempotencyMismatch(IdempotencyMismatch.code) from None
        if Order.objects.filter(guest_token_hash=token_hash).exists():
            raise GuestTokenReused(GuestTokenReused.code) from None
        if Order.objects.filter(quote=quote).exists():
            raise QuoteChanged(save_quote(reprice(quote)), previous=quote) from None
        raise
    return PlaceResult(order, created=True)


def advance_status(*, number: int, to_status: str, expected_version: int, actor) -> Order:
    """Move an order one step along New → Preparing → Ready → Completed, refusing stale writes."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(number=number)
        if order.version != expected_version:
            raise StaleVersion(order)
        if NEXT_STATUS.get(order.status) != to_status:
            raise InvalidTransition(InvalidTransition.code)
        previous = order.status
        order.status = to_status
        order.version += 1
        order.status_changed_at = timezone.now()
        order.save(update_fields=["status", "version", "status_changed_at", "updated_at"])
        OrderEvent.objects.create(order=order, from_status=previous, to_status=to_status, actor=actor)
    return order
