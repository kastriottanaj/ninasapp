import uuid

from django.conf import settings
from django.db import models


class Fulfillment(models.TextChoices):
    DELIVERY = "delivery", "Delivery"
    PICKUP = "pickup", "Pickup"


class OrderStatus(models.TextChoices):
    NEW = "new", "New"
    PREPARING = "preparing", "Preparing"
    READY = "ready", "Ready"
    COMPLETED = "completed", "Completed"


# The only transitions the desk may perform: New → Preparing → Ready → Completed.
NEXT_STATUS = {
    OrderStatus.NEW: OrderStatus.PREPARING,
    OrderStatus.PREPARING: OrderStatus.READY,
    OrderStatus.READY: OrderStatus.COMPLETED,
}
ACTIVE_STATUSES = (OrderStatus.NEW, OrderStatus.PREPARING, OrderStatus.READY)


class PaymentMethod(models.TextChoices):
    CASH = "cash", "Cash on delivery or pickup"


class Quote(models.Model):
    """A server-priced, expiring offer for one cart + destination. Never trusted from the client."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    fulfillment = models.CharField(max_length=10, choices=Fulfillment.choices)
    # Normalised request inputs, so the server can re-price exactly the same thing at confirmation.
    items = models.JSONField()  # [{"menu_item_id": int, "quantity": int}]
    address_line = models.CharField(max_length=160, blank=True)
    address_details = models.CharField(max_length=160, blank=True)
    lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    # Server-computed outputs.
    lines = models.JSONField()
    zone = models.ForeignKey("catalog.DeliveryZone", null=True, blank=True, on_delete=models.SET_NULL)
    zone_name = models.CharField(max_length=60, blank=True)
    food_cents = models.PositiveIntegerField()
    delivery_cents = models.PositiveIntegerField(null=True, blank=True)
    total_cents = models.PositiveIntegerField()
    eligible = models.BooleanField()
    problems = models.JSONField(default=list)

    class Meta:
        indexes = [models.Index(fields=["expires_at"])]


class Order(models.Model):
    number = models.PositiveIntegerField(unique=True, editable=False)
    status = models.CharField(max_length=12, choices=OrderStatus.choices, default=OrderStatus.NEW)
    # Incremented on every status change; the desk sends the version it saw to avoid silent overwrites.
    version = models.PositiveIntegerField(default=1)
    fulfillment = models.CharField(max_length=10, choices=Fulfillment.choices)
    payment_method = models.CharField(max_length=10, choices=PaymentMethod.choices, default=PaymentMethod.CASH)

    customer_name = models.CharField(max_length=80)
    customer_phone = models.CharField(max_length=20, help_text="E.164")
    note = models.CharField(max_length=300, blank=True)

    address_line = models.CharField(max_length=160, blank=True)
    address_details = models.CharField(max_length=160, blank=True)
    lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    zone_name = models.CharField(max_length=60, blank=True)

    food_cents = models.PositiveIntegerField()
    delivery_cents = models.PositiveIntegerField()
    total_cents = models.PositiveIntegerField()

    quote = models.OneToOneField(Quote, null=True, blank=True, on_delete=models.SET_NULL, related_name="order")
    idempotency_key = models.CharField(max_length=64, unique=True)
    request_fingerprint = models.CharField(max_length=64)
    # SHA-256 of the guest's private receipt token; the token itself is never stored.
    guest_token_hash = models.CharField(max_length=64, unique=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    status_changed_at = models.DateTimeField(auto_now_add=True)
    # Set by `manage.py purge_guest_data`: contact and location details erased, totals kept.
    personal_data_erased_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["status", "-created_at"])]
        permissions = [("access_desk", "Can use the restaurant desk")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(total_cents=models.F("food_cents") + models.F("delivery_cents")),
                name="order_total_is_food_plus_delivery",
            ),
        ]

    def __str__(self) -> str:
        return f"#{self.number}"

    @property
    def has_pin(self) -> bool:
        return self.lat is not None and self.lng is not None


class OrderLine(models.Model):
    order = models.ForeignKey(Order, related_name="lines", on_delete=models.CASCADE)
    menu_item = models.ForeignKey("catalog.MenuItem", null=True, on_delete=models.SET_NULL)
    name = models.CharField(max_length=80)
    unit_price_cents = models.PositiveIntegerField()
    quantity = models.PositiveIntegerField()
    line_total_cents = models.PositiveIntegerField()

    class Meta:
        ordering = ["id"]


class OrderEvent(models.Model):
    order = models.ForeignKey(Order, related_name="events", on_delete=models.CASCADE)
    from_status = models.CharField(max_length=12, blank=True)
    to_status = models.CharField(max_length=12)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
