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
        parser.add_argument(
            "--catalog",
            action="store_true",
            help=(
                "Also let this administrator edit the menu, delivery zones and restaurant settings "
                "(including the privacy and support page details) in the Django admin at /django-admin/."
            ),
        )

    def handle(self, *args, username, email, password_env, totp, catalog=False, **options):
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
        if catalog:
            self._grant_catalog(user)
            self.stdout.write("They can now edit the menu, zones and restaurant settings at /django-admin/.")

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

    CATALOG_PERMISSIONS = [
        "view_menucategory", "add_menucategory", "change_menucategory", "delete_menucategory",
        "view_menuitem", "add_menuitem", "change_menuitem", "delete_menuitem",
        "view_deliveryzone", "add_deliveryzone", "change_deliveryzone", "delete_deliveryzone",
        "view_restaurantsettings", "change_restaurantsettings",
    ]

    def _grant_catalog(self, user):
        from ninas.catalog.models import RestaurantSettings

        RestaurantSettings.load()  # the one settings row exists, so it can be edited (never added twice)
        user.is_staff = True  # the Django admin; in production it also asks for the TOTP code
        user.save(update_fields=["is_staff"])
        user.user_permissions.add(
            *Permission.objects.filter(content_type__app_label="catalog", codename__in=self.CATALOG_PERMISSIONS)
        )
