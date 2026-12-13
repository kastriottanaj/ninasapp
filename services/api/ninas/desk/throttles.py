from collections.abc import Mapping
from hashlib import sha256

from rest_framework.request import Request
from rest_framework.throttling import SimpleRateThrottle


class LoginIpThrottle(SimpleRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        if request.method != "POST":
            return None
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class LoginUsernameThrottle(SimpleRateThrottle):
    """Apply the longer login limit to each account and client address pair."""

    scope = "login_user"

    def get_cache_key(self, request, view):
        if request.method != "POST":
            return None
        data = request.data if isinstance(request, Request) else request.POST
        if not isinstance(data, Mapping):
            return None
        username = data.get("username")
        if not isinstance(username, str) or not username.strip():
            return None
        identity = f"{self.get_ident(request)}\n{username.strip().lower()[:150]}"
        digest = sha256(identity.encode(errors="surrogatepass")).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}
