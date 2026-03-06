import uuid
from django.db import models
from django.conf import settings


class Proposal(models.Model):
    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("analyzing", "Analyzing"),
        ("gap_ready", "Gap Report Ready"),
        ("finalized", "Finalized"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="proposals",
    )
    title = models.CharField(max_length=300)
    organization_name = models.CharField(max_length=200, blank=True)
    program = models.CharField(max_length=20, default="gsoc")
    project_type = models.CharField(
        max_length=20,
        choices=[("175h", "175 Hours"), ("350h", "350 Hours")],
        default="350h",
    )
    raw_text = models.TextField()                    # markdown draft
    gap_report_json = models.JSONField(default=dict) # AI gap analysis
    gantt_chart_json = models.JSONField(default=dict)
    similarity_score = models.FloatField(default=0.0)  # 0–100 vs winners
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title


class ProposalSectionCheck(models.Model):
    """Required section validation result."""
    proposal = models.ForeignKey(
        Proposal, on_delete=models.CASCADE, related_name="section_checks"
    )
    section_name = models.CharField(max_length=100)  # "Deliverables", "Tech Stack", …
    present = models.BooleanField(default=False)
    score = models.FloatField(default=0.0)            # quality score 0–100
    feedback = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class GoldenProposal(models.Model):
    """
    Successful proposal examples (seeded from GSoC Archive).
    Used as RAG dataset for gap analysis.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.CharField(max_length=200)
    year = models.IntegerField()
    title = models.CharField(max_length=300)
    raw_text = models.TextField()
    chroma_id = models.CharField(max_length=100, blank=True)  # vector store ID
    program = models.CharField(max_length=20, default="gsoc")

    class Meta:
        ordering = ["-year"]
