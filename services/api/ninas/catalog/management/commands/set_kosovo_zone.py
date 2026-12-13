from decimal import Decimal, InvalidOperation

from django.core.management.base import BaseCommand, CommandError

from ninas.catalog.kosovo import KOSOVO
from ninas.catalog.models import DeliveryZone


class Command(BaseCommand):
    help = (
        "Create or update a delivery zone that covers all of Kosovo, with the given fee. Zones are "
        "checked by priority, so smaller zones with a lower number (e.g. the city centre) still win."
    )

    def add_arguments(self, parser):
        parser.add_argument("--fee", required=True, help="Delivery fee in euros, e.g. 2.50")
        parser.add_argument("--name", default="Kosovë", help="Zone name shown to guests (default Kosovë).")
        parser.add_argument("--priority", type=int, default=100, help="Checked after zones with a lower number (default 100).")

    def handle(self, *args, fee, name, priority, **options):
        try:
            cents = int((Decimal(fee.replace(",", ".")) * 100).to_integral_exact())
        except (InvalidOperation, ValueError) as exc:
            raise CommandError("--fee must be an amount in euros, e.g. 2.50") from exc
        if cents < 0:
            raise CommandError("--fee cannot be negative")
        zone, created = DeliveryZone.objects.update_or_create(
            name=name, defaults={"fee_cents": cents, "polygon": KOSOVO, "priority": priority, "is_active": True}
        )
        zone.full_clean()
        self.stdout.write(self.style.SUCCESS(
            f"{'Created' if created else 'Updated'} zone {name}: all of Kosovo, {cents / 100:.2f} €, priority {priority}."
        ))
