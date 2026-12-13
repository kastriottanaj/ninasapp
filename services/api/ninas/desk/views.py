from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth import login as auth_login
from django.contrib.auth import logout as auth_logout
from django.db.models import Count, Q
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django_otp import devices_for_user, match_token
from django_otp import login as otp_login
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from ninas.catalog.models import RestaurantSettings
from ninas.inbox.views import unread_conversations
from ninas.orders import services
from ninas.orders.models import ACTIVE_STATUSES, Fulfillment, Order, OrderStatus
from ninas.orders.serializers import ErrorSerializer, pickup_payload

from .models import DeskSession
from .permissions import DESK_PERMISSION, PublicEndpoint, user_is_verified
from .serializers import (
    CsrfSerializer,
    DeliveriesSerializer,
    LoginSerializer,
    OverviewSerializer,
    SessionSerializer,
    StaffOrderSerializer,
    StaleOrderSerializer,
    TransitionSerializer,
)
from .throttles import LoginIpThrottle, LoginUsernameThrottle


def session_payload(request) -> dict:
    user = request.user
    return {
        "username": user.get_username(),
        "display_name": user.get_full_name() or user.get_username(),
        "mfa_verified": user_is_verified(user),
    }


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    permission_classes = [PublicEndpoint]

    @extend_schema(operation_id="staffCsrf", responses=CsrfSerializer)
    def get(self, request):
        return Response({"csrf_token": get_token(request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [PublicEndpoint]
    throttle_classes = [LoginIpThrottle, LoginUsernameThrottle]

    @extend_schema(
        operation_id="staffLogin",
        request=LoginSerializer,
        responses={200: SessionSerializer, 400: ErrorSerializer, 403: ErrorSerializer},
    )
    def post(self, request):
        data = LoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user = authenticate(
            request, username=data.validated_data["username"], password=data.validated_data["password"]
        )
        if user is None or not user.has_perm(DESK_PERMISSION):
            # Identical answer for unknown users, wrong passwords and non-admin accounts.
            return Response({"code": "invalid_credentials"}, status=status.HTTP_400_BAD_REQUEST)

        device = None
        if any(True for _ in devices_for_user(user, confirmed=True)):
            otp = data.validated_data.get("otp") or ""
            if not otp:
                return Response({"code": "otp_required"}, status=status.HTTP_400_BAD_REQUEST)
            device = match_token(user, otp)
            if device is None:
                return Response({"code": "invalid_otp"}, status=status.HTTP_400_BAD_REQUEST)
        elif settings.NINAS["REQUIRE_ADMIN_MFA"]:
            return Response({"code": "mfa_not_provisioned"}, status=status.HTTP_403_FORBIDDEN)

        auth_login(request, user)  # rotates the session key and the CSRF token
        if device is not None:
            otp_login(request, device)
        DeskSession.objects.create(
            user=user, session_key=request.session.session_key, mfa_verified=device is not None
        )
        return Response(session_payload(request))


class LogoutView(APIView):
    permission_classes = [PublicEndpoint]

    @extend_schema(operation_id="staffLogout", request=None, responses={204: None})
    def post(self, request):
        key = request.session.session_key
        if key:
            DeskSession.objects.filter(session_key=key).delete()
        auth_logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SessionView(APIView):
    """Used by the desk's server to decide whether to render any staff HTML at all."""

    @extend_schema(operation_id="staffSession", responses={200: SessionSerializer, 403: ErrorSerializer})
    def get(self, request):
        return Response(session_payload(request))


def _unread_conversations() -> int:
    return unread_conversations()


class OverviewView(APIView):
    @extend_schema(operation_id="staffOverview", responses=OverviewSerializer)
    def get(self, request):
        counts = Order.objects.aggregate(
            active=Count("id", filter=Q(status__in=ACTIVE_STATUSES)),
            new=Count("id", filter=Q(status=OrderStatus.NEW)),
            kitchen=Count("id", filter=Q(status=OrderStatus.PREPARING)),
        )
        return Response(
            {
                "active_orders": counts["active"],
                "new_orders": counts["new"],
                "in_kitchen": counts["kitchen"],
                "unread_conversations": _unread_conversations(),
            }
        )


SCOPES = {
    "active": Q(status__in=ACTIVE_STATUSES),
    "all": Q(),
    **{s.value: Q(status=s.value) for s in OrderStatus},
}


class StaffOrderListView(APIView):
    @extend_schema(
        operation_id="staffListOrders",
        parameters=[
            OpenApiParameter("scope", str, enum=list(SCOPES), default="active"),
            OpenApiParameter("q", str, description="Number, guest, phone, address or dish."),
        ],
        responses=StaffOrderSerializer(many=True),
    )
    def get(self, request):
        scope = SCOPES.get(request.query_params.get("scope", "active"), SCOPES["active"])
        qs = Order.objects.filter(scope).prefetch_related("lines").order_by("-created_at")
        q = request.query_params.get("q", "").strip().lstrip("#")
        if q:
            match = (
                Q(customer_name__icontains=q)
                | Q(address_line__icontains=q)
                | Q(customer_phone__icontains=q)
                | Q(lines__name__icontains=q)
            )
            if q.isdecimal():
                try:
                    number = int(q)
                except ValueError:
                    pass
                else:
                    match |= Q(number=number)
            qs = qs.filter(match).distinct()
        return Response(StaffOrderSerializer(qs[:200], many=True).data)


class StaffOrderDetailView(APIView):
    @extend_schema(operation_id="staffGetOrder", responses={200: StaffOrderSerializer, 404: ErrorSerializer})
    def get(self, request, number: int):
        order = Order.objects.prefetch_related("lines").filter(number=number).first()
        if order is None:
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(StaffOrderSerializer(order).data)


class StaffOrderTransitionView(APIView):
    @extend_schema(
        operation_id="staffTransitionOrder",
        request=TransitionSerializer,
        responses={200: StaffOrderSerializer, 409: StaleOrderSerializer, 422: ErrorSerializer},
    )
    def post(self, request, number: int):
        data = TransitionSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            order = services.advance_status(
                number=number,
                to_status=data.validated_data["to_status"],
                expected_version=data.validated_data["expected_version"],
                actor=request.user,
            )
        except Order.DoesNotExist:
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        except services.StaleVersion as exc:
            fresh = Order.objects.prefetch_related("lines").get(pk=exc.order.pk)
            return Response(
                {"code": exc.code, "order": StaffOrderSerializer(fresh).data}, status=status.HTTP_409_CONFLICT
            )
        except services.InvalidTransition as exc:
            return Response({"code": exc.code}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        order = Order.objects.prefetch_related("lines").get(pk=order.pk)
        return Response(StaffOrderSerializer(order).data)


class DeliveriesView(APIView):
    """Map feed: active delivery destinations exactly as the guests confirmed them."""

    @extend_schema(operation_id="staffDeliveries", responses=DeliveriesSerializer)
    def get(self, request):
        orders = (
            Order.objects.filter(status__in=ACTIVE_STATUSES, fulfillment=Fulfillment.DELIVERY)
            .prefetch_related("lines")
            .order_by("-created_at")
        )
        return Response(
            {
                "orders": StaffOrderSerializer(orders, many=True).data,
                "pickup": pickup_payload(RestaurantSettings.load()),
            }
        )
