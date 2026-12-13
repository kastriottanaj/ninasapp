from django.core.exceptions import ValidationError
from django.db import models


class Category(models.TextChoices):
    PIZZA = "pizza", "Pizza"
    BURGER = "burger", "Burger"
    WRAP = "wrap", "Wrap"


class MenuItem(models.Model):
    """One dish. Prices are integer euro cents and are only ever read from here by the server."""

    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=200, blank=True)
    category = models.CharField(max_length=20, choices=Category.choices)
    price_cents = models.PositiveIntegerField()
    image_key = models.CharField(
        max_length=40, blank=True, help_text="Key of the bundled photo in the mobile app (e.g. 'pizza')."
    )
    is_available = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False, help_text="Shown as the wide hero on Kreu.")
    is_popular = models.BooleanField(default=False, help_text="Shown under 'Më të preferuarat'.")
    sort_order = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return self.name


def _validate_polygon(value):
    if not isinstance(value, list) or len(value) < 3:
        raise ValidationError("A zone polygon needs at least three [lat, lng] points.")
    for point in value:
        if (
            not isinstance(point, (list, tuple))
            or len(point) != 2
            or not all(isinstance(c, (int, float)) for c in point)
            or not (-90 <= point[0] <= 90 and -180 <= point[1] <= 180)
        ):
            raise ValidationError("Each polygon point must be [lat, lng] in degrees.")


class DeliveryZone(models.Model):
    """A delivery area with a fixed fee.

    Zones are evaluated in ascending ``priority`` (then id). The first zone whose closed polygon
    contains the destination wins, so a point on the shared edge of Qendër and Periferi is always
    priced as the higher-priority zone. Customers never choose a zone: it is derived from the pin.
    """

    name = models.CharField(max_length=60)
    fee_cents = models.PositiveIntegerField()
    polygon = models.JSONField(validators=[_validate_polygon], help_text="[[lat, lng], ...] in order.")
    priority = models.PositiveIntegerField(default=100)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["priority", "id"]

    def __str__(self) -> str:
        return f"{self.name} ({self.fee_cents} c)"


def validate_contact_phone(value: str) -> None:
    from ninas.orders.phone import InvalidPhone, normalise_phone

    try:
        normalise_phone(value)
    except InvalidPhone as exc:
        raise ValidationError("Enter a valid phone number, e.g. +383 44 123 456.") from exc


class RestaurantSettings(models.Model):
    """Singleton (pk=1) holding the restaurant's configurable operating details."""

    pickup_name = models.CharField(max_length=80, default="Nina’s")
    pickup_address = models.CharField(max_length=160, blank=True)
    pickup_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    pickup_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    accepting_orders = models.BooleanField(default=True)
    # Estimates are only shown to guests when the restaurant has configured them.
    delivery_estimate_min = models.PositiveIntegerField(null=True, blank=True)
    delivery_estimate_max = models.PositiveIntegerField(null=True, blank=True)
    pickup_estimate_min = models.PositiveIntegerField(null=True, blank=True)
    pickup_estimate_max = models.PositiveIntegerField(null=True, blank=True)
    # Shown on the public privacy and support pages (/privacy/, /support/), which the App Store
    # and Google Play listings and the app itself link to. Fill them in before the first release.
    legal_name = models.CharField(
        max_length=120, blank=True, help_text="Legal business name: the data controller in the privacy policy."
    )
    legal_address = models.CharField(max_length=200, blank=True, help_text="Business address for the privacy policy.")
    contact_email = models.EmailField(blank=True, help_text="Public address for guests and data requests.")
    contact_phone = models.CharField(
        max_length=32, blank=True, validators=[validate_contact_phone], help_text="Restaurant phone, e.g. +383 44 123 456."
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "restaurant settings"

    @classmethod
    def load(cls) -> "RestaurantSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    # The fields the public pages need, with the label used when one is missing.
    PUBLIC_DETAILS = {
        "legal_name": "legal business name",
        "legal_address": "business address",
        "contact_email": "contact email",
        "contact_phone": "contact phone",
    }

    def missing_public_details(self) -> list[str]:
        return [label for field, label in self.PUBLIC_DETAILS.items() if not getattr(self, field).strip()]

    def __str__(self) -> str:
        return "Restaurant settings"
