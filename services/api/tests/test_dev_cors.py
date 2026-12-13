from pathlib import Path

import pytest

ORIGIN = "http://localhost:8081"
CORS = "ninas.desk.middleware.DevPublicCorsMiddleware"


@pytest.fixture
def dev_cors(settings):
    settings.DEV_CORS_ORIGINS = [ORIGIN]
    settings.MIDDLEWARE = [CORS, *settings.MIDDLEWARE]


@pytest.mark.django_db
def test_preflight_for_guest_order_is_allowed_without_credentials(client, dev_cors):
    response = client.options(
        "/api/v1/orders",
        HTTP_ORIGIN=ORIGIN,
        HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
        HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type, idempotency-key",
    )
    assert response.status_code == 204
    assert response["Access-Control-Allow-Origin"] == ORIGIN
    assert "idempotency-key" in response["Access-Control-Allow-Headers"]
    assert "Access-Control-Allow-Credentials" not in response


@pytest.mark.django_db
def test_staff_endpoints_never_get_cors_headers(client, dev_cors):
    response = client.get("/api/v1/staff/orders", HTTP_ORIGIN=ORIGIN)
    assert response.status_code == 403
    assert "Access-Control-Allow-Origin" not in response


@pytest.mark.django_db
def test_unknown_origins_get_nothing(client, seeded, dev_cors):
    response = client.get("/api/v1/menu", HTTP_ORIGIN="https://evil.example")
    assert response.status_code == 200
    assert "Access-Control-Allow-Origin" not in response


def test_only_development_settings_install_it():
    settings_dir = Path(__file__).resolve().parents[1] / "config" / "settings"
    users = sorted(p.name for p in settings_dir.glob("*.py") if CORS in p.read_text())
    assert users == ["development.py"]


@pytest.mark.django_db
def test_plaintext_lan_requests_can_reach_guest_menu_but_not_staff_routes(client, seeded):
    lan = {"REMOTE_ADDR": "192.0.2.44"}
    for path in ("/api/v1/staff/csrf", "/django-admin/login/"):
        response = client.get(path, **lan)
        assert response.status_code == 403
        assert response["Cache-Control"] == "no-store"
    assert client.get("/api/v1/menu", **lan).status_code == 200
    assert client.get("/api/v1/staff/csrf").status_code == 200
