from django.apps import AppConfig


class CatalogConfig(AppConfig):
    name = 'ninas.catalog'

    def ready(self):
        from . import checks  # noqa: F401  (registers the public-pages check)
