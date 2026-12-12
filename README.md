# Nina’s: customer app, restaurant desk and API

| Path | What it is | Stack |
| --- | --- | --- |
| `apps/mobile` | Customer app for iPhone and Android (Albanian UI) | Expo SDK 58, Expo Router, TypeScript |
| `apps/desk` | Restaurant desk for staff: orders, delivery map, inbox | Next.js 16, TypeScript |
| `services/api` | Menu, quotes, guest orders, staff API, messaging webhooks | Django 6, DRF, PostgreSQL 16 |
| `packages/contract` | `openapi.yaml` (generated from the API) and `tokens.json` (shared colours/radii) | — |
| `design` | The two interactive prototypes and source images (visual reference) | — |
| `docs` | Decisions, owner checklist, screenshots | — |
| `tools` | End-to-end check and brand-asset generator (uses local Google Chrome) | puppeteer-core |

Status: **first end-to-end order works.** A guest orders Pizza Nina’s and Nina’s Burger with a
manual pin: 7,50 € + 1,50 € = 9,00 €, no account. The desk shows the order and pin and accepts it,
and the guest’s receipt changes to “Po përgatitet”.
Screenshots of that run are in [`docs/screenshots`](docs/screenshots). Design departures are in
[`docs/decisions.md`](docs/decisions.md). Inputs still needed from Nina’s are listed in
[`docs/owner-checklist.md`](docs/owner-checklist.md).

---

## 1. Prerequisites

* macOS or Linux, **Node 24** (npm 11), **Python 3.12**, **PostgreSQL 16** running locally.
* iPhone simulator: Xcode with an iOS simulator and CocoaPods.
* Android emulator: Android Studio (SDK + an emulator) and JDK 17.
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
python manage.py seed_demo                # demo menu, Qendër/Periferi zones, pickup placeholder (dev only)
python manage.py load_inbox_fixtures      # five sample conversations for the desk inbox (dev only)

# First desk admin. There is no public sign-up. The password is read from an env var, never typed into argv.
read -s NINAS_ADMIN_PASSWORD && export NINAS_ADMIN_PASSWORD
python manage.py create_desk_admin --username nina-admin --email owner@example.com --password-env NINAS_ADMIN_PASSWORD
#   add --totp to enrol an authenticator app (required in staging/production; prints a QR code)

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
cd apps/desk && npm run dev

# 3. Customer app (Metro bundler)
cd apps/mobile && npx expo start
```

### Customer app on a simulator or emulator

* **iPhone simulator:** `cd apps/mobile && npx expo run:ios`. This builds the development app
  “Nina’s Dev” and installs it on the booted simulator. It reaches the API at `localhost:8000`.
* **Android emulator:** `cd apps/mobile && npx expo run:android`. The emulator reaches the
  laptop’s API at `10.0.2.2:8000` automatically.
* **Browser (automated tests only):** `npx expo start --web` serves it at http://localhost:8081.
  The development API allows this origin for the four public guest endpoints only.

### Customer app on a physical phone

1. Connect the phone and the laptop to the **same Wi-Fi**. Start the API with `0.0.0.0:8000`.
   macOS may ask whether Python may accept incoming connections: allow it.
2. Install the development app once. Use `npx expo run:ios --device` (cable, signed with your own
   Apple developer team) or `npx expo run:android --device` (USB debugging on). Alternatively,
   install a preview build (see `docs/builds.md` once the build milestone lands).
3. Run `npx expo start` and open the project from the development app. The app finds the API at
   the laptop’s LAN address automatically. To point it elsewhere, set
   `EXPO_PUBLIC_API_URL=http://192.168.1.20:8000` before `npx expo start`.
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
