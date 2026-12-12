from .development import *  # noqa: F401,F403
from .development import NINAS, REST_FRAMEWORK

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "tests"}}
NINAS["REQUIRE_ADMIN_MFA"] = False
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": {
    **REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "order": "1000/min", "quote": "1000/min", "anon": "10000/min",
}}
INBOX = {
    "instagram": {"app_secret": "test-ig-secret", "verify_token": "test-ig-verify", "account_id": "17841400000000001"},
    "whatsapp": {
        "app_secret": "test-wa-secret",
        "verify_token": "test-wa-verify",
        "business_account_id": "102290129340398",
        "phone_number_id": "106540352242922",
    },
    "viber": {"auth_token": "test-viber-token", "bot_uri": "ninastest"},
}
