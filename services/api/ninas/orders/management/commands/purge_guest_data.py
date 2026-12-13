from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from ninas.orders.models import Order, Quote

ERASED_NAME = "—"


class Command(BaseCommand):
    help = (
        "Retention: erase guest names, phone numbers, notes, addresses and pins from orders older "
        "than N days (number, items and totals stay for bookkeeping) and delete expired quotes. "
        "Run daily."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--days", type=int, default=None,
            help="Keep guest details this many days (default: NINAS_GUEST_DATA_RETENTION_DAYS, 90).",
        )

    def handle(self, *args, days, **options):
        if days is None:
            days = settings.NINAS["GUEST_DATA_RETENTION_DAYS"]
        if days < 1:
            raise CommandError("--days must be at least 1")
        now = timezone.now()
        quotes, _ = Quote.objects.filter(expires_at__lt=now - timedelta(days=1)).delete()
        erased = (
            Order.objects.filter(created_at__lt=now - timedelta(days=days), personal_data_erased_at__isnull=True)
            .update(
                customer_name=ERASED_NAME,
                customer_phone="",
                note="",
                address_line="",
                address_details="",
                lat=None,
                lng=None,
                personal_data_erased_at=now,
            )
        )
        self.stdout.write(self.style.SUCCESS(f"Guest details erased from {erased} orders older than {days} days; {quotes} expired quotes deleted."))
