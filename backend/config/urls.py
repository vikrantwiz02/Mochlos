from django.contrib import admin
from django.urls import path, include
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    # API schema
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # App routers
    path("api/auth/", include("apps.accounts.urls")),
    path("api/repo-intel/", include("apps.repo_intel.urls")),
    path("api/contribution/", include("apps.contribution.urls")),
    path("api/proposal/", include("apps.proposal.urls")),
    path("api/sentiment/", include("apps.sentiment.urls")),
]
