"""
Success Heatmap
───────────────
Parse historical "Accepted Projects" data to discover which sub-directories
of a repo have attracted student GSoC work in prior years.

Result: { "src/plugins/": 5, "src/core/": 0, ... }

Algorithm:
  1. Load historical project metadata (stored as JSON in DB / file).
  2. For each accepted project that lists file path hints, increment the
     corresponding directory bucket.
  3. Return sorted map so the UI can highlight hot-zones.
"""

from __future__ import annotations
import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import PurePosixPath


@dataclass
class HeatmapResult:
    directory_scores: dict[str, int]          # { "src/plugins/": 5 }
    recommended_dirs: list[str]               # sorted by score desc
    cold_dirs: list[str]                      # score == 0


def _normalize_path(raw: str) -> str:
    """Turn a file path into its top-2-level directory bucket."""
    p = PurePosixPath(raw.strip("/"))
    parts = p.parts
    if len(parts) == 0:
        return "/"
    if len(parts) == 1:
        return f"{parts[0]}/"
    return f"{parts[0]}/{parts[1]}/"


def build_heatmap(
    historical_projects: list[dict],
    all_repo_paths: list[str],
) -> HeatmapResult:
    """
    Args:
        historical_projects: list of dicts with at least:
            { "org": str, "files_touched": [str], "year": int }
        all_repo_paths: full file tree of the current repo (from git tree API)
    """
    # Build a baseline set of directories from the actual repo tree
    dir_scores: defaultdict[str, int] = defaultdict(int)
    for path in all_repo_paths:
        bucket = _normalize_path(path)
        dir_scores[bucket]  # ensure key exists

    # Tally historical projects
    for project in historical_projects:
        for fpath in project.get("files_touched", []):
            bucket = _normalize_path(fpath)
            dir_scores[bucket] += 1

    # Sort
    sorted_dirs = sorted(dir_scores.items(), key=lambda x: x[1], reverse=True)
    recommended = [d for d, score in sorted_dirs if score > 0]
    cold = [d for d, score in sorted_dirs if score == 0]

    return HeatmapResult(
        directory_scores=dict(sorted_dirs),
        recommended_dirs=recommended,
        cold_dirs=cold,
    )


# ── Default Complexity Anti-Patterns ──────────────────────────────────────────
COMPLEXITY_PATTERNS: list[re.Pattern] = [re.compile(p, re.I) for p in [
    r"\brefactor(ing)?\b",
    r"\barchitecture\b",
    r"\bbreaking[\s_-]change\b",
    r"\boverhaul\b",
    r"\bmigration\b",
    r"\brewrite\b",
    r"\bperformance\b",
    r"\bcritical\b",
    r"\bsecurity\b",
    r"\brace\s+condition\b",
    r"\bdeadlock\b",
]]
