from django.urls import path
from . import views

urlpatterns = [
    path('login/',    views.spotify_login,    name='spotify_login'),
    path('callback/', views.spotify_callback, name='spotify_callback'),
    path('logout/',   views.spotify_logout,   name='spotify_logout'),
    path('refresh/',  views.spotify_refresh,  name='spotify_refresh'),
    path('token/',    views.spotify_token,    name='spotify_token'),
]
