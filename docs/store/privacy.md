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

**Retention.** `manage.py purge_guest_data --days 90`, run daily, erases name, phone, note,
address and pin from orders older than 90 days and deletes expired price quotes. Order number,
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
* **Can users request deletion?** Yes: by contacting the restaurant (⟨email/phone⟩). Details are
  also erased automatically after the retention period.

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

## Draft privacy policy (for the privacy URL)

Fill in the ⟨…⟩ items. The owner is responsible for the final legal text.

### Shqip

> **Politika e privatësisë – Nina’s**
>
> ⟨Emri ligjor i biznesit⟩, ⟨adresa⟩ (“Nina’s”, “ne”) e përdor aplikacionin Nina’s për të marrë porosi ushqimi.
>
> **Çfarë mbledhim.** Kur porosit: emrin, numrin e telefonit, porosinë (pjatat dhe totalin) dhe, nëse dëshiron, një shënim. Për dërgesë: pikën në hartë dhe adresën që shkruan. Lokacioni i telefonit merret vetëm kur prek “Përdor lokacionin tim”, vetëm gjatë përdorimit të aplikacionit. Pikën mund ta vendosësh edhe me dorë.
>
> **Pse.** Vetëm për ta përgatitur, dërguar ose dorëzuar porosinë dhe për të të kontaktuar për të. Nuk i shesim të dhënat, nuk shfaqim reklama dhe nuk të ndjekim në aplikacione ose faqe të tjera.
>
> **Me kë.** Të dhënat ruhen në serverin tonë te ⟨ofruesi i hostimit⟩. Harta ngarkohet nga ⟨ofruesi i hartës⟩, i cili sheh zonën e hartës dhe adresën IP të telefonit. Për të sugjeruar emrin e rrugës, pika në hartë ose rruga që shkruan i dërgohet shërbimit të adresave të vetë telefonit (Apple në iPhone, Google në Android), pa emrin dhe pa numrin tënd.
>
> **Sa kohë.** Emri, telefoni, shënimi, adresa dhe pika fshihen ⟨90⟩ ditë pas porosisë. Numri i porosisë dhe totali ruhen për kontabilitet.
>
> **Të drejtat e tua.** Mund të kërkosh të shohësh ose të fshish të dhënat e tua te ⟨email⟩ ose ⟨telefoni⟩.
>
> **Ndryshime.** Ndryshimet publikohen në këtë faqe. Përditësuar më ⟨data⟩.

### English

> **Privacy policy – Nina’s**
>
> ⟨Legal business name⟩, ⟨address⟩ (“Nina’s”, “we”) uses the Nina’s app to take food orders.
>
> **What we collect.** When you order: your name, phone number, the order (dishes and total) and, if you choose, a note. For delivery: the pin on the map and the address you type. Your phone’s location is read only when you tap “Përdor lokacionin tim”, and only while you use the app. You can also place the pin by hand.
>
> **Why.** Only to prepare, deliver or hand over your order and to contact you about it. We do not sell data, show ads or track you across other apps or websites.
>
> **With whom.** Data is stored on our server at ⟨hosting provider⟩. The map is loaded from ⟨map provider⟩, which sees the map area and your phone’s IP address. To suggest the street name, the pin or the street you type is sent to your phone’s own address service (Apple on iPhone, Google on Android), without your name or phone number.
>
> **How long.** Name, phone, note, address and pin are deleted ⟨90⟩ days after the order. The order number and total are kept for bookkeeping.
>
> **Your rights.** You can ask to see or delete your data at ⟨email⟩ or ⟨phone⟩.
>
> **Changes.** Changes are published on this page. Last updated ⟨date⟩.
