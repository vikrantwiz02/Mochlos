"""Unit tests for core Mochlos services.

These tests run on pure Python logic (no DB, no external APIs).
The gantt_generator lives in apps.proposal.services, NOT apps.repo_intel.services.
"""
import pytest
from apps.repo_intel.services.bus_factor import calculate as calc_bf
from apps.repo_intel.services.mri_calculator import calculate as calc_mri
from apps.repo_intel.services.nlp_issue_filter import analyze_issue
from apps.repo_intel.services.goldilocks import compute_goldilocks_score
from apps.proposal.services.gantt_generator import generate_gantt


# ── Bus Factor Tests ──────────────────────────────────────────────────────────
class TestBusFactor:
    def _make_stats(self, contributions: dict[str, int]) -> list[dict]:
        """Build fake contributor stats payload."""
        result = []
        for login, total_commits in contributions.items():
            # Spread commits over 52 weeks equally
            per_week = total_commits // 52
            weeks = [{"w": i * 604800, "a": 0, "d": 0, "c": per_week} for i in range(52)]
            result.append({"author": {"login": login}, "total": total_commits, "weeks": weeks})
        return result

    def test_high_risk_single_contributor(self):
        stats = self._make_stats({"alice": 950, "bob": 30, "carol": 20})
        result = calc_bf(stats)
        assert result.flag == "high_risk"
        assert result.score < 30

    def test_safe_distributed_contributions(self):
        # Need N≥5 contributors to each own >50% combined for "safe" flag.
        # With 10 equal contributors, each owns 10% → need top-5 to reach 50%.
        # top_n = 5 → not < 5 → "safe"
        stats = self._make_stats({
            f"dev{i}": 100 for i in range(10)
        })
        result = calc_bf(stats)
        assert result.flag == "safe", (
            f"Expected 'safe' with 10 equal contributors but got '{result.flag}' "
            f"(top_n={result.top_n})"
        )
        assert result.score >= 80

    def test_medium_risk(self):
        # 6 equal contributors → top-3 own ≈50% → medium
        stats = self._make_stats({"a": 200, "b": 200, "c": 200, "d": 200, "e": 200, "f": 200})
        result = calc_bf(stats)
        assert result.flag == "medium"

    def test_empty_stats(self):
        result = calc_bf([])
        assert result.flag == "unknown"
        assert result.score == 0.0


# ── MRI Tests ─────────────────────────────────────────────────────────────────
class TestMRI:
    def _make_pr(self, created_at: str, first_response: str) -> dict:
        return {
            "createdAt": created_at,
            "reviews": {"nodes": [{"createdAt": first_response}]},
            "comments": {"nodes": []},
        }

    def test_excellent_mri(self):
        prs = [
            self._make_pr("2025-01-01T10:00:00Z", "2025-01-01T14:00:00Z"),  # 4h
            self._make_pr("2025-01-02T10:00:00Z", "2025-01-02T18:00:00Z"),  # 8h
        ]
        result = calc_mri(prs)
        assert result.avg_hours <= 12
        assert result.rating == "excellent"

    def test_poor_mri(self):
        prs = [
            self._make_pr("2025-01-01T10:00:00Z", "2025-01-10T10:00:00Z"),  # 216h
        ]
        result = calc_mri(prs)
        assert result.avg_hours > 120
        assert result.rating == "poor"

    def test_empty_prs(self):
        result = calc_mri([])
        assert result.sample_size == 0
        assert result.avg_hours == 0.0


# ── NLP Issue Filter Tests ────────────────────────────────────────────────────
class TestNLPFilter:
    def test_flags_refactor_as_anti_gfi(self):
        result = analyze_issue(
            "Refactor the authentication module architecture",
            "This requires a major architecture refactor and breaking change.",
            [],
        )
        assert result.score > 75
        assert result.label in ("hard", "anti_gfi")

    def test_documentation_is_easy(self):
        result = analyze_issue(
            "Fix typo in README documentation",
            "Good first issue! Small spelling fix needed.",
            ["good first issue", "documentation"],
        )
        assert result.score < 35
        assert result.label == "easy"


# ── Gantt Generator Tests ─────────────────────────────────────────────────────
class TestGanttGenerator:
    def test_175h_default_generates_tasks(self):
        chart = generate_gantt("175h", [])
        assert chart["total_hours"] == 175
        assert chart["working_weeks"] > 0
        assert len(chart["tasks"]) > 0

    def test_350h_default_generates_tasks(self):
        chart = generate_gantt("350h", [])
        assert chart["total_hours"] == 350
        assert chart["working_weeks"] > 0
        assert len(chart["tasks"]) > len(generate_gantt("175h", [])["tasks"])

    def test_dependency_ordering(self):
        deliverables = [
            {"title": "DB Schema", "hours_estimate": 20, "depends_on": []},
            {"title": "API", "hours_estimate": 40, "depends_on": [0]},
            {"title": "Frontend", "hours_estimate": 40, "depends_on": [1]},
        ]
        chart = generate_gantt("350h", deliverables)
        tasks = {t["id"]: t for t in chart["tasks"]}
        # API must start after DB Schema ends
        assert tasks[1]["start_week"] >= tasks[0]["end_week"]
        # Frontend must start after API ends
        assert tasks[2]["start_week"] >= tasks[1]["end_week"]

    def test_gantt_summary_keys_present(self):
        chart = generate_gantt("175h", [])
        for key in ("total_hours", "total_weeks", "working_weeks", "phases", "tasks", "summary"):
            assert key in chart, f"Missing key: {key}"

    def test_phases_contain_community_bonding(self):
        chart = generate_gantt("175h", [])
        phase_titles = [p["title"] for p in chart.get("phases", [])]
        assert any("Community Bonding" in t for t in phase_titles)


# ── Goldilocks Score Tests ────────────────────────────────────────────────────
class TestGoldilocksScore:
    def test_perfect_score(self):
        score = compute_goldilocks_score(
            bus_factor_score=100.0,
            avg_mri_hours=0.0,
            heatmap_hot_dirs=10,
        )
        assert score == 100.0

    def test_zero_score(self):
        # bus_factor=0, mri=200h (capped), heatmap=0
        score = compute_goldilocks_score(0.0, 200.0, 0)
        assert score == 0.0

    def test_weighting(self):
        # Only bus factor contributes (40%)
        score_bf = compute_goldilocks_score(100.0, 200.0, 0)
        assert abs(score_bf - 40.0) < 0.1

        # Only MRI contributes (40%), at 0 hours → mri_score=100
        score_mri = compute_goldilocks_score(0.0, 0.0, 0)
        assert abs(score_mri - 40.0) < 0.1

        # Only heatmap contributes (20%), 10 dirs → 100% heatmap
        score_hm = compute_goldilocks_score(0.0, 200.0, 10)
        assert abs(score_hm - 20.0) < 0.1


# ── Contribution Validation Logic Tests ──────────────────────────────────────
class TestContributionValidation:
    """Test the regex-based git flow validation used in ContributionSessionViewSet."""

    import re as _re
    COMMIT_RE = _re.compile(
        r"^(feat|fix|docs|chore|refactor|test|style|ci|perf)(\(\w[\w-]*\))?:\s.+"
    )
    BRANCH_RE = _re.compile(r"^(gsoc|bsoc|esoc|c4gt)\d{2}/issue-\d+/[\w-]+$")

    def _commit_ok(self, msg: str) -> bool:
        return bool(self.COMMIT_RE.match(msg))

    def _branch_ok(self, name: str) -> bool:
        return bool(self.BRANCH_RE.match(name))

    # Commit tests
    def test_valid_feat_commit(self):
        assert self._commit_ok("feat: add login page")

    def test_valid_scoped_commit(self):
        assert self._commit_ok("fix(auth): fix null token error")

    def test_invalid_commit_no_type(self):
        assert not self._commit_ok("add login page")

    def test_invalid_commit_uppercase_type(self):
        assert not self._commit_ok("Feat: add page")

    def test_invalid_commit_missing_colon(self):
        assert not self._commit_ok("feat add page")

    def test_invalid_commit_empty(self):
        assert not self._commit_ok("")

    # Branch tests
    def test_valid_gsoc_branch(self):
        assert self._branch_ok("gsoc26/issue-42/alice")

    def test_valid_c4gt_branch(self):
        assert self._branch_ok("c4gt26/issue-100/vikrant-sharma")

    def test_invalid_branch_no_year(self):
        assert not self._branch_ok("gsoc/issue-42/alice")

    def test_invalid_branch_no_issue(self):
        assert not self._branch_ok("gsoc26/alice")

    def test_invalid_branch_wrong_program(self):
        assert not self._branch_ok("gsoc26/issue-42/alice/extra")


# ── Fernet Token Encryption Tests ────────────────────────────────────────────
class TestFernetEncryption:
    """Test that github_token is correctly encrypted/decrypted on the User model."""

    @pytest.mark.django_db
    def test_token_roundtrip(self, user_factory):
        user = user_factory()
        user.github_token = "ghp_SuperSecretToken12345"
        user.save()

        # Reload from DB
        from django.contrib.auth import get_user_model
        User = get_user_model()
        refreshed = User.objects.get(pk=user.pk)

        # Property should decrypt back to original
        assert refreshed.github_token == "ghp_SuperSecretToken12345"
        # Raw DB field must NOT equal the plaintext
        assert refreshed._github_token != "ghp_SuperSecretToken12345"

    @pytest.mark.django_db
    def test_empty_token_stays_empty(self, user_factory):
        user = user_factory()
        user.github_token = ""
        user.save()

        from django.contrib.auth import get_user_model
        User = get_user_model()
        refreshed = User.objects.get(pk=user.pk)
        assert refreshed.github_token == ""


# ── API Integration Tests ─────────────────────────────────────────────────────
class TestAuthAPI:
    """Integration tests for the auth REST endpoints."""

    @pytest.mark.django_db
    def test_register_creates_user(self, api_client):
        resp = api_client.post("/api/auth/register/", {
            "username": "newuser",
            "email": "new@example.com",
            "password": "securePass123!",
            "password2": "securePass123!",
        }, format="json")
        assert resp.status_code == 201, resp.data

    @pytest.mark.django_db
    def test_register_password_mismatch(self, api_client):
        resp = api_client.post("/api/auth/register/", {
            "username": "newuser",
            "email": "new@example.com",
            "password": "securePass123!",
            "password2": "differentPass!",
        }, format="json")
        assert resp.status_code == 400

    @pytest.mark.django_db
    def test_login_returns_tokens(self, api_client, user_factory):
        user_factory(username="loginuser", password="securePass123!")
        resp = api_client.post("/api/auth/login/", {
            "username": "loginuser",
            "password": "securePass123!",
        }, format="json")
        assert resp.status_code == 200, resp.data
        assert "access" in resp.data
        assert "refresh" in resp.data

    @pytest.mark.django_db
    def test_profile_requires_auth(self, api_client):
        resp = api_client.get("/api/auth/profile/")
        assert resp.status_code == 401

    @pytest.mark.django_db
    def test_profile_returns_user_data(self, auth_api_client):
        client, user = auth_api_client
        resp = client.get("/api/auth/profile/")
        assert resp.status_code == 200
        assert resp.data["username"] == user.username

