from django.urls import path
from . import views

urlpatterns = [
    path('analyze/', views.analyze, name='detector_analyze'),
]
