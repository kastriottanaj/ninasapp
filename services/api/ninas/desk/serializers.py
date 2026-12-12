from rest_framework import serializers

from ninas.orders.models import NEXT_STATUS, Fulfillment, Order, OrderStatus, PaymentMethod
from ninas.orders.serializers import PickupPointSerializer


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=256, trim_whitespace=False, style={"input_type": "password"})
    otp = serializers.RegexField(r"^\d{6}$", required=False, allow_blank=True)


class SessionSerializer(serializers.Serializer):
    username = serializers.CharField()
    display_name = serializers.CharField()
    mfa_verified = serializers.BooleanField()


class CsrfSerializer(serializers.Serializer):
    csrf_token = serializers.CharField()


class StaffOrderLineSerializer(serializers.Serializer):
    name = serializers.CharField()
    quantity = serializers.IntegerField()
    unit_price_cents = serializers.IntegerField()
    line_total_cents = serializers.IntegerField()


class StaffOrderSerializer(serializers.ModelSerializer):
    lines = StaffOrderLineSerializer(many=True, read_only=True)
    lat = serializers.FloatField(allow_null=True)
    lng = serializers.FloatField(allow_null=True)
    next_status = serializers.SerializerMethodField()
    status = serializers.ChoiceField(choices=OrderStatus.choices)
    fulfillment = serializers.ChoiceField(choices=Fulfillment.choices)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)

    class Meta:
        model = Order
        fields = [
            "number", "status", "version", "next_status", "fulfillment", "payment_method",
            "customer_name", "customer_phone", "note", "address_line", "address_details", "lat", "lng",
            "zone_name", "food_cents", "delivery_cents", "total_cents", "lines", "created_at",
            "status_changed_at",
        ]
        read_only_fields = fields

    def get_next_status(self, obj) -> serializers.ChoiceField(choices=OrderStatus.choices, allow_null=True):  # type: ignore[valid-type]
        return NEXT_STATUS.get(obj.status)


class TransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=OrderStatus.choices)
    expected_version = serializers.IntegerField(min_value=1)


class StaleOrderSerializer(serializers.Serializer):
    code = serializers.CharField()
    order = StaffOrderSerializer()


class OverviewSerializer(serializers.Serializer):
    active_orders = serializers.IntegerField()
    new_orders = serializers.IntegerField()
    in_kitchen = serializers.IntegerField()
    unread_conversations = serializers.IntegerField()


class DeliveriesSerializer(serializers.Serializer):
    orders = StaffOrderSerializer(many=True)
    pickup = PickupPointSerializer()
