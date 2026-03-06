import uuid
from django.db import models
from django.conf import settings


PLATFORM_CHOICES = [
    ("slack", "Slack"),
    ("discord", "Discord"),
    ("gitter", "Gitter"),
    ("mailing_list", "Mailing List"),
]

CLUE_TYPES = [
    ("prefer", "Preference (Prefer Y over Z)"),
    ("want", "Desire (I'd love to see / We really need)"),
    ("avoid", "Avoidance (Don't do X)"),
    ("tech", "Technology Preference"),
    ("general", "General Signal"),
]


class SentimentChannel(models.Model):
    """A monitored community channel."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization_name = models.CharField(max_length=200)
    platform = models.CharField(max_length=30, choices=PLATFORM_CHOICES)
    channel_id = models.CharField(max_length=200)       # Slack channel ID / Discord channel ID
    channel_name = models.CharField(max_length=200, blank=True)
    workspace_id = models.CharField(max_length=200, blank=True)  # Slack workspace
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.organization_name} / {self.platform} / #{self.channel_name}"


class SentimentClue(models.Model):
    """A single mentor message flagged as a preference signal."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    channel = models.ForeignKey(
        SentimentChannel, on_delete=models.CASCADE, related_name="clues"
    )
    platform_message_id = models.CharField(max_length=200, unique=True)
    author = models.CharField(max_length=200)           # mentor username
    raw_text = models.TextField()
    clue_type = models.CharField(max_length=30, choices=CLUE_TYPES, default="general")
    extracted_signal = models.TextField(blank=True)     # LLM-extracted preference
    tech_entity = models.CharField(max_length=100, blank=True)  # "TypeScript", "React"
    timestamp = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]


class DailyDigest(models.Model):
    """Generated daily "Mentor Mood" report."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization_name = models.CharField(max_length=200)
    date = models.DateField()
    report_markdown = models.TextField()
    clues_count = models.IntegerField(default=0)
    top_signals = models.JSONField(default=list)  # [{ "author":..., "signal":... }]
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("organization_name", "date")]
        ordering = ["-date"]

    def __str__(self):
        return f"Digest: {self.organization_name} – {self.date}"
