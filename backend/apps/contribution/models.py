import uuid
from django.db import models
from django.conf import settings


class ContributionSession(models.Model):
    """Tracks a student's work on a specific issue."""
    STATUS_CHOICES = [
        ("exploring", "Exploring Issue"),
        ("coding", "Coding"),
        ("pr_ready", "PR Ready"),
        ("pr_merged", "PR Merged"),
        ("abandoned", "Abandoned"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="contribution_sessions",
    )
    issue = models.ForeignKey(
        "repo_intel.Issue",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sessions",
    )
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default="exploring")
    branch_name = models.CharField(max_length=200, blank=True)
    pr_url = models.URLField(blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username} → {self.issue}"

    class Meta:
        ordering = ["-updated_at"]
class GitValidationRun(models.Model):
    """Result of a git-flow validator CLI run uploaded by the user."""
    RESULT_CHOICES = [("pass", "Pass"), ("fail", "Fail"), ("warn", "Warning")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(
        ContributionSession, on_delete=models.CASCADE, related_name="validation_runs"
    )
    commit_message_check = models.CharField(max_length=10, choices=RESULT_CHOICES, default="fail")
    lint_check = models.CharField(max_length=10, choices=RESULT_CHOICES, default="fail")
    branch_name_check = models.CharField(max_length=10, choices=RESULT_CHOICES, default="fail")
    commit_message = models.CharField(max_length=500, blank=True)
    branch_name = models.CharField(max_length=200, blank=True)
    lint_output = models.TextField(blank=True)
    raw_payload = models.JSONField(default=dict)
    overall = models.CharField(max_length=10, choices=RESULT_CHOICES, default="fail")
    created_at = models.DateTimeField(auto_now_add=True)
