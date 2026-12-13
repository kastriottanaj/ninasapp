from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from ninas.catalog import demo_seed
from ninas.catalog.models import DeliveryZone, MenuCategory, MenuItem, RestaurantSettings


class Command(BaseCommand):
    help = (
        "Load the demo menu, demo delivery zones (Qendër 1,50 €, Periferi 2,50 €), the pickup placeholder "
        "and fictional contact details."
    )

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.NINAS["ALLOW_DEMO_FIXTURES"]:
            raise CommandError("Demo data is disabled in this environment (staging/production).")
        for slug, name, order in demo_seed.CATEGORIES:
            MenuCategory.objects.update_or_create(slug=slug, defaults={"name": name, "sort_order": order})
        for slug, name, desc, cat, price, image, featured, popular, sort in demo_seed.MENU:
            MenuItem.objects.update_or_create(
                slug=slug,
                defaults=dict(
                    name=name, description=desc, category_id=cat, price_cents=price, image_key=image,
                    is_featured=featured, is_popular=popular, sort_order=sort, is_available=True,
                ),
            )
        for name, fee, polygon, priority in demo_seed.ZONES:
            DeliveryZone.objects.update_or_create(
                name=name, defaults=dict(fee_cents=fee, polygon=polygon, priority=priority, is_active=True)
            )
        # Fill only what is still blank: details the restaurant entered (address, phone…) stay.
        restaurant = RestaurantSettings.load()
        for field, value in {**demo_seed.PICKUP, **demo_seed.CONTACT}.items():
            if getattr(restaurant, field) in (None, ""):
                setattr(restaurant, field, value)
        restaurant.accepting_orders = True
        restaurant.save()
        self.stdout.write(self.style.SUCCESS("Demo menu, zones, pickup placeholder and contact details loaded."))
