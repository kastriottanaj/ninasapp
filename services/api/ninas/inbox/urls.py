from django.urls import path

from . import views

urlpatterns = [
    path("threads", views.ThreadListView.as_view()),
    path("threads/<int:pk>", views.ThreadDetailView.as_view()),
    path("threads/<int:pk>/read", views.ThreadReadView.as_view()),
    path("threads/<int:pk>/link", views.ThreadLinkView.as_view()),
    path("channels", views.ChannelStatusView.as_view()),
]
