from django.conf import settings
from django.contrib import admin
from django.urls import include, path

from ninas.catalog import views as pages

if settings.NINAS["REQUIRE_ADMIN_MFA"]:
    from django_otp.admin import OTPAdminSite

    admin.site.__class__ = OTPAdminSite

urlpatterns = [
    # Public pages for the store listings and the app (privacy policy and support URL).
    path("privacy/", pages.privacy, name="privacy"),
    path("support/", pages.support, name="support"),
    path("healthz", pages.healthz, name="healthz"),
    path("api/v1/menu/photos/<int:item_id>/<str:digest>.jpg", pages.menu_photo, name="menu-photo"),
    path("api/v1/", include("ninas.orders.urls")),
    path("api/v1/staff/", include("ninas.desk.urls")),
    path("api/v1/staff/inbox/", include("ninas.inbox.urls")),
    path("webhooks/", include("ninas.inbox.webhook_urls")),
    path("django-admin/", admin.site.urls),
]

if settings.DEBUG:
    from drf_spectacular.views import SpectacularAPIView

    urlpatterns += [path("api/schema/", SpectacularAPIView.as_view(), name="schema")]
