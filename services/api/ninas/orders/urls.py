from django.urls import path

from . import views

urlpatterns = [
    path("menu", views.MenuView.as_view(), name="menu"),
    path("quotes", views.QuoteView.as_view(), name="quotes"),
    path("orders", views.OrderCreateView.as_view(), name="orders"),
    path("receipt", views.ReceiptView.as_view(), name="receipt"),
]
