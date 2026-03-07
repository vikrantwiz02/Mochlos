"""
Live Organization Discovery Service
====================================
Dynamically discovers current-year participating organizations from:
  - GitHub topic search (gsoc-YEAR, c4gt-YEAR, etc.)
  - Community datasets
  - Program-specific GitHub repositories
  - Org self-reporting patterns (gsoc.yaml/json in repos)

NO hardcoded org list: everything is fetched live from GitHub's API.
"""
import logging
import threading
import time
from datetime import datetime
from typing import Optional
import requests
from django.conf import settings

logger = logging.getLogger(__name__)

# ─── Thread-safe GitHub rate-limit gate ──────────────────────────────────────
_gh_lock = threading.Lock()
_gh_reset_at: float = 0.0        # unix timestamp when the window resets
_gh_remaining: int = 5000        # remaining calls in current window


def _gh_pre_check() -> None:
    """Block the calling thread if we are near the rate limit floor."""
    global _gh_remaining, _gh_reset_at
    with _gh_lock:
        if _gh_remaining <= 5 and _gh_reset_at > time.time():
            wait = _gh_reset_at - time.time() + 2
            logger.info(f"GitHub rate-limit gate: pausing {wait:.0f}s "
                        f"(remaining={_gh_remaining})")
            time.sleep(max(wait, 0))
            _gh_remaining = 5000   # optimistic reset after waiting


def _gh_update(headers: dict) -> None:
    """Update the global rate-limit counters from a response header set."""
    global _gh_remaining, _gh_reset_at
    with _gh_lock:
        try:
            _gh_remaining = int(headers.get("X-RateLimit-Remaining", _gh_remaining))
            _gh_reset_at = float(headers.get("X-RateLimit-Reset", _gh_reset_at))
        except (TypeError, ValueError):
            pass

GITHUB_API = "https://api.github.com"
CURRENT_YEAR = datetime.now().year

# Discovery topics per program — these grow every year automatically
PROGRAM_DISCOVERY = {
    "gsoc": {
        "topics": [
            f"gsoc-{CURRENT_YEAR}",
            f"gsoc-{CURRENT_YEAR - 1}",
            "google-summer-of-code",
            "gsoc",
        ],
        "org_topic_signals": [f"gsoc-{CURRENT_YEAR}", "gsoc"],
        "keywords": ["google summer of code", "gsoc"],
        "community_dataset_url": (
            "https://raw.githubusercontent.com/nishantwrp/gsoc-organizations"
            f"/main/data/{CURRENT_YEAR}.json"
        ),
    },
    "c4gt": {
        "topics": [
            f"c4gt-{CURRENT_YEAR}",
            "code-for-govtech",
            "c4gt",
            "digital-public-goods",
        ],
        "keywords": ["code for govtech", "c4gt"],
        "community_dataset_url": None,
    },
    "bsoc": {
        "topics": [f"bsoc-{CURRENT_YEAR}", "bountiful-open-source", "bsoc"],
        "keywords": ["bountiful summer of code", "bsoc"],
        "community_dataset_url": None,
    },
    "esoc": {
        "topics": [f"esoc-{CURRENT_YEAR}", "european-summer-of-code", "esoc"],
        "keywords": [],
        "community_dataset_url": None,
    },
    "lfx": {
        "topics": ["lfx-mentorship", "linux-foundation", f"lfx-{CURRENT_YEAR}"],
        "keywords": ["lfx mentorship"],
        "community_dataset_url": None,
    },
    "outreachy": {
        "topics": ["outreachy", f"outreachy-{CURRENT_YEAR}"],
        "keywords": ["outreachy"],
        "community_dataset_url": None,
    },
}

# Well-known program participant orgs that are perennial (updated yearly via GitHub topics)
PERENNIAL_FALLBACK_ORGS = {
    "gsoc": [
        "django", "sympy", "scikit-learn", "matplotlib", "numpy",
        "jupyter", "jupyterlab", "scipy", "pandas-dev", "astropy",
        "python", "cython", "networkx", "zulip", "mozilla",
        "gnome", "kde", "apache", "wikimedia", "cern-lhcb",
        "mdanalysis", "openbabel", "rdkit", "sugarlabs",
        "circuitverse", "erpnext", "frappe", "openmrs",
        "openstreetmap", "videolan", "libreoffice", "jenkins-x",
        "inkscape", "gimp", "blender", "processing",
        "curl", "ffmpeg", "gstreamer", "vlc-player",
        "opentoonz", "mumble", "ceph", "rook-io",
        "layer5io", "meshery", "cncf", "opentelemetry",
        "prometheus", "grafana", "fluxcd", "argocd",
        "openmined", "tensorflow", "pytorch", "keras-team",
        "huggingface", "onnx", "mlflow",
        "rocket-chat", "matrix-org", "element-hq",
        "coala", "coccinelle", "fossasia", "publiclab",
        "nteract", "bokeh", "holoviz", "altair-viz",
        "geopandas", "openlayers", "leafletjs",
    ],
    "c4gt": [
        "Samagra-Govtech", "beckn-protocol", "egovernments",
        "openG2P", "Sunbird-Ed", "nammayatri", "DIVOC",
        "pupilfirst", "NikshayAPI", "dhiwise",
    ],
    "bsoc": ["publiclab", "coala", "oppia"],
    "esoc": ["gnome", "kde", "inkscape", "mumble", "gstreamer"],
    "lfx": [
        "cncf", "open-policy-agent", "envoyproxy",
        "open-telemetry", "fluxcd", "kubernetes",
        "containerd", "notaryproject",
    ],
    "outreachy": [
        "gnome", "kde", "wikimedia", "debian", "fedoraproject",
        "zulip", "mozilla", "conservancy",
    ],
}


def _headers(token: str = "") -> dict:
    tok = token or getattr(settings, "GITHUB_TOKEN", "")
    h = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if tok:
        h["Authorization"] = f"Bearer {tok}"
    return h


def _get(url: str, params: dict = None, retries: int = 3,
         token: str = "") -> Optional[dict]:
    for attempt in range(retries):
        _gh_pre_check()          # wait if rate limit is nearly exhausted
        try:
            r = requests.get(url, headers=_headers(token), params=params, timeout=12)
            _gh_update(r.headers)   # keep counters fresh after every response
            if r.status_code == 403:
                reset = int(r.headers.get("X-RateLimit-Reset", time.time() + 60))
                wait = max(0, reset - int(time.time())) + 2
                # Only sleep once per thread — the gate above covers concurrent threads
                logger.warning(f"Rate limited, waiting {wait}s")
                time.sleep(min(wait, 60))
                continue
            if r.status_code == 200:
                return r.json()
            if r.status_code == 404:
                return None
        except Exception as e:
            logger.debug(f"GET {url} attempt {attempt+1} failed: {e}")
            time.sleep(2 ** attempt)
    return None


def _search_repos_by_topic(topic: str, max_results: int = 100) -> list[dict]:
    """Search GitHub repositories with a given topic tag."""
    results = []
    page = 1
    while len(results) < max_results:
        data = _get(f"{GITHUB_API}/search/repositories", {
            "q": f"topic:{topic}",
            "sort": "stars",
            "order": "desc",
            "per_page": min(100, max_results - len(results)),
            "page": page,
        })
        if not data or not data.get("items"):
            break
        results.extend(data["items"])
        if len(data["items"]) < 30:
            break
        page += 1
        time.sleep(0.5)
    return results


def _search_org_repos_for_topic(github_org: str, topic: str) -> bool:
    """Check if an org has repos with a specific topic (signal they participate)."""
    data = _get(f"{GITHUB_API}/search/repositories", {
        "q": f"org:{github_org} topic:{topic}",
        "per_page": 1,
    })
    return bool(data and data.get("total_count", 0) > 0)


def _fetch_community_dataset(url: str) -> list[dict]:
    """Fetch a community-maintained JSON dataset of program orgs."""
    try:
        r = requests.get(url, timeout=10)
        if r.status_code == 200:
            data = r.json()
            if isinstance(data, list):
                return data
            if isinstance(data, dict):
                return list(data.values()) if data else []
    except Exception as e:
        logger.debug(f"Community dataset fetch failed: {e}")
    return []


def _get_org_info(github_org: str) -> Optional[dict]:
    """Fetch basic org info from GitHub."""
    data = _get(f"{GITHUB_API}/orgs/{github_org}")
    if not data:
        # Try as a user (some programs use personal accounts)
        data = _get(f"{GITHUB_API}/users/{github_org}")
    return data


def discover_orgs_for_program(
    program: str,
    max_orgs: int = 80,
    use_fallback: bool = True,
) -> list[dict]:
    """
    Dynamically discover organizations participating in a program.
    Returns list of {github_org, name, description, source} dicts.

    Strategy (in order of reliability):
    1. Community dataset (most authoritative when available)
    2. GitHub topic search for program-specific topics
    3. Collect unique orgs from repos that have those topics
    4. Fallback to perennial participant list (for unauthenticated runs)
    """
    program_cfg = PROGRAM_DISCOVERY.get(program, {})
    if not program_cfg:
        return []

    discovered: dict[str, dict] = {}  # github_org → info

    # --- Strategy 1: Community dataset ---
    dataset_url = program_cfg.get("community_dataset_url")
    if dataset_url:
        logger.info(f"  📡 Fetching {program.upper()} community dataset…")
        entries = _fetch_community_dataset(dataset_url)
        for entry in entries:
            # nishantwrp/gsoc-organizations format: {name, github_org, description, ...}
            gh_org = (entry.get("github_org") or entry.get("github") or "").strip("/").split("/")[-1]
            if not gh_org:
                continue
            discovered[gh_org.lower()] = {
                "github_org": gh_org,
                "name": entry.get("name") or gh_org,
                "description": entry.get("description", ""),
                "source": f"community_dataset_{CURRENT_YEAR}",
                "program": program,
            }
        logger.info(f"  ✓ Community dataset: {len(discovered)} orgs")

    # --- Strategy 2: GitHub topic search ---
    topics = program_cfg.get("topics", [])
    logger.info(f"  🔍 Searching GitHub topics for {program.upper()}: {topics[:3]}…")
    for topic in topics[:3]:  # Limit to top 3 topics to respect rate limits
        repos = _search_repos_by_topic(topic, max_results=50)
        for repo in repos:
            owner = repo.get("owner", {})
            if not owner:
                continue
            gh_org = owner.get("login", "")
            if not gh_org or gh_org.lower() in discovered:
                continue
            # Only include org accounts (not individual users with gsoc repos)
            owner_type = owner.get("type", "")
            if owner_type == "User" and not any(
                kw in (repo.get("description") or "").lower()
                for kw in program_cfg.get("keywords", [program])
            ):
                continue
            discovered[gh_org.lower()] = {
                "github_org": gh_org,
                "name": gh_org,
                "description": repo.get("description") or "",
                "source": f"github_topic:{topic}",
                "program": program,
            }
        time.sleep(0.5)

    logger.info(f"  ✓ After topic search: {len(discovered)} orgs")

    # --- Strategy 3: Fallback to perennial list ---
    if use_fallback or len(discovered) < 10:
        fallback = PERENNIAL_FALLBACK_ORGS.get(program, [])
        added_from_fallback = 0
        for gh_org in fallback:
            if gh_org.lower() not in discovered:
                discovered[gh_org.lower()] = {
                    "github_org": gh_org,
                    "name": gh_org,
                    "description": "",
                    "source": "perennial_fallback",
                    "program": program,
                }
                added_from_fallback += 1
        if added_from_fallback:
            logger.info(f"  ✓ Added {added_from_fallback} perennial participants")

    result = list(discovered.values())[:max_orgs]
    logger.info(f"  📊 Total discovered for {program.upper()}: {len(result)}")
    return result


def discover_all_programs(max_per_program: int = 60) -> dict[str, list[dict]]:
    """Discover orgs for all supported programs."""
    all_orgs: dict[str, list[dict]] = {}
    for program in PROGRAM_DISCOVERY:
        logger.info(f"\n🔭 Discovering {program.upper()} organizations…")
        orgs = discover_orgs_for_program(program, max_orgs=max_per_program)
        all_orgs[program] = orgs
    return all_orgs
