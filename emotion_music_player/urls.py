from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', include('core.urls')),
    path('spotify/', include('spotify_auth.urls')),
    path('detector/', include('detector.urls')),
]
