from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import SentimentChannelViewSet, SentimentClueViewSet, DailyDigestViewSet

router = DefaultRouter()
router.register("channels", SentimentChannelViewSet, basename="channel")
router.register("clues", SentimentClueViewSet, basename="clue")
router.register("digests", DailyDigestViewSet, basename="digest")

urlpatterns = [path("", include(router.urls))]
