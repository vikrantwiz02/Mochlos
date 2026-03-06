"""
Bus Factor Calculator
─────────────────────
Query: last 52-week commit history per contributor.
Flag: If top-N contributors account for > 50% of all commits
      and N < 3  →  "High Risk"
"""

from __future__ import annotations
import logging
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class BusFactorResult:
    score: float          # 0–100 (100 = perfectly distributed)
    flag: str             # "safe" | "medium" | "high_risk"
    top_n: int            # how many contributors own > 50 %
    top_contributor_pct: float
    contributor_breakdown: list[dict]


def calculate(contributor_stats: list[dict]) -> BusFactorResult:
    """
    Args:
        contributor_stats: list returned by GitHub's
          GET /repos/{owner}/{repo}/stats/contributors
          Each item has: { total, weeks: [{w, a, d, c}], author: {login} }

    Returns:
        BusFactorResult
    """
    if not contributor_stats:
        return BusFactorResult(
            score=0.0, flag="unknown", top_n=0,
            top_contributor_pct=0.0, contributor_breakdown=[]
        )

    # Sum commits over last 52 weeks per contributor
    per_author: list[dict] = []
    for contrib in contributor_stats:
        commit_count = sum(w["c"] for w in contrib.get("weeks", []))
        per_author.append({
            "login": contrib["author"]["login"],
            "commits": commit_count,
        })

    per_author.sort(key=lambda x: x["commits"], reverse=True)
    total = sum(a["commits"] for a in per_author) or 1

    # Annotate percentages
    for a in per_author:
        a["pct"] = round(a["commits"] / total * 100, 2)

    # Find minimum N such that top-N > 50 % of commits
    cumulative = 0.0
    top_n = 0
    for a in per_author:
        cumulative += a["pct"]
        top_n += 1
        if cumulative >= 50.0:
            break

    top_pct = round(per_author[0]["pct"], 2) if per_author else 0.0

    # Flag logic: n < 3 AND top-N own > 50 % → High Risk
    if top_n < 3 and cumulative >= 50.0:
        flag = "high_risk"
        score = 20.0
    elif top_n < 5:
        flag = "medium"
        score = 55.0
    else:
        flag = "safe"
        score = 85.0 + min(15.0, (top_n - 5) * 2)

    logger.info(
        "BusFactor: top_%d own %.1f%% → %s (score=%.1f)",
        top_n, cumulative, flag, score,
    )
    return BusFactorResult(
        score=round(score, 2),
        flag=flag,
        top_n=top_n,
        top_contributor_pct=top_pct,
        contributor_breakdown=per_author[:20],
    )
