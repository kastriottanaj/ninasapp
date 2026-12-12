from django.contrib import admin

from .models import ChannelState, WebhookDelivery


class ReadOnlyAdmin(admin.ModelAdmin):
    """Evidence of what providers sent: operators can look, nobody edits it by hand."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(ChannelState)
class ChannelStateAdmin(ReadOnlyAdmin):
    list_display = ("channel", "challenge_verified_at", "last_event_at", "events_received", "rejected_signatures", "foreign_account_events")


@admin.register(WebhookDelivery)
class WebhookDeliveryAdmin(ReadOnlyAdmin):
    # The raw payload holds message text and contact details, so it is not shown here.
    list_display = ("id", "channel", "received_at", "processed_at", "messages_created", "events_skipped", "error_count", "is_fixture")
    list_filter = ("channel", "is_fixture")
    exclude = ("payload",)
