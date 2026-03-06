from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, JSONParser

from .models import Proposal, ProposalSectionCheck
from .serializers import ProposalSerializer, ProposalCreateSerializer
from .tasks import run_proposal_analysis
from .services.gantt_generator import generate_gantt


class ProposalViewSet(viewsets.ModelViewSet):
    """
    POST   /api/proposal/proposals/            – Create & trigger analysis
    GET    /api/proposal/proposals/            – List user's proposals
    GET    /api/proposal/proposals/{id}/       – Detail with gap report
    POST   /api/proposal/proposals/{id}/gantt/ – (Re)generate Gantt chart
    POST   /api/proposal/proposals/{id}/redteam/ – Red-team another pass
    """
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, JSONParser]

    def get_queryset(self):
        return Proposal.objects.filter(user=self.request.user).prefetch_related("section_checks")

    def get_serializer_class(self):
        if self.action == "create":
            return ProposalCreateSerializer
        return ProposalSerializer

    def perform_create(self, serializer):
        deliverables = self.request.data.get("deliverables", [])
        proposal = serializer.save(user=self.request.user, status="draft")
        # Generate Gantt immediately (synchronous – it's fast)
        proposal.gantt_chart_json = generate_gantt(proposal.project_type, deliverables)
        proposal.status = "analyzing"
        proposal.save(update_fields=["gantt_chart_json", "status"])
        # Kick off async gap analysis
        run_proposal_analysis.delay(str(proposal.id))

    @action(detail=True, methods=["post"])
    def gantt(self, request, pk=None):
        """Regenerate Gantt chart with updated deliverables."""
        proposal = self.get_object()
        deliverables = request.data.get("deliverables", [])
        gantt = generate_gantt(proposal.project_type, deliverables)
        proposal.gantt_chart_json = gantt
        proposal.save(update_fields=["gantt_chart_json"])
        return Response(gantt)

    @action(detail=True, methods=["post"])
    def redteam(self, request, pk=None):
        """Trigger another AI red-team pass on the current draft."""
        proposal = self.get_object()
        if request.data.get("raw_text"):
            proposal.raw_text = request.data["raw_text"]
            proposal.save(update_fields=["raw_text"])
        proposal.status = "analyzing"
        proposal.save(update_fields=["status"])
        run_proposal_analysis.delay(str(proposal.id))
        return Response({"message": "Red-team pass queued."})
