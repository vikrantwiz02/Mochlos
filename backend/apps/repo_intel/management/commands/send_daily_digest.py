"""
Daily Digest Email
==================
Sends each user with a completed journey 3–5 new Easy issues from their
tracked orgs since yesterday.

Usage:
    python manage.py send_daily_digest
    python manage.py send_daily_digest --dry-run   # preview only

Typical cron: 0 8 * * * (8 AM daily)
"""
import logging
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.core.mail import send_mail
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Send daily digest emails — new Easy issues at tracked orgs"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run", action="store_true",
            help="Print emails to stdout without sending",
        )

    def handle(self, *args, **options):
        from apps.accounts.models import User
        from apps.repo_intel.models import UserJourney, Issue

        dry_run   = options["dry_run"]
        since     = timezone.now() - timedelta(hours=24)
        sent_count = 0
        skip_count = 0

        users = User.objects.filter(
            onboarding_complete=True
        ).prefetch_related("journeys__organization")

        for user in users:
            if not user.email:
                skip_count += 1
                continue

            tracked_orgs = [j.organization_id for j in user.journeys.all()]
            if not tracked_orgs:
                skip_count += 1
                continue

            new_issues = (
                Issue.objects
                .filter(
                    repository__organization_id__in=tracked_orgs,
                    nlp_difficulty="easy",
                    state="open",
                    github_created_at__gte=since,
                )
                .select_related("repository__organization")
                .order_by("difficulty_score")[:5]
            )

            if not new_issues:
                skip_count += 1
                continue

            lines = [
                f"Hi {user.get_short_name() or user.username},\n",
                "Here are new Easy issues at your tracked orgs — pick one and post a comment today:\n",
            ]
            for issue in new_issues:
                org_name = issue.repository.organization.name
                lines.append(
                    f"  [{org_name}] #{issue.number} {issue.title}\n"
                    f"  → {issue.url}\n"
                )

            lines += [
                "\nTip: Reply to review comments within 24 h — that single habit "
                "is what separates selected candidates.\n",
                "— The Mochlos Team\n",
                f"\n{getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')}/issues",
            ]
            body = "".join(lines)

            subject = (
                f"🟢 {len(new_issues)} new Easy issue"
                f"{'s' if len(new_issues) > 1 else ''} at your tracked orgs"
            )

            if dry_run:
                self.stdout.write(f"\n{'='*60}")
                self.stdout.write(f"TO: {user.email}")
                self.stdout.write(f"SUBJECT: {subject}")
                self.stdout.write(body)
            else:
                try:
                    send_mail(
                        subject=subject,
                        message=body,
                        from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@mochlos.dev"),
                        recipient_list=[user.email],
                        fail_silently=False,
                    )
                    sent_count += 1
                    logger.info(f"Digest sent → {user.email} ({len(new_issues)} issues)")
                except Exception as exc:
                    logger.error(f"Failed to send digest to {user.email}: {exc}")
                    skip_count += 1

        mode = "[DRY RUN] " if dry_run else ""
        self.stdout.write(
            self.style.SUCCESS(
                f"{mode}Daily digest done — sent: {sent_count}, skipped: {skip_count}"
            )
        )
