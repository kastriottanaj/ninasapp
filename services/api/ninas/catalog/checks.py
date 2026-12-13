"""`manage.py check --database default` warns while the public pages still miss owner details."""

from django.core.checks import Tags, Warning, register
from django.db import DatabaseError


@register(Tags.database)
def public_pages_have_owner_details(app_configs, databases=None, **kwargs):
    if not databases:
        return []
    from .models import RestaurantSettings

    warnings = []
    for alias in databases:
        try:
            restaurant = RestaurantSettings.objects.using(alias).filter(pk=1).first() or RestaurantSettings()
        except DatabaseError:  # tables or columns not migrated yet
            continue
        missing = restaurant.missing_public_details()
        if missing:
            warnings.append(
                Warning(
                    f"The privacy and support pages are missing the {', '.join(missing)}.",
                    hint="Fill them in under Django admin → Restaurant settings, then open /privacy/ and /support/.",
                    id="ninas.W001",
                )
            )
    return warnings
