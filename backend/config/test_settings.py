"""
Test-only Django settings.
Uses SQLite in-memory so tests run without a database server.
Disables Redis/Celery and LLM calls to keep tests fast and offline.
"""
from .settings import *   # noqa: F401, F403

# Use in-memory SQLite — no PostgreSQL required for unit tests
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

# Disable Redis-backed cache for tests
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
}

# Celery: execute tasks synchronously in tests (no broker needed)
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_BROKER_URL = "memory://"

# Use a throwaway short-lived key for JWT in tests
SECRET_KEY = "test-only-secret-key-do-not-use-in-production"  # noqa: S106

# Use a dummy valid Fernet key so encryption/decryption works in tests
# Generated with: Fernet.generate_key()
FERNET_ENCRYPTION_KEY = b"ZmDfcTF7_60GrrY167zsiPd67pEvs0aGOv2oasOM1Pg="

# No GitHub / OpenAI calls during tests
GITHUB_TOKEN = "test-token"
OPENAI_API_KEY = ""

# Silence logging noise during tests
LOGGING = {
    "version": 1,
    "disable_existing_loggers": True,
    "handlers": {"null": {"class": "logging.NullHandler"}},
    "root": {"handlers": ["null"]},
}

# Speed up password hashing in tests
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Disable security redirect in tests
SECURE_SSL_REDIRECT = False
DEBUG = True
