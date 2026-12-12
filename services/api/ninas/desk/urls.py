from django.urls import path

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
]
