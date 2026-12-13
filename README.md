# Nina’s: customer app, restaurant desk and API

| Path | What it is | Stack |
| --- | --- | --- |
| `apps/mobile` | Customer app for iPhone and Android (Albanian UI) | Expo SDK 58, Expo Router, TypeScript |
| `apps/desk` | Restaurant desk for the administrator: orders with recent messages, delivery map, inbox, menu and delivery fees | Next.js 16, TypeScript |
| `services/api` | Menu, quotes, guest orders, staff API, messaging webhooks | Django 6, DRF, PostgreSQL 16 |
| `packages/contract` | `openapi.yaml` (generated from the API) and `tokens.json` (shared colours/radii) | — |
| `design` | The two interactive prototypes and source images (visual reference) | — |
| `docs` | Decisions, owner checklist, inbox guide, builds and store handoff, screenshots | — |
| `tools` | End-to-end checks (Chrome and the iOS simulator), brand and store asset generators | puppeteer-core |

Status:

* **The first end-to-end order works,** in the browser build and in the native iOS app on the
  simulator. A guest orders Pizza Nina’s and Nina’s Burger and sets a delivery pin: 7,50 € +
  1,50 € = 9,00 €, no account. The desk shows the order and pin and accepts it, and the guest’s
  receipt changes to “Po përgatitet”.
* **The restaurant edits its menu and delivery fees on the desk.** On **Menu**, the administrator
  adds, edits, prices, hides and deletes dishes, uploads their photos, manages the categories,
  and sets each delivery zone’s fee (**Delivery fees**). The app shows
  each change within about a minute, with no app update. Only the administrator can open the desk
  or call its API; the customer app contains no staff address at all.
* **The unified inbox works with sample conversations.** It shows Instagram, WhatsApp and Viber
  in one list, with each conversation’s channel. Signed webhooks are in place. Connecting the
  real accounts needs the owner’s accounts and approval. The verified steps, and the reply route
  each channel needs, are in [`docs/inbox.md`](docs/inbox.md).
* **Builds are configured; nothing is published.** Development, preview and production builds
  are set up for both platforms. The iOS simulator builds run here. Store and phone builds wait
  for the owner’s accounts. See [`docs/builds.md`](docs/builds.md).
* **Ready for store submission, apart from the owner’s accounts and details.** The API serves
  the privacy policy and support pages that both stores require (`/privacy/`, `/support/`),
  and the app links to them. The console steps, with every answer, are in
  [`docs/store/submission.md`](docs/store/submission.md). Hosting the API and the desk:
  [`docs/deploy.md`](docs/deploy.md).

More documents:

* Screenshots: [`docs/screenshots`](docs/screenshots).
* Design departures: [`docs/decisions.md`](docs/decisions.md).
* Store copy, privacy answers, iPhone screenshots and the submission steps: [`docs/store`](docs/store).
* Hosting the API and the desk in production: [`docs/deploy.md`](docs/deploy.md).
* Inputs still needed from Nina’s: [`docs/owner-checklist.md`](docs/owner-checklist.md).

---

## 1. Prerequisites

* macOS or Linux, **Node 24** (npm 11), **Python 3.12**, **PostgreSQL 16** running locally.
* iPhone simulator: Xcode with an iOS simulator and CocoaPods.
* Android emulator or phone: Android Studio (SDK + an emulator) and JDK 17. Accept the Android
  SDK licence yourself.
* Google Chrome, only for `tools/` (end-to-end check, asset generation).

## 2. First-time setup

```bash
# API
createdb ninas_dev
cd services/api
python3.12 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                      # then put a long random value in DJANGO_SECRET_KEY
python manage.py migrate
python manage.py seed_demo                # demo menu, zones (Prishtina, then all of Kosovo), pickup and contacts (dev only)
python manage.py load_inbox_fixtures      # five sample conversations for the desk inbox (dev only)

# First desk admin. There is no public sign-up. The password is read from an env var, never typed into argv.
read -s NINAS_ADMIN_PASSWORD && export NINAS_ADMIN_PASSWORD
python manage.py create_desk_admin --username nina-admin --email owner@example.com --password-env NINAS_ADMIN_PASSWORD
#   add --totp to enrol an authenticator app (required in staging/production; prints a QR code)
#   add --catalog to let the same admin edit the menu, zones and restaurant details at /django-admin/

# Apps (exact versions; lockfiles are committed)
cd ../../apps/desk && npm ci
cd ../mobile && npm ci
cd ../../tools && npm ci                  # optional: end-to-end check
```

## 3. Run it

Three terminals:

```bash
# 1. API on all interfaces, so phones on the same Wi-Fi can reach it
cd services/api && . .venv/bin/activate && python manage.py runserver 0.0.0.0:8000

# 2. Restaurant desk → http://localhost:3000 (sign in as the admin created above)
cd apps/desk && npm run dev -- --hostname 127.0.0.1

# 3. Customer app (Metro bundler)
cd apps/mobile && npx expo start
```

If a code change does not show up in the app, restart Metro with `npx expo start --clear`.
Without [Watchman](https://facebook.github.io/watchman/) (`brew install watchman`), Metro on this
Mac sometimes misses changed files.

To use the desk from a tablet on the same Wi-Fi, connect over HTTPS with a certificate that
includes this computer’s LAN IP. For example, with mkcert installed, run
`mkcert -cert-file desk-cert.pem -key-file desk-key.pem 192.168.1.11 localhost 127.0.0.1` in a
directory outside the checkout. Install and trust the issuing CA certificate on the tablet.
Then set these values in `services/api/.env` and restart the API.

```dotenv
DJANGO_CSRF_TRUSTED_ORIGINS=https://localhost:3000,https://127.0.0.1:3000,https://192.168.1.11:3000
DJANGO_DEV_SECURE_COOKIES=true
```

Start the desk with the certificate and key you created.

```bash
cd apps/desk
NINAS_DEV_HOSTS=192.168.1.11 npm run dev -- --hostname 0.0.0.0 --experimental-https \
  --experimental-https-key /path/to/desk-key.pem --experimental-https-cert /path/to/desk-cert.pem
```

Open `https://192.168.1.11:3000` on the tablet and use **Add to Home Screen** if you want an app
icon. Use the actual LAN IP in all three steps. For HTTP development on localhost, restore the
default CSRF origins and remove `DJANGO_DEV_SECURE_COOKIES` from `.env`.

### Customer app on a simulator or emulator

* **iPhone simulator:** `cd apps/mobile && npx expo run:ios`. This builds the development app
  “Nina’s Dev” and installs it on the booted simulator. It reaches the API at `localhost:8000`.
  The first build takes 15–20 minutes.
* **Android emulator:** `cd apps/mobile && npx expo run:android`. The emulator reaches the
  laptop’s API at `10.0.2.2:8000` automatically.
* **Browser (automated tests only):** `npx expo start --web` serves it at http://localhost:8081.
  The development API allows this origin for the four public guest endpoints only.

### Customer app on a physical phone

1. Connect the phone and the laptop to the **same Wi-Fi**. Start the API with `0.0.0.0:8000`.
   macOS may ask whether Python may accept incoming connections: allow it.
2. Install the development app once:
   * iPhone, over a cable: `npx expo run:ios --device`. It is signed with your own Apple team.
   * Android, with USB debugging on: `npx expo run:android --device`.
   * Testers instead install a preview build: an APK, an ad hoc iPhone build or TestFlight.
     [`docs/builds.md`](docs/builds.md) has the commands and each tester’s installation steps.
3. Run `npx expo start`, then scan its QR code with the phone’s camera, or pick the server in
   the development app. The app finds the API at the laptop’s LAN address automatically. To
   point it elsewhere, set `EXPO_PUBLIC_API_URL=http://192.168.1.20:8000` before
   `npx expo start`.
4. If the API is not reachable, the cart is kept and the app says the order is not sent yet.

## 4. Tests

```bash
cd services/api && . .venv/bin/activate && python -m pytest       # pricing, orders, inbox webhooks, access control, contract
cd apps/mobile && npm test && npx tsc --noEmit && npx expo lint      # money, search, phone, map, cart, retries
cd apps/desk && npm test && npm run typecheck && npm run lint
node scripts/gen-contract.mjs --check && node scripts/pin-versions.mjs --check

# End-to-end first order against the three running servers (+ `npx expo start --web` on :8081):
cd tools && NINAS_E2E_ADMIN_PASSWORD=… npm run e2e
# End-to-end inbox against the API and desk (resets the sample conversations first):
cd tools && NINAS_E2E_ADMIN_PASSWORD=… npm run e2e:inbox
# Native first order in the iOS app (Nina’s Dev on a booted simulator, plus API, desk and Metro):
cd tools && NINAS_E2E_ADMIN_PASSWORD=… npm run e2e:ios
# Menu editing on the desk reaching the app, and who may open the desk (API, desk, `expo start --web`):
cd tools && NINAS_E2E_ADMIN_PASSWORD=… npm run e2e:menu
# Each script signs in as nina-admin; set NINAS_E2E_ADMIN_USER for another administrator.
```

`npm run e2e` drives Chrome through 19 checks:

1. A guest denies GPS and places the pin by hand.
2. A pin outside every zone is refused.
3. Pickup costs 7,50 €; delivery costs 9,00 €.
4. The cart survives a restart.
5. The first order’s answer is lost to a simulated timeout. The retry finds the saved order, and the database holds exactly one record.
6. The desk accepts the order, and the receipt follows.

`npm run e2e:inbox` drives Chrome through 11 checks. It covers one time-ordered list across the
three channels, the channel filter and search, read state, and the demo reply box (nothing
reaches the server). It also checks that drafts survive polling, that linking an order is an
admin action, and that the Channels dialog states are truthful. See [docs/inbox.md](docs/inbox.md).

`npm run e2e:ios` places the same 9,00 € order in the native iOS app, in 12 checks. Location
access is allowed and the simulator supplies the GPS fix. The admin accepts the order, and the
check confirms the receipt follows and survives a restart. It ends by opening the privacy
policy and support links in the in-app browser. See [docs/builds.md](docs/builds.md).

`npm run e2e:menu` drives Chrome through 14 checks on both sides. Signed out, every desk page
leads to sign-in and the staff API refuses reads and writes, and the customer app’s code holds no
staff address. The administrator then adds a category and a dish with a photo on **Menu**. The
guest sees and orders it in the app, and a new price, “not available” and deletion each reach
the app within about a minute. A new delivery fee prices a delivery at once, then the old fee is
restored. Last, the inbox names each conversation’s channel, and the Orders page shows the order
table with the latest messages. The test dish and category are deleted at the end.

## 5. Environments and configuration

| | API settings module | Mobile `APP_VARIANT` | Notes |
| --- | --- | --- | --- |
| Development | `config.settings.development` (default for `manage.py`) | `development` | Demo seed allowed, MFA optional, local HTTP allowed |
| Staging | `config.settings.staging` | `preview` | HTTPS, secure cookies, HSTS, MFA required, no demo data |
| Production | `config.settings.production` (default for WSGI/ASGI) | `production` | As staging. No local HTTP in the app |

* API secrets come from the environment (`services/api/.env.example` lists them with placeholders).
  They never enter Git or any app bundle. Only `EXPO_PUBLIC_*` values reach the mobile bundle, and
  those are not secrets (API URL, map tile URL).
* The three mobile variants have different names and identifiers, so they install side by side.
* `NINAS_API_ORIGIN` tells the desk where the API is (default `http://127.0.0.1:8000`). The desk
  proxies `/api/*`, so the session cookie stays same-origin and HTTP-only.
* Run `python manage.py migrate` before starting staging or production. It provisions the default
  `ninas_cache` table used for throttling. For a custom database cache table set through `CACHE_URL`,
  run `python manage.py createcachetable` too.
* Django uses its socket peer for rate limits by default. Behind a TLS-terminating proxy, restrict
  direct access to the API and configure the ingress to discard client-supplied `X-Forwarded-Proto`
  and `X-Forwarded-For` and write its own values. Then enable `DJANGO_TRUST_PROXY_SSL_HEADER` and
  set `DJANGO_NUM_PROXIES` to the number of trusted proxy hops in the forwarded address chain.
  Use ingress rate limits for public order, login, and webhook routes.
* HSTS covers the API host by default. Set `DJANGO_HSTS_INCLUDE_SUBDOMAINS` once all subdomains
  support HTTPS. Set `DJANGO_HSTS_PRELOAD` and `DJANGO_HSTS_SECONDS` for a domain ready for browser
  preload enrollment.

## 6. Shared contract

The API is the source of truth. After changing a serializer or view:

```bash
cd services/api && python manage.py spectacular --validate --fail-on-warn --file ../../packages/contract/openapi.yaml
cd ../.. && node scripts/gen-contract.mjs      # regenerates TS types for both apps + token files
```

A test fails if `openapi.yaml` is stale. Colours and radii live in `packages/contract/tokens.json`.

## 7. Data handling in one paragraph

Guests order without an account. The phone creates a 256-bit receipt token and keeps it in the
Keychain / Android Keystore. The server stores only the token’s SHA-256 hash, and a token reads
exactly one receipt; an order number on its own grants nothing. Prices, fees and zones are computed
on the server in integer cents. Log lines redact phone numbers, long tokens and coordinates.
Private API responses are `no-store`. Location is requested in the foreground only, and only after
the guest taps “Përdor lokacionin tim”. The inbox only receives: webhooks are accepted only with a
valid provider signature, message text never reaches the logs, and raw webhook bodies are deleted
after 30 days ([docs/inbox.md](docs/inbox.md)).

On a server, run two clean-up commands once a day:

* `python manage.py purge_guest_data` erases the name, phone number, note, address and pin from
  orders older than 90 days, and keeps the totals. Change the period with `--days`.
* `python manage.py purge_webhook_deliveries` deletes raw webhook bodies after 30 days.

The store privacy answers are in [docs/store/privacy.md](docs/store/privacy.md).
