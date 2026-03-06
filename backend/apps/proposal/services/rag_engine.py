"""
RAG-powered Proposal Gap Analyser
───────────────────────────────────
1. Embed the user's draft with OpenAI text-embedding-3-small.
2. Query ChromaDB for the top-K most similar winning proposals for the org.
3. Compare section coverage via LLM.
4. Return a structured gap report.
"""

from __future__ import annotations
import logging
import json

import chromadb
from openai import OpenAI
from django.conf import settings

logger = logging.getLogger(__name__)


def _openai_client() -> OpenAI:
    """Return a fresh OpenAI client using the configured API key."""
    return OpenAI(api_key=settings.OPENAI_API_KEY)

REQUIRED_SECTIONS = [
    "Deliverables",
    "Tech Stack",
    "Potential Risks",
    "Bio",
    "Post-program Commitment",
]

GAP_SYSTEM_PROMPT = """You are an expert GSoC proposal evaluator.
You will receive:
  A) A student's draft proposal.
  B) Excerpts from 3 previously accepted winning proposals for the same organization.

Your task is to produce a structured JSON gap report with these keys:
{
  "overall_score": <0-100>,
  "section_analysis": {
    "<Section Name>": {
      "present": <bool>,
      "score": <0-100>,
      "feedback": "<actionable improvement>"
    }
  },
  "missing_sections": [<list of section names>],
  "top_improvements": [<3-5 most impactful changes to make>],
  "similarity_to_winners": <0-100>
}
Return only valid JSON, no commentary."""


def _get_chroma_client() -> chromadb.HttpClient:
    return chromadb.HttpClient(
        host=settings.CHROMA_HOST,
        port=str(settings.CHROMA_PORT),
    )


def _embed(text: str) -> list[float]:
    response = _openai_client().embeddings.create(
        model="text-embedding-3-small",
        input=text[:8000],
    )
    return response.data[0].embedding


def analyze_proposal(
    draft_text: str,
    organization: str,
    top_k: int = 3,
) -> dict:
    """
    Returns a gap report dict:
    {
        "overall_score": 72,
        "section_analysis": {...},
        "missing_sections": [...],
        "top_improvements": [...],
        "similarity_to_winners": 68,
    }
    """
    if not settings.OPENAI_API_KEY:
        return _fallback_rule_based_analysis(draft_text)

    # 1. Embed draft
    draft_embedding = _embed(draft_text)

    # 2. Query ChromaDB for similar winning proposals
    client = _get_chroma_client()
    collection = client.get_or_create_collection(settings.CHROMA_COLLECTION_PROPOSALS)

    results = collection.query(
        query_embeddings=[draft_embedding],
        n_results=top_k,
        where={"organization": organization} if organization else None,
        include=["documents", "metadatas"],
    )

    winner_excerpts = []
    for i, doc in enumerate(results["documents"][0]):
        meta = results["metadatas"][0][i]
        winner_excerpts.append(
            f"--- Winner #{i+1} ({meta.get('year','?')}: {meta.get('title','?')}) ---\n"
            f"{doc[:1500]}"
        )

    winners_text = "\n\n".join(winner_excerpts) if winner_excerpts else "No historical proposals found for this org."

    user_content = (
        f"=== STUDENT DRAFT ===\n{draft_text[:4000]}\n\n"
        f"=== WINNING PROPOSALS ===\n{winners_text}"
    )

    # 3. LLM gap analysis
    try:
        client_ai = _openai_client()
        response = client_ai.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": GAP_SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ],
            max_tokens=1200,
            temperature=0.1,
            response_format={"type": "json_object"},
        )
        gap_report = json.loads(response.choices[0].message.content)
    except Exception:
        logger.exception("LLM gap analysis failed")
        gap_report = _fallback_rule_based_analysis(draft_text)

    return gap_report


def _fallback_rule_based_analysis(draft_text: str) -> dict:
    """Rule-based fallback when LLM is unavailable."""
    text_lower = draft_text.lower()
    section_analysis: dict = {}
    missing: list[str] = []

    keywords_map = {
        "Deliverables": ["deliverable", "milestone", "output"],
        "Tech Stack": ["tech stack", "technology", "framework", "library"],
        "Potential Risks": ["risk", "challenge", "obstacle", "mitigation"],
        "Bio": ["about me", "background", "experience", "i am", "i have"],
        "Post-program Commitment": ["post", "future", "maintain", "continue", "long-term"],
    }

    detected_count = 0
    for section, keywords in keywords_map.items():
        present = any(k in text_lower for k in keywords)
        if present:
            detected_count += 1
        else:
            missing.append(section)
        section_analysis[section] = {
            "present": present,
            "score": 60 if present else 0,
            "feedback": (
                f"Section appears present." if present
                else f"Missing section: '{section}'. Add this to improve your proposal."
            ),
        }

    overall = int((detected_count / len(REQUIRED_SECTIONS)) * 100)
    return {
        "overall_score": overall,
        "section_analysis": section_analysis,
        "missing_sections": missing,
        "top_improvements": [f"Add a '{s}' section." for s in missing[:3]],
        "similarity_to_winners": 0,
        "note": "Rule-based analysis (LLM unavailable).",
    }


def index_golden_proposal(proposal_id: str, text: str, metadata: dict) -> str:
    """Add a winning proposal to ChromaDB. Returns chroma doc ID."""
    client = _get_chroma_client()
    collection = client.get_or_create_collection(settings.CHROMA_COLLECTION_PROPOSALS)
    embedding = _embed(text)
    collection.add(
        ids=[proposal_id],
        embeddings=[embedding],
        documents=[text[:8000]],
        metadatas=[metadata],
    )
    return proposal_id
