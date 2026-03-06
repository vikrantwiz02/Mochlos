from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ContributionSessionViewSet

router = DefaultRouter()
router.register("sessions", ContributionSessionViewSet, basename="session")

urlpatterns = [path("", include(router.urls))]
