import getpass
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.contrib.auth.password_validation import validate_password
from django.core.management.base import BaseCommand, CommandError
from django_otp.plugins.otp_totp.models import TOTPDevice


class Command(BaseCommand):
    help = (
        "Provision the Nina's desk administrator out of band (there is no public staff sign-up). "
        "Use --totp to enrol an authenticator app; production refuses desk logins without it."
    )

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--email", default="")
        parser.add_argument("--password-env", help="Read the password from this environment variable.")
        parser.add_argument("--totp", action="store_true", help="Create a TOTP device and print its QR code.")

    def handle(self, *args, username, email, password_env, totp, **options):
        User = get_user_model()
        if password_env:
            password = os.environ.get(password_env, "")
            if not password:
                raise CommandError(f"Environment variable {password_env} is empty.")
        else:
            password = getpass.getpass("Password: ")
            if password != getpass.getpass("Password (again): "):
                raise CommandError("Passwords do not match.")
        user, created = User.objects.get_or_create(username=username, defaults={"email": email})
        validate_password(password, user)
        user.set_password(password)
        user.is_active = True
        user.save()
        user.user_permissions.add(Permission.objects.get(codename="access_desk", content_type__app_label="orders"))
        self.stdout.write(self.style.SUCCESS(f"{'Created' if created else 'Updated'} desk administrator '{username}'."))

        if totp:
            TOTPDevice.objects.filter(user=user).delete()
            device = TOTPDevice.objects.create(user=user, name="Nina’s desk", confirmed=True)
            self.stdout.write("Scan this with the administrator's authenticator app (shown once):")
            try:
                import qrcode

                qr = qrcode.QRCode(border=1)
                qr.add_data(device.config_url)
                qr.print_ascii(out=self.stdout, invert=True)
            except Exception:  # pragma: no cover - terminal without QR support
                pass
            self.stdout.write(device.config_url)
