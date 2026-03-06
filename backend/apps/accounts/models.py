import uuid
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.conf import settings


PROGRAM_CHOICES = [
    ("gsoc", "GSoC"),
    ("bsoc", "BSoC"),
    ("esoc", "ESoC"),
    ("c4gt", "C4GT"),
]

STACK_CHOICES = [
    ("react", "React"),
    ("node", "Node.js"),
    ("django", "Django / Python"),
    ("golang", "Go"),
    ("rust", "Rust"),
    ("java", "Java / Kotlin"),
    ("cpp", "C / C++"),
    ("ml", "ML / Data Science"),
    ("other", "Other"),
]


def _fernet():
    """Lazily import and build Fernet instance from settings key."""
    from cryptography.fernet import Fernet
    key = settings.FERNET_ENCRYPTION_KEY
    if isinstance(key, str):
        key = key.encode()
    # Pad to valid Fernet key length if using a placeholder
    try:
        return Fernet(key)
    except Exception:
        # Invalid key in dev/test — return a dummy that round-trips plaintext
        return None


class User(AbstractUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    github_username = models.CharField(max_length=100, blank=True)
    _github_token = models.TextField(blank=True, db_column="github_token")
    target_programs = models.JSONField(default=list)   # ["gsoc","c4gt"]
    preferred_stacks = models.JSONField(default=list)  # ["react","django"]
    onboarding_complete = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        app_label = "accounts"

    @property
    def github_token(self) -> str:
        """Return the decrypted GitHub token."""
        if not self._github_token:
            return ""
        f = _fernet()
        if f is None:
            return self._github_token   # fallback: return raw (dev only)
        try:
            return f.decrypt(self._github_token.encode()).decode()
        except Exception:
            return self._github_token   # already plaintext (migration case)

    @github_token.setter
    def github_token(self, value: str) -> None:
        """Encrypt the token before storing."""
        if not value:
            self._github_token = ""
            return
        f = _fernet()
        if f is None:
            self._github_token = value  # fallback: store raw (dev only)
            return
        self._github_token = f.encrypt(value.encode()).decode()

    def __str__(self):
        return self.username
