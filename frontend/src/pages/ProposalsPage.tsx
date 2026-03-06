import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Proposal } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import { Plus, FileText, CheckCircle2, ArrowRight, Lightbulb } from "lucide-react";
import clsx from "clsx";

const STATUS_BADGE: Record<string, string> = {
  draft:     "bg-gray-700 text-gray-300",
  analyzing: "bg-blue-900/50 text-blue-400 animate-pulse",
  gap_ready: "bg-indigo-900/50 text-indigo-400",
  finalized: "bg-emerald-900/50 text-emerald-400",
};

// Step-by-step proposal guide
const PROPOSAL_GUIDE = [
  { icon: "🤝", title: "Talk to mentors first", desc: "Message project mentors on forums/IRC before writing. Mention your contributions." },
  { icon: "🔍", title: "Understand the project", desc: "Read the accepted proposals from past years (public on GSoC website)." },
  { icon: "📐", title: "Define a clear scope", desc: "Too big = rejected. Pick 1–2 deliverables achievable in 12 weeks." },
  { icon: "🛠",  title: "Include your contributions", desc: "List every PR/issue number. Merged > open. Even 1 merged PR matters." },
  { icon: "📊", title: "Add a timeline",            desc: "Week-by-week milestones. Shows you've thought it through." },
  { icon: "✏️", title: "Write, then red-team it",   desc: "Use our AI red-team to find gaps and hit 95%+ match score." },
];

export default function ProposalsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["proposals"],
    queryFn: () => api.get<{ results: Proposal[] }>("/api/proposal/proposals/").then((r) => r.data.results),
    refetchInterval: 10_000,
  });

  const proposals = data ?? [];

  return (
    <div className="min-h-full" style={{ background: "var(--space-bg)" }}>
      {/* Header */}
      <div className="px-8 py-6" style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <div className="max-w-4xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText size={16} className="text-yellow-400" />
              <h1 className="text-xl font-bold text-white">My Proposals</h1>
            </div>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              AI-powered drafting · red-teamed until 95% match score
            </p>
          </div>
          <Link to="/proposals/new"
            className="btn-primary text-sm flex items-center gap-2">
            <Plus size={15} />
            New Proposal
          </Link>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-8 py-6 space-y-5">
        {isLoading ? (
          <div className="flex justify-center py-16"><LoadingSpinner /></div>
        ) : proposals.length === 0 ? (
          /* ── Rich empty state ── */
          <>
            {/* Guide */}
            <div className="rounded-2xl p-5"
              style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
              <div className="flex items-center gap-2 mb-4">
                <Lightbulb size={15} className="text-yellow-400" />
                <h2 className="text-sm font-bold text-white">How to Write a Winning Proposal</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400 border border-yellow-500/20 ml-1">
                  SELECTION STRATEGY
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {PROPOSAL_GUIDE.map((s, i) => (
                  <div key={i} className="flex gap-3 p-3 rounded-xl"
                    style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                    <div className="text-lg shrink-0">{s.icon}</div>
                    <div>
                      <div className="text-xs font-semibold text-white mb-0.5">{s.title}</div>
                      <div className="text-[10px] leading-relaxed" style={{ color: "var(--text-muted)" }}>{s.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 p-3 rounded-xl flex items-center gap-2"
                style={{ background: "rgba(99,102,241,0.08)", border: "1px solid rgba(99,102,241,0.2)" }}>
                <CheckCircle2 size={12} className="text-indigo-400 shrink-0" />
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  <strong className="text-indigo-300">Our AI will automatically</strong> find gaps in your proposal,
                  compare against accepted proposals, and iterate until your match score hits <span className="text-emerald-400 font-semibold">95%+</span>.
                </p>
              </div>
            </div>

            {/* CTA */}
            <div className="text-center py-8 rounded-2xl"
              style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
              <div className="text-4xl mb-3">📝</div>
              <h3 className="text-white font-semibold mb-2">Start Your First Proposal</h3>
              <p className="text-sm mb-4 max-w-sm mx-auto" style={{ color: "var(--text-muted)" }}>
                Have at least <strong className="text-white">1 contribution</strong> to that org before writing.
                Even an open PR shows commitment.
              </p>
              <Link to="/proposals/new" className="btn-primary inline-flex items-center gap-2 text-sm">
                Write Proposal <ArrowRight size={14} />
              </Link>
            </div>
          </>
        ) : (
          /* ── Proposal list ── */
          <div className="space-y-3">
            {proposals.map((p) => (
              <Link key={p.id} to={`/proposals/${p.id}`}
                className="block rounded-xl p-5 hover:opacity-90 transition-opacity"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <FileText size={18} style={{ color: "var(--text-muted)" }} />
                    <div>
                      <h2 className="text-white font-medium">{p.title}</h2>
                      <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                        {p.organization_name} · {p.program.toUpperCase()} · {p.project_type}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {p.similarity_score > 0 && (
                      <div className="text-right">
                        <span className={`text-lg font-bold ${p.similarity_score >= 95 ? "text-emerald-400" : "text-indigo-400"}`}>
                          {p.similarity_score.toFixed(0)}%
                        </span>
                        <div className="text-xs" style={{ color: "var(--text-muted)" }}>match</div>
                      </div>
                    )}
                    <span className={clsx("px-2.5 py-0.5 rounded-full text-xs font-medium", STATUS_BADGE[p.status])}>
                      {p.status.replace("_", " ")}
                    </span>
                  </div>
                </div>
                {p.gap_report_json?.overall_score !== undefined && (
                  <div className="mt-3 rounded-lg p-3 flex gap-6 text-xs"
                    style={{ background: "var(--card-bg)" }}>
                    <span style={{ color: "var(--text-muted)" }}>
                      Overall: <strong className="text-white">{p.gap_report_json.overall_score}/100</strong>
                    </span>
                    {p.gap_report_json.missing_sections?.length > 0 && (
                      <span className="text-red-400">
                        Missing: {p.gap_report_json.missing_sections.join(", ")}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


