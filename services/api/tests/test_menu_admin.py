"""Menu editing on the desk: only the administrator may change dishes, photos and categories,
and every change reaches the guests' menu and the server's prices."""

from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from ninas.catalog import demo_seed
from ninas.catalog.models import DeliveryZone, MenuCategory, MenuItem, MenuPhoto
from ninas.orders.models import OrderLine
from ninas.parsers import MenuPhotoParser

from .conftest import cart, quote, submit

STAFF_MENU = [
    ("get", "/api/v1/staff/menu"),
    ("post", "/api/v1/staff/menu/items"),
    ("patch", "/api/v1/staff/menu/items/1"),
    ("delete", "/api/v1/staff/menu/items/1"),
    ("put", "/api/v1/staff/menu/items/1/photo"),
    ("delete", "/api/v1/staff/menu/items/1/photo"),
    ("post", "/api/v1/staff/menu/categories"),
    ("patch", "/api/v1/staff/menu/categories/1"),
    ("delete", "/api/v1/staff/menu/categories/1"),
]


def jpeg(size=(1600, 1000), *, gps=False, fmt="JPEG", mode="RGB") -> SimpleUploadedFile:
    img = Image.new(mode, size, (200, 80, 40) if mode == "RGB" else (200, 80, 40, 120))
    buf = BytesIO()
    if gps:
        exif = Image.Exif()
        exif[0x010F] = "PhoneMaker"  # Make
        exif.get_ifd(0x8825)[2] = (42.0, 39.0, 30.0)  # GPSLatitude
        img.save(buf, fmt, exif=exif)
    else:
        img.save(buf, fmt)
    return SimpleUploadedFile(f"photo.{fmt.lower()}", buf.getvalue(), content_type=f"image/{fmt.lower()}")


def public_menu(client):
    response = client.get("/api/v1/menu")
    assert response.status_code == 200
    return response.json()


@pytest.mark.parametrize("method,path", STAFF_MENU)
def test_guests_and_staff_without_desk_access_cannot_touch_the_menu(seeded, non_admin_user, method, path):
    anonymous = APIClient()
    assert getattr(anonymous, method)(path, {}, format="json").status_code == 403
    helper = APIClient()
    helper.force_login(non_admin_user)
    assert getattr(helper, method)(path, {}, format="json").status_code == 403


def test_menu_writes_need_the_csrf_token(seeded, admin_user):
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(admin_user)
    response = client.post("/api/v1/staff/menu/items", {"name": "X", "category": "pizza", "price_cents": 100}, format="json")
    assert response.status_code == 403


def test_photo_request_limit_applies_to_the_whole_form(seeded, admin_client, monkeypatch):
    monkeypatch.setattr(MenuPhotoParser, "max_body_bytes", 128)
    item = seeded["pizza-ninas"]
    response = admin_client.put(f"/api/v1/staff/menu/items/{item.id}/photo", {"photo": jpeg((12, 12))}, format="multipart")
    assert response.status_code == 413 and response.json()["code"] == "request_too_large"
    assert not MenuPhoto.objects.filter(item=item).exists()


def test_admin_adds_a_category_and_a_dish_that_guests_can_order(seeded, admin_client, guest):
    category = admin_client.post("/api/v1/staff/menu/categories", {"name": "Ëmbëlsira", "sort_order": 40}, format="json")
    assert category.status_code == 201
    assert category.json()["slug"] == "embelsira"
    # An empty category stays out of the guests' menu.
    assert "embelsira" not in [c["slug"] for c in public_menu(guest)["categories"]]

    created = admin_client.post(
        "/api/v1/staff/menu/items",
        {"name": "  Trileçe  ", "description": "Me karamel.", "category": "embelsira", "price_cents": 250, "is_popular": True},
        format="json",
    )
    assert created.status_code == 201, created.content
    dish = created.json()
    assert dish["slug"] == "trilece" and dish["name"] == "Trileçe" and dish["photo_url"] is None

    menu = public_menu(guest)
    assert {"slug": "embelsira", "name": "Ëmbëlsira"} in menu["categories"]
    shown = next(i for i in menu["items"] if i["id"] == dish["id"])
    assert (shown["category"], shown["price_cents"], shown["is_available"]) == ("embelsira", 250, True)

    q = quote(guest, [{"menu_item_id": dish["id"], "quantity": 2}], fulfillment="pickup", destination=None)
    assert q["food_cents"] == 500 and q["eligible"]


def test_price_change_and_availability_reach_the_guest(seeded, admin_client, guest):
    burger = seeded["ninas-burger"]
    assert admin_client.patch(f"/api/v1/staff/menu/items/{burger.id}", {"price_cents": 400}, format="json").status_code == 200
    q = quote(guest, cart(seeded, **{"ninas-burger": 1}), fulfillment="pickup", destination=None)
    assert q["food_cents"] == 400

    admin_client.patch(f"/api/v1/staff/menu/items/{burger.id}", {"is_available": False}, format="json")
    shown = next(i for i in public_menu(guest)["items"] if i["id"] == burger.id)
    assert shown["is_available"] is False
    q = quote(guest, cart(seeded, **{"ninas-burger": 1}), fulfillment="pickup", destination=None)
    assert not q["eligible"]


def test_only_one_dish_is_the_kreu_banner(seeded, admin_client):
    pizza = seeded["pizza-ninas"]
    assert MenuItem.objects.get(slug="ninas-burger").is_featured
    admin_client.patch(f"/api/v1/staff/menu/items/{pizza.id}", {"is_featured": True}, format="json")
    assert list(MenuItem.objects.filter(is_featured=True).values_list("slug", flat=True)) == ["pizza-ninas"]


@pytest.mark.parametrize(
    "body,field",
    [
        ({"name": " ", "category": "pizza", "price_cents": 100}, "name"),
        ({"name": "X", "category": "nope", "price_cents": 100}, "category"),
        ({"name": "X", "category": "pizza", "price_cents": 0}, "price_cents"),
        ({"name": "X", "category": "pizza", "price_cents": 100_001}, "price_cents"),
    ],
)
def test_invalid_dishes_are_refused(seeded, admin_client, body, field):
    response = admin_client.post("/api/v1/staff/menu/items", body, format="json")
    assert response.status_code == 400 and field in response.json()


def test_photo_upload_is_resized_stripped_and_cached_by_address(seeded, admin_client, guest):
    pizza = seeded["pizza-ninas"]
    response = admin_client.put(f"/api/v1/staff/menu/items/{pizza.id}/photo", {"photo": jpeg(gps=True)}, format="multipart")
    assert response.status_code == 200, response.content
    url = response.json()["photo_url"]
    assert url.startswith(f"/api/v1/menu/photos/{pizza.id}/") and url.endswith(".jpg")
    assert next(i for i in public_menu(guest)["items"] if i["id"] == pizza.id)["photo_url"] == url

    served = guest.get(url)
    assert served.status_code == 200 and served["Content-Type"] == "image/jpeg"
    assert served["Cache-Control"] == "public, max-age=31536000, immutable"
    img = Image.open(BytesIO(served.content))
    assert max(img.size) == 1200 and img.size == (1200, 750)
    assert not img.getexif(), "location and camera details must be removed"

    # A new photo gets a new address; the old one stops answering.
    second = admin_client.put(f"/api/v1/staff/menu/items/{pizza.id}/photo", {"photo": jpeg((400, 400))}, format="multipart")
    assert second.json()["photo_url"] != url
    assert guest.get(url).status_code == 404
    assert MenuPhoto.objects.filter(item=pizza).count() == 1

    removed = admin_client.delete(f"/api/v1/staff/menu/items/{pizza.id}/photo")
    assert removed.json()["photo_url"] is None
    assert not MenuPhoto.objects.filter(item=pizza).exists()


def test_transparent_png_and_webp_are_accepted(seeded, admin_client):
    pizza = seeded["pizza-ninas"]
    for upload in (jpeg((300, 200), fmt="PNG", mode="RGBA"), jpeg((300, 200), fmt="WEBP")):
        assert admin_client.put(f"/api/v1/staff/menu/items/{pizza.id}/photo", {"photo": upload}, format="multipart").status_code == 200


@pytest.mark.parametrize(
    "upload,code",
    [
        (SimpleUploadedFile("notes.jpg", b"not a picture", content_type="image/jpeg"), "photo_unreadable"),
        (None, "photo_missing"),
    ],
)
def test_bad_photos_are_refused(seeded, admin_client, upload, code):
    pizza = seeded["pizza-ninas"]
    body = {"photo": upload} if upload else {}
    response = admin_client.put(f"/api/v1/staff/menu/items/{pizza.id}/photo", body, format="multipart")
    assert response.status_code == 400 and response.json()["code"] == code


def test_gif_is_refused(seeded, admin_client):
    buf = BytesIO()
    Image.new("RGB", (20, 20)).save(buf, "GIF")
    upload = SimpleUploadedFile("a.gif", buf.getvalue(), content_type="image/gif")
    response = admin_client.put(f"/api/v1/staff/menu/items/{seeded['pizza-ninas'].id}/photo", {"photo": upload}, format="multipart")
    assert response.status_code == 400 and response.json()["code"] == "photo_format"


def test_deleting_a_dish_keeps_past_orders(seeded, admin_client, guest):
    q = quote(guest, cart(seeded, **{"pizza-ninas": 1, "ninas-burger": 1}))
    response, _, _ = submit(guest, q["id"])
    assert response.status_code == 201
    burger = seeded["ninas-burger"]
    assert admin_client.delete(f"/api/v1/staff/menu/items/{burger.id}").status_code == 204
    assert "Nina’s Burger" in OrderLine.objects.values_list("name", flat=True)
    assert burger.id not in [i["id"] for i in public_menu(guest)["items"]]


def test_categories_rename_reorder_and_delete_only_when_empty(seeded, admin_client):
    wrap = MenuCategory.objects.get(slug="wrap")
    renamed = admin_client.patch(f"/api/v1/staff/menu/categories/{wrap.id}", {"name": "Wrap & Tortilla", "sort_order": 5}, format="json")
    assert renamed.status_code == 200 and renamed.json()["slug"] == "wrap"  # the address stays stable
    duplicate = admin_client.post("/api/v1/staff/menu/categories", {"name": "pizza"}, format="json")
    assert duplicate.status_code == 400

    refused = admin_client.delete(f"/api/v1/staff/menu/categories/{wrap.id}")
    assert refused.status_code == 409 and refused.json()["code"] == "category_not_empty"
    MenuItem.objects.filter(category=wrap).delete()
    assert admin_client.delete(f"/api/v1/staff/menu/categories/{wrap.id}").status_code == 204


def test_staff_menu_lists_everything_with_counts(seeded, admin_client):
    MenuItem.objects.filter(slug="twister").update(is_available=False)
    data = admin_client.get("/api/v1/staff/menu").json()
    assert {c["slug"]: c["item_count"] for c in data["categories"]} == {"pizza": 3, "burger": 1, "wrap": 1}
    assert len(data["items"]) == 5 and any(not i["is_available"] for i in data["items"])


# ── Delivery fees ────────────────────────────────────────────────────────────────────────────

PRIZREN = {"lat": 42.2139, "lng": 20.7397, "address_line": "Prizren"}


@pytest.mark.parametrize("method,path", [("get", "/api/v1/staff/zones"), ("patch", "/api/v1/staff/zones/1")])
def test_only_the_administrator_reaches_delivery_fees(seeded, non_admin_user, method, path):
    assert getattr(APIClient(), method)(path, {}, format="json").status_code == 403
    helper = APIClient()
    helper.force_login(non_admin_user)
    assert getattr(helper, method)(path, {}, format="json").status_code == 403


def test_zones_are_listed_in_the_order_pins_are_checked(seeded, admin_client):
    zones = admin_client.get("/api/v1/staff/zones").json()
    assert [(z["name"], z["fee_cents"], z["is_active"]) for z in zones] == [
        ("Qendër", 150, True), ("Periferi", 250, True), ("Kosovë", 250, True),
    ]


def test_a_new_delivery_fee_reaches_the_guests_quote(seeded, admin_client, guest):
    kosove = DeliveryZone.objects.get(name="Kosovë")
    response = admin_client.patch(f"/api/v1/staff/zones/{kosove.id}", {"fee_cents": 300}, format="json")
    assert response.status_code == 200 and response.json()["fee_cents"] == 300
    q = quote(guest, cart(seeded, **{"pizza-ninas": 1, "ninas-burger": 1}), destination=PRIZREN)
    assert (q["zone_name"], q["delivery_cents"], q["total_cents"]) == ("Kosovë", 300, 1050)


def test_free_delivery_and_a_zone_switched_off(seeded, admin_client, guest):
    qender = DeliveryZone.objects.get(name="Qendër")
    admin_client.patch(f"/api/v1/staff/zones/{qender.id}", {"fee_cents": 0}, format="json")
    q = quote(guest, cart(seeded, **{"pizza-ninas": 1}), destination=demo_seed.SAMPLE_QENDER)
    assert (q["zone_name"], q["delivery_cents"]) == ("Qendër", 0)
    admin_client.patch(f"/api/v1/staff/zones/{qender.id}", {"is_active": False}, format="json")
    q = quote(guest, cart(seeded, **{"pizza-ninas": 1}), destination=demo_seed.SAMPLE_QENDER)
    assert not q["eligible"] and [p["code"] for p in q["problems"]] == ["out_of_zone"]
    q = quote(guest, cart(seeded, **{"pizza-ninas": 1}), destination=PRIZREN)
    assert q["eligible"] and q["zone_name"] == "Kosovë"
    kosove = DeliveryZone.objects.get(name="Kosovë")
    admin_client.patch(f"/api/v1/staff/zones/{kosove.id}", {"is_active": False}, format="json")
    q = quote(guest, cart(seeded, **{"pizza-ninas": 1}), destination=PRIZREN)
    assert not q["eligible"] and [p["code"] for p in q["problems"]] == ["out_of_zone"]


@pytest.mark.parametrize("body", [{"fee_cents": -1}, {"fee_cents": 10_001}, {"name": "  "}, {"name": "qendër"}])
def test_invalid_zone_changes_are_refused(seeded, admin_client, body):
    kosove = DeliveryZone.objects.get(name="Kosovë")
    assert admin_client.patch(f"/api/v1/staff/zones/{kosove.id}", body, format="json").status_code == 400


def test_the_zone_area_and_order_cannot_be_changed_from_the_desk(seeded, admin_client):
    kosove = DeliveryZone.objects.get(name="Kosovë")
    before = (kosove.polygon, kosove.priority)
    admin_client.patch(f"/api/v1/staff/zones/{kosove.id}", {"polygon": [[0, 0], [0, 1], [1, 1]], "priority": 1}, format="json")
    kosove.refresh_from_db()
    assert (kosove.polygon, kosove.priority) == before
