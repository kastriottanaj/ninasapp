from decimal import Decimal, DecimalException

from django.core.exceptions import ValidationError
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
        name = name.strip()
        try:
            amount = Decimal(fee.replace(",", ".")).scaleb(2)
            if not amount.is_finite() or amount != amount.to_integral_value():
                raise CommandError("--fee must be an amount in euros with at most two decimal places")
        except DecimalException as exc:
            raise CommandError("--fee must be an amount in euros, e.g. 2.50") from exc
        if not 0 <= amount <= 2_147_483_647:
            raise CommandError("--fee is outside the supported range")
        cents = int(amount)
        values = {"fee_cents": cents, "polygon": KOSOVO, "priority": priority, "is_active": True}
        try:
            DeliveryZone(name=name, **values).full_clean()
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from exc
        _, created = DeliveryZone.objects.update_or_create(name=name, defaults=values)
        self.stdout.write(self.style.SUCCESS(
            f"{'Created' if created else 'Updated'} zone {name}: all of Kosovo, {cents / 100:.2f} €, priority {priority}."
        ))
