from django.urls import path

from . import webhooks

urlpatterns = [
    path("instagram", webhooks.instagram, name="webhook-instagram"),
    path("whatsapp", webhooks.whatsapp, name="webhook-whatsapp"),
    path("viber", webhooks.viber, name="webhook-viber"),
]
