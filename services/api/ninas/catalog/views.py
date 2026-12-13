"""Public pages the store listings and the app link to, and a health check for the host."""

from datetime import date

import phonenumbers
from django.conf import settings
from django.db import connection
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_safe

from ninas.inbox.management.commands.purge_webhook_deliveries import RAW_DELIVERY_DAYS

from .models import MenuPhoto, RestaurantSettings

# Change this date whenever the policy text in templates/catalog/privacy.html changes.
POLICY_UPDATED = date(2026, 12, 13)
MONTHS_SQ = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"]
MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

# Inline styles only: no scripts, frames, forms or third-party requests.
PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


def _restaurant() -> RestaurantSettings:
    # Never create the row from a public GET; an unsaved instance has every detail blank.
    return RestaurantSettings.objects.filter(pk=1).first() or RestaurantSettings()


def _phone_href(raw: str) -> str:
    try:
        parsed = phonenumbers.parse(raw, "XK")
    except phonenumbers.NumberParseException:
        return ""
    if not phonenumbers.is_valid_number(parsed):
        return ""
    return "tel:" + phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)


def _page(request, template: str):
    restaurant = _restaurant()
    response = render(
        request,
        template,
        {
            "r": restaurant,
            "phone_href": _phone_href(restaurant.contact_phone),
            "retention_days": settings.NINAS["GUEST_DATA_RETENTION_DAYS"],
            "inbox_retention_days": settings.NINAS["INBOX_RETENTION_DAYS"],
            "raw_delivery_days": RAW_DELIVERY_DAYS,
            "updated_sq": f"{POLICY_UPDATED.day} {MONTHS_SQ[POLICY_UPDATED.month - 1]} {POLICY_UPDATED.year}",
            "updated_en": f"{POLICY_UPDATED.day} {MONTHS_EN[POLICY_UPDATED.month - 1]} {POLICY_UPDATED.year}",
        },
    )
    response["Cache-Control"] = "public, max-age=300"
    response["Content-Security-Policy"] = PAGE_CSP
    return response


@require_safe
def privacy(request):
    return _page(request, "catalog/privacy.html")


@require_safe
def support(request):
    return _page(request, "catalog/support.html")


@require_safe
def healthz(request):
    """For the host's health check: the process is up and the database answers."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return JsonResponse({"status": "ok"}, headers={"Cache-Control": "no-store"})


@require_safe
def menu_photo(request, item_id: int, digest: str):
    """A dish photo. The digest is part of the address, so each version can be cached for good."""
    photo = MenuPhoto.objects.filter(item_id=item_id, item__photo_digest=digest).only("data").first()
    if photo is None:
        raise Http404
    response = HttpResponse(bytes(photo.data), content_type="image/jpeg")
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    response["Content-Security-Policy"] = "default-src 'none'"
    return response
