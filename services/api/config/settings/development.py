"""Local development: one real Postgres database, readable errors, LAN access for physical phones."""

from .base import *  # noqa: F401,F403
from .base import DATABASE_CONNECTION_OPTIONS, NINAS, env

DEBUG = True
DATABASES = {"default": env.db("DATABASE_URL", default="postgres:///ninas_dev") | DATABASE_CONNECTION_OPTIONS}
SECRET_KEY = SECRET_KEY or "dev-only-insecure-key-change-me"  # noqa: F405
# Physical phones on the same Wi-Fi reach the API through the Mac's LAN address.
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "10.0.2.2", "*"])
CSRF_TRUSTED_ORIGINS = env.list(
    "DJANGO_CSRF_TRUSTED_ORIGINS", default=["http://localhost:3000", "http://127.0.0.1:3000"]
)
NINAS["REQUIRE_ADMIN_MFA"] = env.bool("NINAS_REQUIRE_ADMIN_MFA", default=False)
NINAS["ALLOW_DEMO_FIXTURES"] = True

# The Expo web build (used for automated end-to-end runs) is served from Metro on :8081.
DEV_CORS_ORIGINS = env.list("DEV_CORS_ORIGINS", default=["http://localhost:8081", "http://127.0.0.1:8081"])
# Enable when Next terminates TLS for the desk on the LAN.
SESSION_COOKIE_SECURE = env.bool("DJANGO_DEV_SECURE_COOKIES", default=False)
CSRF_COOKIE_SECURE = SESSION_COOKIE_SECURE
MIDDLEWARE = [
    "ninas.desk.middleware.DevStaffTransportMiddleware",
    "ninas.desk.middleware.DevPublicCorsMiddleware",
    *MIDDLEWARE,  # noqa: F405
]
