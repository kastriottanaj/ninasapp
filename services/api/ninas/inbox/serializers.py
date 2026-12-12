from rest_framework import serializers

from .channels import STATES
from .models import Channel, Direction, Message, MessageKind, Thread


def thread_name(thread: Thread) -> str:
    if thread.staff_label:
        return thread.staff_label
    if thread.display_name:
        return thread.display_name
    tail = thread.external_user_id[-4:]
    return f"{Channel(thread.channel).label} guest ···{tail}"


class ThreadSummarySerializer(serializers.ModelSerializer):
    channel = serializers.ChoiceField(choices=Channel.choices)
    display_name = serializers.SerializerMethodField()
    order_number = serializers.SerializerMethodField()

    class Meta:
        model = Thread
        fields = ["id", "channel", "display_name", "last_message_preview", "last_message_at", "unread_count", "order_number", "is_fixture"]
        read_only_fields = fields

    def get_display_name(self, obj) -> str:
        return thread_name(obj)

    def get_order_number(self, obj) -> int | None:
        return obj.order.number if obj.order_id else None


class InboxMessageSerializer(serializers.ModelSerializer):
    direction = serializers.ChoiceField(choices=Direction.choices)
    kind = serializers.ChoiceField(choices=MessageKind.choices)
    attachment_types = serializers.ListField(child=serializers.CharField())
    deleted = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "direction", "kind", "body", "attachment_types", "sent_at", "edited_at", "deleted"]
        read_only_fields = fields

    def get_deleted(self, obj) -> bool:
        return obj.deleted_at is not None


class ThreadDetailSerializer(ThreadSummarySerializer):
    messages = InboxMessageSerializer(many=True, read_only=True)
    linked_at = serializers.DateTimeField(allow_null=True, read_only=True)
    linked_by = serializers.SerializerMethodField()
    suggested_order_numbers = serializers.SerializerMethodField()
    provider_name = serializers.CharField(source="display_name", read_only=True)
    staff_label = serializers.CharField(read_only=True)

    class Meta(ThreadSummarySerializer.Meta):
        fields = ThreadSummarySerializer.Meta.fields + [
            "messages", "linked_at", "linked_by", "suggested_order_numbers", "provider_name", "staff_label",
        ]
        read_only_fields = fields

    def get_linked_by(self, obj) -> str | None:
        return obj.linked_by.get_username() if obj.linked_by_id else None

    def get_suggested_order_numbers(self, obj) -> list[int]:
        return self.context.get("suggested", [])


class LinkOrderSerializer(serializers.Serializer):
    order_number = serializers.IntegerField(min_value=1, allow_null=True)


class MarkReadSerializer(serializers.Serializer):
    through = serializers.IntegerField(
        min_value=1,
        required=False,
        help_text="Newest message id on the admin's screen. Messages that arrived after it stay unread.",
    )


class LabelSerializer(serializers.Serializer):
    staff_label = serializers.CharField(max_length=120, allow_blank=True, trim_whitespace=True)


class ChannelStatusSerializer(serializers.Serializer):
    channel = serializers.ChoiceField(choices=Channel.choices)
    name = serializers.CharField()
    state = serializers.ChoiceField(choices=[(s, s) for s in STATES])
    webhook_path = serializers.CharField()
    missing_settings = serializers.ListField(child=serializers.CharField())
    challenge_verified_at = serializers.DateTimeField(allow_null=True)
    last_event_at = serializers.DateTimeField(allow_null=True)
    events_received = serializers.IntegerField()
    rejected_signatures = serializers.IntegerField()
    last_rejected_at = serializers.DateTimeField(allow_null=True)
    foreign_account_events = serializers.IntegerField()
