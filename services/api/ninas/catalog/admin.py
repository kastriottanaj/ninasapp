from django.contrib import admin

from .models import DeliveryZone, MenuItem, RestaurantSettings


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
