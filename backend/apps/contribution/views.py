import json
import re

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .models import ContributionSession, GitValidationRun
from .serializers import ContributionSessionSerializer, GitValidationRunSerializer

# Validation regex patterns (compiled once at import time)
_COMMIT_RE = re.compile(
    r"^(feat|fix|docs|chore|refactor|test|style|ci|perf)(\(\w[\w-]*\))?:\s.+"
)
_BRANCH_RE = re.compile(r"^(gsoc|bsoc|esoc|c4gt)\d{2}/issue-\d+/[\w-]+$")

# Maximum allowed size for the raw_payload blob (10 KB) to prevent DoS
_MAX_PAYLOAD_BYTES = 10_240


class ContributionSessionViewSet(viewsets.ModelViewSet):
    """
    POST /api/contribution/sessions/           – Start tracking an issue
    GET  /api/contribution/sessions/           – List my sessions
    GET  /api/contribution/sessions/{id}/      – Session detail + validation runs
    POST /api/contribution/sessions/{id}/validate/ – Upload a CLI validation result
    """
    serializer_class = ContributionSessionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return ContributionSession.objects.filter(
            user=self.request.user
        ).select_related("issue__repository__organization").prefetch_related("validation_runs")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=["post"])
    def validate(self, request, pk=None):
        """
        Receive a validation payload from the CLI tool and persist.
        Expected body:
        {
            "commit_message": "feat(ui): add login button",
            "branch_name": "gsoc26/issue-42/alice",
            "lint_passed": true,
            "lint_output": "...",
        }
        """
        session = self.get_object()
        payload = request.data

        # Guard: reject oversized payloads before any processing
        raw_size = len(json.dumps(payload, default=str).encode())
        if raw_size > _MAX_PAYLOAD_BYTES:
            return Response(
                {"detail": "Payload too large. Maximum 10 KB allowed."},
                status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            )

        commit_msg = str(payload.get("commit_message", ""))[:500]
        branch = str(payload.get("branch_name", ""))[:200]
        lint_passed = bool(payload.get("lint_passed", False))
        lint_output = str(payload.get("lint_output", ""))[:4000]

        # Check 1: Conventional commit format: type(scope): description
        commit_ok = bool(_COMMIT_RE.match(commit_msg))
        # Check 2: Lint
        lint_ok = lint_passed
        # Check 3: Branch format: gsoc26/issue-{id}/username
        branch_ok = bool(_BRANCH_RE.match(branch))

        def _r(ok): return "pass" if ok else "fail"
        overall_ok = commit_ok and lint_ok and branch_ok

        run = GitValidationRun.objects.create(
            session=session,
            commit_message_check=_r(commit_ok),
            lint_check=_r(lint_ok),
            branch_name_check=_r(branch_ok),
            commit_message=commit_msg,
            branch_name=branch,
            lint_output=lint_output,
            raw_payload=payload,
            overall=_r(overall_ok),
        )
        return Response(GitValidationRunSerializer(run).data)
