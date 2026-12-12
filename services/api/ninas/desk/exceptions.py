from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    """Add a stable machine-readable ``code`` to every DRF error body."""
    response = exception_handler(exc, context)
    if response is not None and isinstance(response.data, dict) and "code" not in response.data:
        codes = exc.get_codes() if hasattr(exc, "get_codes") else None
        response.data["code"] = codes if isinstance(codes, str) else "invalid"
    return response
