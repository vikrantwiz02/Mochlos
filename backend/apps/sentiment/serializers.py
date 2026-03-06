from rest_framework import serializers
from .models import SentimentChannel, SentimentClue, DailyDigest


class SentimentChannelSerializer(serializers.ModelSerializer):
    class Meta:
        model = SentimentChannel
        fields = [
            "id", "organization_name", "platform",
            "channel_id", "channel_name", "workspace_id", "is_active",
        ]


class SentimentClueSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="channel.organization_name", read_only=True)
    platform = serializers.CharField(source="channel.platform", read_only=True)

    class Meta:
        model = SentimentClue
        fields = [
            "id", "organization_name", "platform", "author",
            "raw_text", "clue_type", "extracted_signal", "tech_entity", "timestamp",
        ]


class DailyDigestSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyDigest
        fields = [
            "id", "organization_name", "date",
            "report_markdown", "clues_count", "top_signals",
        ]
