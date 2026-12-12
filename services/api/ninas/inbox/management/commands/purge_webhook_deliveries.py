from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from ninas.inbox.models import WebhookDelivery


class Command(BaseCommand):
    help = "Delete raw webhook bodies older than N days once fully processed (messages are kept). Run daily."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=30)

    def handle(self, *args, days, **options):
        cutoff = timezone.now() - timedelta(days=days)
        deleted, _ = WebhookDelivery.objects.filter(received_at__lt=cutoff, processed_at__isnull=False, error_count=0).delete()
        self.stdout.write(self.style.SUCCESS(f"{deleted} raw deliveries older than {days} days deleted."))
