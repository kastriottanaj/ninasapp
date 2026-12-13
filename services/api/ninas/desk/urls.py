from django.urls import path

from ninas.catalog import staff as menu

from . import views

urlpatterns = [
    path("csrf", views.CsrfView.as_view(), name="staff-csrf"),
    path("login", views.LoginView.as_view(), name="staff-login"),
    path("logout", views.LogoutView.as_view(), name="staff-logout"),
    path("session", views.SessionView.as_view(), name="staff-session"),
    path("overview", views.OverviewView.as_view(), name="staff-overview"),
    path("orders", views.StaffOrderListView.as_view(), name="staff-orders"),
    path("orders/<int:number>", views.StaffOrderDetailView.as_view(), name="staff-order"),
    path("orders/<int:number>/transition", views.StaffOrderTransitionView.as_view(), name="staff-transition"),
    path("deliveries", views.DeliveriesView.as_view(), name="staff-deliveries"),
    # Menu editing: dishes, photos and categories.
    path("menu", menu.StaffMenuView.as_view(), name="staff-menu"),
    path("menu/items", menu.StaffMenuItemsView.as_view(), name="staff-menu-items"),
    path("menu/items/<int:pk>", menu.StaffMenuItemView.as_view(), name="staff-menu-item"),
    path("menu/items/<int:pk>/photo", menu.StaffMenuPhotoView.as_view(), name="staff-menu-photo"),
    path("menu/categories", menu.StaffCategoriesView.as_view(), name="staff-menu-categories"),
    path("menu/categories/<int:pk>", menu.StaffCategoryView.as_view(), name="staff-menu-category"),
    # Delivery fees per zone.
    path("zones", menu.StaffZonesView.as_view(), name="staff-zones"),
    path("zones/<int:pk>", menu.StaffZoneView.as_view(), name="staff-zone"),
]
