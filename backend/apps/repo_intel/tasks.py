"""
Celery tasks for the Repo-Intel Data Engine.
"""

from __future__ import annotations
import logging
from datetime import datetime, timezone

from celery import shared_task

from .models import Organization, Repository, Issue
from .services import github_service as gh
from .services.bus_factor import calculate as calc_bus_factor
from .services.mri_calculator import calculate as calc_mri
from .services.heatmap_service import build_heatmap
from .services.nlp_issue_filter import analyze_issue
from .services.goldilocks import compute_goldilocks_score

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, queue="repo_intel")
def analyze_organization(self, org_id: str):
    """
    Full async pipeline for a single Organization:
      1. Refresh repositories
      2. Calculate Bus Factor
      3. Calculate MRI
      4. Build Success Heatmap
      5. Compute Goldilocks Score
    """
    try:
        org = Organization.objects.get(pk=org_id)
        logger.info("Starting analysis for %s", org.github_org)
        owner = org.github_org

        # ── Step 1: Refresh repositories ─────────────────────────────────────
        repo_nodes = gh.get_org_repos(owner)
        for node in repo_nodes:
            full_name = node["fullName"]
            Repository.objects.update_or_create(
                full_name=full_name,
                defaults={
                    "organization": org,
                    "description": node.get("description") or "",
                    "stars": node.get("stargazerCount", 0),
                    "forks": node.get("forkCount", 0),
                    "open_issues_count": node.get("openIssuesCount", {}).get("totalCount", 0),
                    "primary_language": (node.get("primaryLanguage") or {}).get("name", ""),
                    "topics": [
                        t["topic"]["name"]
                        for t in node.get("repositoryTopics", {}).get("nodes", [])
                    ],
                    "default_branch": (node.get("defaultBranchRef") or {}).get("name", "main"),
                    "last_synced_at": datetime.now(timezone.utc),
                },
            )

        primary_repo = org.repositories.order_by("-stars").first()
        if not primary_repo:
            logger.warning("No repos for %s – skipping", owner)
            return

        repo_name = primary_repo.full_name.split("/")[1]

        # ── Step 2: Bus Factor ────────────────────────────────────────────────
        contrib_stats = gh.get_commit_stats_52w(owner, repo_name)
        bf_result = calc_bus_factor(contrib_stats)
        org.bus_factor_score = bf_result.score
        org.bus_factor_flag = bf_result.flag
        org.top_contributor_pct = bf_result.top_contributor_pct
        org.commit_data_52w = bf_result.contributor_breakdown

        # ── Step 3: MRI ───────────────────────────────────────────────────────
        pr_nodes = gh.get_recent_prs(owner, repo_name, count=50)
        mri_result = calc_mri(pr_nodes)
        org.avg_mri_hours = mri_result.avg_hours
        org.mri_sample_size = mri_result.sample_size

        # ── Step 4: Success Heatmap ───────────────────────────────────────────
        all_paths = gh.get_file_list(owner, repo_name)
        # TODO: Load real historical data from DB once seeded
        historical_projects: list[dict] = list(
            org.historical_projects.values("files_touched", "year")
        ) if hasattr(org, "historical_projects") else []
        heatmap = build_heatmap(historical_projects, all_paths)
        org.success_heatmap = heatmap.directory_scores

        # ── Step 5: Goldilocks Score ──────────────────────────────────────────
        org.goldilocks_score = compute_goldilocks_score(
            bus_factor_score=bf_result.score,
            avg_mri_hours=mri_result.avg_hours,
            heatmap_hot_dirs=len(heatmap.recommended_dirs),
        )
        org.last_synced_at = datetime.now(timezone.utc)
        org.save()

        # ── Kick off issue sync ───────────────────────────────────────────────
        for repo in org.repositories.all():
            sync_issues_for_repo.delay(str(repo.id))

        logger.info("Analysis complete for %s – Goldilocks=%.1f", owner, org.goldilocks_score)
    except Exception as exc:
        logger.exception("analyze_organization failed for %s", org_id)
        raise self.retry(exc=exc, countdown=60)


@shared_task(bind=True, max_retries=3, queue="repo_intel")
def sync_issues_for_repo(self, repo_id: str):
    """Fetch open issues for a repo and apply NLP difficulty scoring."""
    try:
        repo = Repository.objects.get(pk=repo_id)
        owner, repo_name = repo.full_name.split("/", 1)
        cursor = None

        while True:
            page_data = gh.get_issues_page(owner, repo_name, count=100, after=cursor)
            repo_data = page_data["repository"]["issues"]
            page_info = repo_data["pageInfo"]
            nodes = repo_data["nodes"]

            for issue_node in nodes:
                labels = [lbl["name"] for lbl in issue_node.get("labels", {}).get("nodes", [])]
                difficulty = analyze_issue(
                    title=issue_node["title"],
                    body=issue_node.get("body") or "",
                    labels=labels,
                )
                tech_tags = _infer_tech_tags(
                    issue_node["title"],
                    issue_node.get("body") or "",
                    labels,
                )
                Issue.objects.update_or_create(
                    github_id=issue_node["databaseId"],
                    defaults={
                        "repository": repo,
                        "number": issue_node["number"],
                        "title": issue_node["title"],
                        "body": issue_node.get("body") or "",
                        "url": issue_node["url"],
                        "state": issue_node["state"].lower(),
                        "labels": labels,
                        "assignees": [
                            a["login"]
                            for a in issue_node.get("assignees", {}).get("nodes", [])
                        ],
                        "tech_tags": tech_tags,
                        "has_gfi_label": difficulty.has_gfi_label,
                        "nlp_difficulty": difficulty.label,
                        "complexity_clues_found": difficulty.hard_clues_found,
                        "difficulty_score": difficulty.score,
                        "github_created_at": issue_node.get("createdAt"),
                        "github_updated_at": issue_node.get("updatedAt"),
                    },
                )

            if not page_info["hasNextPage"]:
                break
            cursor = page_info["endCursor"]

        logger.info("Synced issues for %s", repo.full_name)
    except Exception as exc:
        logger.exception("sync_issues_for_repo failed for %s", repo_id)
        raise self.retry(exc=exc, countdown=30)


@shared_task(queue="repo_intel")
def refresh_all_org_metrics():
    """Periodic task: re-analyze every tracked organization."""
    for org_id in Organization.objects.values_list("id", flat=True):
        analyze_organization.delay(str(org_id))


def _infer_tech_tags(title: str, body: str, labels: list[str]) -> list[str]:
    """Simple keyword scan to tag tech stack."""
    text = f"{title} {body} {' '.join(labels)}".lower()
    tags = []
    mapping = {
        "python": ["python", "django", "flask", "fastapi"],
        "javascript": ["javascript", "js", "node", "nodejs"],
        "typescript": ["typescript", "ts"],
        "react": ["react", "jsx", "tsx"],
        "rust": ["rust", "cargo"],
        "go": ["golang", " go "],
        "java": ["java", "spring", "maven"],
        "cpp": ["c++", "cpp"],
        "docker": ["docker", "container"],
    }
    for tag, keywords in mapping.items():
        if any(k in text for k in keywords):
            tags.append(tag)
    return tags
