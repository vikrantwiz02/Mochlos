"""
Sentiment Scanner
──────────────────
1. Poll Slack / Discord / Gitter APIs for new messages.
2. Run the "Clue Filter" regex battery.
3. If a clue is detected, call LLM to extract the structured signal.
4. Persist as SentimentClue.
"""

from __future__ import annotations
import re
import logging
from datetime import datetime, timezone
from typing import Any

import requests
import openai
from django.conf import settings

from ..models import SentimentChannel, SentimentClue

logger = logging.getLogger(__name__)
openai.api_key = settings.OPENAI_API_KEY

# ── Clue Pattern Battery ──────────────────────────────────────────────────────
CLUE_PATTERNS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"i['']?d love to see", re.I), "want"),
    (re.compile(r"we really need", re.I), "want"),
    (re.compile(r"we want", re.I), "want"),
    (re.compile(r"would be great if", re.I), "want"),
    (re.compile(r"don['']?t do", re.I), "avoid"),
    (re.compile(r"please avoid", re.I), "avoid"),
    (re.compile(r"stay away from", re.I), "avoid"),
    (re.compile(r"prefer\s+\w+\s+over", re.I), "prefer"),
    (re.compile(r"instead of\s+\w+", re.I), "prefer"),
    (re.compile(r"use\s+\w+\s+not\s+\w+", re.I), "prefer"),
    (re.compile(r"must use|should use", re.I), "tech"),
    (re.compile(r"we['']re using\s+\w+", re.I), "tech"),
]

SIGNAL_EXTRACTION_PROMPT = """Extract the key technical preference signal from this community message.
Return a JSON object:
{
  "signal": "<one-sentence actionable insight for a student>",
  "tech_entity": "<technology/tool mentioned, or empty string>",
  "clue_type": "<prefer|want|avoid|tech|general>"
}
Only return valid JSON."""


def _extract_signal(text: str) -> dict:
    """Use LLM to extract structured signal from a raw message."""
    if not settings.OPENAI_API_KEY:
        return {"signal": text[:200], "tech_entity": "", "clue_type": "general"}

    try:
        resp = openai.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": SIGNAL_EXTRACTION_PROMPT},
                {"role": "user", "content": text[:500]},
            ],
            max_tokens=150,
            temperature=0.1,
            response_format={"type": "json_object"},
        )
        import json
        return json.loads(resp.choices[0].message.content)
    except Exception:
        logger.exception("Signal extraction failed")
        return {"signal": text[:200], "tech_entity": "", "clue_type": "general"}


def matches_clue_pattern(text: str) -> tuple[bool, str]:
    """Return (matched, clue_type). clue_type is '' if no match."""
    for pattern, clue_type in CLUE_PATTERNS:
        if pattern.search(text):
            return True, clue_type
    return False, ""


# ── Slack Poller ──────────────────────────────────────────────────────────────
def poll_slack_channel(channel: SentimentChannel, oldest_ts: str = "0") -> list[dict]:
    """Fetch messages from a Slack channel since oldest_ts."""
    if not settings.SLACK_BOT_TOKEN:
        return []

    url = "https://slack.com/api/conversations.history"
    resp = requests.get(
        url,
        params={"channel": channel.channel_id, "oldest": oldest_ts, "limit": 200},
        headers={"Authorization": f"Bearer {settings.SLACK_BOT_TOKEN}"},
        timeout=15,
    )
    data = resp.json()
    if not data.get("ok"):
        logger.warning("Slack API error: %s", data.get("error"))
        return []
    return data.get("messages", [])


# ── Discord Poller ────────────────────────────────────────────────────────────
def poll_discord_channel(channel: SentimentChannel, after_id: str | None = None) -> list[dict]:
    """Fetch messages from a Discord channel."""
    if not settings.DISCORD_BOT_TOKEN:
        return []

    url = f"https://discord.com/api/v10/channels/{channel.channel_id}/messages"
    params: dict[str, Any] = {"limit": 100}
    if after_id:
        params["after"] = after_id
    resp = requests.get(
        url,
        params=params,
        headers={"Authorization": f"Bot {settings.DISCORD_BOT_TOKEN}"},
        timeout=15,
    )
    if resp.status_code != 200:
        logger.warning("Discord API error: %s %s", resp.status_code, resp.text[:100])
        return []
    return resp.json()


def process_messages(channel: SentimentChannel, messages: list[dict], platform: str):
    """Run clue filter on messages and persist detected signals."""
    created_count = 0
    for msg in messages:
        if platform == "slack":
            text = msg.get("text", "")
            author = msg.get("user", "unknown")
            ts_raw = msg.get("ts", "0")
            timestamp = datetime.fromtimestamp(float(ts_raw), tz=timezone.utc)
            msg_id = f"slack_{ts_raw}"
        elif platform == "discord":
            text = msg.get("content", "")
            author = msg.get("author", {}).get("username", "unknown")
            msg_id = f"discord_{msg.get('id', '')}"
            timestamp = datetime.fromisoformat(
                msg.get("timestamp", "2000-01-01T00:00:00+00:00").replace("Z", "+00:00")
            )
        else:
            continue

        matched, clue_type = matches_clue_pattern(text)
        if not matched:
            continue

        if SentimentClue.objects.filter(platform_message_id=msg_id).exists():
            continue

        signal_data = _extract_signal(text)
        SentimentClue.objects.create(
            channel=channel,
            platform_message_id=msg_id,
            author=author,
            raw_text=text,
            clue_type=signal_data.get("clue_type", clue_type),
            extracted_signal=signal_data.get("signal", ""),
            tech_entity=signal_data.get("tech_entity", ""),
            timestamp=timestamp,
        )
        created_count += 1

    return created_count
