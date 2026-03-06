"""
ERP-Style Gantt Chart Generator
─────────────────────────────────
Input:
  • project_type: "175h" | "350h"
  • deliverables: list of { title, hours_estimate, depends_on: [index] }

Logic:
  • Subtract 2 weeks for Community Bonding.
  • Subtract 1 week for Buffer / Final Evaluation.
  • Remaining weeks distributed based on dependency mapping.
  • Output: JSON Gantt chart compatible with frontend rendering.
"""

from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any


COMMUNITY_BONDING_WEEKS = 2
BUFFER_WEEKS = 1
HOURS_PER_WEEK = 20  # realistic student hours/week


@dataclass
class GanttTask:
    id: int
    title: str
    start_week: int
    end_week: int
    hours: int
    depends_on: list[int] = field(default_factory=list)
    milestone: bool = False


@dataclass
class GanttChart:
    total_weeks: int
    working_weeks: int
    community_bonding_weeks: int
    buffer_weeks: int
    tasks: list[GanttTask]
    summary: dict[str, Any]


def generate_gantt(
    project_type: str,
    deliverables: list[dict],
) -> dict:
    """
    Args:
        project_type: "175h" or "350h"
        deliverables: [
            { "title": "...", "hours_estimate": 30, "depends_on": [0,1] },
            ...
        ]
    Returns:
        Gantt chart as dict (JSON-serializable).
    """
    total_hours = 175 if project_type == "175h" else 350
    total_weeks = total_hours // HOURS_PER_WEEK  # 175h → ~8.75w, 350h → ~17.5w
    total_weeks_rounded = round(total_hours / HOURS_PER_WEEK)

    working_weeks = total_weeks_rounded - COMMUNITY_BONDING_WEEKS - BUFFER_WEEKS

    # If no deliverables provided, auto-generate default phases
    if not deliverables:
        deliverables = _default_deliverables(project_type)

    # Assign scheduled weeks using topological ordering
    # Build dependency graph
    n = len(deliverables)
    finish_week: list[int] = [COMMUNITY_BONDING_WEEKS] * n  # start after bonding

    # Topological sort (Kahn's algorithm)
    in_degree = [0] * n
    adj: list[list[int]] = [[] for _ in range(n)]
    for i, d in enumerate(deliverables):
        for dep in d.get("depends_on", []):
            adj[dep].append(i)
            in_degree[i] += 1

    from collections import deque
    queue = deque(i for i in range(n) if in_degree[i] == 0)
    start_week: list[int] = [COMMUNITY_BONDING_WEEKS + 1] * n

    while queue:
        node = queue.popleft()
        d = deliverables[node]
        duration = max(1, d.get("hours_estimate", HOURS_PER_WEEK) // HOURS_PER_WEEK)
        finish_week[node] = start_week[node] + duration - 1

        for neighbor in adj[node]:
            start_week[neighbor] = max(start_week[neighbor], finish_week[node] + 1)
            in_degree[neighbor] -= 1
            if in_degree[neighbor] == 0:
                queue.append(neighbor)

    # Build Gantt tasks
    tasks = []
    for i, d in enumerate(deliverables):
        tasks.append({
            "id": i,
            "title": d["title"],
            "start_week": start_week[i],
            "end_week": finish_week[i],
            "hours_estimate": d.get("hours_estimate", HOURS_PER_WEEK),
            "depends_on": d.get("depends_on", []),
            "milestone": d.get("milestone", False),
        })

    # Add fixed phases
    phases = [
        {"id": -1, "title": "Community Bonding", "start_week": 1,
         "end_week": COMMUNITY_BONDING_WEEKS, "type": "phase"},
        {"id": -2, "title": "Buffer / Final Evaluation",
         "start_week": total_weeks_rounded - BUFFER_WEEKS + 1,
         "end_week": total_weeks_rounded, "type": "phase"},
    ]

    return {
        "project_type": project_type,
        "total_hours": total_hours,
        "total_weeks": total_weeks_rounded,
        "working_weeks": working_weeks,
        "community_bonding_weeks": COMMUNITY_BONDING_WEEKS,
        "buffer_weeks": BUFFER_WEEKS,
        "phases": phases,
        "tasks": tasks,
        "summary": {
            "task_count": n,
            "estimated_hours": sum(d.get("hours_estimate", HOURS_PER_WEEK) for d in deliverables),
            "last_task_end_week": max((t["end_week"] for t in tasks), default=0),
        },
    }


def _default_deliverables(project_type: str) -> list[dict]:
    """Sensible default phases when user hasn't specified deliverables."""
    if project_type == "175h":
        return [
            {"title": "Research & Design Docs", "hours_estimate": 20, "depends_on": []},
            {"title": "Database Schema", "hours_estimate": 15, "depends_on": [0]},
            {"title": "Core Backend API", "hours_estimate": 40, "depends_on": [1]},
            {"title": "Frontend Integration", "hours_estimate": 35, "depends_on": [2]},
            {"title": "Testing & Documentation", "hours_estimate": 25, "depends_on": [3]},
            {"title": "Final Polish & PR", "hours_estimate": 20, "depends_on": [4], "milestone": True},
        ]
    else:
        return [
            {"title": "Research & Architecture Design", "hours_estimate": 30, "depends_on": []},
            {"title": "Database Schema & Migrations", "hours_estimate": 20, "depends_on": [0]},
            {"title": "Core Backend — Phase 1", "hours_estimate": 60, "depends_on": [1]},
            {"title": "Core Backend — Phase 2", "hours_estimate": 60, "depends_on": [2]},
            {"title": "Frontend — Phase 1", "hours_estimate": 40, "depends_on": [3]},
            {"title": "Frontend — Phase 2", "hours_estimate": 40, "depends_on": [4]},
            {"title": "Integration Testing", "hours_estimate": 30, "depends_on": [5]},
            {"title": "Documentation & Cleanup", "hours_estimate": 30, "depends_on": [6]},
            {"title": "Final Evaluation PR", "hours_estimate": 20, "depends_on": [7], "milestone": True},
        ]
