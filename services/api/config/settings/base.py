"""Settings shared by every environment. Environment-specific modules import from here."""

import os
from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env()
# A local .env is read in development only when present; staging/production use real environment variables.
if os.environ.get("DJANGO_SETTINGS_MODULE") in {"config.settings.development", "config.settings.test"}:
    if (BASE_DIR / ".env").exists():
        env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("DJANGO_SECRET_KEY", default="")
DEBUG = False
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=[])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "drf_spectacular",
    "django_otp",
    "django_otp.plugins.otp_totp",
    "ninas.catalog",
    "ninas.orders",
    "ninas.desk",
    "ninas.inbox",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django_otp.middleware.OTPMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "ninas.desk.middleware.NoStoreForPrivateApiMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

DATABASE_CONNECTION_OPTIONS = {
    "ATOMIC_REQUESTS": False,
    "CONN_MAX_AGE": env.int("DATABASE_CONN_MAX_AGE", default=60),
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en"
TIME_ZONE = "Europe/Belgrade"  # Kosovo uses Central European Time.
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# --- Sessions, cookies and CSRF for the restaurant desk ---------------------------------------
SESSION_ENGINE = "django.contrib.sessions.backends.db"  # server-side, revocable sessions
SESSION_COOKIE_NAME = "ninas_desk_session"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_AGE = 60 * 60 * 12  # one service day
SESSION_EXPIRE_AT_BROWSER_CLOSE = False
CSRF_COOKIE_NAME = "ninas_csrftoken"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])

CACHES = {"default": env.cache("CACHE_URL", default="locmemcache://ninas")}

# --- REST framework ------------------------------------------------------------------------------
REST_FRAMEWORK = {
    # Deny by default: every view is admin-only unless it explicitly opts in to public access.
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["ninas.desk.permissions.IsDeskAdmin"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["ninas.parsers.BoundedJSONParser"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "NUM_PROXIES": 0,
    "DEFAULT_THROTTLE_RATES": {
        "anon": "240/min",
        "quote": "60/min",
        "order": "12/min",
        "receipt": "60/min",
        "login": "5/min",
        "login_user": "10/hour",
    },
    "EXCEPTION_HANDLER": "ninas.desk.exceptions.api_exception_handler",
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Nina's API",
    "DESCRIPTION": "Menu, quotes, guest orders, the restaurant desk and the messaging inbox.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "SCHEMA_PATH_PREFIX": r"/api/v1",  # explicit, so operation tags never depend on which routes exist
    "ENUM_NAME_OVERRIDES": {
        "OrderStatusEnum": "ninas.orders.models.OrderStatus",
        "FulfillmentEnum": "ninas.orders.models.Fulfillment",
        "ChannelEnum": "ninas.inbox.models.Channel",
    },
}

# --- Logging: never log request bodies, tokens, names, phones or coordinates ------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"redact": {"()": "ninas.desk.logging.RedactSecretsFilter"}},
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "plain", "filters": ["redact"]},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {
        "django.db.backends": {"level": "WARNING"},
    },
}

# --- Nina's business settings ------------------------------------------------------------------------
NINAS = {
    "QUOTE_TTL_SECONDS": env.int("NINAS_QUOTE_TTL_SECONDS", default=600),
    # purge_guest_data erases guest details after this many days; the privacy page states it.
    "GUEST_DATA_RETENTION_DAYS": env.int("NINAS_GUEST_DATA_RETENTION_DAYS", default=90),
    # purge_inbox deletes conversations this many days after their last message; the privacy page states it.
    "INBOX_RETENTION_DAYS": env.int("NINAS_INBOX_RETENTION_DAYS", default=365),
    # Production requires a confirmed TOTP device for the desk administrator.
    "REQUIRE_ADMIN_MFA": env.bool("NINAS_REQUIRE_ADMIN_MFA", default=True),
    # Demo fixtures may only be loaded where this is true (never in staging/production).
    "ALLOW_DEMO_FIXTURES": False,
}

# --- Messaging providers (secrets come from the environment, never from Git or client bundles) --------
INBOX = {
    "instagram": {
        "app_secret": env("INSTAGRAM_APP_SECRET", default=""),
        "verify_token": env("INSTAGRAM_VERIFY_TOKEN", default=""),
        "account_id": env("INSTAGRAM_ACCOUNT_ID", default=""),
    },
    "whatsapp": {
        "app_secret": env("WHATSAPP_APP_SECRET", default=""),
        "verify_token": env("WHATSAPP_VERIFY_TOKEN", default=""),
        "business_account_id": env("WHATSAPP_BUSINESS_ACCOUNT_ID", default=""),
        "phone_number_id": env("WHATSAPP_PHONE_NUMBER_ID", default=""),
    },
    "viber": {
        "auth_token": env("VIBER_AUTH_TOKEN", default=""),
        "bot_uri": env("VIBER_BOT_URI", default=""),
    },
}
