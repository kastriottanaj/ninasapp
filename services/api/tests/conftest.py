import secrets
import uuid

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APIClient

from ninas.catalog import demo_seed
from ninas.catalog.models import MenuItem

ADMIN_PASSWORD = "correct horse battery staple 42"


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()  # throttles
    yield
    cache.clear()


@pytest.fixture
def seeded(db):
    call_command("seed_demo", verbosity=0)
    return {m.slug: m for m in MenuItem.objects.all()}


@pytest.fixture
def guest():
    return APIClient()


def make_user(username, *, desk=False):
    user = get_user_model().objects.create_user(username=username, password=ADMIN_PASSWORD)
    if desk:
        user.user_permissions.add(Permission.objects.get(codename="access_desk"))
    return user


@pytest.fixture
def admin_user(db):
    return make_user("nina-admin", desk=True)


@pytest.fixture
def non_admin_user(db):
    return make_user("kitchen-helper", desk=False)


@pytest.fixture
def admin_client(admin_user):
    client = APIClient()
    client.force_login(admin_user)
    return client


def cart(menu, **qty):
    return [{"menu_item_id": menu[slug].id, "quantity": n} for slug, n in qty.items()]


def two_dishes(menu):
    return cart(menu, **{"pizza-ninas": 1, "ninas-burger": 1})


def quote(client, items, *, fulfillment="delivery", destination=demo_seed.SAMPLE_QENDER):
    body = {"fulfillment": fulfillment, "items": items}
    if destination is not None:
        body["destination"] = destination
    response = client.post("/api/v1/quotes", body, format="json")
    assert response.status_code == 201, response.content
    return response.json()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def submit(client, quote_id, *, token=None, key=None, name="Arta K.", phone="044 123 456", note="Hyrja B"):
    token = token or new_token()
    key = key or uuid.uuid4().hex
    response = client.post(
        "/api/v1/orders",
        {"quote_id": quote_id, "guest_token": token, "customer": {"name": name, "phone": phone}, "note": note},
        format="json",
        HTTP_IDEMPOTENCY_KEY=key,
    )
    return response, token, key
