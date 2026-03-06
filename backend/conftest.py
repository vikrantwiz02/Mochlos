"""
Root pytest conftest for Mochlos.

Provides shared fixtures and ensures the Django test suite works
out-of-the-box with SQLite in-memory (no PostgreSQL required).
"""
import pytest
from django.contrib.auth import get_user_model


@pytest.fixture
def user_factory(db):
    """Factory fixture for creating test users."""
    User = get_user_model()

    def _make_user(username="testuser", password="securePass123!", **kwargs):
        return User.objects.create_user(
            username=username,
            password=password,
            **kwargs,
        )

    return _make_user


@pytest.fixture
def api_client():
    """DRF APIClient with no auth by default."""
    from rest_framework.test import APIClient
    return APIClient()


@pytest.fixture
def auth_api_client(api_client, user_factory):
    """DRF APIClient authenticated as a standard test user."""
    user = user_factory()
    api_client.force_authenticate(user=user)
    return api_client, user
