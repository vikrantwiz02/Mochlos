import React from "react";
import type { GapReport, SectionCheck } from "../../types";
import { CheckCircle, XCircle, AlertCircle, TrendingUp } from "lucide-react";

interface Props {
  report: GapReport;
  sections: SectionCheck[];
}

export default function GapReportView({ report, sections }: Props) {
  const score = report.overall_score ?? 0;
  const scoreColor =
    score >= 80 ? "#10b981" :
    score >= 60 ? "#f59e0b" : "#ef4444";
  const scoreLabel =
    score >= 80 ? "Strong" :
    score >= 60 ? "Needs Work" : "Weak";

  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3"
        style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <TrendingUp size={14} className="text-indigo-400" />
          AI Gap Report
        </h2>
        <div className="text-right">
          <span className="text-2xl font-bold tabular-nums" style={{ color: scoreColor }}>{score}</span>
          <span className="text-xs ml-0.5" style={{ color: "var(--text-muted)" }}>/100</span>
          <span className="ml-2 text-xs font-medium" style={{ color: scoreColor }}>{scoreLabel}</span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* Score bar + similarity */}
        <div className="space-y-2">
          <div className="progress-bar h-2 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
              style={{ width: `${score}%`, background: scoreColor }} />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: "var(--text-muted)" }}>Similarity to winners:</span>
            <span className="font-bold text-indigo-400">{report.similarity_to_winners ?? 0}%</span>
            {(report.similarity_to_winners ?? 0) >= 95 && (
              <span className="text-emerald-400">✔ Target achieved!</span>
            )}
          </div>
        </div>

        {/* Sections checklist */}
        {sections.length > 0 && (
          <div className="space-y-1.5">
            {sections.map((s) => (
              <div key={s.section_name} className="flex items-start gap-2.5 p-2.5 rounded-lg"
                style={{ background: "var(--deep-bg)" }}>
                {s.present
                  ? <CheckCircle size={13} className="text-emerald-400 mt-0.5 shrink-0" />
                  : <XCircle    size={13} className="text-red-400 mt-0.5 shrink-0" />}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-white">{s.section_name}</span>
                    <span className="text-xs font-bold tabular-nums"
                      style={{ color: s.score >= 60 ? "#10b981" : "#ef4444" }}>
                      {s.score.toFixed(0)}
                    </span>
                  </div>
                  {s.feedback && (
                    <p className="text-[11px] mt-0.5 leading-relaxed"
                      style={{ color: "var(--text-muted)" }}>{s.feedback}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Missing sections */}
        {report.missing_sections?.length > 0 && (
          <div className="rounded-lg p-3"
            style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.2)" }}>
            <div className="text-[11px] font-semibold text-red-400 mb-1.5">Missing Sections</div>
            <div className="flex flex-wrap gap-1.5">
              {report.missing_sections.map((s, i) => (
                <span key={i} className="text-[10px] px-2 py-0.5 rounded-full"
                  style={{ background: "rgba(239,68,68,0.15)", color: "#fca5a5",
                           border: "1px solid rgba(239,68,68,0.25)" }}>
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Top improvements */}
        {report.top_improvements?.length > 0 && (
          <div className="rounded-lg p-3"
            style={{ background: "rgba(245,158,11,0.07)", border: "1px solid rgba(245,158,11,0.2)" }}>
            <div className="flex items-center gap-1.5 mb-2">
              <AlertCircle size={12} className="text-yellow-400" />
              <span className="text-[11px] font-semibold text-yellow-400">Top Improvements</span>
            </div>
            <ul className="space-y-1.5">
              {report.top_improvements.map((tip, i) => (
                <li key={i} className="flex items-start gap-2 text-xs">
                  <span className="font-bold shrink-0 text-yellow-500">{i + 1}.</span>
                  <span style={{ color: "var(--text-secondary)" }}>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
