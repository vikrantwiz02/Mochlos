"""
Mentor Responsiveness Index (MRI)
───────────────────────────────────
MRI = Average(Timestamp of First Maintainer Comment − Timestamp of PR Creation)
Target: MRI < 48 hours
"""

from __future__ import annotations
import logging
from datetime import datetime, timezone
from dataclasses import dataclass

logger = logging.getLogger(__name__)

MAINTAINER_ROLES = {"OWNER", "MEMBER", "COLLABORATOR"}


@dataclass
class MRIResult:
    avg_hours: float
    rating: str          # "excellent" | "good" | "fair" | "poor"
    sample_size: int
    p50_hours: float
    p95_hours: float
    raw_deltas_hours: list[float]


def _parse_dt(ts: str | None) -> datetime | None:
    if not ts:
        return None
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def calculate(pr_nodes: list[dict]) -> MRIResult:
    """
    Args:
        pr_nodes: list from GitHub GraphQL pullRequests query.
          Each node has: createdAt, author.login, reviews.nodes, comments.nodes
    """
    deltas: list[float] = []

    for pr in pr_nodes:
        pr_created = _parse_dt(pr.get("createdAt"))
        if not pr_created:
            continue

        # Collect first maintainer interaction timestamp
        first_response: datetime | None = None
        for review in pr.get("reviews", {}).get("nodes", []):
            ts = _parse_dt(review.get("createdAt"))
            if ts and (first_response is None or ts < first_response):
                first_response = ts

        for comment in pr.get("comments", {}).get("nodes", []):
            ts = _parse_dt(comment.get("createdAt"))
            if ts and (first_response is None or ts < first_response):
                first_response = ts

        if first_response and first_response > pr_created:
            delta_h = (first_response - pr_created).total_seconds() / 3600
            deltas.append(round(delta_h, 2))

    if not deltas:
        return MRIResult(
            avg_hours=0.0, rating="unknown", sample_size=0,
            p50_hours=0.0, p95_hours=0.0, raw_deltas_hours=[]
        )

    deltas.sort()
    avg = sum(deltas) / len(deltas)
    n = len(deltas)
    p50 = deltas[int(n * 0.50)]
    p95 = deltas[min(int(n * 0.95), n - 1)]

    if avg <= 12:
        rating = "excellent"
    elif avg <= 48:
        rating = "good"
    elif avg <= 120:
        rating = "fair"
    else:
        rating = "poor"

    return MRIResult(
        avg_hours=round(avg, 2),
        rating=rating,
        sample_size=n,
        p50_hours=round(p50, 2),
        p95_hours=round(p95, 2),
        raw_deltas_hours=deltas,
    )
