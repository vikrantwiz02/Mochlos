"""
Goldilocks Zone Score
──────────────────────
Composite 0–100 score. Higher = easier to enter.

Inputs:
  • bus_factor_score (0–100)  from BusFactorResult
  • avg_mri_hours             from MRIResult
  • heatmap_hot_dirs          count of directories with > 0 historical projects
"""


def compute_goldilocks_score(
    bus_factor_score: float,
    avg_mri_hours: float,
    heatmap_hot_dirs: int,
) -> float:
    """
    Weights:
      40% Bus Factor (higher = more contributors = easier to engage)
      40% MRI (lower hours = more responsive mentors)
      20% Heatmap (more hot dirs = more route to contribution)
    """
    # Bus Factor: already 0–100
    bf_component = bus_factor_score * 0.40

    # MRI: invert so shorter response time → higher score
    # Cap at 200 hours beyond which it's 0
    mri_score = max(0.0, 100.0 - (avg_mri_hours / 200.0) * 100.0)
    mri_component = mri_score * 0.40

    # Heatmap: scale 0–10 hot dirs → 0–100
    hm_score = min(100.0, heatmap_hot_dirs * 10.0)
    hm_component = hm_score * 0.20

    total = bf_component + mri_component + hm_component
    return round(total, 2)
