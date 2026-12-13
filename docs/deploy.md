# Deploying the API and the desk

The store apps need a live production API before review: Apple and Google test the real app, and
both store listings link to the API’s privacy and support pages. This guide works with any host
that runs Python and Node.js behind HTTPS and offers a managed PostgreSQL database. No host has
been chosen or paid for yet; choosing one is the owner’s decision (see `owner-checklist.md`).

Keep **staging** and **production** apart: separate hosts or services, separate databases and
separate secrets. Preview builds of the app use staging. Store builds use production only.

## 1. What runs

| Part | Command | Needs |
| --- | --- | --- |
| API (Django) | `gunicorn config.wsgi --bind 0.0.0.0:$PORT --workers 3` from `services/api` | Python 3.12, PostgreSQL, HTTPS in front |
| Desk (Next.js) | `npm start -- --port $PORT` from `apps/desk`, after `npm run build` | Node.js 20.9 or later (developed on 24), HTTPS in front |
| Daily jobs | `manage.py` commands, section 5 | The API’s environment |

`config/wsgi.py` uses `config.settings.production` unless `DJANGO_SETTINGS_MODULE` says
otherwise. Use `config.settings.staging` for staging.

## 2. API environment

Set these as the host’s secret environment variables, never in Git. `services/api/.env.example`
lists them with placeholders.

| Variable | Example | Notes |
| --- | --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.production` | Set for the API, release commands, and daily jobs. Use `config.settings.staging` on staging |
| `DJANGO_SECRET_KEY` | 50+ random characters | Required. `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `DATABASE_URL` | `postgres://user:pass@host:5432/ninas` | Required |
| `DJANGO_ALLOWED_HOSTS` | `api.ninas.example` | Required. The API’s host name |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://desk.ninas.example` | Required. The desk’s origin, so the desk can sign in |
| `DJANGO_TRUST_PROXY_SSL_HEADER` | `true` | Only once the proxy replaces client-sent `X-Forwarded-Proto` and `X-Forwarded-For` |
| `DJANGO_NUM_PROXIES` | `1` | Trusted proxy hops, for per-address rate limits |
| `NINAS_GUEST_DATA_RETENTION_DAYS` | `90` | The privacy page states this period, and `purge_guest_data` applies it |
| `NINAS_INBOX_RETENTION_DAYS` | `365` | Conversations are deleted this long after their last message (`purge_inbox`) |
| `CACHE_URL` | Not set | Defaults to the database cache that `migrate` creates |
| `INSTAGRAM_*`, `WHATSAPP_*`, `VIBER_*` | Empty | Leave empty until each account is connected, following `docs/inbox.md` § Connecting a channel |

HSTS is on by default. Set `DJANGO_HSTS_INCLUDE_SUBDOMAINS` and `DJANGO_HSTS_PRELOAD` only when the
whole domain is HTTPS-only.

Set upload limits at the HTTPS ingress so oversized requests are rejected before the host buffers
them. Allow up to 11 MiB for the staff dish photo route and up to 256 KiB for REST JSON routes.
Keep the provider webhook routes on their own body-size limit.

## 3. Build and release the API

```bash
cd services/api
export DJANGO_SETTINGS_MODULE=config.settings.production  # use config.settings.staging on staging
pip install -r requirements.txt
python manage.py collectstatic --noinput      # the Django admin’s CSS and JS, served by WhiteNoise
python manage.py migrate --noinput            # also creates the cache table used by rate limits
python manage.py check --deploy --database default
```

`check --deploy --database default` should end with only the two HSTS notes (`security.W005`,
`security.W021`) until the domain is ready for those. It also reports **`ninas.W001`** while the
privacy and support pages still lack the owner’s details (section 4).

Health check for the host: `GET /healthz` answers `{"status": "ok"}` after a database query. It
is exempt from the HTTPS redirect, so an internal plain-HTTP check works.

`seed_demo` and `load_inbox_fixtures` refuse to run in staging and production.

## 4. First start: the administrator, the menu and the public pages

1. Create the restaurant’s one administrator, with an authenticator app (production requires it)
   and access to the menu in the Django admin:

   ```bash
   python manage.py create_desk_admin --username <name> --email <email> --totp --catalog
   ```

   It asks for the password twice and prints a QR code for the authenticator app. To give an
   existing administrator the Django admin, run the same command with their username and
   `--catalog`. It asks for the password again, and it may stay the same.
2. Sign in at `https://<api-host>/django-admin/` with the password and the 6-digit code. Under
   **Restaurant settings**, fill in:
   * the pickup point, its address and the estimates;
   * **Privacy and support pages**: the legal business name, the business address, the
     contact email and the contact phone.

   Then enter the delivery zones (**Delivery zones**). To deliver anywhere in Kosovo, run
   `python manage.py set_kosovo_zone --fee <euros>`. It adds one zone with Kosovo’s border, checked
   after smaller zones such as a city centre with its own fee.

   The menu itself is edited on the desk, under **Menu**: dishes, prices, photos and categories,
   and **Delivery fees** for each zone.
   Production starts with an empty menu, because `seed_demo` refuses to run there.
3. Open `https://<api-host>/privacy/` and `https://<api-host>/support/`. A field still shown
   as ⟨…⟩ is missing. Run `check --database default` again until `ninas.W001` is gone.

These two addresses are the **privacy policy URL** and the **support URL** for both store
listings, and the app links to the same pages. The policy text lives in
`services/api/ninas/catalog/templates/catalog/privacy.html`. When it changes, update
`POLICY_UPDATED` in `ninas/catalog/views.py`, and have the owner approve the wording.

## 5. Daily jobs

Run once a day with the API’s environment (a cron job or the host’s scheduler):

```bash
python manage.py purge_guest_data          # erases guest details after NINAS_GUEST_DATA_RETENTION_DAYS
python manage.py purge_webhook_deliveries  # raw webhook bodies after 30 days
python manage.py purge_inbox               # conversations NINAS_INBOX_RETENTION_DAYS after their last message
python manage.py clearsessions             # expired desk sessions
```

## 6. The desk

The desk calls the API through its own origin, so the session cookie stays first-party. Next.js
writes the API address into the build, and the desk also reads it at runtime, so set
`NINAS_API_ORIGIN` for both steps:

```bash
cd apps/desk
npm ci
NINAS_API_ORIGIN=https://api.ninas.example NEXT_PUBLIC_MAP_TILE_URL='https://tiles.example.com/{z}/{x}/{y}.png' npm run build
NINAS_API_ORIGIN=https://api.ninas.example npm start -- --port $PORT
```

* Serve the desk over HTTPS on its own host, and add that origin to
  `DJANGO_CSRF_TRUSTED_ORIGINS`.
* `NEXT_PUBLIC_MAP_TILE_URL` (and `NEXT_PUBLIC_MAP_ATTRIBUTION`) are also fixed at build time.
  Use the same licensed tile provider as the app.
* The desk sends `X-Robots-Tag: noindex`.

## 7. Before submitting the apps

* [ ] The API answers on `https://<api-host>/api/v1/menu` with the real menu.
* [ ] `/privacy/` and `/support/` show no ⟨…⟩ marker, and the owner has approved the policy text.
* [ ] The desk signs in with the password and the authenticator code, and shows a test order.
* [ ] The EAS `production` environment has `EXPO_PUBLIC_API_URL=https://<api-host>` and
      `EXPO_PUBLIC_MAP_TILE_URL` (`builds.md` § 3).
* [ ] Backups of the production database are on, and someone has restored one once.
* [ ] The daily jobs run.

## 8. What was verified here

On 13 December 2026, a release was rehearsed locally, with production settings on a new, empty
database and gunicorn:

* `migrate` ran on the empty database, and `collectstatic` collected the admin files.
* `check --deploy --database default` listed the four missing owner details as `ninas.W001`,
  and stopped listing them once they were filled in.
* `seed_demo` refused to run.
* gunicorn served `/healthz`, `/api/v1/menu`, `/privacy/`, `/support/` and the Django admin
  sign-in page with its CSS. The privacy page showed ⟨…⟩ markers until the details were
  entered.
* `npm run build` for the desk succeeded. The build output contains the `NINAS_API_ORIGIN`
  given at build time.

Not verified here: a real host, TLS, the proxy headers and the daily jobs on a schedule.

## 9. Render

`render.yaml` at the repository root is a Render Blueprint for all of it, in Frankfurt:

* `ninas-api`, the Django API;
* `ninas-desk`, the Next.js desk;
* `ninas-db`, PostgreSQL 16, reachable only from these services;
* `ninas-daily`, the clean-up job at 02:00 UTC.

The file passes Render’s published JSON schema.

At the plans in the file, it costs about $21 a month: $7 + $7 for the two web services, $6 for the
database and about $1 for the job (Render’s prices, 13 December 2026).

1. Push `main` to GitHub. Render deploys from it, and redeploys on every later push.
2. In Render: **New → Blueprint**, connect the GitHub repository, and pick `render.yaml`. Render
   asks for each value marked `sync: false`:

   | Variable | Value |
   | --- | --- |
   | `DJANGO_ALLOWED_HOSTS` | `api.<domain>,ninas-api.onrender.com` |
   | `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://admin.<domain>` |
   | `NINAS_API_ORIGIN` (desk) | `https://api.<domain>` |
   | `NEXT_PUBLIC_MAP_TILE_URL` (desk) | The tile provider’s URL, with its key |
   | `NEXT_PUBLIC_MAP_ATTRIBUTION` (desk) | The provider’s required credit line |
   | Messaging variables | Leave empty until a channel is connected |

   Render generates `DJANGO_SECRET_KEY` and fills in `DATABASE_URL`. For an existing Blueprint,
   set missing values in the relevant service’s **Environment** settings. Render only prompts for
   `sync: false` values when the Blueprint is first created.
3. Under each web service → **Settings → Custom Domains**, add the domain: `api.<domain>` to
   `ninas-api` and `admin.<domain>` to `ninas-desk`. At the domain registrar, add a CNAME record for
   each, pointing to the service’s `…onrender.com` name. Render issues the HTTPS certificates
   itself.
4. Open the API service’s **Shell** and continue with § 4 (the administrator, `set_kosovo_zone`,
   the restaurant’s details), then § 7.

Behind Render’s load balancer, HTTPS ends at Render. The Blueprint therefore sets
`DJANGO_TRUST_PROXY_SSL_HEADER=true` and `DJANGO_NUM_PROXIES=1`. Once the API is live, check it:

* Both `https://api.<domain>/healthz` and `https://admin.<domain>/healthz` respond with HTTP 200.
* `http://api.<domain>/` redirects to HTTPS.
* The administrator can sign in to the desk.

Render can probe the desk’s `/healthz` over HTTP. The sign-in page and staff API require HTTPS
when accessed from another computer.
