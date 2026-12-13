from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from ninas.desk.models import DeskSession


class Command(BaseCommand):
    help = "End every staff session, including Django admin sessions. --disable also deactivates the account."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--disable", action="store_true")

    def handle(self, *args, username, disable, **options):
        user = get_user_model().objects.filter(username=username).first()
        if user is None:
            raise CommandError("No such user.")
        ended = DeskSession.revoke_all(user)
        if disable:
            user.is_active = False
            user.save(update_fields=["is_active"])  # the post_save signal also revokes sessions
        self.stdout.write(self.style.SUCCESS(f"Ended {ended} session(s) for '{username}'."))
