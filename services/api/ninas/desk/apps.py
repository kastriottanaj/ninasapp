from django.apps import AppConfig


class DeskConfig(AppConfig):
    name = "ninas.desk"

    def ready(self):
        from . import signals  # noqa: F401
