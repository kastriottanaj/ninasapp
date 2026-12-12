import json

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from ninas.inbox.demo_fixtures import DEMO_LABELS, DEMO_READ, demo_deliveries
from ninas.inbox.ingest import receive
from ninas.inbox.models import Thread, WebhookDelivery


class Command(BaseCommand):
    help = "Development only: load the prototype's five sample conversations through the channel adapters."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Remove earlier sample conversations first (fresh times, unread again).")

    def handle(self, *args, reset=False, **options):
        if not settings.NINAS["ALLOW_DEMO_FIXTURES"]:
            raise CommandError("Sample conversations are disabled here (NINAS ALLOW_DEMO_FIXTURES is off).")
        if reset:  # only sample rows: real conversations are never touched
            Thread.objects.filter(is_fixture=True).delete()
            WebhookDelivery.objects.filter(is_fixture=True).delete()
        created = 0
        for channel, payload in demo_deliveries(timezone.now()):
            totals = receive(channel, json.dumps(payload, ensure_ascii=False).encode(), is_fixture=True)
            created += (totals or {}).get("created", 0)
        for (channel, external_id), label in DEMO_LABELS.items():
            Thread.objects.filter(channel=channel, external_user_id=external_id, is_fixture=True, staff_label="").update(staff_label=label)
        for channel, external_id in DEMO_READ:
            Thread.objects.filter(channel=channel, external_user_id=external_id, is_fixture=True).update(unread_count=0, last_read_at=timezone.now())
        self.stdout.write(self.style.SUCCESS(f"Sample conversations loaded ({created} new messages)."))
