from django.conf import settings
from django.contrib.sessions.models import Session
from django.db import models


class DeskSession(models.Model):
    """Maps a desk login to its server-side session so access can be revoked immediately."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="desk_sessions", on_delete=models.CASCADE)
    session_key = models.CharField(max_length=40, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    mfa_verified = models.BooleanField(default=False)

    @classmethod
    def revoke_all(cls, user) -> int:
        keys = list(cls.objects.filter(user=user).values_list("session_key", flat=True))
        Session.objects.filter(session_key__in=keys).delete()
        deleted, _ = cls.objects.filter(user=user).delete()
        return deleted
