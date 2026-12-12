from django.conf import settings
from django.db import models


class Channel(models.TextChoices):
    INSTAGRAM = "instagram", "Instagram"
    WHATSAPP = "whatsapp", "WhatsApp"
    VIBER = "viber", "Viber"


class Direction(models.TextChoices):
    INBOUND = "in", "Inbound"
    OUTBOUND = "out", "Outbound"


class MessageKind(models.TextChoices):
    TEXT = "text", "Text"
    ATTACHMENT = "attachment", "Attachment"
    UNSUPPORTED = "unsupported", "Unsupported"


class WebhookDelivery(models.Model):
    """Every signature-verified webhook body, persisted before it is parsed."""

    channel = models.CharField(max_length=12, choices=Channel.choices)
    received_at = models.DateTimeField(auto_now_add=True)
    body_sha256 = models.CharField(max_length=64)
    payload = models.JSONField()
    is_fixture = models.BooleanField(default=False)
    processed_at = models.DateTimeField(null=True, blank=True)
    messages_created = models.PositiveIntegerField(default=0)
    events_skipped = models.PositiveIntegerField(default=0)
    error_count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["channel", "body_sha256"], name="unique_delivery_body_per_channel")
        ]


class Thread(models.Model):
    """One customer on one channel. Threads are never merged across customers or channels."""

    channel = models.CharField(max_length=12, choices=Channel.choices)
    external_user_id = models.CharField(max_length=128)
    display_name = models.CharField(max_length=120, blank=True)  # from the provider profile, when it sends one
    staff_label = models.CharField(max_length=120, blank=True)  # set by an admin, e.g. for Instagram users
    # WhatsApp only: the sender's number as the provider reports it (digits). Used to *suggest*
    # matching orders; linking still needs an admin action.
    contact_phone = models.CharField(max_length=20, blank=True)
    # Only an explicit admin action (or a verified link) connects a conversation to an order.
    order = models.ForeignKey("orders.Order", null=True, blank=True, on_delete=models.SET_NULL)
    linked_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    linked_at = models.DateTimeField(null=True, blank=True)
    last_message_at = models.DateTimeField(null=True, blank=True)
    last_message_preview = models.CharField(max_length=200, blank=True)
    unread_count = models.PositiveIntegerField(default=0)
    last_read_at = models.DateTimeField(null=True, blank=True)
    is_fixture = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-last_message_at", "-id"]
        constraints = [
            models.UniqueConstraint(fields=["channel", "external_user_id"], name="unique_thread_per_channel_user")
        ]


class Message(models.Model):
    thread = models.ForeignKey(Thread, related_name="messages", on_delete=models.CASCADE)
    channel = models.CharField(max_length=12, choices=Channel.choices)
    provider_message_id = models.CharField(max_length=191)
    direction = models.CharField(max_length=3, choices=Direction.choices, default=Direction.INBOUND)
    kind = models.CharField(max_length=12, choices=MessageKind.choices, default=MessageKind.TEXT)
    body = models.TextField(blank=True)
    attachment_types = models.JSONField(default=list, blank=True)
    sent_at = models.DateTimeField()
    received_at = models.DateTimeField(auto_now_add=True)
    delivery = models.ForeignKey(WebhookDelivery, null=True, blank=True, on_delete=models.SET_NULL)
    is_fixture = models.BooleanField(default=False)
    edited_at = models.DateTimeField(null=True, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)  # the guest unsent it: body is erased

    class Meta:
        ordering = ["sent_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["channel", "provider_message_id"], name="unique_provider_message_per_channel"
            )
        ]


class ChannelState(models.Model):
    """Evidence of real delivery. A saved token alone never makes a channel 'Receiving'."""

    channel = models.CharField(max_length=12, choices=Channel.choices, unique=True)
    challenge_verified_at = models.DateTimeField(null=True, blank=True)
    last_event_at = models.DateTimeField(null=True, blank=True)  # signed, non-fixture, for Nina's account
    events_received = models.PositiveIntegerField(default=0)
    rejected_signatures = models.PositiveIntegerField(default=0)
    last_rejected_at = models.DateTimeField(null=True, blank=True)
    foreign_account_events = models.PositiveIntegerField(default=0)
