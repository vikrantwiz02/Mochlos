from rest_framework import serializers
from .models import ContributionSession, GitValidationRun


class GitValidationRunSerializer(serializers.ModelSerializer):
    class Meta:
        model = GitValidationRun
        fields = [
            "id", "commit_message_check", "lint_check", "branch_name_check",
            "commit_message", "branch_name", "lint_output", "overall", "created_at",
        ]


class ContributionSessionSerializer(serializers.ModelSerializer):
    validation_runs = GitValidationRunSerializer(many=True, read_only=True)
    issue_title = serializers.CharField(source="issue.title", read_only=True, default="")
    issue_url = serializers.CharField(source="issue.url", read_only=True, default="")

    class Meta:
        model = ContributionSession
        fields = [
            "id", "issue", "issue_title", "issue_url",
            "status", "branch_name", "pr_url", "notes",
            "validation_runs", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
