from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import DeskSession


@receiver(post_save, sender=get_user_model())
def revoke_sessions_when_disabled(sender, instance, **kwargs):
    """Disabling an account ends every open desk session at once (Django also rejects it per request)."""
    if not instance.is_active:
        DeskSession.revoke_all(instance)
