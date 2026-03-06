"""
Management command: sync_orgs
Usage:
  python manage.py sync_orgs                 # sync all orgs
  python manage.py sync_orgs --limit 10      # sync first 10 (rate-limit safe)
  python manage.py sync_orgs --org django    # sync one specific org
  python manage.py sync_orgs --program gsoc  # sync all GSoC orgs

Works FULLY without a GITHUB_TOKEN (uses public REST API, 60 req/hr limit).
Works BEST with GITHUB_TOKEN set in .env (5000 req/hr, full MRI + bus-factor data).

This command runs synchronously — no Celery worker needed.
"""

from __future__ import annotations
import time
import logging
from datetime import datetime, timezone
from typing import Any

import requests
from django.core.management.base import BaseCommand
from django.conf import settings

from apps.repo_intel.models import Organization, Repository, Issue
from apps.repo_intel.services.bus_factor import calculate as calc_bus_factor
from apps.repo_intel.services.mri_calculator import calculate as calc_mri
from apps.repo_intel.services.goldilocks import compute_goldilocks_score
from apps.repo_intel.services.nlp_issue_filter import analyze_issue

logger = logging.getLogger(__name__)

GITHUB_REST = "https://api.github.com"
GITHUB_GRAPHQL = "https://api.github.com/graphql"


def _headers() -> dict:
    token = getattr(settings, "GITHUB_TOKEN", "") or ""
    h: dict[str, str] = {"Accept": "application/vnd.github.v3+json"}
    if token:
        h["Authorization"] = f"bearer {token}"
    return h


def _has_token() -> bool:
    return bool(getattr(settings, "GITHUB_TOKEN", ""))


def _get(url: str, params: dict | None = None, retries: int = 3) -> dict | list | None:
    """GET with rate-limit retry. Returns None on non-200."""
    for attempt in range(retries):
        try:
            resp = requests.get(url, headers=_headers(), params=params, timeout=20)
            if resp.status_code == 200:
                return resp.json()
            if resp.status_code in (403, 429):
                reset_at = int(resp.headers.get("X-RateLimit-Reset", time.time() + 60))
                wait = max(5, reset_at - int(time.time())) + 2
                logger.warning("Rate-limited. Waiting %ds…", wait)
                time.sleep(wait)
                continue
            if resp.status_code == 404:
                return None
            logger.warning("GET %s → %d", url, resp.status_code)
            return None
        except requests.exceptions.RequestException as e:
            logger.error("Request failed: %s", e)
            if attempt < retries - 1:
                time.sleep(5)
    return None


def _graphql(query: str, variables: dict | None = None) -> dict | None:
    """Run a GitHub GraphQL query. Returns None if token is missing."""
    if not _has_token():
        return None
    payload: dict[str, Any] = {"query": query}
    if variables:
        payload["variables"] = variables
    for attempt in range(3):
        try:
            resp = requests.post(GITHUB_GRAPHQL, json=payload, headers=_headers(), timeout=30)
            if resp.status_code == 200:
                data = resp.json()
                if "errors" in data:
                    logger.warning("GraphQL errors: %s", data["errors"])
                    return None
                return data.get("data")
            if resp.status_code in (403, 429):
                time.sleep(60)
                continue
        except requests.exceptions.RequestException:
            time.sleep(5)
    return None


def fetch_org_repos(github_org: str, max_repos: int = 15) -> list[dict]:
    """Fetch top repos for an org by stars."""
    data = _get(
        f"{GITHUB_REST}/orgs/{github_org}/repos",
        params={"sort": "stars", "per_page": max_repos, "type": "public"},
    )
    if not data:
        # Try as a user (some orgs are registered as users on GitHub)
        data = _get(
            f"{GITHUB_REST}/users/{github_org}/repos",
            params={"sort": "stars", "per_page": max_repos, "type": "public"},
        )
    return data if isinstance(data, list) else []


def fetch_org_info(github_org: str) -> dict | None:
    """Fetch top-level org info (description, homepage, etc.)."""
    data = _get(f"{GITHUB_REST}/orgs/{github_org}")
    if not data:
        data = _get(f"{GITHUB_REST}/users/{github_org}")
    return data if isinstance(data, dict) else None


def fetch_contributor_stats(owner: str, repo: str) -> list[dict]:
    """
    Fetch contributor stats (52-week commit history).
    GitHub returns 202 while computing — we retry up to 6 times.
    """
    url = f"{GITHUB_REST}/repos/{owner}/{repo}/stats/contributors"
    for _ in range(6):
        resp = requests.get(url, headers=_headers(), timeout=30)
        if resp.status_code == 200:
            data = resp.json()
            return data if isinstance(data, list) else []
        if resp.status_code == 202:
            time.sleep(3)
            continue
        break
    return []


def fetch_recent_prs(owner: str, repo: str) -> list[dict]:
    """Fetch recent merged PRs with their first maintainer review time (for MRI)."""
    query = """
    query($owner: String!, $repo: String!, $count: Int!) {
      repository(owner: $owner, name: $repo) {
        pullRequests(last: $count, states: [MERGED]) {
          nodes {
            number
            createdAt
            author { login }
            reviews(first: 1, states: [APPROVED, CHANGES_REQUESTED, COMMENTED]) {
              nodes { createdAt author { login } }
            }
            comments(first: 1) {
              nodes { createdAt author { login } }
            }
          }
        }
      }
    }
    """
    data = _graphql(query, {"owner": owner, "repo": repo, "count": 30})
    if not data:
        return []
    return data.get("repository", {}).get("pullRequests", {}).get("nodes", [])


def fetch_open_issues(owner: str, repo: str, count: int = 50) -> list[dict]:
    """Fetch open issues via REST (no token needed)."""
    data = _get(
        f"{GITHUB_REST}/repos/{owner}/{repo}/issues",
        params={"state": "open", "per_page": count, "sort": "updated"},
    )
    # REST /issues returns PRs too — filter them out
    if not isinstance(data, list):
        return []
    return [i for i in data if "pull_request" not in i]


def detect_tech_tags(repos: list[dict]) -> list[str]:
    """Infer tech_tags from repo languages and topics."""
    langs: dict[str, int] = {}
    for r in repos:
        lang = (r.get("language") or "").lower()
        if lang:
            langs[lang] = langs.get(lang, 0) + (r.get("stargazers_count") or 0) + 1
        for topic in r.get("topics", []):
            t = topic.lower()
            langs[t] = langs.get(t, 0) + 1

    # Map common aliases
    alias = {
        "typescript": "typescript",
        "javascript": "javascript",
        "python": "python",
        "java": "java",
        "c++": "cpp",
        "c#": "csharp",
        "go": "go",
        "rust": "rust",
        "ruby": "ruby",
        "php": "php",
        "kotlin": "kotlin",
        "swift": "swift",
        "shell": "shell",
    }
    tags = sorted(langs.keys(), key=lambda k: langs[k], reverse=True)
    return [alias.get(t, t) for t in tags[:8]]


def sync_org(org: Organization, stdout=None) -> bool:
    """
    Full sync pipeline for a single Organization (synchronous, no Celery).
    Returns True on success.
    """
    def log(msg: str):
        if stdout:
            stdout.write(msg)
        logger.info(msg)

    gorg = org.github_org
    log(f"\n  🔄 Syncing {org.name} (@{gorg})…")

    # ── 1. Org info ────────────────────────────────────────────────────────────
    org_info = fetch_org_info(gorg)
    if org_info:
        if not org.description and org_info.get("description"):
            org.description = org_info["description"] or ""
        if not org.homepage_url and org_info.get("blog"):
            org.homepage_url = org_info["blog"] or ""

    # ── 2. Repositories ────────────────────────────────────────────────────────
    raw_repos = fetch_org_repos(gorg, max_repos=15)
    if not raw_repos:
        log(f"    ⚠️  No repos found for @{gorg} — skipping")
        return False

    # Update tech_tags from real GitHub data
    if not org.tech_tags:
        org.tech_tags = detect_tech_tags(raw_repos)

    saved_repos: list[Repository] = []
    all_contrib_stats: list[dict] = []

    for raw in raw_repos[:10]:  # cap at 10 repos to limit API calls
        owner, repo_name = raw.get("full_name", f"{gorg}/unknown").split("/", 1)
        full_name = f"{owner}/{repo_name}"

        repo_obj, _ = Repository.objects.update_or_create(
            full_name=full_name,
            defaults={
                "organization": org,
                "description": (raw.get("description") or "")[:500],
                "stars": raw.get("stargazers_count") or 0,
                "forks": raw.get("forks_count") or 0,
                "open_issues_count": raw.get("open_issues_count") or 0,
                "primary_language": (raw.get("language") or "").lower(),
                "topics": raw.get("topics") or [],
                "default_branch": raw.get("default_branch") or "main",
                "last_synced_at": datetime.now(timezone.utc),
            },
        )
        saved_repos.append(repo_obj)

        # Contributor stats (needs token for full data, limited without)
        if _has_token():
            contrib = fetch_contributor_stats(owner, repo_name)
            if contrib:
                all_contrib_stats.extend(contrib)

    # ── 3. Bus Factor ──────────────────────────────────────────────────────────
    if all_contrib_stats:
        bf = calc_bus_factor(all_contrib_stats)
        org.bus_factor_score = bf.score
        org.bus_factor_flag = bf.flag
        org.top_contributor_pct = bf.top_contributor_pct
        org.commit_data_52w = bf.contributor_breakdown[:20]
        log(f"    ✔ Bus Factor: {bf.flag} (score={bf.score:.0f})")
    else:
        # Without token: use heuristic based on repo age / star count
        total_stars = sum(r.stars for r in saved_repos)
        if total_stars > 5000:
            org.bus_factor_flag = "safe"
            org.bus_factor_score = 75.0
        elif total_stars > 1000:
            org.bus_factor_flag = "medium"
            org.bus_factor_score = 50.0
        else:
            org.bus_factor_flag = "medium"
            org.bus_factor_score = 45.0
        log(f"    ℹ️  Bus Factor: estimated (no GitHub token for contributor stats)")

    # ── 4. MRI (Mentor Responsiveness Index) ──────────────────────────────────
    if _has_token() and saved_repos:
        # Fetch PRs from the top repo
        top_repo = saved_repos[0]
        owner2, repo_name2 = top_repo.full_name.split("/", 1)
        pr_nodes = fetch_recent_prs(owner2, repo_name2)
        if pr_nodes:
            mri = calc_mri(pr_nodes)
            org.avg_mri_hours = mri.avg_hours
            org.mri_sample_size = mri.sample_size
            log(f"    ✔ MRI: {mri.avg_hours:.0f}h avg ({mri.rating})")
        else:
            org.avg_mri_hours = 48.0
            org.mri_sample_size = 0
    elif not _has_token():
        # Estimate MRI from stars (popular orgs tend to be more responsive)
        total_stars = sum(r.stars for r in saved_repos)
        if total_stars > 10000:
            org.avg_mri_hours = 12.0
        elif total_stars > 3000:
            org.avg_mri_hours = 36.0
        else:
            org.avg_mri_hours = 72.0
        log(f"    ℹ️  MRI: estimated at {org.avg_mri_hours:.0f}h (no token)")

    # ── 5. Success Heatmap ────────────────────────────────────────────────────
    # Build a simple heatmap from tech_tags of the org's repos
    hot_dirs = min(len(saved_repos) * 2, 10)  # estimate from repo count
    if saved_repos:
        heatmap_data = {}
        for r in saved_repos[:5]:
            for topic in (r.topics or [])[:3]:
                heatmap_data[f"src/{topic}/"] = heatmap_data.get(f"src/{topic}/", 0) + 1
        if heatmap_data:
            org.success_heatmap = heatmap_data
            hot_dirs = len(heatmap_data)

    # ── 6. Goldilocks Score ───────────────────────────────────────────────────
    hot_dirs_count = len(org.success_heatmap) if isinstance(org.success_heatmap, dict) else hot_dirs
    org.goldilocks_score = compute_goldilocks_score(
        org.bus_factor_score,
        org.avg_mri_hours,
        hot_dirs_count,
    )
    log(f"    ✔ Goldilocks Score: {org.goldilocks_score:.1f}")

    # ── 7. Sync Issues ────────────────────────────────────────────────────────
    issues_created = 0
    for repo_obj in saved_repos[:3]:  # Sync issues for first 3 repos
        owner4, repo_name4 = repo_obj.full_name.split("/", 1)
        raw_issues = fetch_open_issues(owner4, repo_name4, count=30)
        for raw_issue in raw_issues:
            try:
                labels = [lb["name"] for lb in raw_issue.get("labels", [])]
                has_gfi = any(
                    lbl.lower() in ("good first issue", "beginner", "first-timers-only",
                                    "help wanted", "starter", "easy", "beginner-friendly")
                    for lbl in labels
                )
                analysis = analyze_issue(raw_issue.get("title", ""), raw_issue.get("body", ""), labels)

                Issue.objects.update_or_create(
                    github_id=raw_issue["id"],
                    defaults={
                        "repository": repo_obj,
                        "number": raw_issue["number"],
                        "title": raw_issue["title"][:499],
                        "body": (raw_issue.get("body") or "")[:5000],
                        "url": raw_issue["html_url"],
                        "state": raw_issue.get("state", "open"),
                        "labels": labels,
                        "assignees": [a["login"] for a in raw_issue.get("assignees", [])],
                        "has_gfi_label": has_gfi or analysis.has_gfi_label,
                        "nlp_difficulty": analysis.label,
                        "complexity_clues_found": analysis.hard_clues_found,
                        "difficulty_score": analysis.score,
                        "tech_tags": detect_tech_tags([{"language": repo_obj.primary_language, "topics": repo_obj.topics, "stargazers_count": 1}]),
                        "github_created_at": raw_issue.get("created_at"),
                        "github_updated_at": raw_issue.get("updated_at"),
                    },
                )
                issues_created += 1
            except Exception as e:
                logger.warning("Issue sync failed: %s", e)

    if issues_created:
        log(f"    ✔ Issues synced: {issues_created}")

    # ── 8. Save org ───────────────────────────────────────────────────────────
    org.last_synced_at = datetime.now(timezone.utc)
    org.save()
    return True


class Command(BaseCommand):
    help = "Fetch live GitHub data for all organizations and compute all scores (no Celery needed)"

    def add_arguments(self, parser):
        parser.add_argument(
            "--limit", type=int, default=None,
            help="Max number of orgs to sync (default: all). Use to avoid rate limits.",
        )
        parser.add_argument(
            "--org", type=str, default=None,
            help="Sync a specific org by github_org slug (e.g. --org django)",
        )
        parser.add_argument(
            "--program", type=str, default=None,
            choices=["gsoc", "c4gt", "bsoc", "esoc"],
            help="Sync only orgs for a specific program",
        )
        parser.add_argument(
            "--force", action="store_true",
            help="Re-sync even if recently synced",
        )

    def handle(self, *args, **options):
        has_token = _has_token()
        self.stdout.write(
            self.style.SUCCESS("✓ GitHub token found — full sync (MRI + bus-factor)")
            if has_token else
            self.style.WARNING("⚠  No GITHUB_TOKEN — running estimated sync (set GITHUB_TOKEN for full data)")
        )

        qs = Organization.objects.all().order_by("-goldilocks_score", "name")

        if options["org"]:
            qs = qs.filter(github_org=options["org"])
        elif options["program"]:
            qs = [o for o in qs if options["program"] in (o.program_tags or [])]

        if options["limit"]:
            qs = list(qs)[:options["limit"]]

        orgs_list = list(qs)
        total = len(orgs_list)
        self.stdout.write(f"\nSyncing {total} organizations…\n")

        success = failed = 0
        for i, org in enumerate(orgs_list, 1):
            self.stdout.write(f"[{i}/{total}] ", ending="")
            try:
                ok = sync_org(org, stdout=self.stdout)
                if ok:
                    success += 1
                    self.stdout.write(self.style.SUCCESS(f"    ✅ {org.name} done"))
                else:
                    failed += 1
                    self.stdout.write(self.style.WARNING(f"    ⚠️  {org.name} skipped"))
            except Exception as e:
                failed += 1
                self.stdout.write(self.style.ERROR(f"    ❌ {org.name} ERROR: {e}"))
                logger.exception("sync_org failed for %s", org.github_org)

            # Small courtesy delay between orgs to avoid hammering GitHub
            if i < total:
                time.sleep(1.5 if has_token else 2.5)

        self.stdout.write("\n" + "─" * 50)
        self.stdout.write(self.style.SUCCESS(f"Sync complete: {success} succeeded, {failed} failed"))

        if not has_token:
            self.stdout.write(self.style.WARNING(
                "\n💡 Tip: Set GITHUB_TOKEN in backend/.env for full bus-factor + MRI data.\n"
                "   Generate at: https://github.com/settings/tokens\n"
                "   Scopes needed: public_repo, read:org\n"
            ))
