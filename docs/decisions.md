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

The bottom tabs use the JavaScript tab bar, not native tabs. It reproduces the reference tab bar
exactly: cream background, forest active colour, bold label, count badge.

## Restaurant desk

| # | Prototype | Built | Why |
| --- | --- | --- | --- |
| 1 | All data local to the page | Real sign-in (no sign-up), session cookie, server checks on every page and endpoint | The brief’s admin-access rules |
| 2 | Clicking a status advances it locally | The server confirms each step. If another session changed the order first, the desk shows the newer state and says so (HTTP 409); nothing is overwritten | Two sessions must not silently overwrite each other |
| 3 | Map image with drawn pins | Leaflet map with real coordinates. “Directions” uses the confirmed pin, never the admin’s location | Delivery accuracy |
| 4 | One webhook URL `/webhooks/meta` for Instagram and WhatsApp | One URL per channel: `/webhooks/instagram`, `/webhooks/whatsapp`, `/webhooks/viber` | Each product has its own app secret, account scoping and payload shape. Separate routes keep verification exact |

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
  and the app is in the foreground. The desk polls orders every 5 s and the overview every 10 s,
  pausing in hidden tabs. Polling never resets drafts, selection or scroll position.
* **Contract.** `packages/contract/openapi.yaml` is generated from Django and types for both apps
  are generated from it. A test fails when it is stale.
