from django.core.management.base import BaseCommand
from django.db.models import Q

from ninas.inbox.ingest import process
from ninas.inbox.models import WebhookDelivery


class Command(BaseCommand):
    help = "Re-apply stored webhook deliveries that were not processed or had failing events. Safe to repeat."

    def handle(self, *args, **options):
        pending = WebhookDelivery.objects.filter(Q(processed_at__isnull=True) | Q(error_count__gt=0)).order_by("id")
        count = 0
        for delivery in pending.iterator():
            totals = process(delivery)
            count += 1
            self.stdout.write(f"delivery {delivery.pk}: {totals['created']} new, {totals['errors']} failed")
        self.stdout.write(self.style.SUCCESS(f"{count} deliveries reprocessed."))
