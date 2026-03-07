from django.db.models import Q, Avg
from rest_framework import viewsets, status, views
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
import threading
from datetime import datetime

from .models import Organization, Repository, Issue, UserJourney, ProgramCalendar
from .serializers import (
    OrganizationListSerializer,
    OrganizationDetailSerializer,
    IssueSerializer,
)
from .tasks import analyze_organization, sync_issues_for_repo
from .services.context_provider import generate_issue_context

PROGRAM_META = {
    "gsoc": {
        "code": "gsoc",
        "label": "Google Summer of Code",
        "short": "GSoC",
        "description": "Annual open-source internship program sponsored by Google. Students contribute to open-source projects over a 12-22 week period.",
        "stipend": "$1,500–$6,600 USD",
        "duration": "12–22 weeks",
        "eligibility": "18+ years, any nationality",
        "color": "blue",
        "website": "https://summerofcode.withgoogle.com/",
    },
    "c4gt": {
        "code": "c4gt",
        "label": "Code for GovTech",
        "short": "C4GT",
        "description": "India's flagship open-source program focused on digital public goods and government technology. Build real-world impact.",
        "stipend": "₹80,000 INR (~$960)",
        "duration": "3 months",
        "eligibility": "Indian citizens, students/professionals",
        "color": "green",
        "website": "https://www.codeforgovtech.in/",
    },
    "bsoc": {
        "code": "bsoc",
        "label": "Brave Summer of Code",
        "short": "BSoC",
        "description": "Community-driven open-source fellowship supporting contributors who want to make significant open-source contributions.",
        "stipend": "Varies by project",
        "duration": "3 months",
        "eligibility": "Open to all",
        "color": "purple",
        "website": "https://bsoc.io/",
    },
    "esoc": {
        "code": "esoc",
        "label": "European Summer of Code",
        "short": "ESoC",
        "description": "European open-source initiative supporting contributors working on projects with European origins and global impact.",
        "stipend": "€2,000–€4,000",
        "duration": "3 months",
        "eligibility": "EU/international students",
        "color": "orange",
        "website": "https://esoc.eu/",
    },
}


class OrganizationViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET  /api/repo-intel/organizations/        – Ranked discovery list
    GET  /api/repo-intel/organizations/{id}/   – Detail with heatmap
    POST /api/repo-intel/organizations/{id}/analyze/ – Trigger re-analysis
    """
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["bus_factor_flag"]          # program_tags is JSONField — use SearchFilter instead
    search_fields = ["name", "github_org"]          # JSONField arrays not compatible with icontains lookup
    ordering_fields = ["goldilocks_score", "avg_mri_hours", "bus_factor_score"]
    ordering = ["-goldilocks_score"]

    def get_queryset(self):
        user = self.request.user
        qs = Organization.objects.prefetch_related("repositories")
        # For detail/action views return full queryset so valid IDs never 404
        if self.action in ("retrieve", "analyze", "heatmap", "roadmap"):
            return qs
        # List view: soft-match stacks (falls back to all if no match)
        if stacks := user.preferred_stacks:
            q = Q()
            for stack in stacks:
                q |= Q(tech_tags__contains=[stack])
            qs_matched = qs.filter(q)
            if qs_matched.exists():
                qs = qs_matched
        # Program filter: ?program=gsoc
        program = self.request.query_params.get("program")
        if program:
            qs = qs.filter(program_tags__contains=[program])
        return qs

    def get_serializer_class(self):
        if self.action == "retrieve":
            return OrganizationDetailSerializer
        return OrganizationListSerializer

    @action(detail=True, methods=["post"])
    def analyze(self, request, pk=None):
        """Trigger async re-analysis of this organization."""
        org = self.get_object()
        analyze_organization.delay(str(org.id))
        return Response({"message": f"Analysis queued for {org.name}"})

    @action(detail=True, methods=["get"])
    def heatmap(self, request, pk=None):
        """Return success heatmap for an organization."""
        org = self.get_object()
        return Response({
            "github_org": org.github_org,
            "heatmap": org.success_heatmap,
        })


class IssueViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/repo-intel/issues/            – Filtered GFI 2.0 list
    GET /api/repo-intel/issues/{id}/       – Issue detail
    POST /api/repo-intel/issues/{id}/context/ – Generate LLM context summary
    """
    serializer_class = IssueSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["nlp_difficulty", "has_gfi_label", "state"]
    search_fields = ["title", "repository__organization__name"]    # JSONField arrays (tech_tags, labels) not safe for icontains
    ordering_fields = ["difficulty_score", "github_created_at"]
    ordering = ["difficulty_score"]

    def get_queryset(self):
        qs = Issue.objects.select_related("repository__organization")
        user = self.request.user
        # Exclude anti-GFI by default unless explicitly requested
        if self.request.query_params.get("include_hard") != "true":
            qs = qs.exclude(nlp_difficulty="anti_gfi")
        # If user has stacks, try soft-match first; if empty fall back to all
        if stacks := (user.preferred_stacks or []):
            q = Q()
            for stack in stacks:
                # Match on issue tech_tags OR on parent org tech_tags (broader)
                q |= Q(tech_tags__contains=[stack.lower()])
                q |= Q(repository__organization__tech_tags__contains=[stack.lower()])
            qs_matched = qs.filter(q)
            if qs_matched.exists():
                qs = qs_matched
            # else fall through — show all issues so page is never empty
        return qs

    @action(detail=True, methods=["post"])
    def context(self, request, pk=None):
        """
        Generate LLM-powered context summary for an issue.
        Returns relevant files + natural language summary.
        """
        issue = self.get_object()
        if issue.context_summary:
            return Response({
                "context_summary": issue.context_summary,
                "relevant_files": issue.relevant_files,
                "cached": True,
            })

        result = generate_issue_context(issue)
        issue.context_summary = result["summary"]
        issue.relevant_files = result["relevant_files"]
        issue.save(update_fields=["context_summary", "relevant_files"])
        return Response({**result, "cached": False})


class ProgramsView(views.APIView):
    """GET /api/repo-intel/programs/ — list programs with live org/issue counts."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        result = []
        for code, meta in PROGRAM_META.items():
            org_count = Organization.objects.filter(program_tags__contains=[code]).count()
            issue_count = Issue.objects.filter(
                repository__organization__program_tags__contains=[code]
            ).count()
            result.append({**meta, "org_count": org_count, "issue_count": issue_count})
        return Response(result)


class PlatformStatsView(views.APIView):
    """GET /api/repo-intel/stats/ — platform-wide stats."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        total_orgs = Organization.objects.count()
        total_repos = Repository.objects.count()
        total_issues = Issue.objects.count()
        easy_issues = Issue.objects.filter(nlp_difficulty="easy").count()
        gfi_issues = Issue.objects.filter(has_gfi_label=True).count()
        synced_orgs = Organization.objects.exclude(last_synced_at=None).count()
        # Average only over orgs that have been scored (goldilocks > 0)
        avg_score = (
            Organization.objects.filter(goldilocks_score__gt=0)
            .aggregate(a=Avg("goldilocks_score"))["a"] or 0
        )
        top_org = (
            Organization.objects.order_by("-goldilocks_score").values("name", "github_org").first()
        )
        programs = {}
        for code in PROGRAM_META:
            oc = Organization.objects.filter(program_tags__contains=[code]).count()
            ic = Issue.objects.filter(
                repository__organization__program_tags__contains=[code]
            ).count()
            programs[code] = {"org_count": oc, "issue_count": ic}
        return Response({
            "total_orgs": total_orgs,
            "total_repos": total_repos,
            "total_issues": total_issues,
            "easy_issues": easy_issues,
            "gfi_issues": gfi_issues,
            "synced_orgs": synced_orgs,
            "avg_goldilocks_score": round(avg_score, 1),
            "top_org": top_org,
            "programs": programs,
        })


class AdminSyncView(views.APIView):
    """POST /api/repo-intel/admin/sync/ — trigger live GitHub sync."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from .management.commands.sync_orgs import sync_org
        org_id = request.data.get("org_id")
        sync_all = request.data.get("all", False)

        if org_id:
            try:
                org = Organization.objects.get(id=org_id)
            except Organization.DoesNotExist:
                return Response({"error": "Organization not found"}, status=status.HTTP_404_NOT_FOUND)
            orgs_to_sync = [org]
        elif sync_all:
            orgs_to_sync = list(Organization.objects.all().order_by("-goldilocks_score")[:20])
        else:
            return Response({"error": "Provide org_id or all=true"}, status=status.HTTP_400_BAD_REQUEST)

        def _run():
            import io
            buf = io.StringIO()
            for org in orgs_to_sync:
                try:
                    sync_org(org, buf)
                except Exception as exc:
                    buf.write(f"[ERROR] {org.github_org}: {exc}\n")

        thread = threading.Thread(target=_run, daemon=True)
        thread.start()
        return Response({
            "message": f"Sync started for {len(orgs_to_sync)} organization(s). Refresh in ~30s.",
            "count": len(orgs_to_sync),
        })


class AdminDiscoverView(views.APIView):
    """POST /api/repo-intel/admin/discover/ — trigger live org discovery from GitHub."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        program = request.data.get("program")  # optional: specific program
        sync_after = request.data.get("sync", False)
        sync_limit = int(request.data.get("sync_limit", 10))

        def _run():
            from .services.live_discovery import (
                discover_orgs_for_program,
                PROGRAM_DISCOVERY,
            )
            from .management.commands.discover_orgs import upsert_org
            import io
            programs = [program] if program else list(PROGRAM_DISCOVERY.keys())
            for prog in programs:
                orgs_data = discover_orgs_for_program(prog, max_orgs=80)
                for entry in orgs_data:
                    try:
                        upsert_org(entry, prog)
                    except Exception:
                        pass
            if sync_after:
                from .management.commands.sync_orgs import sync_org
                buf = io.StringIO()
                orgs_to_sync = list(
                    Organization.objects.filter(last_synced_at__isnull=True)
                    .order_by("?")[:sync_limit]
                )
                for org in orgs_to_sync:
                    try:
                        sync_org(org, buf)
                    except Exception:
                        pass

        thread = threading.Thread(target=_run, daemon=True)
        thread.start()
        program_label = program.upper() if program else "all programs"
        return Response({
            "message": f"Live discovery started for {program_label}. New orgs will appear in ~60s.",
            "sync_enabled": sync_after,
        })


def _build_roadmap(org: Organization, user_stacks: list[str]) -> list[dict]:
    """
    Build a personalized 4-phase contribution roadmap for an organization.
    Returns a list of phases each with actionable steps.
    """
    # Compute skill overlap
    org_stacks = [t.lower() for t in (org.tech_tags or [])]
    user_stacks_lower = [s.lower() for s in (user_stacks or [])]
    matched = set(org_stacks) & set(user_stacks_lower)

    # Get easy issues from this org
    easy_issues = list(
        Issue.objects.filter(
            repository__organization=org,
            nlp_difficulty__in=["easy", "medium"],
            state="open",
        ).order_by("difficulty_score")[:5]
        .values("id", "number", "title", "url", "difficulty_score", "nlp_difficulty", "has_gfi_label")
    )

    # Get top repos
    top_repos = list(
        Repository.objects.filter(organization=org)
        .order_by("-stars")[:4]
        .values("full_name", "description", "stars", "primary_language", "topics")
    )

    primary_lang = (top_repos[0]["primary_language"] if top_repos else None) or "the project's language"
    main_repo = top_repos[0]["full_name"] if top_repos else f"{org.github_org}/main"

    _mri_h = org.avg_mri_hours or 9999
    _mri_key = "excellent" if _mri_h < 12 else "good" if _mri_h < 48 else "fair" if _mri_h < 72 else "poor"
    mri_label = {
        "excellent": "< 12h — mentors are very active",
        "good": "12–48h — responsive mentors",
        "fair": "1–3 days — decent response time",
        "poor": "3+ days — be patient",
    }[_mri_key]

    roadmap = [
        {
            "phase": 1,
            "title": "Explore & Understand",
            "emoji": "🔭",
            "duration": "Week 1–2",
            "color": "blue",
            "goal": f"Understand {org.name}'s codebase, community, and contribution process.",
            "steps": [
                {
                    "id": "read_readme",
                    "title": f"Read the README & CONTRIBUTING guide in {main_repo}",
                    "detail": "Look for 'How to contribute', 'Development setup', and 'Code of Conduct' files.",
                    "link": f"https://github.com/{main_repo}",
                    "effort": "30 min",
                    "priority": "critical",
                },
                {
                    "id": "setup_dev",
                    "title": "Set up local development environment",
                    "detail": f"Clone the repo, install dependencies in {primary_lang}, and run the test suite to verify it works.",
                    "link": f"https://github.com/{org.github_org}",
                    "effort": "1–2 hours",
                    "priority": "critical",
                },
                {
                    "id": "join_community",
                    "title": "Join communication channels",
                    "detail": "Find their Mailing List, Discord, Slack, or Matrix. Introduce yourself professionally.",
                    "link": org.homepage_url or f"https://github.com/{org.github_org}",
                    "effort": "30 min",
                    "priority": "high",
                },
                {
                    "id": "browse_issues",
                    "title": "Browse open issues tagged 'good first issue' or 'newcomer'",
                    "detail": "Filter by labels. Read through 10+ issues to understand the codebase topology.",
                    "link": f"https://github.com/{org.github_org}/issues?q=is%3Aopen+label%3A%22good+first+issue%22",
                    "effort": "1 hour",
                    "priority": "high",
                },
                {
                    "id": "read_existing_proposals",
                    "title": "Find & read past successful proposals",
                    "detail": "Google '<org_name> GSoC proposal' or check their org page for past project ideas.",
                    "link": f"https://www.google.com/search?q={org.name.replace(' ', '+')}+GSoC+proposal",
                    "effort": "2 hours",
                    "priority": "medium",
                },
            ],
        },
        {
            "phase": 2,
            "title": "First Contribution",
            "emoji": "🛠️",
            "duration": "Week 2–4",
            "color": "emerald",
            "goal": "Submit and get at least one merged pull request before the application window.",
            "steps": [
                {
                    "id": "claim_issue",
                    "title": "Comment on a Good First Issue to claim it",
                    "detail": "Write: 'I'd like to work on this. Could you give me some guidance on the approach?' — don't disappear after claiming!",
                    "link": easy_issues[0]["url"] if easy_issues else f"https://github.com/{org.github_org}/issues",
                    "effort": "15 min",
                    "priority": "critical",
                    "issues": easy_issues[:3],
                },
                {
                    "id": "understand_codebase",
                    "title": "Trace the code path related to your issue",
                    "detail": "Use grep/IDE to find relevant files. Add debug logs. Draw a flow diagram of what happens.",
                    "effort": "2–4 hours",
                    "priority": "critical",
                },
                {
                    "id": "write_test",
                    "title": "Write a failing test before fixing",
                    "detail": "TDD approach is highly valued. Mentors love PRs that include a test.",
                    "effort": "1 hour",
                    "priority": "high",
                },
                {
                    "id": "submit_pr",
                    "title": "Submit a clean, small Pull Request",
                    "detail": "One fix per PR. Include: what you changed, why, how to test. Reference the issue number.",
                    "link": f"https://github.com/{main_repo}/pulls",
                    "effort": "1–2 hours",
                    "priority": "critical",
                },
                {
                    "id": "respond_reviews",
                    "title": f"Respond to code reviews quickly (MRI: {mri_label})",
                    "detail": "Mentors remember contributors who respond fast and incorporate feedback gracefully.",
                    "effort": "Ongoing",
                    "priority": "high",
                },
            ],
        },
        {
            "phase": 3,
            "title": "Build Credibility",
            "emoji": "📈",
            "duration": "Week 4–8",
            "color": "purple",
            "goal": "Become a recognized contributor. Multiple merged PRs. Active in community discussions.",
            "steps": [
                {
                    "id": "more_contributions",
                    "title": "Get 3–5 meaningful PRs merged",
                    "detail": "Progress from docs/tests → bug fixes → small features. Each PR increases your selection chances significantly.",
                    "effort": "4–6 weeks",
                    "priority": "critical",
                },
                {
                    "id": "review_others",
                    "title": "Review other contributors' PRs",
                    "detail": "This shows maturity and deep code understanding. Mentors notice reviewers.",
                    "effort": "1–2h/week",
                    "priority": "high",
                },
                {
                    "id": "discuss_project_idea",
                    "title": "Discuss project ideas on the mailing list / chat",
                    "detail": "Before writing your proposal, float ideas. Get mentor feedback early. Ask: 'What improvements would most benefit this project?'",
                    "effort": "Ongoing",
                    "priority": "critical",
                },
                {
                    "id": "study_tech_gaps",
                    "title": f"Bridge skill gaps: {', '.join(org_stacks[:4]) if org_stacks else primary_lang}",
                    "detail": "If the org uses tech you're less familiar with, invest time now. A contributor who knows the stack well writes better proposals.",
                    "effort": "Variable",
                    "priority": "medium" if matched else "high",
                },
                {
                    "id": "identify_mentor",
                    "title": "Identify your potential mentor",
                    "detail": "Look at past GSoC project pages. Find who mentored similar projects. Start interacting in their issue threads.",
                    "effort": "1 hour",
                    "priority": "high",
                },
            ],
        },
        {
            "phase": 4,
            "title": "Proposal Submission",
            "emoji": "📝",
            "duration": "Application window",
            "color": "yellow",
            "goal": "Write and submit a winning proposal. Get mentor buy-in before submission.",
            "steps": [
                {
                    "id": "draft_proposal_early",
                    "title": "Start writing draft 4–6 weeks before deadline",
                    "detail": "Early drafts get better mentor feedback. Use Mochlos Proposal Builder for gap analysis.",
                    "effort": "1 week",
                    "priority": "critical",
                },
                {
                    "id": "share_draft",
                    "title": "Share draft with mentor for feedback",
                    "detail": "Email/message: 'Would you be willing to review my draft proposal? I've been contributing to X and Y.' Never ghostwrite or plagiarize past proposals.",
                    "effort": "Iterative",
                    "priority": "critical",
                },
                {
                    "id": "timeline",
                    "title": "Write a realistic week-by-week timeline",
                    "detail": "Include buffer weeks, community bonding, mid-term, and final eval milestones. Be specific about deliverables.",
                    "effort": "2–3 hours",
                    "priority": "critical",
                },
                {
                    "id": "proof_of_work",
                    "title": "Add links to all your merged PRs",
                    "detail": "This is the single biggest selection factor. Proposals without prior contributions have <5% success rate.",
                    "effort": "30 min",
                    "priority": "critical",
                },
                {
                    "id": "final_review",
                    "title": "Final check: spell, grammar, technical accuracy",
                    "detail": "Have a peer review it. Mentors read 10–50+ proposals. Presentation quality matters.",
                    "effort": "2 hours",
                    "priority": "high",
                },
            ],
        },
    ]
    return roadmap


class OrgRoadmapView(views.APIView):
    """GET /api/repo-intel/organizations/{id}/roadmap/ — personalized contribution roadmap."""
    permission_classes = [IsAuthenticated]

    def get(self, request, org_id=None):
        try:
            org = Organization.objects.prefetch_related("repositories__issues").get(id=org_id)
        except Organization.DoesNotExist:
            return Response({"error": "Not found"}, status=status.HTTP_404_NOT_FOUND)

        user_stacks = request.user.preferred_stacks or []
        roadmap = _build_roadmap(org, user_stacks)

        # Get user's journey for this org if exists
        journey = None
        try:
            j = UserJourney.objects.get(user=request.user, organization=org)
            journey = {
                "id": str(j.id),
                "current_phase": j.current_phase,
                "completed_steps": j.completed_steps,
                "starred": j.starred,
                "notes": j.notes,
            }
        except UserJourney.DoesNotExist:
            pass

        # Skill match analysis
        org_stacks = set(t.lower() for t in (org.tech_tags or []))
        user_set = set(s.lower() for s in user_stacks)
        matched = list(org_stacks & user_set)
        missing = list(org_stacks - user_set)[:5]
        match_pct = round(len(matched) / max(len(org_stacks), 1) * 100)

        return Response({
            "org": {
                "id": str(org.id),
                "name": org.name,
                "github_org": org.github_org,
                "goldilocks_score": org.goldilocks_score,
                "bus_factor_flag": org.bus_factor_flag,
                "avg_mri_hours": org.avg_mri_hours,
                "program_tags": org.program_tags,
                "tech_tags": org.tech_tags,
                "description": org.description,
            },
            "skill_match": {
                "score": match_pct,
                "matched": matched,
                "missing": missing,
            },
            "roadmap": roadmap,
            "journey": journey,
        })


class UserJourneyView(views.APIView):
    """
    GET  /api/repo-intel/journey/           — list user's journeys
    POST /api/repo-intel/journey/           — start/update journey
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        journeys = UserJourney.objects.filter(user=request.user).select_related("organization")
        data = [
            {
                "id": str(j.id),
                "org_id": str(j.organization.id),
                "org_name": j.organization.name,
                "org_github": j.organization.github_org,
                "goldilocks_score": j.organization.goldilocks_score,
                "program_tags": j.organization.program_tags,
                "target_program": j.target_program,
                "current_phase": j.current_phase,
                "completed_steps": j.completed_steps,
                "starred": j.starred,
                "notes": j.notes,
                "started_at": j.started_at.isoformat(),
                "updated_at": j.updated_at.isoformat(),
            }
            for j in journeys
        ]
        return Response(data)

    def post(self, request):
        org_id = request.data.get("org_id")
        if not org_id:
            return Response({"error": "org_id required"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            org = Organization.objects.get(id=org_id)
        except Organization.DoesNotExist:
            return Response({"error": "Org not found"}, status=status.HTTP_404_NOT_FOUND)

        journey, created = UserJourney.objects.get_or_create(
            user=request.user,
            organization=org,
            defaults={
                "target_program": request.data.get("target_program", "gsoc"),
                "current_phase": "explore",
                "completed_steps": [],
                "starred": request.data.get("starred", False),
            },
        )
        if not created:
            # Update fields
            if "current_phase" in request.data:
                journey.current_phase = request.data["current_phase"]
            if "completed_steps" in request.data:
                journey.completed_steps = request.data["completed_steps"]
            if "starred" in request.data:
                journey.starred = request.data["starred"]
            if "notes" in request.data:
                journey.notes = request.data["notes"]
            if "step_id" in request.data:
                step_id = request.data["step_id"]
                steps = journey.completed_steps or []
                if step_id not in steps:
                    steps.append(step_id)
                    journey.completed_steps = steps
            journey.save()

        return Response({
            "id": str(journey.id),
            "org_id": str(org.id),
            "current_phase": journey.current_phase,
            "completed_steps": journey.completed_steps,
            "starred": journey.starred,
            "created": created,
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class RecommendationsView(views.APIView):
    """
    GET /api/repo-intel/recommendations/ 
    Returns orgs ranked by personalized match score = Goldilocks * skill_overlap * program_match.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        user_stacks = set(s.lower() for s in (user.preferred_stacks or []))
        target_programs = user.target_programs or []
        limit = int(request.query_params.get("limit", 10))

        qs = Organization.objects.prefetch_related("repositories")

        # Filter to user's target programs if set
        if target_programs:
            q = Q()
            for prog in target_programs:
                q |= Q(program_tags__contains=[prog])
            qs = qs.filter(q)

        orgs = list(qs.order_by("-goldilocks_score")[:100])

        scored = []
        for org in orgs:
            org_stacks = set(t.lower() for t in (org.tech_tags or []))
            skill_overlap = len(user_stacks & org_stacks) / max(len(org_stacks), 1)
            prog_bonus = 1.2 if any(p in (org.program_tags or []) for p in target_programs) else 1.0
            composite = org.goldilocks_score * (0.6 + 0.4 * skill_overlap) * prog_bonus
            matched = list(user_stacks & org_stacks)
            missing = list(org_stacks - user_stacks)[:3]

            scored.append({
                "id": str(org.id),
                "name": org.name,
                "github_org": org.github_org,
                "description": org.description,
                "program_tags": org.program_tags,
                "tech_tags": org.tech_tags,
                "goldilocks_score": org.goldilocks_score,
                "bus_factor_flag": org.bus_factor_flag,
                "avg_mri_hours": org.avg_mri_hours,
                "last_synced_at": org.last_synced_at.isoformat() if org.last_synced_at else None,
                "match_score": round(composite, 1),
                "skill_match_pct": round(skill_overlap * 100),
                "matched_skills": matched,
                "missing_skills": missing,
            })

        scored.sort(key=lambda x: x["match_score"], reverse=True)
        return Response(scored[:limit])


# ─────────────────────────────────────────────────────────────────────────────
#  Selection Probability Engine  🎯
# ─────────────────────────────────────────────────────────────────────────────

PHASE_PTS = {
    "explore":    5,
    "first_issue": 10,
    "regular":    15,
    "proposal":   20,
    "submitted":  23,
    "selected":   25,
}


class SelectionProbabilityView(views.APIView):
    """
    GET /api/repo-intel/selection-probability/

    Returns a composite selection probability score out of 98 with:
      • factors breakdown (journey depth, contributions, skills, profile, orgs, alignment)
      • prioritised next_actions to raise the score
      • per-program deadline countdown
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        journeys = list(UserJourney.objects.filter(user=user).select_related("organization"))
        target_programs = list(user.target_programs or [])
        user_stacks = set(s.lower() for s in (user.preferred_stacks or []))

        # ── Factor 1: Journey depth / highest phase (0–25 pts) ─────────────
        phase_pts = max((PHASE_PTS.get(j.current_phase, 0) for j in journeys), default=0)
        best_phase = max(
            journeys, key=lambda j: PHASE_PTS.get(j.current_phase, 0), default=None
        )
        best_phase_name = best_phase.current_phase if best_phase else "none"

        # ── Factor 2: Roadmap steps completed (0–25 pts) ────────────────────
        total_steps = sum(len(j.completed_steps or []) for j in journeys)
        contrib_pts = min(25, total_steps * 2)

        # ── Factor 3: Skill alignment across tracked orgs (0–20 pts) ────────
        skill_pts = 0
        if journeys and user_stacks:
            total_match = 0.0
            for j in journeys:
                org_stacks = set(t.lower() for t in (j.organization.tech_tags or []))
                if org_stacks:
                    total_match += len(user_stacks & org_stacks) / max(len(org_stacks), 1)
            avg_match = total_match / len(journeys)
            skill_pts = round(avg_match * 20)

        # ── Factor 4: Multi-org exploration (0–10 pts) ───────────────────────
        explore_pts = min(10, len(journeys) * 3)

        # ── Factor 5: Profile completeness (0–8 pts) ─────────────────────────
        profile_pts = 0
        if user.preferred_stacks:    profile_pts += 3
        if target_programs:          profile_pts += 3
        if getattr(user, "github_username", None): profile_pts += 2

        # ── Factor 6: Program-aligned journeys (0–10 pts) ───────────────────
        aligned = [j for j in journeys if j.target_program in target_programs]
        program_align_pts = min(10, len(aligned) * 4)

        score = min(98, phase_pts + contrib_pts + skill_pts + explore_pts + profile_pts + program_align_pts)

        # ─── Personalised Next Actions ────────────────────────────────────────
        actions = []
        if not target_programs:
            actions.append({"action": "Choose your target programs (GSoC, C4GT, etc.)", "impact": "+8%", "priority": "critical"})
        if not user.preferred_stacks:
            actions.append({"action": "Add your tech skills in profile settings", "impact": "+6%", "priority": "critical"})
        if len(journeys) == 0:
            actions.append({"action": "Track an organisation from Discovery to start", "impact": "+13%", "priority": "high"})
        else:
            if best_phase_name in ("explore", "none"):
                actions.append({"action": "Pick a Good First Issue and submit your first PR", "impact": "+10%", "priority": "high"})
            if total_steps < 5:
                needed = 5 - total_steps
                actions.append({"action": f"Complete {needed} more roadmap steps in any journey", "impact": f"+{needed*2}%", "priority": "high"})
            elif total_steps < 12:
                needed = 12 - total_steps
                actions.append({"action": f"Complete {needed} more steps to hit 85%+ chance", "impact": f"+{needed*2}%", "priority": "medium"})
            if not any(j.current_phase in ("proposal", "submitted") for j in journeys) and score > 45:
                actions.append({"action": "Start drafting your project proposal now", "impact": "+20%", "priority": "high"})
        if skill_pts < 10 and user.preferred_stacks:
            actions.append({"action": "Track orgs whose stack matches your skills", "impact": "+10%", "priority": "medium"})
        if len(journeys) < 3:
            actions.append({"action": f"Track {3 - len(journeys)} more orgs to widen your chances", "impact": "+6%", "priority": "medium"})
        actions.append({"action": "Engage in org community (Discord/mailing list)", "impact": "+3%", "priority": "low"})

        # ─── Per-Program Deadline Countdown (live from ProgramCalendar DB) ──
        today = datetime.now().date()

        cal_qs = ProgramCalendar.objects.filter(active=True, apps_open__isnull=False, apps_close__isnull=False)
        if target_programs:
            cal_qs = cal_qs.filter(code__in=target_programs)
        # No preference set → show 4 soonest upcoming/open deadlines
        cal_entries = list(cal_qs.order_by("apps_close")[:20])
        if not target_programs:
            cal_entries = cal_entries[:4]

        timeline = []
        for entry in cal_entries:
            days_to_close = (entry.apps_close - today).days
            days_to_open  = (entry.apps_open  - today).days
            if today < entry.apps_open:
                phase = "upcoming"
            elif today <= entry.apps_close:
                phase = "open"
            else:
                phase = "closed"
            timeline.append({
                "code":          entry.code,
                "name":          entry.name,
                "apps_open":     entry.apps_open.isoformat(),
                "apps_close":    entry.apps_close.isoformat(),
                "days_to_close": days_to_close,
                "days_to_open":  days_to_open,
                "phase":         phase,
            })

        return Response({
            "score":        score,
            "max_score":    98,
            "pct":          round(score / 98 * 100),
            "factors": {
                "journey_depth":       {"pts": phase_pts,        "max": 25, "label": "Journey Progress"},
                "contributions":       {"pts": contrib_pts,      "max": 25, "label": "Steps Completed"},
                "skill_match":         {"pts": skill_pts,        "max": 20, "label": "Skill Alignment"},
                "exploration":         {"pts": explore_pts,      "max": 10, "label": "Orgs Tracked"},
                "profile":             {"pts": profile_pts,      "max": 8,  "label": "Profile Completeness"},
                "program_alignment":   {"pts": program_align_pts,"max": 10, "label": "Program Alignment"},
            },
            "next_actions":    actions[:4],
            "timeline":        timeline,
            "journeys_count":  len(journeys),
            "total_steps":     total_steps,
            "best_phase":      best_phase_name,
        })


# ─────────────────────────────────────────────────────────────────────────────
# Selection Readiness Checklist
# GET /api/repo-intel/readiness/
# Returns a simple pass/fail checklist + composite score so the dashboard can
# show "Are you ready to apply?" at a glance.
# ─────────────────────────────────────────────────────────────────────────────
class ReadinessScoreView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.contribution.models import ContributionSession
        from apps.proposal.models import Proposal

        user = request.user
        journeys = UserJourney.objects.filter(user=user)
        sessions = ContributionSession.objects.filter(user=user)
        proposals = Proposal.objects.filter(user=user)

        # ── individual checks ────────────────────────────────────────────────
        orgs_tracked = journeys.count()
        pr_sessions   = sessions.filter(status__in=["pr_ready", "pr_merged"])
        prs_merged    = sessions.filter(status="pr_merged").count()
        issues_attempted = sessions.count()

        best_proposal   = proposals.order_by("-similarity_score").first()
        proposal_score  = best_proposal.similarity_score if best_proposal else 0
        proposal_exists = best_proposal is not None

        # mentor_contact: we use pr_url logged in any session as a proxy
        mentor_contact = sessions.exclude(pr_url="").exists()

        # profile completeness: has github_username + target_programs set
        profile_ok = bool(user.github_username and user.target_programs)

        checks = {
            "orgs_tracked": {
                "label": "Orgs tracked",
                "value": orgs_tracked,
                "target": 1,
                "unit": "org",
                "pass": orgs_tracked >= 1,
                "tip": "Track at least 1 org from Discovery to get your roadmap.",
            },
            "issues_attempted": {
                "label": "Issues worked on",
                "value": issues_attempted,
                "target": 3,
                "unit": "issue",
                "pass": issues_attempted >= 3,
                "tip": "Start at least 3 issues to show consistent engagement.",
            },
            "pr_submitted": {
                "label": "PR submitted",
                "value": pr_sessions.count(),
                "target": 1,
                "unit": "PR",
                "pass": pr_sessions.count() >= 1,
                "tip": "Submit 1 PR (even a draft) — it signals seriousness to mentors.",
            },
            "pr_merged": {
                "label": "PR merged",
                "value": prs_merged,
                "target": 1,
                "unit": "merge",
                "pass": prs_merged >= 1,
                "tip": "A merged PR is the #1 selection signal. Prioritise finding small fixes.",
            },
            "proposal_drafted": {
                "label": "Proposal drafted",
                "value": 1 if proposal_exists else 0,
                "target": 1,
                "unit": "",
                "pass": proposal_exists,
                "tip": "Start your proposal early — most selected candidates draft 4+ weeks before deadline.",
            },
            "proposal_score": {
                "label": "Proposal score vs winners",
                "value": round(proposal_score),
                "target": 70,
                "unit": "%",
                "pass": proposal_score >= 70,
                "tip": "Use the Red-Team feature to push your proposal score above 70%.",
            },
            "mentor_contact": {
                "label": "Mentor contacted",
                "value": 1 if mentor_contact else 0,
                "target": 1,
                "unit": "",
                "pass": mentor_contact,
                "tip": "Log a PR URL in any contribution session — it proves real interaction.",
            },
            "profile_complete": {
                "label": "Profile complete",
                "value": 1 if profile_ok else 0,
                "target": 1,
                "unit": "",
                "pass": profile_ok,
                "tip": "Add your GitHub username and target programs in settings.",
            },
        }

        passed  = sum(1 for c in checks.values() if c["pass"])
        total   = len(checks)
        score   = round(passed / total * 100)

        # friendly tier label
        if score >= 88:   tier, tier_color = "Ready to Apply",      "#10b981"
        elif score >= 62: tier, tier_color = "Getting There",        "#f59e0b"
        elif score >= 38: tier, tier_color = "Early Stage",          "#f97316"
        else:             tier, tier_color = "Just Getting Started", "#ef4444"

        return Response({
            "score":      score,
            "passed":     passed,
            "total":      total,
            "tier":       tier,
            "tier_color": tier_color,
            "checks":     checks,
        })
