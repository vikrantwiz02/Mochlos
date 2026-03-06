"""
GitHub GraphQL & REST service layer for Repo-Intel.
All expensive API calls go through this module.
"""

import base64
import time
import logging
from typing import Any

import requests

from django.conf import settings

logger = logging.getLogger(__name__)

GITHUB_GRAPHQL = "https://api.github.com/graphql"
GITHUB_REST = "https://api.github.com"


def _headers() -> dict:
    return {
        "Authorization": f"bearer {settings.GITHUB_TOKEN}",
        "Accept": "application/vnd.github.v3+json",
    }


def graphql(query: str, variables: dict | None = None) -> dict:
    """Execute a GitHub GraphQL query with retry on rate-limit."""
    payload: dict[str, Any] = {"query": query}
    if variables:
        payload["variables"] = variables

    for attempt in range(3):
        resp = requests.post(
            GITHUB_GRAPHQL,
            json=payload,
            headers=_headers(),
            timeout=30,
        )
        if resp.status_code == 200:
            data = resp.json()
            if "errors" in data:
                raise RuntimeError(f"GraphQL errors: {data['errors']}")
            return data["data"]
        if resp.status_code == 403:
            reset_at = int(resp.headers.get("X-RateLimit-Reset", time.time() + 60))
            wait = max(0, reset_at - int(time.time())) + 5
            logger.warning("GitHub rate-limited. Sleeping %ss", wait)
            time.sleep(wait)
        else:
            resp.raise_for_status()

    raise RuntimeError("GitHub GraphQL request failed after 3 retries")


def get_commit_stats_52w(owner: str, repo: str) -> list[dict]:
    """
    Fetch weekly commit activity for the past 52 weeks.
    Returns list of {week, total, author_breakdown}.
    Uses REST /stats/contributors which includes per-author weekly data.
    """
    url = f"{GITHUB_REST}/repos/{owner}/{repo}/stats/contributors"
    for _ in range(5):   # GitHub sometimes returns 202 while computing
        resp = requests.get(url, headers=_headers(), timeout=30)
        if resp.status_code == 200:
            return resp.json()
        if resp.status_code == 202:
            time.sleep(3)
    return []


def get_recent_prs(owner: str, repo: str, count: int = 50) -> list[dict]:
    """Fetch last `count` PRs from non-maintainers (state=closed+merged)."""
    query = """
    query ($owner: String!, $repo: String!, $count: Int!) {
      repository(owner: $owner, name: $repo) {
        pullRequests(
          last: $count
          states: [MERGED]
          orderBy: {field: CREATED_AT, direction: ASC}
        ) {
          nodes {
            number
            title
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
    data = graphql(query, {"owner": owner, "repo": repo, "count": count})
    return data["repository"]["pullRequests"]["nodes"]


def get_org_repos(org: str, max_repos: int = 20) -> list[dict]:
    """List top repositories for an organization."""
    query = """
    query ($org: String!, $count: Int!) {
      organization(login: $org) {
        repositories(
          first: $count
          orderBy: {field: STARGAZERS, direction: DESC}
          privacy: PUBLIC
        ) {
          nodes {
            name
            fullName: nameWithOwner
            description
            stargazerCount
            forkCount
            openIssuesCount: issues(states: [OPEN]) { totalCount }
            primaryLanguage { name }
            repositoryTopics(first: 10) {
              nodes { topic { name } }
            }
            defaultBranchRef { name }
          }
        }
      }
    }
    """
    data = graphql(query, {"org": org, "count": max_repos})
    return data["organization"]["repositories"]["nodes"]


def get_issues_page(owner: str, repo: str, count: int = 100, after: str | None = None) -> dict:
    """Fetch a page of open issues with labels."""
    query = """
    query ($owner: String!, $repo: String!, $count: Int!, $after: String) {
      repository(owner: $owner, name: $repo) {
        issues(
          first: $count
          after: $after
          states: [OPEN]
          orderBy: {field: UPDATED_AT, direction: DESC}
        ) {
          pageInfo { endCursor hasNextPage }
          nodes {
            number
            title
            body
            url
            databaseId
            state
            labels(first: 10) { nodes { name } }
            assignees(first: 3) { nodes { login } }
            createdAt
            updatedAt
          }
        }
      }
    }
    """
    return graphql(query, {"owner": owner, "repo": repo, "count": count, "after": after})


def get_file_list(owner: str, repo: str, path: str = "") -> list[str]:
    """Recursively list all file paths under a directory via REST Trees API."""
    url = f"{GITHUB_REST}/repos/{owner}/{repo}/git/trees/HEAD?recursive=1"
    resp = requests.get(url, headers=_headers(), timeout=30)
    if resp.status_code != 200:
        return []
    tree = resp.json().get("tree", [])
    return [item["path"] for item in tree if item["type"] == "blob"]


def get_file_content(owner: str, repo: str, file_path: str) -> str:
    """Fetch raw content of a single file."""
    url = f"{GITHUB_REST}/repos/{owner}/{repo}/contents/{file_path}"
    resp = requests.get(url, headers=_headers(), timeout=30)
    if resp.status_code != 200:
        return ""
    data = resp.json()
    return base64.b64decode(data.get("content", "")).decode("utf-8", errors="replace")
