"""Generate the daily "Mentor Mood" digest report."""
from __future__ import annotations
import logging
from datetime import date

import openai
from django.conf import settings

logger = logging.getLogger(__name__)
openai.api_key = settings.OPENAI_API_KEY

DIGEST_PROMPT = """You are compiling a daily "Mentor Mood" digest for open-source program students.
Given mentor signals from community channels, write a concise actionable digest in Markdown.

Format:
## Mentor Mood Report – {org} – {date}

### Key Signals Today
- Mentor @<author>: "<signal>" → **Action**: <what student should do>

### Tech Stack Updates
- <any tech preference changes>

### Avoid These Pitfalls
- <any "don't do X" signals>

### Summary
<2-3 sentence overall mood assessment>

Be specific, actionable, and limit to the most important 5 signals."""


def generate_digest(org_name: str, clues: list, report_date: date) -> tuple[str, list]:
    """
    Returns (report_markdown, top_signals_list)
    """
    clue_lines = []
    top_signals = []

    for clue in clues[:20]:  # cap at 20
        line = (
            f"Author: @{clue.author} | Type: {clue.clue_type} | "
            f"Signal: {clue.extracted_signal} | Raw: {clue.raw_text[:100]}"
        )
        clue_lines.append(line)
        top_signals.append({
            "author": clue.author,
            "signal": clue.extracted_signal,
            "tech_entity": clue.tech_entity,
            "clue_type": clue.clue_type,
            "timestamp": clue.timestamp.isoformat(),
        })

    if not settings.OPENAI_API_KEY or not clue_lines:
        # Fallback: generate simple markdown
        lines = [
            f"## Mentor Mood Report – {org_name} – {report_date}\n",
            f"**{len(clues)} signals detected today.**\n",
        ]
        for s in top_signals[:5]:
            lines.append(f"- @{s['author']}: {s['signal']}")
        return "\n".join(lines), top_signals[:5]

    prompt_text = DIGEST_PROMPT.format(org=org_name, date=str(report_date))
    clues_text = "\n".join(clue_lines)

    try:
        resp = openai.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": prompt_text},
                {"role": "user", "content": clues_text},
            ],
            max_tokens=800,
            temperature=0.4,
        )
        report = resp.choices[0].message.content.strip()
    except Exception:
        logger.exception("Daily digest LLM call failed")
        report = "\n".join([f"## Mentor Mood – {org_name} – {report_date}"] +
                           [f"- @{s['author']}: {s['signal']}" for s in top_signals[:5]])

    return report, top_signals[:10]
