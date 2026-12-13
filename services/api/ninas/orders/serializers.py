import phonenumbers
from rest_framework import serializers

from ninas.catalog.models import MenuCategory, MenuItem, RestaurantSettings

from .models import Fulfillment, Order, OrderStatus, PaymentMethod, Quote
from .phone import InvalidPhone, normalise_phone
from .pricing import MAX_LINES, MAX_QUANTITY_PER_LINE, normalise_items

GUEST_TOKEN_PATTERN = r"^[A-Za-z0-9_-]{43,128}$"  # ≥ 256 bits of base64url entropy from the device


# ---------- Menu ----------------------------------------------------------------------------------
class MenuItemSerializer(serializers.ModelSerializer):
    category = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    photo_url = serializers.CharField(
        allow_null=True, read_only=True, help_text="Path of the uploaded photo on this API, or null."
    )

    class Meta:
        model = MenuItem
        fields = [
            "id", "slug", "name", "description", "category", "price_cents", "image_key", "photo_url",
            "is_available", "is_featured", "is_popular",
        ]
        read_only_fields = fields  # response only: every field is always present


class MenuCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuCategory
        fields = ["slug", "name"]
        read_only_fields = fields


class PickupPointSerializer(serializers.Serializer):
    name = serializers.CharField()
    address = serializers.CharField(allow_blank=True)
    lat = serializers.FloatField(allow_null=True)
    lng = serializers.FloatField(allow_null=True)


class RestaurantPublicSerializer(serializers.ModelSerializer):
    pickup = serializers.SerializerMethodField()
    phone = serializers.SerializerMethodField(help_text="The restaurant's phone for guests, e.g. +383 44 123 456, or null.")
    phone_e164 = serializers.SerializerMethodField(help_text="The same number for a tel: link, e.g. +38344123456, or null.")

    class Meta:
        model = RestaurantSettings
        fields = ["accepting_orders", "pickup", "phone", "phone_e164"]
        read_only_fields = fields

    def get_pickup(self, obj) -> PickupPointSerializer:
        return pickup_payload(obj)

    def get_phone(self, obj) -> str | None:
        parsed = _restaurant_phone(obj)
        return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.INTERNATIONAL) if parsed else None

    def get_phone_e164(self, obj) -> str | None:
        parsed = _restaurant_phone(obj)
        return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164) if parsed else None


def _restaurant_phone(obj):
    """The contact phone as entered in Restaurant settings, if it is a valid number."""
    try:
        parsed = phonenumbers.parse(obj.contact_phone or "", "XK")
    except phonenumbers.NumberParseException:
        return None
    return parsed if phonenumbers.is_valid_number(parsed) else None


def pickup_payload(settings_obj: RestaurantSettings) -> dict:
    return {
        "name": settings_obj.pickup_name,
        "address": settings_obj.pickup_address,
        "lat": float(settings_obj.pickup_lat) if settings_obj.pickup_lat is not None else None,
        "lng": float(settings_obj.pickup_lng) if settings_obj.pickup_lng is not None else None,
    }




class MenuResponseSerializer(serializers.Serializer):
    items = MenuItemSerializer(many=True)
    categories = MenuCategorySerializer(many=True, help_text="Sections that have dishes, in menu order.")
    restaurant = RestaurantPublicSerializer()


# ---------- Quotes --------------------------------------------------------------------------------
class CartItemSerializer(serializers.Serializer):
    menu_item_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY_PER_LINE)


class DestinationSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)
    address_line = serializers.CharField(max_length=160, allow_blank=True, default="", trim_whitespace=True)
    address_details = serializers.CharField(max_length=160, allow_blank=True, default="", trim_whitespace=True)


class QuoteRequestSerializer(serializers.Serializer):
    fulfillment = serializers.ChoiceField(choices=Fulfillment.choices)
    items = CartItemSerializer(many=True, max_length=MAX_LINES)
    destination = DestinationSerializer(required=False, allow_null=True)

    def validate_items(self, items):
        items = normalise_items(items)
        if any(item["quantity"] > MAX_QUANTITY_PER_LINE for item in items):
            raise serializers.ValidationError(f"Order at most {MAX_QUANTITY_PER_LINE} of each menu item.")
        return items


class QuoteLineSerializer(serializers.Serializer):
    menu_item_id = serializers.IntegerField()
    name = serializers.CharField()
    unit_price_cents = serializers.IntegerField()
    quantity = serializers.IntegerField()
    line_total_cents = serializers.IntegerField()
    available = serializers.BooleanField()


class ProblemSerializer(serializers.Serializer):
    code = serializers.ChoiceField(
        choices=[
            "empty_cart", "unknown_item", "item_unavailable", "destination_required",
            "address_required", "out_of_zone", "closed",
        ]
    )
    menu_item_id = serializers.IntegerField(required=False)
    name = serializers.CharField(required=False)


class QuoteDestinationSerializer(serializers.Serializer):
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    address_line = serializers.CharField(allow_blank=True)
    address_details = serializers.CharField(allow_blank=True)


class QuoteSerializer(serializers.ModelSerializer):
    lines = QuoteLineSerializer(many=True)
    problems = ProblemSerializer(many=True)
    destination = serializers.SerializerMethodField()
    fulfillment = serializers.ChoiceField(choices=Fulfillment.choices)

    class Meta:
        model = Quote
        fields = [
            "id", "expires_at", "fulfillment", "lines", "food_cents", "delivery_cents", "total_cents",
            "eligible", "zone_name", "problems", "destination",
        ]
        read_only_fields = fields

    def get_destination(self, obj) -> QuoteDestinationSerializer(allow_null=True):  # type: ignore[valid-type]
        if obj.lat is None:
            return None
        return {
            "lat": float(obj.lat),
            "lng": float(obj.lng),
            "address_line": obj.address_line,
            "address_details": obj.address_details,
        }


# ---------- Orders --------------------------------------------------------------------------------
class CustomerSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80, trim_whitespace=True)
    phone = serializers.CharField(max_length=32)

    def validate_name(self, value: str) -> str:
        if len(value.strip()) < 2:
            raise serializers.ValidationError("Shkruaj emrin.", code="name_required")
        return value.strip()

    def validate_phone(self, value: str) -> str:
        try:
            return normalise_phone(value)
        except InvalidPhone:
            raise serializers.ValidationError("Numri i telefonit nuk është i vlefshëm.", code="invalid_phone")


class OrderCreateSerializer(serializers.Serializer):
    quote_id = serializers.UUIDField()
    guest_token = serializers.RegexField(GUEST_TOKEN_PATTERN, write_only=True)
    customer = CustomerSerializer()
    note = serializers.CharField(max_length=300, allow_blank=True, default="", trim_whitespace=True)


class ReceiptLineSerializer(serializers.Serializer):
    name = serializers.CharField()
    quantity = serializers.IntegerField()
    unit_price_cents = serializers.IntegerField()
    line_total_cents = serializers.IntegerField()


class EstimateSerializer(serializers.Serializer):
    min_minutes = serializers.IntegerField()
    max_minutes = serializers.IntegerField()


class ReceiptDestinationSerializer(serializers.Serializer):
    address_line = serializers.CharField()
    address_details = serializers.CharField(allow_blank=True)
    lat = serializers.FloatField(allow_null=True)
    lng = serializers.FloatField(allow_null=True)
    zone_name = serializers.CharField(allow_blank=True)


class ReceiptSerializer(serializers.Serializer):
    number = serializers.IntegerField()
    status = serializers.ChoiceField(choices=OrderStatus.choices)
    status_changed_at = serializers.DateTimeField()
    created_at = serializers.DateTimeField()
    fulfillment = serializers.ChoiceField(choices=Fulfillment.choices)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)
    customer_name = serializers.CharField()
    lines = ReceiptLineSerializer(many=True)
    food_cents = serializers.IntegerField()
    delivery_cents = serializers.IntegerField()
    total_cents = serializers.IntegerField()
    destination = ReceiptDestinationSerializer(allow_null=True)
    pickup = PickupPointSerializer(allow_null=True)
    estimate = EstimateSerializer(allow_null=True)


def receipt_payload(order: Order) -> dict:
    restaurant = RestaurantSettings.load()
    if order.fulfillment == Fulfillment.DELIVERY:
        est = (restaurant.delivery_estimate_min, restaurant.delivery_estimate_max)
        destination = {
            "address_line": order.address_line,
            "address_details": order.address_details,
            "lat": float(order.lat) if order.lat is not None else None,
            "lng": float(order.lng) if order.lng is not None else None,
            "zone_name": order.zone_name,
        }
        pickup = None
    else:
        est = (restaurant.pickup_estimate_min, restaurant.pickup_estimate_max)
        destination = None
        pickup = pickup_payload(restaurant)
    estimate = {"min_minutes": est[0], "max_minutes": est[1]} if est[0] and est[1] else None
    return {
        "number": order.number,
        "status": order.status,
        "status_changed_at": order.status_changed_at,
        "created_at": order.created_at,
        "fulfillment": order.fulfillment,
        "payment_method": order.payment_method,
        "customer_name": order.customer_name,
        "lines": [
            {
                "name": ln.name,
                "quantity": ln.quantity,
                "unit_price_cents": ln.unit_price_cents,
                "line_total_cents": ln.line_total_cents,
            }
            for ln in order.lines.all()
        ],
        "food_cents": order.food_cents,
        "delivery_cents": order.delivery_cents,
        "total_cents": order.total_cents,
        "destination": destination,
        "pickup": pickup,
        # Shown only when the restaurant configured one.
        "estimate": estimate if order.status != OrderStatus.COMPLETED else None,
    }


class QuoteChangedSerializer(serializers.Serializer):
    code = serializers.CharField()
    quote = QuoteSerializer()
    previous_total_cents = serializers.IntegerField()


class ErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField(required=False)
