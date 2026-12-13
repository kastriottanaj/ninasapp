"""Demo catalogue for development and QA. Fees and zones here are illustrative only.

Before a production release the owner must confirm the menu, prices, kitchen address, delivery
boundaries, fees and opening hours (see docs/owner-checklist.md).
"""

from ninas.catalog.kosovo import KOSOVO

CATEGORIES = [("pizza", "Pizza", 10), ("burger", "Burger", 20), ("wrap", "Wrap", 30)]

MENU = [
    # slug, name, description, category, price_cents, image_key, featured, popular, sort
    ("pizza-ninas", "Pizza Nina’s", "Salcë domate, mocarela, sallam, speca dhe kërpudha.", "pizza", 400, "pizza", False, True, 10),
    ("twister", "Twister", "Pulë krokante, sallatë dhe salcë në tortillë.", "wrap", 300, "wrap", False, True, 20),
    ("ninas-burger", "Nina’s Burger", "Burger me mish viçi, djathë dhe sallatë.", "burger", 350, "burger", True, False, 30),
    ("pizza-margarita", "Pizza Margarita", "Salcë domate, mocarela dhe rigon.", "pizza", 300, "margarita", False, False, 40),
    ("pizza-peperoni", "Pizza Peperoni", "Salcë domate, mocarela dhe peperoni.", "pizza", 350, "pepperoni", False, False, 50),
]

# Demo polygons around central Prishtina, [lat, lng]. Qendër is evaluated first (priority 10), so a
# pin on the shared edge is Qendër. Anything outside Periferi is out of range.
QENDER = [
    [42.6720, 21.1440], [42.6745, 21.1600], [42.6705, 21.1790], [42.6560, 21.1800],
    [42.6505, 21.1650], [42.6540, 21.1470],
]
PERIFERI = [
    [42.7000, 21.1100], [42.7000, 21.2200], [42.6250, 21.2200], [42.6250, 21.1100],
]
# The rest of Kosovo comes after Qendër and Periferi. Its fee is a placeholder for the owner to set.
ZONES = [("Qendër", 150, QENDER, 10), ("Periferi", 250, PERIFERI, 20), ("Kosovë", 250, KOSOVO, 30)]

# Placeholder pickup point for QA (central Prishtina). NOT the confirmed kitchen address.
PICKUP = {
    "pickup_name": "Nina’s",
    "pickup_address": "Prishtinë (adresa e lokalit – demo)",
    "pickup_lat": "42.662900",
    "pickup_lng": "21.165500",
    "delivery_estimate_min": 30,
    "delivery_estimate_max": 40,
    "pickup_estimate_min": 15,
    "pickup_estimate_max": 20,
}

# Fictional details for the privacy and support pages in development. NOT the owner's details.
CONTACT = {
    "legal_name": "Nina’s (demo)",
    "legal_address": "Prishtinë (adresa e lokalit – demo)",
    "contact_email": "info@example.com",
    "contact_phone": "+383 38 000 000",
}

# QA addresses used by tests and the demo flow (fictional guests).
SAMPLE_QENDER = {"lat": 42.6583, "lng": 21.1581, "address_line": "Rr. Garibaldi, 12"}
SAMPLE_PERIFERI = {"lat": 42.6420, "lng": 21.1900, "address_line": "Rr. Shembull, 40"}
SAMPLE_OUT_OF_RANGE = {"lat": 41.9973, "lng": 21.4280, "address_line": "Rr. Larg, 1"}  # Skopje, outside Kosovo
