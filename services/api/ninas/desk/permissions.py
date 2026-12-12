from django.conf import settings
from rest_framework.permissions import BasePermission

DESK_PERMISSION = "orders.access_desk"


def user_is_verified(user) -> bool:
    """True once a TOTP code was verified for this session (django_otp)."""
    check = getattr(user, "is_verified", None)
    if callable(check):
        return bool(check())
    # Right after login the user object has not passed through OTPMiddleware yet.
    return getattr(user, "otp_device", None) is not None


def is_desk_admin(user) -> bool:
    if not (user and user.is_authenticated and user.is_active and user.has_perm(DESK_PERMISSION)):
        return False
    if settings.NINAS["REQUIRE_ADMIN_MFA"]:
        return user_is_verified(user)
    return True


class IsDeskAdmin(BasePermission):
    """The designated Nina's administrator only. Applied by default to every API view."""

    message = "Restaurant desk access is limited to the Nina’s administrator."

    def has_permission(self, request, view) -> bool:
        return is_desk_admin(request.user)


class PublicEndpoint(BasePermission):
    """Explicit opt-in for the few guest endpoints (menu, quotes, orders, own receipt)."""

    def has_permission(self, request, view) -> bool:
        return True
