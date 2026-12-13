from django.contrib import admin

from .models import DeliveryZone, MenuCategory, MenuItem, RestaurantSettings


@admin.register(MenuCategory)
class MenuCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "sort_order")
    prepopulated_fields = {"slug": ("name",)}

    def get_readonly_fields(self, request, obj=None):
        return ("slug",) if obj else ()

    def get_prepopulated_fields(self, request, obj=None):
        return {} if obj else super().get_prepopulated_fields(request, obj)


@admin.register(MenuItem)
class MenuItemAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "price_cents", "is_available", "is_featured", "is_popular", "sort_order")
    list_editable = ("is_available", "sort_order")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(DeliveryZone)
class DeliveryZoneAdmin(admin.ModelAdmin):
    list_display = ("name", "fee_cents", "priority", "is_active")


@admin.register(RestaurantSettings)
class RestaurantSettingsAdmin(admin.ModelAdmin):
    list_display = ("pickup_name", "accepting_orders", "updated_at")
    fieldsets = (
        (None, {"fields": ("accepting_orders",)}),
        (
            "Pickup point and estimates",
            {
                "fields": (
                    "pickup_name", "pickup_address", ("pickup_lat", "pickup_lng"),
                    ("delivery_estimate_min", "delivery_estimate_max"),
                    ("pickup_estimate_min", "pickup_estimate_max"),
                )
            },
        ),
        (
            "Privacy and support pages",
            {
                "description": "Shown on /privacy/ and /support/, which the app and both store listings link to.",
                "fields": ("legal_name", "legal_address", "contact_email", "contact_phone"),
            },
        ),
    )
