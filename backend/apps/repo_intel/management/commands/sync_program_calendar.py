"""
python manage.py sync_program_calendar [--year YYYY] [--dry-run] [--program CODE]

Single source of truth for all program application dates.
NO dates are hardcoded anywhere else in the codebase.

Structural config (code, name, website) lives in KNOWN_PROGRAMS below — that is
schema, not data. Only open/close dates are fetched live from official sources.

Fetch strategy:
  gsoc      → nicedoc/gsoc community JSON → summerofcode.withgoogle.com API → HTML scrape
  outreachy → outreachy.org/api/v1/round/
  lfx       → LFX mentorship terms API → HTML scrape
  c4gt      → codeforgovtech.in HTML scrape
  bsoc      → bsoc.io HTML scrape
  esoc      → esoc.eu HTML scrape

When a live source cannot be reached → placeholder row with null dates is created so
admins can fill dates at /admin/repo_intel/programcalendar/ without code changes.
"""
import re
import logging
from datetime import datetime

from django.core.management.base import BaseCommand
from django.utils import timezone

logger = logging.getLogger(__name__)

# ── Structural config (zero dates here — only codes/names/websites) ───────────
KNOWN_PROGRAMS = {
    "gsoc":      {"name": "Google Summer of Code",   "source_url": "https://developers.google.com/open-source/gsoc/timeline"},
    "outreachy": {"name": "Outreachy",               "source_url": "https://www.outreachy.org/"},
    "lfx":       {"name": "LFX Mentorship",          "source_url": "https://github.com/cncf/mentoring/tree/main/programs/lfx-mentorship"},
    "c4gt":      {"name": "Code for GovTech",        "source_url": "https://www.codeforgovtech.in/"},
    "bsoc":      {"name": "Brave Summer of Code",    "source_url": "https://bsoc.io/"},
    "esoc":      {"name": "European Summer of Code", "source_url": "https://esoc.eu/"},
}

# ── Helpers ───────────────────────────────────────────────────────────────────

_MONTH_PAT = (
    r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r"\s+\d{1,2},?\s*\d{4}\b"
)


def _get(url, extra_headers=None, **kwargs):
    """Thin wrapper around requests.get() with a default User-Agent.
    Use extra_headers={} to merge additional headers without the duplicate-keyword crash."""
    try:
        import requests
        h = {"User-Agent": "Mochlos/1.0"}
        if extra_headers:
            h.update(extra_headers)
        return requests.get(url, timeout=10, headers=h, **kwargs)
    except Exception as e:
        logger.debug("GET %s failed: %s", url, e)
        return None


def _parse_iso(s):
    try:
        return datetime.fromisoformat(s[:10]).date()
    except Exception:
        return None


def _parse_human(s):
    s = s.strip().rstrip(".")
    for fmt in ("%B %d, %Y", "%B %d %Y", "%b %d, %Y", "%b %d %Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    return None


# ── Per-program fetchers ───────────────────────────────────────────────────────

def _fetch_gsoc(year):
    # 1. nicedoc/gsoc community JSON (most reliable machine-readable source)
    r = _get(f"https://raw.githubusercontent.com/nicedoc/gsoc/main/timeline/{year}.json")
    if r and r.ok:
        try:
            d = r.json()
            od = _parse_iso(d.get("contributor_application_open") or d.get("apps_open") or "")
            cd = _parse_iso(d.get("contributor_application_close") or d.get("apps_close") or "")
            if od and cd:
                return od, cd
        except Exception:
            pass

    # 2. summerofcode.withgoogle.com JSON API
    r = _get(
        "https://summerofcode.withgoogle.com/api/program/current",
        extra_headers={"Accept": "application/json"},
    )
    if r and r.ok:
        try:
            d = r.json()
            for ok, ck in [
                ("contributorApplicationOpenAt",  "contributorApplicationCloseAt"),
                ("studentApplicationsOpenAt",     "studentApplicationsCloseAt"),
                ("applicationsOpenAt",            "applicationsCloseAt"),
            ]:
                if ok in d and ck in d:
                    od = _parse_iso(d[ok])
                    cd = _parse_iso(d[ck])
                    if od and cd:
                        return od, cd
        except Exception:
            pass

    # 3. developers.google.com HTML timeline — try multiple scrape strategies
    r = _get("https://developers.google.com/open-source/gsoc/timeline")
    if r and r.ok:
        text = r.text
        lines = re.split(r"\n+", text)
        open_d = close_d = None

        # Strategy A: look for lines with open/close keywords near a date
        for i, line in enumerate(lines):
            ll = line.lower()
            keywords_open  = ("contributor application" in ll and "open" in ll) or ("application opens" in ll)
            keywords_close = ("contributor application" in ll and ("close" in ll or "deadline" in ll)) or ("application closes" in ll) or ("application deadline" in ll)
            if keywords_open or keywords_close:
                ctx = " ".join(lines[max(0, i-1):i + 5])
                m = re.search(_MONTH_PAT, ctx, re.IGNORECASE)
                if m:
                    d = _parse_human(m.group(0))
                    if d and d.year == year:
                        if keywords_open and not open_d:
                            open_d = d
                        elif keywords_close and not close_d:
                            close_d = d

        if open_d and close_d:
            return open_d, close_d

        # Strategy B: collect all year-matching dates, first two are likely open/close
        all_dates = sorted(set(
            d for d in (_parse_human(s) for s in re.findall(_MONTH_PAT, text, re.IGNORECASE))
            if d and d.year == year
        ))
        if len(all_dates) >= 2:
            # Heuristic: contributor application window is typically ~2 weeks
            for i in range(len(all_dates) - 1):
                gap = (all_dates[i + 1] - all_dates[i]).days
                if 7 <= gap <= 60:  # application windows are typically 1-8 weeks
                    return all_dates[i], all_dates[i + 1]
            return all_dates[0], all_dates[1]

    return None, None


def _fetch_outreachy(year):
    # Try multiple known Outreachy API endpoints
    for api_url in [
        "https://www.outreachy.org/api/v1/round/",
        "https://www.outreachy.org/api/v1/round",
        f"https://www.outreachy.org/api/v1/round/?format=json&year={year}",
    ]:
        r = _get(api_url, extra_headers={"Accept": "application/json"})
        if r and r.ok:
            try:
                body = r.json()
                rounds = body.get("results", []) if isinstance(body, dict) else body
                for rnd in sorted(rounds, key=lambda x: x.get("initial_application_close", ""), reverse=True):
                    close_s = rnd.get("initial_application_close", "")
                    open_s  = rnd.get("initial_application_open", "")
                    if str(year) in (close_s or open_s or "") and open_s:
                        od = _parse_iso(open_s)
                        cd = _parse_iso(close_s)
                        if od and cd:
                            return od, cd
            except Exception:
                pass

    # Fallback: scrape the Outreachy homepage — find a compact date cluster (≤45 days)
    # near 'application' keywords to distinguish app window from internship period.
    r = _get("https://www.outreachy.org/")
    if r and r.ok:
        text = r.text
        all_items = []  # (date, context_str)
        for m in re.finditer(_MONTH_PAT, text, re.IGNORECASE):
            d = _parse_human(m.group(0))
            if d and d.year == year:
                ctx = text[max(0, m.start() - 300): m.end() + 300].lower()
                all_items.append((d, ctx))

        # De-duplicate by date, keep richest context
        seen = {}
        for d, ctx in all_items:
            if d not in seen:
                seen[d] = ctx
        all_d = sorted(seen.keys())

        # Prefer a compact window (≤45 days) with application-related context
        for i in range(len(all_d)):
            for j in range(i + 1, min(i + 6, len(all_d))):
                span = (all_d[j] - all_d[i]).days
                if span <= 45:
                    ctx_i = seen[all_d[i]]
                    ctx_j = seen[all_d[j]]
                    if any(kw in ctx_i or kw in ctx_j
                           for kw in ("application", "apply", "initial", "deadline")):
                        return all_d[i], all_d[j]

        # Last resort: first consecutive pair within 45 days
        for i in range(len(all_d) - 1):
            if (all_d[i + 1] - all_d[i]).days <= 45:
                return all_d[i], all_d[i + 1]

    return None, None


def _fetch_lfx(year):
    """
    Fetch LFX Mentorship application dates from the CNCF mentoring GitHub repo.
    Terms follow the pattern: programs/lfx-mentorship/{year}/{term}-{month}-{month}/README.md
    We look for the "Mentee Applications Open: {date_open} – {date_close}" row.
    """
    # List term directories for the given year
    api_url = f"https://api.github.com/repos/cncf/mentoring/contents/programs/lfx-mentorship/{year}"
    r = _get(api_url, extra_headers={"Accept": "application/vnd.github.v3+json"})
    if r and r.ok:
        try:
            items = r.json()
            term_dirs = [x["name"] for x in items if x["type"] == "dir"]
        except Exception:
            term_dirs = []
    else:
        # Fall back to known term structure if API rate-limited
        term_dirs = ["01-Mar-May", "02-Jun-Aug", "03-Sep-Nov"]

    from datetime import date as _date
    today = _date.today()
    best_open = best_close = None

    for term_dir in sorted(term_dirs):
        readme_url = f"https://raw.githubusercontent.com/cncf/mentoring/main/programs/lfx-mentorship/{year}/{term_dir}/README.md"
        r2 = _get(readme_url)
        if not (r2 and r2.ok):
            continue
        text = r2.text
        # Find the "Mentee Applications Open" table row
        for line in text.split("\n"):
            if "mentee applications open" in line.lower() or "applications open" in line.lower():
                # LFX README format: "Month DD – Day, Month DD, YEAR"
                # _MONTH_PAT requires a year so only the close date matches it.
                # Use a looser pattern to also capture "Month DD" without a year.
                PARTIAL = (
                    r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|"
                    r"Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|"
                    r"Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s*\d{4})?\b"
                )
                parts = re.findall(PARTIAL, line, re.IGNORECASE)
                parsed_parts = []
                for p in parts:
                    d = _parse_human(p)
                    if not d:
                        # No year attached — append the current year and retry
                        p_with_year = re.sub(r'(\d{1,2})\s*$', rf'\1, {year}', p.strip())
                        d = _parse_human(p_with_year)
                    if d:
                        parsed_parts.append(d)
                if len(parsed_parts) >= 2:
                    od, cd = parsed_parts[0], parsed_parts[-1]
                    if od.year == year or cd.year == year:
                        if best_close is None or cd >= today:
                            best_open, best_close = od, cd
                        break

    if best_open and best_close:
        return best_open, best_close
    return None, None


def _fetch_by_scrape(url, year):
    """Generic page scrape: find the first two date mentions in the target year."""
    r = _get(url)
    if r and r.ok:
        dates = re.findall(_MONTH_PAT, r.text, re.IGNORECASE)
        parsed = sorted(set(d for d in (_parse_human(s) for s in dates) if d and d.year == year))
        if len(parsed) >= 2:
            return parsed[0], parsed[-1]
    return None, None


FETCHERS = {
    "gsoc":      _fetch_gsoc,
    "outreachy": _fetch_outreachy,
    "lfx":       _fetch_lfx,
    "c4gt":      lambda y: _fetch_by_scrape("https://www.codeforgovtech.in/", y),
    "bsoc":      lambda y: _fetch_by_scrape("https://bsoc.io/", y),
    "esoc":      lambda y: _fetch_by_scrape("https://esoc.eu/", y),
}

# ── Command ───────────────────────────────────────────────────────────────────


class Command(BaseCommand):
    help = (
        "Fetch program open/close dates from official live sources and upsert "
        "into ProgramCalendar. Run post-deploy and on a weekly cron."
    )

    def add_arguments(self, parser):
        parser.add_argument("--year",    type=int, default=datetime.now().year)
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--program", type=str, default="",
                            help="Sync a single program only, e.g. --program gsoc")

    def handle(self, *args, **options):
        from apps.repo_intel.models import ProgramCalendar

        year    = options["year"]
        dry_run = options["dry_run"]
        only    = options["program"].lower() if options["program"] else None
        now     = timezone.now()
        codes   = [only] if only else list(KNOWN_PROGRAMS.keys())

        self.stdout.write(self.style.MIGRATE_HEADING(
            f"\nSync program calendar  year={year}"
            + (" [DRY RUN]" if dry_run else "")
            + (f"  program={only}" if only else "")
        ))

        updated = skipped = errors = 0

        for code in codes:
            meta    = KNOWN_PROGRAMS.get(code)
            fetcher = FETCHERS.get(code)
            if not meta:
                self.stdout.write(self.style.WARNING(f"  {code:12} unknown — skipped"))
                skipped += 1
                continue

            self.stdout.write(f"  {code:12}", ending="  ")
            od = cd = None

            if fetcher:
                try:
                    od, cd = fetcher(year)
                except Exception as e:
                    self.stdout.write(self.style.ERROR(f"ERROR: {e}"))
                    errors += 1
                    if not dry_run:
                        ProgramCalendar.objects.get_or_create(
                            code=code,
                            defaults={"name": meta["name"], "source_url": meta["source_url"]},
                        )
                    continue

            if od and cd:
                self.stdout.write(self.style.SUCCESS(f"open={od}  close={cd}"))
                if not dry_run:
                    ProgramCalendar.objects.update_or_create(
                        code=code,
                        defaults={
                            "name": meta["name"], "source_url": meta["source_url"],
                            "year": year, "apps_open": od, "apps_close": cd,
                            "active": True, "last_synced_at": now,
                        },
                    )
                updated += 1
            else:
                self.stdout.write(self.style.WARNING(
                    "no live date found — edit at /admin/repo_intel/programcalendar/"))
                skipped += 1
                if not dry_run:
                    # Ensure a placeholder row exists so admin can fill dates manually
                    ProgramCalendar.objects.get_or_create(
                        code=code,
                        defaults={"name": meta["name"], "source_url": meta["source_url"], "active": True},
                    )

        self.stdout.write("")
        parts = [self.style.SUCCESS(f"{updated} updated"), f"{skipped} skipped"]
        if errors:
            parts.append(self.style.ERROR(f"{errors} errors"))
        self.stdout.write("Done — " + ", ".join(parts))
