"""Admin-only access, login hardening and status changes from the restaurant desk."""

import pytest
from django.core.management import call_command
from django.test import override_settings
from django_otp.oath import totp
from django_otp.plugins.otp_totp.models import TOTPDevice
from rest_framework.test import APIClient

from ninas.desk.models import DeskSession
from ninas.orders.models import Order

from .conftest import ADMIN_PASSWORD, quote, submit, two_dishes

pytestmark = pytest.mark.django_db

STAFF_GETS = [
    "/api/v1/staff/session",
    "/api/v1/staff/overview",
    "/api/v1/staff/orders",
    "/api/v1/staff/orders/1001",
    "/api/v1/staff/deliveries",
]


def place_9_euro_order(client, seeded):
    q = quote(client, two_dishes(seeded))
    response, token, _ = submit(client, q["id"])
    assert response.status_code == 201
    return response.json()["number"], token


def login(client, username="nina-admin", password=ADMIN_PASSWORD, otp=None):
    csrf = client.get("/api/v1/staff/csrf").json()["csrf_token"]
    body = {"username": username, "password": password}
    if otp is not None:
        body["otp"] = otp
    return client.post("/api/v1/staff/login", body, format="json", HTTP_X_CSRFTOKEN=csrf)


@pytest.mark.parametrize("path", STAFF_GETS)
def test_signed_out_clients_get_no_private_data(seeded, guest, path):
    response = guest.get(path)
    assert response.status_code == 403 and "customer" not in response.content.decode()


@pytest.mark.parametrize("path", STAFF_GETS)
def test_signed_in_non_admins_get_no_private_data(seeded, non_admin_user, path):
    client = APIClient()
    client.force_login(non_admin_user)
    assert client.get(path).status_code == 403


def test_non_admin_cannot_change_status(seeded, guest, non_admin_user):
    number, _ = place_9_euro_order(guest, seeded)
    client = APIClient()
    client.force_login(non_admin_user)
    response = client.post(
        f"/api/v1/staff/orders/{number}/transition", {"to_status": "preparing", "expected_version": 1}, format="json"
    )
    assert response.status_code == 403 and Order.objects.get(number=number).status == "new"


def test_admin_sees_order_with_pin_contact_note_and_total_then_accepts(seeded, guest, admin_client):
    number, token = place_9_euro_order(guest, seeded)
    queue = admin_client.get("/api/v1/staff/orders").json()
    ticket = next(o for o in queue if o["number"] == number)
    assert (ticket["lat"], ticket["lng"]) == (42.6583, 21.1581)
    assert ticket["customer_name"] == "Arta K." and ticket["customer_phone"] == "+38344123456"
    assert ticket["note"] == "Hyrja B" and ticket["address_line"] == "Rr. Garibaldi, 12"
    assert (ticket["food_cents"], ticket["delivery_cents"], ticket["total_cents"]) == (750, 150, 900)
    assert ticket["status"] == "new" and ticket["next_status"] == "preparing"

    accepted = admin_client.post(
        f"/api/v1/staff/orders/{number}/transition", {"to_status": "preparing", "expected_version": 1}, format="json"
    )
    assert accepted.status_code == 200 and accepted.json()["version"] == 2
    # The guest's receipt reflects the change.
    receipt = guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=token).json()
    assert receipt["status"] == "preparing"

    deliveries = admin_client.get("/api/v1/staff/deliveries").json()
    assert [o["number"] for o in deliveries["orders"]] == [number]
    overview = admin_client.get("/api/v1/staff/overview").json()
    assert overview == {"active_orders": 1, "new_orders": 0, "in_kitchen": 1, "unread_conversations": 0}


def test_full_lifecycle_and_invalid_jumps(seeded, guest, admin_client):
    number, token = place_9_euro_order(guest, seeded)
    url = f"/api/v1/staff/orders/{number}/transition"
    assert admin_client.post(url, {"to_status": "ready", "expected_version": 1}, format="json").status_code == 422
    for version, target in enumerate(["preparing", "ready", "completed"], start=1):
        assert admin_client.post(url, {"to_status": target, "expected_version": version}, format="json").status_code == 200
    assert guest.get("/api/v1/receipt", HTTP_X_GUEST_TOKEN=token).json()["status"] == "completed"
    assert admin_client.post(url, {"to_status": "new", "expected_version": 4}, format="json").status_code == 422
    assert Order.objects.get(number=number).events.count() == 4


def test_two_desk_sessions_never_silently_overwrite(seeded, guest, admin_user):
    number, _ = place_9_euro_order(guest, seeded)
    laptop, tablet = APIClient(), APIClient()
    laptop.force_login(admin_user)
    tablet.force_login(admin_user)
    url = f"/api/v1/staff/orders/{number}/transition"
    assert laptop.post(url, {"to_status": "preparing", "expected_version": 1}, format="json").status_code == 200
    assert laptop.post(url, {"to_status": "ready", "expected_version": 2}, format="json").status_code == 200
    stale = tablet.post(url, {"to_status": "preparing", "expected_version": 1}, format="json")
    assert stale.status_code == 409
    assert stale.json()["code"] == "stale_version" and stale.json()["order"]["status"] == "ready"


def test_login_requires_csrf_and_valid_credentials(seeded, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    no_csrf = client.post("/api/v1/staff/login", {"username": "nina-admin", "password": ADMIN_PASSWORD}, format="json")
    assert no_csrf.status_code == 403
    assert login(client, password="wrong password here").json()["code"] == "invalid_credentials"
    ok = login(client)
    assert ok.status_code == 200 and ok.json()["username"] == "nina-admin"
    assert client.get("/api/v1/staff/orders").status_code == 200
    cookie = client.cookies["ninas_desk_session"]
    assert cookie["httponly"] and cookie["samesite"] == "Lax"
    # Mutations need the CSRF header too.
    no_header = client.post("/api/v1/staff/orders/1001/transition", {"to_status": "preparing", "expected_version": 1}, format="json")
    assert no_header.status_code == 403


def test_non_admin_with_correct_password_cannot_sign_in(seeded, non_admin_user):
    client = APIClient(enforce_csrf_checks=True)
    response = login(client, username="kitchen-helper")
    assert response.status_code == 400 and response.json()["code"] == "invalid_credentials"


def test_login_is_throttled(seeded, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    codes = [login(client, password=f"guess-{i}").status_code for i in range(6)]
    assert codes[:5] == [400] * 5 and codes[5] == 429
    csrf = client.cookies["ninas_csrftoken"].value
    admin_login = client.post(
        "/django-admin/login/", {"username": admin_user.username, "password": ADMIN_PASSWORD},
        format="multipart", HTTP_X_CSRFTOKEN=csrf,
    )
    assert admin_login.status_code == 429 and int(admin_login["Retry-After"]) > 0


def test_revocation_includes_django_admin_sessions(admin_user, non_admin_user):
    admin_user.is_staff = True
    admin_user.save(update_fields=["is_staff"])
    admin_client = APIClient()
    other_client = APIClient()
    other_client.force_login(non_admin_user)
    response = admin_client.post(
        "/django-admin/login/", {"username": admin_user.username, "password": ADMIN_PASSWORD}, format="multipart"
    )
    assert response.status_code == 302
    assert admin_client.get("/api/v1/staff/session").status_code == 200
    assert not DeskSession.objects.filter(user=admin_user).exists()

    call_command("revoke_desk_access", "--username", admin_user.username)

    assert admin_client.get("/api/v1/staff/session").status_code == 403
    assert other_client.session.get("_auth_user_id") == str(non_admin_user.pk)


@override_settings(NINAS={"QUOTE_TTL_SECONDS": 600, "REQUIRE_ADMIN_MFA": True, "ALLOW_DEMO_FIXTURES": True})
def test_production_mfa_requires_a_verified_totp_code(seeded, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    assert login(client).json()["code"] == "mfa_not_provisioned"

    device = TOTPDevice.objects.create(user=admin_user, name="desk", confirmed=True)
    assert login(client).json()["code"] == "otp_required"
    assert login(client, otp="000000").json()["code"] == "invalid_otp"
    device.refresh_from_db()
    assert device.throttling_failure_count == 1  # django-otp backs off after wrong codes
    device.throttle_reset()
    code = f"{totp(device.bin_key, device.step, device.t0, device.digits, device.drift):06d}"
    ok = login(client, otp=code)
    assert ok.status_code == 200 and ok.json()["mfa_verified"] is True
    assert client.get("/api/v1/staff/orders").status_code == 200

    # A password-only session (e.g. forced in from elsewhere) is not enough when MFA is required.
    other = APIClient()
    other.force_login(admin_user)
    assert other.get("/api/v1/staff/orders").status_code == 403


def test_disabling_the_account_revokes_active_sessions(seeded, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    assert login(client).status_code == 200
    assert DeskSession.objects.filter(user=admin_user).count() == 1
    admin_user.is_active = False
    admin_user.save()
    assert DeskSession.objects.filter(user=admin_user).count() == 0
    assert client.get("/api/v1/staff/orders").status_code == 403


def test_logout_ends_the_session(seeded, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    login(client)
    csrf = client.cookies["ninas_csrftoken"].value
    assert client.post("/api/v1/staff/logout", HTTP_X_CSRFTOKEN=csrf).status_code == 204
    assert client.get("/api/v1/staff/orders").status_code == 403


def test_staff_responses_are_never_cached(seeded, admin_client):
    response = admin_client.get("/api/v1/staff/orders")
    assert response["Cache-Control"] == "no-store, private"


def test_search_finds_orders_by_number_guest_and_dish(seeded, guest, admin_client):
    number, _ = place_9_euro_order(guest, seeded)
    for q in (str(number), f"#{number}", "arta", "burger", "Garibaldi"):
        assert [o["number"] for o in admin_client.get("/api/v1/staff/orders", {"q": q}).json()] == [number], q
    for q in ("nobody", "²", "9" * 4301):
        response = admin_client.get("/api/v1/staff/orders", {"q": q})
        assert response.status_code == 200
        assert response.json() == []
