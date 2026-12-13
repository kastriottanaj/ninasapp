from math import ceil

from django.contrib.admin import AdminSite
from django.http import HttpResponse
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django_otp.admin import OTPAdminSite

from .throttles import LoginIpThrottle, LoginUsernameThrottle


class ThrottledAdminLogin:
    @method_decorator(never_cache)
    @method_decorator(csrf_protect)
    def login(self, request, extra_context=None):
        if request.method == "POST" and not self.has_permission(request):
            for throttle in (LoginIpThrottle(), LoginUsernameThrottle()):
                if not throttle.allow_request(request, self):
                    return HttpResponse(
                        "Too many sign-in attempts. Try again later.",
                        status=429,
                        headers={"Retry-After": str(ceil(throttle.wait() or 1))},
                    )
        return super().login(request, extra_context=extra_context)


class DeskAdminSite(ThrottledAdminLogin, AdminSite):
    pass


class DeskOTPAdminSite(ThrottledAdminLogin, OTPAdminSite):
    pass
