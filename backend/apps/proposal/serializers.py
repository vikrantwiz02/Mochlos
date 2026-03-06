from rest_framework import serializers
from .models import Proposal, ProposalSectionCheck, GoldenProposal


class ProposalSectionCheckSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProposalSectionCheck
        fields = ["section_name", "present", "score", "feedback"]


class ProposalSerializer(serializers.ModelSerializer):
    section_checks = ProposalSectionCheckSerializer(many=True, read_only=True)

    class Meta:
        model = Proposal
        fields = [
            "id", "title", "organization_name", "program", "project_type",
            "raw_text", "gap_report_json", "gantt_chart_json",
            "similarity_score", "status", "section_checks",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "gap_report_json", "gantt_chart_json",
            "similarity_score", "status",
        ]


class ProposalCreateSerializer(serializers.ModelSerializer):
    deliverables = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        write_only=True,
    )

    class Meta:
        model = Proposal
        fields = [
            "title", "organization_name", "program",
            "project_type", "raw_text", "deliverables",
        ]


class GoldenProposalSerializer(serializers.ModelSerializer):
    class Meta:
        model = GoldenProposal
        fields = ["id", "organization", "year", "title", "program"]
