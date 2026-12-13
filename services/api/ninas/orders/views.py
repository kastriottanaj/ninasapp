import re

from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle
from rest_framework.views import APIView

from ninas.catalog.models import MenuCategory, MenuItem, RestaurantSettings
from ninas.desk.permissions import PublicEndpoint

from . import services
from .models import Order
from .pricing import Destination, create_quote
from .serializers import (
    ErrorSerializer,
    MenuCategorySerializer,
    MenuItemSerializer,
    MenuResponseSerializer,
    OrderCreateSerializer,
    QuoteChangedSerializer,
    QuoteRequestSerializer,
    QuoteSerializer,
    ReceiptSerializer,
    RestaurantPublicSerializer,
    receipt_payload,
)

IDEMPOTENCY_KEY = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


class PublicView(APIView):
    """Guest endpoints: no session, no cookies, no CSRF. Each one opts in explicitly."""

    authentication_classes: list = []
    permission_classes = [PublicEndpoint]
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]


class MenuView(PublicView):
    @extend_schema(operation_id="getMenu", responses=MenuResponseSerializer)
    def get(self, request):
        items = list(MenuItem.objects.select_related("category"))  # sort_order, then id
        used = {item.category_id for item in items}
        return Response(
            {
                "items": MenuItemSerializer(items, many=True).data,
                "categories": MenuCategorySerializer(
                    [c for c in MenuCategory.objects.all() if c.slug in used], many=True
                ).data,
                "restaurant": RestaurantPublicSerializer(RestaurantSettings.load()).data,
            }
        )


class QuoteView(PublicView):
    throttle_scope = "quote"

    @extend_schema(operation_id="createQuote", request=QuoteRequestSerializer, responses={201: QuoteSerializer})
    def post(self, request):
        data = QuoteRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        dest = data.validated_data.get("destination")
        quote = create_quote(
            data.validated_data["fulfillment"],
            data.validated_data["items"],
            Destination(**dest) if dest else None,
        )
        return Response(QuoteSerializer(quote).data, status=status.HTTP_201_CREATED)


class OrderCreateView(PublicView):
    throttle_scope = "order"

    @extend_schema(
        operation_id="createOrder",
        request=OrderCreateSerializer,
        parameters=[
            OpenApiParameter(
                "Idempotency-Key", str, OpenApiParameter.HEADER, required=True,
                description="Client-generated key reused on every retry of the same submission.",
            )
        ],
        responses={
            201: OpenApiResponse(ReceiptSerializer, description="Order created."),
            200: OpenApiResponse(ReceiptSerializer, description="Retry of an order that already exists."),
            409: OpenApiResponse(QuoteChangedSerializer, description="Prices or availability changed."),
            422: OpenApiResponse(ErrorSerializer, description="Quote not eligible or key reused."),
        },
    )
    def post(self, request):
        key = request.headers.get("Idempotency-Key", "")
        if not IDEMPOTENCY_KEY.match(key):
            return Response({"code": "idempotency_key_required"}, status=status.HTTP_400_BAD_REQUEST)
        data = OrderCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        try:
            result = services.place_order(
                idempotency_key=key,
                quote_id=v["quote_id"],
                guest_token=v["guest_token"],
                customer_name=v["customer"]["name"],
                customer_phone=v["customer"]["phone"],
                note=v["note"],
            )
        except services.QuoteChanged as exc:
            return Response(
                {
                    "code": exc.code,
                    "quote": QuoteSerializer(exc.quote).data,
                    "previous_total_cents": exc.previous.total_cents,
                },
                status=status.HTTP_409_CONFLICT,
            )
        except services.NotEligible as exc:
            return Response(
                {"code": exc.code, "quote": QuoteSerializer(exc.quote).data},
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        except services.QuoteNotFound as exc:
            return Response({"code": exc.code}, status=status.HTTP_409_CONFLICT)
        except (services.IdempotencyMismatch, services.GuestTokenReused) as exc:
            return Response({"code": exc.code}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        order = Order.objects.prefetch_related("lines").get(pk=result.order.pk)
        return Response(
            ReceiptSerializer(receipt_payload(order)).data,
            status=status.HTTP_201_CREATED if result.created else status.HTTP_200_OK,
        )


class ReceiptView(PublicView):
    throttle_scope = "receipt"

    @extend_schema(
        operation_id="getReceipt",
        parameters=[
            OpenApiParameter(
                "X-Guest-Token", str, OpenApiParameter.HEADER, required=True,
                description="The private token the device generated when it placed the order.",
            )
        ],
        responses={200: ReceiptSerializer, 404: ErrorSerializer},
    )
    def get(self, request):
        token = request.headers.get("X-Guest-Token", "")
        order = None
        if 43 <= len(token) <= 128:
            order = (
                Order.objects.prefetch_related("lines")
                .filter(guest_token_hash=services.hash_token(token))
                .first()
            )
        if order is None:
            # Same answer for malformed, unknown and other guests' tokens.
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(ReceiptSerializer(receipt_payload(order)).data)
