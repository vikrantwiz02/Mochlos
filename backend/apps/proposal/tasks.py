"""Celery tasks for the Proposal Architect module."""
from __future__ import annotations
import logging

from celery import shared_task

from .models import Proposal, ProposalSectionCheck
from .services.rag_engine import analyze_proposal

logger = logging.getLogger(__name__)

REQUIRED_SECTIONS = [
    "Deliverables",
    "Tech Stack",
    "Potential Risks",
    "Bio",
    "Post-program Commitment",
]


@shared_task(bind=True, max_retries=2, queue="proposals")
def run_proposal_analysis(self, proposal_id: str):
    """Run full RAG gap analysis and update proposal."""
    try:
        proposal = Proposal.objects.get(pk=proposal_id)
        gap_report = analyze_proposal(
            draft_text=proposal.raw_text,
            organization=proposal.organization_name,
        )
        proposal.gap_report_json = gap_report
        proposal.similarity_score = gap_report.get("similarity_to_winners", 0.0)
        proposal.status = "gap_ready"
        proposal.save(update_fields=["gap_report_json", "similarity_score", "status"])

        # Persist individual section checks
        ProposalSectionCheck.objects.filter(proposal=proposal).delete()
        section_analysis = gap_report.get("section_analysis", {})
        checks = []
        for section in REQUIRED_SECTIONS:
            sec_data = section_analysis.get(section, {})
            checks.append(ProposalSectionCheck(
                proposal=proposal,
                section_name=section,
                present=sec_data.get("present", False),
                score=sec_data.get("score", 0.0),
                feedback=sec_data.get("feedback", ""),
            ))
        ProposalSectionCheck.objects.bulk_create(checks)

        logger.info(
            "Proposal %s analyzed – score=%s", proposal_id,
            gap_report.get("overall_score")
        )
    except Exception as exc:
        logger.exception("Proposal analysis failed for %s", proposal_id)
        Proposal.objects.filter(pk=proposal_id).update(status="draft")
        raise self.retry(exc=exc, countdown=30)
