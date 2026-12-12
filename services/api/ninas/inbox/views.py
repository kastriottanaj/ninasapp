"""Staff inbox API. Every view here inherits the default IsDeskAdmin permission."""

from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from ninas.orders.models import Order

from . import channels
from .models import Channel, ChannelState, Direction, Thread
from .serializers import (
    ChannelStatusSerializer,
    LabelSerializer,
    LinkOrderSerializer,
    MarkReadSerializer,
    ThreadDetailSerializer,
    ThreadSummarySerializer,
)


def visible_threads():
    """Sample conversations exist only in development; production never shows them."""
    qs = Thread.objects.select_related("order", "linked_by")
    if not channels.demo_allowed():
        qs = qs.filter(is_fixture=False)
    return qs.filter(last_message_at__isnull=False)


def unread_conversations() -> int:
    return visible_threads().filter(unread_count__gt=0).count()


def suggested_orders(thread: Thread) -> list[int]:
    """WhatsApp numbers are verified by WhatsApp, so an order placed with the same number is a
    *suggestion*. Linking it still takes an admin action."""
    if thread.channel != Channel.WHATSAPP or not thread.contact_phone or thread.order_id:
        return []
    since = timezone.now() - timedelta(days=30)
    phone = "+" + thread.contact_phone.lstrip("+")
    return list(
        Order.objects.filter(customer_phone=phone, created_at__gte=since).order_by("-created_at").values_list("number", flat=True)[:3]
    )


def _detail(thread: Thread) -> dict:
    thread = visible_threads().prefetch_related("messages").get(pk=thread.pk)
    return ThreadDetailSerializer(thread, context={"suggested": suggested_orders(thread)}).data


class ThreadListView(APIView):
    @extend_schema(
        operation_id="inboxListThreads",
        parameters=[
            OpenApiParameter("channel", str, enum=[c.value for c in Channel]),
            OpenApiParameter("q", str, description="Guest name or message text."),
            OpenApiParameter("unread", bool),
            OpenApiParameter("limit", int, description="1–200, default 100."),
        ],
        responses=ThreadSummarySerializer(many=True),
    )
    def get(self, request):
        qs = visible_threads().order_by("-last_message_at", "-id")
        channel = request.query_params.get("channel")
        if channel in Channel.values:
            qs = qs.filter(channel=channel)
        if request.query_params.get("unread") in ("1", "true"):
            qs = qs.filter(unread_count__gt=0)
        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(staff_label__icontains=q) | Q(display_name__icontains=q) | Q(messages__body__icontains=q)
            ).distinct()
        try:
            limit = max(1, min(200, int(request.query_params.get("limit", 100))))
        except ValueError:
            limit = 100
        return Response(ThreadSummarySerializer(qs[:limit], many=True).data)


class ThreadDetailView(APIView):
    @extend_schema(operation_id="inboxGetThread", responses=ThreadDetailSerializer)
    def get(self, request, pk: int):
        return Response(_detail(get_object_or_404(visible_threads(), pk=pk)))

    @extend_schema(operation_id="inboxLabelThread", request=LabelSerializer, responses=ThreadDetailSerializer)
    def patch(self, request, pk: int):
        thread = get_object_or_404(visible_threads(), pk=pk)
        data = LabelSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        thread.staff_label = data.validated_data["staff_label"]
        thread.save(update_fields=["staff_label"])
        return Response(_detail(thread))


class ThreadReadView(APIView):
    @extend_schema(operation_id="inboxMarkRead", request=MarkReadSerializer, responses=ThreadSummarySerializer)
    def post(self, request, pk: int):
        get_object_or_404(visible_threads(), pk=pk)
        data = MarkReadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        through = data.validated_data.get("through")
        with transaction.atomic():
            thread = Thread.objects.select_for_update().get(pk=pk)
            remaining = 0
            if through is not None:  # anything that arrived after the admin's screen was drawn
                remaining = thread.messages.filter(direction=Direction.INBOUND, pk__gt=through).count()
            thread.unread_count = min(thread.unread_count, remaining)
            thread.last_read_at = timezone.now()
            thread.save(update_fields=["unread_count", "last_read_at"])
        return Response(ThreadSummarySerializer(visible_threads().get(pk=pk)).data)


class ThreadLinkView(APIView):
    @extend_schema(
        operation_id="inboxLinkOrder",
        request=LinkOrderSerializer,
        responses={200: ThreadDetailSerializer, 404: None},
        description="Connect a conversation to an order (or disconnect it with null). Admin action only; "
        "conversations are never linked or merged automatically.",
    )
    def post(self, request, pk: int):
        thread = get_object_or_404(visible_threads(), pk=pk)
        data = LinkOrderSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        number = data.validated_data["order_number"]
        if number is None:
            thread.order, thread.linked_by, thread.linked_at = None, None, None
        else:
            order = Order.objects.filter(number=number).first()
            if order is None:
                return Response({"code": "order_not_found"}, status=status.HTTP_404_NOT_FOUND)
            thread.order, thread.linked_by, thread.linked_at = order, request.user, timezone.now()
        thread.save(update_fields=["order", "linked_by", "linked_at"])
        return Response(_detail(thread))


class ChannelStatusView(APIView):
    @extend_schema(operation_id="inboxChannels", responses=ChannelStatusSerializer(many=True))
    def get(self, request):
        states = {s.channel: s for s in ChannelState.objects.all()}
        rows = []
        for channel in Channel:
            s = states.get(channel.value)
            rows.append(
                {
                    "channel": channel.value,
                    "name": channel.label,
                    "state": channels.status(channel.value),
                    "webhook_path": channels.WEBHOOK_PATHS[channel],
                    "missing_settings": channels.missing_settings(channel.value),
                    "challenge_verified_at": s.challenge_verified_at if s else None,
                    "last_event_at": s.last_event_at if s else None,
                    "events_received": s.events_received if s else 0,
                    "rejected_signatures": s.rejected_signatures if s else 0,
                    "last_rejected_at": s.last_rejected_at if s else None,
                    "foreign_account_events": s.foreign_account_events if s else 0,
                }
            )
        return Response(ChannelStatusSerializer(rows, many=True).data)
