from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter

from .models import SentimentChannel, SentimentClue, DailyDigest
from .serializers import SentimentClueSerializer, DailyDigestSerializer, SentimentChannelSerializer
from .tasks import scan_channel


class SentimentChannelViewSet(viewsets.ModelViewSet):
    queryset = SentimentChannel.objects.all()
    serializer_class = SentimentChannelSerializer
    permission_classes = [IsAuthenticated]

    @action(detail=True, methods=["post"])
    def scan(self, request, pk=None):
        """Trigger immediate scan of this channel."""
        channel = self.get_object()
        scan_channel.delay(str(channel.id))
        return Response({"message": f"Scan queued for #{channel.channel_name}"})


class SentimentClueViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SentimentClueSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["clue_type", "channel__organization_name"]
    search_fields = ["author", "extracted_signal", "tech_entity"]
    ordering_fields = ["timestamp"]
    ordering = ["-timestamp"]

    def get_queryset(self):
        return SentimentClue.objects.select_related("channel").all()


class DailyDigestViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = DailyDigestSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = ["organization_name"]
    ordering = ["-date"]

    def get_queryset(self):
        return DailyDigest.objects.all()
