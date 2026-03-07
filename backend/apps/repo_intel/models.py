import uuid
from django.db import models
from django.conf import settings


PROGRAM_TAG_CHOICES = [
    ("gsoc", "GSoC"),
    ("bsoc", "BSoC"),
    ("esoc", "ESoC"),
    ("c4gt", "C4GT"),
]


class Organization(models.Model):
    """Participating open-source organization."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    github_org = models.CharField(max_length=100, unique=True)  # e.g. "django"
    description = models.TextField(blank=True)
    program_tags = models.JSONField(default=list)             # ["gsoc","c4gt"]
    tech_tags = models.JSONField(default=list)                # ["python","react"]
    homepage_url = models.URLField(blank=True)
    repo_url = models.URLField(blank=True)

    # ── Bus Factor ──────────────────────────────────────────────────────────
    bus_factor_score = models.FloatField(default=0.0)
    bus_factor_flag = models.CharField(
        max_length=20, default="unknown",
        choices=[("safe","Safe"),("medium","Medium"),("high_risk","High Risk")]
    )
    top_contributor_pct = models.FloatField(default=0.0)  # % of commits by top 3
    commit_data_52w = models.JSONField(default=dict)      # raw weekly commit data

    # ── Mentor Responsiveness Index (MRI) ───────────────────────────────────
    avg_mri_hours = models.FloatField(default=0.0)       # < 48 = target
    mri_sample_size = models.IntegerField(default=0)

    # ── Success Heatmap ──────────────────────────────────────────────────────
    success_heatmap = models.JSONField(default=dict)     # { "src/plugins/": 5, ... }

    # ── Goldilocks Score (composite 0–100) ──────────────────────────────────
    goldilocks_score = models.FloatField(default=0.0)

    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-goldilocks_score"]

    def __str__(self):
        return self.name


class Repository(models.Model):
    """Individual GitHub repository under an organization."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="repositories"
    )
    full_name = models.CharField(max_length=200, unique=True)  # "org/repo"
    description = models.TextField(blank=True)
    stars = models.IntegerField(default=0)
    forks = models.IntegerField(default=0)
    open_issues_count = models.IntegerField(default=0)
    primary_language = models.CharField(max_length=50, blank=True)
    topics = models.JSONField(default=list)
    default_branch = models.CharField(max_length=100, default="main")
    last_synced_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.full_name


class Issue(models.Model):
    """GitHub issue with enhanced GFI scoring."""
    DIFFICULTY_CHOICES = [
        ("easy", "Easy – Good First Issue"),
        ("medium", "Medium"),
        ("hard", "Hard"),
        ("anti_gfi", "Anti-GFI (Flagged by NLP)"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    repository = models.ForeignKey(
        Repository, on_delete=models.CASCADE, related_name="issues"
    )
    github_id = models.BigIntegerField(unique=True)
    number = models.IntegerField()
    title = models.CharField(max_length=500)
    body = models.TextField(blank=True)
    url = models.URLField()
    state = models.CharField(max_length=20, default="open")
    labels = models.JSONField(default=list)
    assignees = models.JSONField(default=list)
    tech_tags = models.JSONField(default=list)

    # ── GFI 2.0 Scoring ──────────────────────────────────────────────────────
    has_gfi_label = models.BooleanField(default=False)
    nlp_difficulty = models.CharField(max_length=20, choices=DIFFICULTY_CHOICES, default="medium")
    complexity_clues_found = models.JSONField(default=list)  # ["refactor","breaking change"]
    difficulty_score = models.FloatField(default=50.0)       # 0 = easiest, 100 = hardest
    context_summary = models.TextField(blank=True)           # LLM-generated

    # ── Relevant Files ────────────────────────────────────────────────────────
    relevant_files = models.JSONField(default=list)

    github_created_at = models.DateTimeField(null=True, blank=True)
    github_updated_at = models.DateTimeField(null=True, blank=True)
    synced_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["difficulty_score"]

    def __str__(self):
        return f"#{self.number} {self.title}"


class ProgramCalendar(models.Model):
    """
    Stores application open/close dates for each program.
    Updated by `python manage.py sync_program_calendar`.
    Editable via Django Admin without code deployments.
    """
    code = models.CharField(max_length=30, unique=True)   # "gsoc", "c4gt", …
    name = models.CharField(max_length=120)
    year          = models.IntegerField(default=0)
    apps_open     = models.DateField(null=True, blank=True)
    apps_close    = models.DateField(null=True, blank=True)
    active = models.BooleanField(default=True)
    source_url = models.URLField(blank=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["apps_close"]

    def __str__(self):
        return f"{self.code.upper()} {self.year} (closes {self.apps_close})"


class UserJourney(models.Model):
    """
    Tracks a user's contribution journey towards a specific organization.
    Stores progress through the 4-phase roadmap.
    """
    PHASE_CHOICES = [
        ("explore", "Phase 1: Explore"),
        ("first_issue", "Phase 2: First Contribution"),
        ("regular", "Phase 3: Regular Contributor"),
        ("proposal", "Phase 4: Proposal Ready"),
        ("submitted", "Submitted"),
        ("selected", "Selected 🎉"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="journeys",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="journeys",
    )
    target_program = models.CharField(max_length=20, default="gsoc")
    current_phase = models.CharField(max_length=20, choices=PHASE_CHOICES, default="explore")
    completed_steps = models.JSONField(default=list)   # list of step IDs completed
    notes = models.TextField(blank=True)               # personal notes
    starred = models.BooleanField(default=False)       # bookmarked/priority
    started_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [["user", "organization"]]
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.user} → {self.organization.name} ({self.current_phase})"
