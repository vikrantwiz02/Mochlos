from rest_framework import serializers
from .models import Organization, Repository, Issue, UserJourney


class RepositorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Repository
        fields = [
            "id", "full_name", "description", "stars", "forks",
            "open_issues_count", "primary_language", "topics",
        ]


class OrganizationListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for the Discovery ranked list."""
    mri_rating = serializers.SerializerMethodField()
    tracker_count = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id", "name", "github_org", "program_tags", "tech_tags",
            "bus_factor_flag", "bus_factor_score",
            "avg_mri_hours", "mri_rating", "mri_sample_size",
            "goldilocks_score", "last_synced_at", "tracker_count",
        ]

    def get_mri_rating(self, obj):
        h = obj.avg_mri_hours
        if h <= 12: return "excellent"
        if h <= 48: return "good"
        if h <= 120: return "fair"
        return "poor"

    def get_tracker_count(self, obj):
        return UserJourney.objects.filter(organization=obj).count()


class OrganizationDetailSerializer(OrganizationListSerializer):
    repositories = RepositorySerializer(many=True, read_only=True)

    class Meta(OrganizationListSerializer.Meta):
        fields = OrganizationListSerializer.Meta.fields + [
            "description", "homepage_url", "repo_url",
            "commit_data_52w", "success_heatmap",
            "top_contributor_pct", "repositories",
        ]


class IssueSerializer(serializers.ModelSerializer):
    org_name = serializers.CharField(source="repository.organization.name", read_only=True)
    repo_full_name = serializers.CharField(source="repository.full_name", read_only=True)
    org_success_heatmap = serializers.SerializerMethodField()
    org_id = serializers.CharField(source="repository.organization.id", read_only=True)

    class Meta:
        model = Issue
        fields = [
            "id", "github_id", "number", "title", "url", "state",
            "labels", "tech_tags", "has_gfi_label",
            "nlp_difficulty", "complexity_clues_found", "difficulty_score",
            "context_summary", "relevant_files",
            "org_name", "org_id", "repo_full_name",
            "github_created_at", "github_updated_at",
            "org_success_heatmap",
        ]

    def get_org_success_heatmap(self, obj):
        return obj.repository.organization.success_heatmap or {}
