# Decisions and deliberate departures from the prototypes

The prototypes in `design/` are the visual reference. The apps follow their palette, type,
spacing, copy and screen order. Departures are listed here, each with its reason. Reference
captures are in `screenshots/reference/`; the built screens are in `screenshots/`.

## Customer app

| # | Prototype | Built | Why |
| --- | --- | --- | --- |
| 1 | The guest chooses “Qendër 1,50 €” or “Periferi 2,50 €” | The zone and fee come from the server for the exact pin. The guest moves the pin, never the price | The brief: “Never let the customer pick a cheaper zone.” The server prices the confirmed pin with deterministic boundaries |
| 2 | Hero banner image with “Nina’s Burger 3,50 €” baked in | Text-free crop of the photo (`assets/food/burger-hero-photo.png`), with the name and price as live text | A price inside an image goes stale and can’t be read by screen readers. The brief asks to rebuild it |
| 3 | Illustrative map image | A real slippy map (OpenStreetMap raster tiles) with a fixed centre pin. The illustration shows only while tiles load | A guest has to place the pin on their own street. The tile URL is configurable; production needs a tile provider with a usage agreement (owner checklist) |
| 4 | Phone frame and simulated keyboard | Native screens with the system keyboard | The frame was only for presenting the prototype |
| 5 | Wordmark and receipt in Georgia | Gelasio (OFL, metric-compatible with Georgia), bundled with the app | Georgia is not licensed for redistribution inside an app |
| 6 | “Konfirmo porosinë demo” and the note “Çmimet dhe tarifat janë ilustruese” | “Konfirmo porosinë”, real server totals | They are real orders now. Demo menu prices still come from the seed until the owner confirms them |
| 7 | Receipt number like “#N6576” | Sequential numbers from 1001 (“Porosia #1003”) | Easy to say on the phone. A number reveals nothing: the receipt is read only with the private token |
| 8 | “Mbërritja e parashikuar 30–40 min” always shown | Shown only when the restaurant set an estimate (seeded at 30–40 for delivery and 15–20 for pickup) | The brief: estimate only when the restaurant configured one |
| 9 | — | Status line and four steps on the receipt (Dërguar → Në përgatitje → Gati → Përfunduar), refreshed every 10 s while visible | The accepted status has to reach the guest’s receipt |
| 10 | — | A green “Porosia #… ” card on Kreu reopens the latest receipt | The receipt must be recoverable after a restart |
| 11 | — | The restaurant’s name, address and a “Thirr …” call link, then “Politika e privatësisë · Ndihmë dhe kontakt” and the version at the end of Kreu (`20-kreu-privatesia-ndihme.jpg`); one line and the policy link under the checkout form (`23-…`); a call link and “Ndihmë për porosinë” under the receipt (`24-…`). Each opens the API’s page in the in-app browser (`21-…`, `22-…`) | Apple and Google both require the privacy policy inside the app as well as on the listing. The support page gives guests the restaurant’s phone to change or cancel an order. The links sit below the content, so the prototype’s screens are unchanged above them |

The bottom tabs use the JavaScript tab bar, not native tabs. It reproduces the reference tab bar
exactly: cream background, forest active colour, bold label, count badge.

## Restaurant desk

| # | Prototype | Built | Why |
| --- | --- | --- | --- |
| 1 | All data local to the page | Real sign-in (no sign-up), session cookie, server checks on every page and endpoint | The brief’s admin-access rules |
| 2 | Clicking a status advances it locally | The server confirms each step. If another session changed the order first, the desk shows the newer state and says so (HTTP 409); nothing is overwritten | Two sessions must not silently overwrite each other |
| 3 | Map image with drawn pins | Leaflet map with real coordinates. “Directions” uses the confirmed pin, never the admin’s location | Delivery accuracy |
| 4 | One webhook URL `/webhooks/meta` for Instagram and WhatsApp | One URL per channel: `/webhooks/instagram`, `/webhooks/whatsapp`, `/webhooks/viber` | Each product has its own app secret, account scoping and payload shape. Separate routes keep verification exact |
| 5 | Arta’s thread carries an “Order #1048” chip | No conversation is linked until an admin links it by order number. For WhatsApp, orders with the same phone number are offered as suggestions | The brief: never merge threads without a verified link or admin action |
| 6 | Every guest has a name | Instagram guests show as “Instagram guest ···1234” until an admin renames them. The samples are pre-named. WhatsApp and Viber use the provider’s profile name | Instagram webhooks carry no name |
| 7 | Besa’s WhatsApp thread ends with the restaurant’s reply “Faleminderit, Besa!” | WhatsApp threads show guest messages only | WhatsApp’s webhook reports delivery status for the restaurant’s replies, not their text. The inbox shows nothing it did not receive |
| 8 | Demo replies saved in the page’s local storage | Saved in this browser tab only, cleared at sign-out, marked “Demo reply, not sent” | The brief keeps the composer in demo mode. A shared desk computer should not keep reply text |
| 9 | Opening the inbox shows a thread; “Demo” for every channel | Nothing opens (or is marked read) by itself. Opening marks read only through the newest message on screen. Each channel shows Demo, Setup needed, Awaiting a message or Receiving, from server evidence | Truthful read and connection states |
| 10 | Photos and other media inside bubbles | A label (“Photo”, “Location”…) and the caption, with a pointer to the original app for unsupported types | Media URLs expire and can carry personal data. Coordinates sent in chat are not stored |
| 11 | — (no menu editor) | **Menu** page: add, edit, price, hide (“Not available”) and delete dishes, upload photos, add, rename, reorder and delete categories, and set each delivery zone’s fee or switch it off (**Delivery fees**; the zones’ areas are not edited there) (`screenshots/25-desk-menu.jpg`, `26-desk-pjate-e-re.jpg`; the app: `27-app-kategori-e-re.jpg`, `28-ios-banner-me-foto.jpg`) | The restaurant must change the menu after release without an app update or a developer |

## Engineering choices

* **Retries without duplicates.** The app saves an unanswered submission (idempotency key and
  receipt token) before sending. On a retry, or on reopening checkout, it first asks the API
  whether that token already has an order. If it does, it shows the receipt; if not, it resends
  with the same key. The API returns the original order for a repeated key. The end-to-end check
  loses the first answer on purpose and confirms there is one database record.
* **Quotes.** Every cart, pin or fulfilment change creates a server quote that expires after 10
  minutes. At confirmation the server prices again. An expired quote with unchanged prices is
  accepted. A changed quote is refused with the new totals, and the guest accepts them explicitly
  (“Prano porosinë e rishikuar”). Prices, fee, address and pin are saved in one transaction.
* **Polling.** The receipt polls every 10 s and Kreu every 20 s, only while the screen is visible
  and the app is in the foreground. The desk polls orders every 5 s, the inbox every 8 s and the
  overview every 10 s, pausing in hidden tabs. Polling never resets drafts, selection or scroll
  position.
* **Webhooks.** Signed bodies are stored before they are applied, events are applied one by one,
  and messages are unique per channel and provider ID. Details in `inbox.md`.
* **Contract.** `packages/contract/openapi.yaml` is generated from Django and types for both apps
  are generated from it. A test fails when it is stale.
* **Builds.** One `app.config.ts` produces three apps that install side by side: Nina’s Dev,
  Nina’s Preview and Nina’s. A preview or production build stops when its API address is
  missing. A production build also stops on plain HTTP or on OpenStreetMap’s public tiles. EAS
  keeps the build numbers. The development launcher (`expo-dev-client`) exists only in debug
  builds. Details are in `builds.md`.
* **Delivery area.** Zones are polygons checked in priority order: Qendër and Periferi around
  Prishtina, then Kosovë, which follows Kosovo’s border (Natural Earth, 1:10m, public domain). It
  is accurate to a few hundred metres, so a pin within a few hundred metres of the border can
  fall on either side. A pin outside Kosovo gets “outside the delivery zone” and the pickup offer.
  The map zooms out to the whole country (zoom 8), so a guest elsewhere in Kosovo can find their
  town by hand.
* **Menu data.** Categories are rows the desk edits, not a fixed list in code, and the app draws
  its category chips from the menu it receives. Dish photos are uploaded on the desk, checked
  and re-encoded as JPEG without metadata (no location or camera details), and stored in the
  database, so they survive redeploys on hosts without a persistent disk. Each photo’s address
  contains its digest, so phones may cache it for good. The demo dishes keep the photos bundled
  with the app until real ones are uploaded. Deleting a dish keeps past orders intact (their
  lines store the name and price), and the app drops it from a guest’s saved cart.
* **Privacy and support pages.** The API serves them (`/privacy/`, `/support/`) as plain HTML
  with no scripts. The owner’s legal name and contact details come from Restaurant settings, so
  the pages, the app’s links and both store listings stay in step. A missing detail shows as a
  visible ⟨…⟩ marker and a `check --database default` warning, never as a silent gap.
* **Native check.** No UI-automation tool is installed on this Mac. `tools/ios-sim-order.mjs`
  therefore drives the development build through Metro’s debugger connection, by accessibility
  label, and calls the same handlers a tap reaches. Everything else in that run is the native
  app.
