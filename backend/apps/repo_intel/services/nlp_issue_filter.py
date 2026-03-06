"""
GFI 2.0 – NLP Complexity Filter
──────────────────────────────────
Don't just look for labels. Analyze issue body for "Complexity Clues."
Words like "refactor", "architecture", "breaking change" → NOT a GFI.

Strategy:
  1. Rule-based regex pass (fast, zero-cost).
  2. Optional lightweight transformer pass (sentence-transformers) for
     semantic similarity against known-hard issue templates.
  3. Returns a structured DifficultyResult.
"""

from __future__ import annotations
import re
import logging
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)

# ── Hard complexity clue patterns (weighted) ──────────────────────────────────
HARD_CLUES: list[tuple[re.Pattern, float]] = [
    (re.compile(r"\brefactor(ing)?\b", re.I), 15.0),
    (re.compile(r"\barchitecture\b", re.I), 20.0),
    (re.compile(r"\bbreaking[\s_\-]change\b", re.I), 25.0),
    (re.compile(r"\boverhaul\b", re.I), 20.0),
    (re.compile(r"\brewrite\b", re.I), 25.0),
    (re.compile(r"\bmigrat(e|ion)\b", re.I), 12.0),
    (re.compile(r"\bperformance[\s_]critical\b", re.I), 18.0),
    (re.compile(r"\bsecurity\s+(vuln|fix|patch)\b", re.I), 20.0),
    (re.compile(r"\brace\s+condition\b", re.I), 22.0),
    (re.compile(r"\bdeadlock\b", re.I), 22.0),
    (re.compile(r"\bCVE-\d{4}", re.I), 30.0),
    (re.compile(r"\bbackward[\s_]compat", re.I), 15.0),
    (re.compile(r"\bmulti[_\s]thread", re.I), 12.0),
    (re.compile(r"\basync.*rewrite\b", re.I), 18.0),
]

# ── Easy/encouraging signals (reduce score) ───────────────────────────────────
EASY_CLUES: list[tuple[re.Pattern, float]] = [
    (re.compile(r"\bgood[\s_]first[\s_]issue\b", re.I), -25.0),
    (re.compile(r"\bbeginner[\s_]friendly\b", re.I), -20.0),
    (re.compile(r"\btrivial\b", re.I), -15.0),
    (re.compile(r"\btyp[oe]\b", re.I), -12.0),
    (re.compile(r"\bdocumentation\b", re.I), -10.0),
    (re.compile(r"\badd[\s_]test\b", re.I), -8.0),
    (re.compile(r"\bfix[\s_]spelling\b", re.I), -15.0),
    (re.compile(r"\bsmall[\s_]fix\b", re.I), -12.0),
    (re.compile(r"\bhelp[\s_]wanted\b", re.I), -8.0),
    (re.compile(r"\bbug\b", re.I), -8.0),
    (re.compile(r"\bui[\s_]fix\b", re.I), -10.0),
    (re.compile(r"\bstarter[\s_]task\b", re.I), -18.0),
    (re.compile(r"\bquick[\s_]fix\b", re.I), -12.0),
    (re.compile(r"\bclean[\s_]?up\b", re.I), -8.0),
    (re.compile(r"\benhancement\b", re.I), -6.0),
    (re.compile(r"\bfix\b", re.I), -5.0),
]

LABEL_EASY = {"good first issue", "beginner", "easy", "starter", "help wanted"}
LABEL_HARD = {"breaking change", "architecture", "security", "critical", "blocked"}


@dataclass
class DifficultyResult:
    score: float                          # 0 = easiest, 100 = hardest
    label: str                            # "easy"|"medium"|"hard"|"anti_gfi"
    hard_clues_found: list[str] = field(default_factory=list)
    easy_clues_found: list[str] = field(default_factory=list)
    has_gfi_label: bool = False


def analyze_issue(
    title: str,
    body: str,
    labels: list[str],
) -> DifficultyResult:
    """
    Assign a 0–100 difficulty score to a GitHub issue.
    Base score = 50 (medium). Adjustments via clue matching.
    """
    text = f"{title}\n{body}"
    score = 50.0
    hard_found: list[str] = []
    easy_found: list[str] = []

    for pattern, weight in HARD_CLUES:
        if pattern.search(text):
            score += weight
            hard_found.append(pattern.pattern)

    for pattern, weight in EASY_CLUES:
        if pattern.search(text):
            score += weight  # weight is negative
            easy_found.append(pattern.pattern)

    # Label signals
    lower_labels = [lbl.lower() for lbl in labels]
    has_gfi = any(lbl in LABEL_EASY for lbl in lower_labels)
    if has_gfi:
        score -= 20.0

    for lbl in lower_labels:
        if lbl in LABEL_HARD:
            score += 15.0

    score = max(0.0, min(100.0, score))

    # Thresholds: base 50 → most plain bugs/fixes score 37-45 → easy
    if score < 45:
        difficulty_label = "easy"
    elif score < 65:
        difficulty_label = "medium"
    elif score < 80:
        difficulty_label = "hard"
    else:
        difficulty_label = "anti_gfi"

    return DifficultyResult(
        score=round(score, 2),
        label=difficulty_label,
        hard_clues_found=hard_found,
        easy_clues_found=easy_found,
        has_gfi_label=has_gfi,
    )
