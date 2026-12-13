from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from ninas.inbox.models import WebhookDelivery

RAW_DELIVERY_DAYS = 30  # the privacy page states this period


class Command(BaseCommand):
    help = "Delete raw webhook bodies older than N days (messages are kept). Run daily."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=RAW_DELIVERY_DAYS)

    def handle(self, *args, days, **options):
        if days < 1:
            raise CommandError("--days must be at least 1")
        cutoff = timezone.now() - timedelta(days=days)
        deleted, _ = WebhookDelivery.objects.filter(received_at__lt=cutoff).delete()
        self.stdout.write(self.style.SUCCESS(f"{deleted} raw deliveries older than {days} days deleted."))
