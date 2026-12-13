from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q
from django.utils import timezone

from ninas.inbox.models import Thread


class Command(BaseCommand):
    help = (
        "Retention: delete inbox conversations (with their messages) whose last message is older "
        "than N days. Run daily. Raw webhook bodies have their own, shorter purge."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--days", type=int, default=None,
            help="Keep conversations this many days after their last message (default: NINAS_INBOX_RETENTION_DAYS, 365).",
        )

    def handle(self, *args, days, **options):
        if days is None:
            days = settings.NINAS["INBOX_RETENTION_DAYS"]
        if days < 1:
            raise CommandError("--days must be at least 1")
        cutoff = timezone.now() - timedelta(days=days)
        old = Thread.objects.filter(Q(last_message_at__lt=cutoff) | Q(last_message_at__isnull=True, created_at__lt=cutoff))
        threads = old.count()
        _, deleted = old.delete()
        messages = deleted.get("inbox.Message", 0)
        self.stdout.write(self.style.SUCCESS(f"Deleted {threads} conversations ({messages} messages) older than {days} days."))
