"""
Context Provisioner
────────────────────
For a selected GitHub issue, automatically:
  1. Fetch the relevant files from the repo.
  2. Summarize them with an LLM (OpenAI GPT-4o-mini by default).
  3. Return a "Summary of Context" the student can use to start coding.
"""

from __future__ import annotations
import logging

from django.conf import settings
from openai import OpenAI

from ..models import Issue
from . import github_service as gh

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a senior open-source contributor helping a student understand a GitHub issue.
Given the issue title, body, and relevant source files, produce a concise "Context Brief" with:
1. One-paragraph summary of what needs to be changed.
2. Which files are most relevant and why.
3. Suggested first steps for a beginner contributor.
Keep under 400 words."""


def _keyword_search_files(
    all_files: list[str],
    keywords: list[str],
) -> list[str]:
    """Return files likely related to the issue by keyword match on path."""
    scored: list[tuple[int, str]] = []
    kw_lower = [k.lower() for k in keywords]
    for fpath in all_files:
        score = sum(1 for k in kw_lower if k in fpath.lower())
        if score > 0:
            scored.append((score, fpath))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [f for _, f in scored[:8]]


def generate_issue_context(issue: Issue) -> dict:
    """
    Args:
        issue: Issue model instance (with repository FK loaded)
    Returns:
        { "summary": str, "relevant_files": [str] }
    """
    owner, repo_name = issue.repository.full_name.split("/", 1)

    # 1. Get file tree
    all_files = gh.get_file_list(owner, repo_name)

    # 2. Extract keywords from title + labels
    keywords = issue.title.split() + list(issue.tech_tags)

    # 3. Score files
    relevant_files = _keyword_search_files(all_files, keywords)

    # 4. Fetch snippet of top-3 most relevant files
    file_snippets = []
    for fpath in relevant_files[:3]:
        content = gh.get_file_content(owner, repo_name, fpath)
        snippet = content[:2000]  # first 2KB of each file
        file_snippets.append(f"### {fpath}\n```\n{snippet}\n```")

    files_text = "\n\n".join(file_snippets) or "No relevant files found."

    user_content = (
        f"**Issue #{issue.number}: {issue.title}**\n\n"
        f"**Body:**\n{issue.body[:1000]}\n\n"
        f"**Relevant Files:**\n{files_text}"
    )

    # 5. Call LLM
    if not settings.OPENAI_API_KEY:
        summary = (
            "LLM context generation is disabled (no OPENAI_API_KEY set). "
            "Please review the relevant files manually."
        )
    else:
        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_content},
                ],
                max_tokens=600,
                temperature=0.3,
            )
            summary = response.choices[0].message.content.strip()
        except Exception:
            logger.exception("OpenAI call failed for issue %s", issue.id)
            summary = "Context generation failed. Please review the relevant files manually."

    return {"summary": summary, "relevant_files": relevant_files}
