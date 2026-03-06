"""
discover_orgs — Live Program Organization Discovery
=======================================================
Discovers current-year participating organizations dynamically from
GitHub's API without any hardcoded list. Uses:
  1. GitHub topic search  (gsoc-2025, c4gt-2025, etc.)
  2. Community datasets   (nishantwrp/gsoc-organizations for GSoC)
  3. Perennial fallback   (well-known repeat participants)

Usage:
  python manage.py discover_orgs                  # all programs
  python manage.py discover_orgs --program gsoc   # gsoc only
  python manage.py discover_orgs --sync           # discover + sync GitHub data
  python manage.py discover_orgs --sync --limit 20
"""
import logging
from django.core.management.base import BaseCommand
from apps.repo_intel.models import Organization
from apps.repo_intel.services.live_discovery import (
    discover_orgs_for_program,
    PROGRAM_DISCOVERY,
)

logger = logging.getLogger(__name__)


def upsert_org(entry: dict, program: str, stdout=None) -> tuple[Organization, bool]:
    """Create or update an Organization from a discovery entry."""
    gh_org = entry["github_org"]
    name = entry.get("name") or gh_org

    # Try to enrich name/description from GitHub if it's just the slug
    if name == gh_org or not entry.get("description"):
        try:
            import requests
            from django.conf import settings
            token = getattr(settings, "GITHUB_TOKEN", "")
            headers = {"Accept": "application/vnd.github+json"}
            if token:
                headers["Authorization"] = f"Bearer {token}"
            r = requests.get(f"https://api.github.com/orgs/{gh_org}", headers=headers, timeout=8)
            if r.status_code == 200:
                data = r.json()
                name = data.get("name") or name
                entry["description"] = data.get("description") or entry.get("description", "")
                entry["homepage_url"] = data.get("blog") or ""
            elif r.status_code == 404:
                # Try as user
                r2 = requests.get(f"https://api.github.com/users/{gh_org}", headers=headers, timeout=8)
                if r2.status_code == 200:
                    data = r2.json()
                    name = data.get("name") or name
        except Exception:
            pass

    try:
        org, created = Organization.objects.get_or_create(
            github_org__iexact=gh_org,
            defaults={
                "github_org": gh_org,
                "name": name,
                "description": entry.get("description", ""),
                "homepage_url": entry.get("homepage_url", ""),
                "program_tags": [program],
            },
        )
        if not created:
            # Add program tag if not present
            if program not in (org.program_tags or []):
                org.program_tags = list(set((org.program_tags or []) + [program]))
                org.save(update_fields=["program_tags"])
            # Update name/description if better
            changed = False
            if name != org.github_org and name != org.name:
                org.name = name
                changed = True
            if entry.get("description") and not org.description:
                org.description = entry["description"]
                changed = True
            if changed:
                org.save(update_fields=["name", "description"])
        return org, created
    except Exception as e:
        logger.error(f"upsert_org failed for {gh_org}: {e}")
        raise


class Command(BaseCommand):
    help = "Dynamically discover current-year program organizations from GitHub"

    def add_arguments(self, parser):
        parser.add_argument(
            "--program",
            type=str,
            choices=list(PROGRAM_DISCOVERY.keys()),
            help="Discover only this program",
        )
        parser.add_argument(
            "--sync",
            action="store_true",
            default=False,
            help="Also run GitHub data sync after discovery",
        )
        parser.add_argument(
            "--limit",
            type=int,
            default=None,
            help="Max orgs per program for discovery",
        )
        parser.add_argument(
            "--sync-limit",
            type=int,
            default=10,
            help="Max orgs to sync after discovery (default 10)",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            default=False,
            help="Re-discover even if orgs already exist",
        )

    def handle(self, *args, **options):
        programs = (
            [options["program"]] if options["program"]
            else list(PROGRAM_DISCOVERY.keys())
        )
        max_per_program = options["limit"] or 80

        self.stdout.write(self.style.HTTP_INFO(
            f"\n🔭 Live Org Discovery — {', '.join(p.upper() for p in programs)}\n"
            f"   Fetching current-year ({__import__('datetime').datetime.now().year}) "
            f"participating organizations from GitHub…\n"
        ))

        total_created = total_updated = 0

        for program in programs:
            self.stdout.write(
                self.style.HTTP_INFO(f"\n── {program.upper()} ──")
            )
            orgs_data = discover_orgs_for_program(
                program,
                max_orgs=max_per_program,
                use_fallback=True,
            )
            self.stdout.write(f"   Found {len(orgs_data)} organizations to register")

            p_created = p_updated = 0
            for entry in orgs_data:
                try:
                    org, created = upsert_org(entry, program, self.stdout)
                    if created:
                        p_created += 1
                        self.stdout.write(
                            f"  ✦ Created  {org.name} (@{org.github_org})"
                        )
                    else:
                        p_updated += 1
                except Exception as e:
                    self.stdout.write(
                        self.style.ERROR(f"  ✗ Failed {entry.get('github_org')}: {e}")
                    )

            self.stdout.write(
                self.style.SUCCESS(
                    f"  → {p_created} new, {p_updated} existing "
                    f"(total {p_created + p_updated} {program.upper()} orgs)"
                )
            )
            total_created += p_created
            total_updated += p_updated

        # Summary
        self.stdout.write("\n" + "─" * 50)
        self.stdout.write(
            self.style.SUCCESS(
                f"Discovery complete: {total_created} created, {total_updated} updated\n"
                f"Total orgs in DB: {Organization.objects.count()}"
            )
        )
        self.stdout.write(
            "\n💡 Run 'python manage.py sync_orgs --limit 20' to fetch live GitHub metrics"
        )

        # Optional: also run sync
        if options["sync"]:
            sync_limit = options["sync_limit"]
            self.stdout.write(
                self.style.HTTP_INFO(f"\n🚀 Running sync for {sync_limit} orgs…\n")
            )
            from apps.repo_intel.management.commands.sync_orgs import sync_org
            import io
            orgs_to_sync = list(
                Organization.objects.filter(last_synced_at__isnull=True)
                .order_by("?")[:sync_limit]
            )
            synced = failed = 0
            for i, org in enumerate(orgs_to_sync, 1):
                self.stdout.write(f"[{i}/{len(orgs_to_sync)}] ", ending="")
                try:
                    buf = io.StringIO()
                    ok = sync_org(org, buf)
                    if ok:
                        synced += 1
                        self.stdout.write(self.style.SUCCESS(f"✅ {org.name}"))
                    else:
                        failed += 1
                        self.stdout.write(self.style.WARNING(f"⚠️  {org.name} skipped"))
                except Exception as e:
                    failed += 1
                    self.stdout.write(self.style.ERROR(f"❌ {org.name}: {e}"))
            self.stdout.write(f"\nSync done: {synced} synced, {failed} failed")
