from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    OrganizationViewSet,
    IssueViewSet,
    ProgramsView,
    PlatformStatsView,
    AdminSyncView,
    AdminDiscoverView,
    OrgRoadmapView,
    UserJourneyView,
    RecommendationsView,
    SelectionProbabilityView,
    ReadinessScoreView,
)

router = DefaultRouter()
router.register("organizations", OrganizationViewSet, basename="organization")
router.register("issues", IssueViewSet, basename="issue")

urlpatterns = [
    path("", include(router.urls)),
    # Program & stats
    path("programs/", ProgramsView.as_view(), name="programs"),
    path("stats/", PlatformStatsView.as_view(), name="platform-stats"),
    # Admin operations
    path("admin/sync/", AdminSyncView.as_view(), name="admin-sync"),
    path("admin/discover/", AdminDiscoverView.as_view(), name="admin-discover"),
    # Personalized features
    path("recommendations/", RecommendationsView.as_view(), name="recommendations"),
    path("journey/", UserJourneyView.as_view(), name="journey"),
    path("organizations/<uuid:org_id>/roadmap/", OrgRoadmapView.as_view(), name="org-roadmap"),
    path("selection-probability/", SelectionProbabilityView.as_view(), name="selection-probability"),
    path("readiness/", ReadinessScoreView.as_view(), name="readiness-score"),
]
