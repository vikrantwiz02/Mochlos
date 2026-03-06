"""Celery tasks for Community Sentiment Monitor."""
from __future__ import annotations
import logging
from datetime import date, timedelta

from celery import shared_task
from django.utils import timezone

from .models import SentimentChannel, SentimentClue, DailyDigest
from .services.scanner import poll_slack_channel, poll_discord_channel, process_messages
from .services.digest_generator import generate_digest

logger = logging.getLogger(__name__)


@shared_task(bind=True, queue="sentiment")
def scan_channel(self, channel_id: str):
    """Scan a single monitored channel for new sentiment clues."""
    try:
        channel = SentimentChannel.objects.get(pk=channel_id)
        if not channel.is_active:
            return

        if channel.platform == "slack":
            # Get timestamp of last processed message
            last_clue = SentimentClue.objects.filter(channel=channel).order_by("-timestamp").first()
            oldest_ts = str(last_clue.timestamp.timestamp()) if last_clue else "0"
            messages = poll_slack_channel(channel, oldest_ts=oldest_ts)
            count = process_messages(channel, messages, "slack")

        elif channel.platform == "discord":
            last_clue = SentimentClue.objects.filter(channel=channel).order_by("-timestamp").first()
            after_id = last_clue.platform_message_id.replace("discord_", "") if last_clue else None
            messages = poll_discord_channel(channel, after_id=after_id)
            count = process_messages(channel, messages, "discord")
        else:
            count = 0

        logger.info("Scanned %s → %d new clues", channel, count)
    except Exception as exc:
        logger.exception("scan_channel failed for %s", channel_id)
        raise self.retry(exc=exc, countdown=120)


@shared_task(queue="sentiment")
def scan_all_channels():
    """Periodic: scan every active channel."""
    for cid in SentimentChannel.objects.filter(is_active=True).values_list("id", flat=True):
        scan_channel.delay(str(cid))


@shared_task(queue="sentiment")
def generate_daily_digest():
    """
    Daily task: for each organization, generate a "Mentor Mood" digest
    from yesterday's clues.
    """
    yesterday = date.today() - timedelta(days=1)
    orgs = SentimentChannel.objects.values_list("organization_name", flat=True).distinct()

    for org_name in orgs:
        clues = SentimentClue.objects.filter(
            channel__organization_name=org_name,
            timestamp__date=yesterday,
        ).order_by("-timestamp")

        if not clues.exists():
            continue

        report, top_signals = generate_digest(org_name, list(clues), yesterday)
        DailyDigest.objects.update_or_create(
            organization_name=org_name,
            date=yesterday,
            defaults={
                "report_markdown": report,
                "clues_count": clues.count(),
                "top_signals": top_signals,
            },
        )
        logger.info("Daily digest generated for %s (%s)", org_name, yesterday)
