from django.conf import settings
from django.contrib.auth import SESSION_KEY
from django.contrib.sessions.models import Session
from django.db import models, transaction
from django.utils import timezone


class DeskSession(models.Model):
    """Maps a desk login to its server-side session so access can be revoked immediately."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="desk_sessions", on_delete=models.CASCADE)
    session_key = models.CharField(max_length=40, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    mfa_verified = models.BooleanField(default=False)

    @classmethod
    @transaction.atomic
    def revoke_all(cls, user) -> int:
        desk_sessions = cls.objects.filter(user=user)
        keys = set(desk_sessions.values_list("session_key", flat=True))
        # Django admin logins, including sessions from before this change, are not in DeskSession.
        untracked = Session.objects.filter(expire_date__gt=timezone.now()).exclude(session_key__in=keys)
        for session in untracked.only("session_key", "session_data").iterator():
            if session.get_decoded().get(SESSION_KEY) == str(user.pk):
                keys.add(session.session_key)
        deleted, _ = Session.objects.filter(session_key__in=keys).delete()
        desk_sessions.delete()
        return deleted
