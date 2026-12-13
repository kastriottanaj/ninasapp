# Privacy disclosures

Answers for Apple’s App Privacy section and Google Play’s Data safety form, based on what the app
and the API actually do in this repository. Re-check them whenever an SDK, an endpoint or the
map tile provider changes. The iOS privacy manifest in `apps/mobile/app.config.ts` declares the
same data types.

## What actually leaves the phone

| Data | When | Sent to | Kept on the server |
| --- | --- | --- | --- |
| Cart (dish IDs, quantities), pickup or delivery | Every price check and order | Nina’s API | With the order |
| Delivery pin (latitude/longitude), street, entrance/floor | Delivery only, when the guest sets them | Nina’s API | On the order, until erased (below) |
| Name and phone number | When the order is confirmed | Nina’s API | On the order, until erased |
| Note to the restaurant (free text) | Optional, with the order | Nina’s API | On the order, until erased |
| Receipt token (random, 256-bit, one per order) | With the order and when the receipt refreshes | Nina’s API | Only its SHA-256 hash, to find that one receipt |
| Map area being viewed, and the phone’s IP address | When the map is open | The map tile provider | Depends on the provider’s terms |
| Pin position, to suggest the street name | When the pin moves, until the guest types a street | The phone’s built-in geocoder: Apple on iPhone, Google on Android | Under Apple’s or Google’s terms |
| The street the guest typed | When the guest taps “Gjej në hartë” | The same built-in geocoder | Under Apple’s or Google’s terms |

Location comes from the phone only after the guest taps “Përdor lokacionin tim”, and only while
the app is in use. Street suggestions use the operating system’s own geocoding service (expo-location
calls Apple’s or Google’s geocoder). It receives the pin or the typed street, never a name or phone
number. The guest can place the pin by hand without granting location access. The app
contains no analytics, advertising, crash-reporting or attribution SDK, and no account system.
Fonts and food photos are bundled with the app. On the phone, the cart is kept in app storage,
and receipt tokens in the Keychain (iOS) or Keystore-backed storage (Android). Android backups
are disabled.

**Retention.** `manage.py purge_guest_data`, run daily, erases name, phone, note,
address and pin from orders older than 90 days (`NINAS_GUEST_DATA_RETENTION_DAYS`) and deletes expired price quotes. Order number,
dishes and totals stay for bookkeeping. The period is the owner’s decision; update the policy
text below if it changes. Hosting-level access logs (IP addresses) follow the hosting provider’s
settings and should be kept short.

## Apple: App Privacy (App Store Connect)

* **Does the app collect data?** Yes.
* **Tracking:** No. Nothing is linked with third-party data for advertising, and nothing is shared
  with data brokers.

| Data type (Apple’s category) | Collected | Linked to the user | Tracking | Purpose |
| --- | --- | --- | --- | --- |
| Contact Info → Name | Yes | Yes | No | App Functionality |
| Contact Info → Phone Number | Yes | Yes | No | App Functionality |
| Contact Info → Physical Address | Yes (delivery) | Yes | No | App Functionality |
| Location → Precise Location | Yes (delivery pin) | Yes | No | App Functionality |
| Purchases → Purchase History | Yes (the order) | Yes | No | App Functionality |
| User Content → Other User Content | Yes (note to the restaurant) | Yes | No | App Functionality |

Not collected: email, health, financial info (cash only), contacts, browsing or search history,
identifiers (the receipt token identifies one order, not a person or device), usage data,
diagnostics.

**Map tiles.** The tile provider receives the area being viewed and the IP address. If its terms
let it keep or use that data beyond serving the tiles, also declare **Location → Coarse
Location** (App Functionality, not linked, no tracking). OpenStreetMap’s public servers are for
development only. For production, choose a provider with a usage agreement and read its logging
policy before submitting.

**Street suggestions.** On an iPhone, the pin goes to Apple’s own geocoding service, part of the
operating system. These answers treat that as part of the platform, not as collection by a third
party. Confirm this reading when filling in the form.

## Google Play: Data safety (Play Console)

* **Does your app collect or share any of the required user data types?** Yes.
* **Is all of the user data collected by your app encrypted in transit?** Yes. Production builds
  refuse a non-HTTPS API address, and the API sets HSTS.
* **Which account creation methods does your app support?** None. The guest-order flow has no
  accounts, so no account-deletion URL is required.
* **Can users request deletion?** Yes: by contacting the restaurant, through the email and phone
  on the support page. Details are also erased automatically after the retention period.

| Data type (Play’s category) | Collected | Shared | Optional? | Purpose |
| --- | --- | --- | --- | --- |
| Personal info → Name | Yes | No | Required to order | App functionality |
| Personal info → Phone number | Yes | No | Required to order | App functionality |
| Personal info → Address | Yes | No | Optional (pickup needs none) | App functionality |
| Location → Precise location | Yes | No | Optional (pickup needs none) | App functionality |
| Financial info → Purchase history | Yes | No | Required to order | App functionality |
| App activity → Other user-generated content | Yes (note) | No | Optional | App functionality |

“Shared: No”, because the data goes only to Nina’s own API. The hosting provider and the tile
provider act as service providers, which Play does not count as sharing, provided they have
agreements with Nina’s. Data is not processed ephemerally: orders are stored.

**Street suggestions.** On Android, the pin goes to the phone’s built-in geocoder, which on most
phones is Google’s service. As on iOS, these answers treat it as part of the platform. Confirm
this reading when filling in the form.

## The privacy policy page

The API serves the policy at `https://⟨api-host⟩/privacy/`, in Albanian with an English version
below it. It is the privacy policy URL for both store listings. The app links to it at the end
of Kreu and under the checkout form. The support page `https://⟨api-host⟩/support/` explains how
to change an order and how to ask for data to be deleted.

* **Text:** `services/api/ninas/catalog/templates/catalog/privacy.html`. It follows the sections
  of this document: what is collected, why, who receives it, what stays on the phone, how long
  it is kept, the guest’s rights (including a complaint to Kosovo’s Information and Privacy
  Agency) and changes. When the text changes, update `POLICY_UPDATED` in
  `services/api/ninas/catalog/views.py`.
* **Owner’s details:** the legal business name, address, contact email and phone come from
  Django admin → Restaurant settings. Until they are filled in, the page shows ⟨…⟩ markers and
  `manage.py check --database default` reports `ninas.W001`.
* **Retention period:** the page states `NINAS_GUEST_DATA_RETENTION_DAYS` (90 unless set), the
  same value `purge_guest_data` applies.
* **Recipients** are named by role: the hosting provider and the map provider. Once those are
  chosen, the owner may name them in the text.

* **Messages.** The page also covers what the desk’s inbox keeps from Instagram, WhatsApp and
  Viber, and for how long. Those messages never pass through the app, so they are outside the App
  Privacy and Data safety answers above. Meta’s app settings ask for the same privacy URL, and for
  `https://⟨api-host⟩/support/#data-deletion` as the data-deletion instructions.

The owner is responsible for the final legal wording. Have it reviewed before the first release.
