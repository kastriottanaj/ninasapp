from ipaddress import ip_address

from django.http import HttpResponseForbidden


class DevStaffTransportMiddleware:
    """Keep staff routes off Django's plaintext LAN listener during local development."""

    STAFF_PATHS = ("/api/v1/staff/", "/django-admin/")

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path_info.startswith(self.STAFF_PATHS) and not request.is_secure():
            try:
                address = ip_address(request.META.get("REMOTE_ADDR", ""))
            except ValueError:
                address = None
            if address is None or not address.is_loopback:
                return HttpResponseForbidden(
                    "Open the restaurant desk over HTTPS.",
                    headers={"Cache-Control": "no-store"},
                )
        return self.get_response(request)


class NoStoreForPrivateApiMiddleware:
    """Keep orders, receipts, staff data and inbox content out of every shared cache."""

    PUBLIC_CACHEABLE = ("/api/v1/menu",)

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        path = request.path
        if path.startswith("/api/") or path.startswith("/webhooks/"):
            if path.startswith(self.PUBLIC_CACHEABLE) and response.status_code == 200:
                response.setdefault("Cache-Control", "public, max-age=30")
            else:
                response["Cache-Control"] = "no-store, private"
                response["Pragma"] = "no-cache"
        return response


class DevPublicCorsMiddleware:
    """
    Development only: lets the Expo web build (a different port) call the public guest
    endpoints. Native apps do not use CORS. Staff and webhook paths never get CORS headers,
    and no credentials are ever allowed cross-origin. Not installed in staging or production.
    """

    PUBLIC_PATHS = ("/api/v1/menu", "/api/v1/quotes", "/api/v1/orders", "/api/v1/receipt")
    ALLOW_HEADERS = "accept, content-type, idempotency-key, x-guest-token"

    def __init__(self, get_response):
        from django.conf import settings

        self.get_response = get_response
        self.origins = set(getattr(settings, "DEV_CORS_ORIGINS", ()))

    def __call__(self, request):
        origin = request.headers.get("Origin")
        allowed = origin in self.origins and request.path in self.PUBLIC_PATHS
        if allowed and request.method == "OPTIONS" and "Access-Control-Request-Method" in request.headers:
            from django.http import HttpResponse

            response = HttpResponse(status=204)
        else:
            response = self.get_response(request)
        if allowed:
            response["Access-Control-Allow-Origin"] = origin
            response["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response["Access-Control-Allow-Headers"] = self.ALLOW_HEADERS
            response["Access-Control-Max-Age"] = "600"
            response["Vary"] = "Origin"
        return response
