"""Public privacy and support pages (the store listings and the app link to them) and /healthz."""

from io import StringIO

import pytest
from django.core.checks import run_checks
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import Client

from ninas.catalog.models import RestaurantSettings

DETAILS = {
    "legal_name": "Nina’s Test SH.P.K.",
    "legal_address": "Rr. Shembull 1, Prishtinë",
    "contact_email": "privacy@example.com",
    "contact_phone": "044 123 456",
}


@pytest.fixture
def restaurant(db):
    return RestaurantSettings.objects.update_or_create(pk=1, defaults=DETAILS)[0]


@pytest.mark.parametrize("path", ["/privacy/", "/support/"])
def test_pages_are_public_cacheable_and_script_free(restaurant, path):
    response = Client().get(path)
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/html")
    assert response["Cache-Control"] == "public, max-age=300"
    assert "default-src 'none'" in response["Content-Security-Policy"]
    body = response.content.decode()
    assert "<script" not in body
    assert 'href="tel:+38344123456"' in body
    assert 'href="mailto:privacy@example.com"' in body
    assert 'class="missing"' not in body


def test_privacy_page_names_the_controller_and_the_retention_period(restaurant):
    body = Client().get("/privacy/").content.decode()
    assert "<title>Politika e privatësisë – Nina’s</title>" in body
    assert "Privacy policy – Nina’s" in body  # English section for reviewers
    assert "Nina’s Test SH.P.K., Rr. Shembull 1, Prishtinë" in body
    assert "fshihen 90 ditë pas porosisë" in body
    assert "deleted 90 days after the order" in body


def test_pages_state_the_configured_retention_period(restaurant, settings):
    settings.NINAS = {**settings.NINAS, "GUEST_DATA_RETENTION_DAYS": 30}
    assert "fshihen 30 ditë" in Client().get("/privacy/").content.decode()
    assert "30 ditë pas porosisë" in Client().get("/support/").content.decode()


def test_missing_owner_details_are_marked_not_hidden(db):
    body = Client().get("/privacy/").content.decode()
    assert RestaurantSettings.objects.count() == 0  # a public GET never creates the row
    for marker in ("⟨emri ligjor i biznesit⟩", "⟨email-i i kontaktit⟩", "⟨telefoni i kontaktit⟩", "⟨contact email⟩"):
        assert marker in body
    assert "mailto:" not in body and "tel:" not in body


def test_owner_details_are_escaped(restaurant):
    restaurant.legal_name = "<script>alert(1)</script>"
    restaurant.save()
    body = Client().get("/privacy/").content.decode()
    assert "<script>alert(1)</script>" not in body
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in body


def test_pages_refuse_writes(restaurant):
    assert Client().post("/privacy/").status_code == 405


def test_contact_phone_is_validated(db):
    settings_obj = RestaurantSettings(pk=1, contact_phone="12")
    with pytest.raises(ValidationError):
        settings_obj.full_clean()


def test_healthz_checks_the_database(db):
    response = Client().get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response["Cache-Control"] == "no-store"


def test_database_check_warns_until_the_owner_details_are_filled_in(db):
    warnings = [w for w in run_checks(databases=["default"]) if w.id == "ninas.W001"]
    assert len(warnings) == 1
    assert "legal business name" in warnings[0].msg and "contact phone" in warnings[0].msg
    RestaurantSettings.objects.update_or_create(pk=1, defaults=DETAILS)
    assert not [w for w in run_checks(databases=["default"]) if w.id == "ninas.W001"]
    assert not [w for w in run_checks() if w.id == "ninas.W001"]  # without --database it never queries


def test_demo_seed_fills_fictional_details(db):
    call_command("seed_demo", verbosity=0)
    restaurant = RestaurantSettings.load()
    assert restaurant.missing_public_details() == []
    assert restaurant.contact_email.endswith("@example.com")


def test_purge_uses_the_configured_retention_period(db, settings):
    settings.NINAS = {**settings.NINAS, "GUEST_DATA_RETENTION_DAYS": 30}
    out = StringIO()
    call_command("purge_guest_data", stdout=out)
    assert "older than 30 days" in out.getvalue()


def test_desk_admin_can_be_given_the_catalog_admin(db, monkeypatch):
    from django.contrib.auth import get_user_model

    monkeypatch.setenv("NINAS_TEST_ADMIN_PASSWORD", "correct horse battery staple 42")
    call_command("create_desk_admin", "--username", "owner", "--password-env", "NINAS_TEST_ADMIN_PASSWORD", stdout=StringIO())
    user = get_user_model().objects.get(username="owner")
    assert not user.is_staff and not user.has_perm("catalog.change_restaurantsettings")

    call_command(
        "create_desk_admin", "--username", "owner", "--password-env", "NINAS_TEST_ADMIN_PASSWORD", "--catalog", stdout=StringIO()
    )
    user = get_user_model().objects.get(username="owner")
    assert user.is_staff and not user.is_superuser
    assert user.has_perm("orders.access_desk")
    assert user.has_perm("catalog.change_restaurantsettings") and user.has_perm("catalog.change_menuitem")
    assert not user.has_perm("catalog.add_restaurantsettings") and not user.has_perm("auth.change_user")
    assert RestaurantSettings.objects.filter(pk=1).exists()

    admin = Client()
    admin.force_login(user)
    page = admin.get("/django-admin/catalog/restaurantsettings/1/change/")
    assert page.status_code == 200 and "Privacy and support pages" in page.content.decode()


def test_privacy_page_covers_messages_and_support_page_has_deletion_instructions(restaurant, settings):
    settings.NINAS = {**settings.NINAS, "INBOX_RETENTION_DAYS": 180}
    privacy = Client().get("/privacy/").content.decode()
    assert "Mesazhet në Instagram, WhatsApp dhe Viber" in privacy and "Messages on Instagram, WhatsApp and Viber" in privacy
    assert "Bisedat fshihen 180 ditë pas mesazhit të fundit" in privacy
    assert "deleted 180 days after the last message" in privacy and "stored notification copies after 30 days" in privacy
    assert "remove location coordinates" in privacy
    support = Client().get("/support/").content.decode()
    assert 'id="data-deletion"' in support and 'id="fshirja"' in support  # Meta's "data deletion instructions URL"


def test_the_menu_gives_guests_the_restaurant_phone_and_address(seeded):
    from ninas.catalog.models import RestaurantSettings as R

    R.objects.filter(pk=1).update(contact_phone="+383/48-111-011", pickup_address="Rr. Hasan Prishtina, Obiliq (Kastriot)")
    restaurant = Client().get("/api/v1/menu").json()["restaurant"]
    assert restaurant["phone"] == "+383 48 111 011" and restaurant["phone_e164"] == "+38348111011"
    assert restaurant["pickup"]["address"] == "Rr. Hasan Prishtina, Obiliq (Kastriot)"
    R.objects.filter(pk=1).update(contact_phone="")
    restaurant = Client().get("/api/v1/menu").json()["restaurant"]
    assert restaurant["phone"] is None and restaurant["phone_e164"] is None


def test_seed_demo_keeps_details_the_restaurant_entered(db):
    from ninas.catalog.models import RestaurantSettings as R

    R.objects.create(pk=1, contact_phone="+383 48 111 011", pickup_address="Rr. Hasan Prishtina, Obiliq (Kastriot)")
    call_command("seed_demo", verbosity=0)
    r = R.objects.get(pk=1)
    assert (r.contact_phone, r.pickup_address) == ("+383 48 111 011", "Rr. Hasan Prishtina, Obiliq (Kastriot)")
    assert r.contact_email == "info@example.com"  # blanks still get the demo values
