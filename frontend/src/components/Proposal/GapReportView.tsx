import React from "react";
import type { GapReport, SectionCheck } from "../../types";
import { CheckCircle, XCircle, AlertCircle } from "lucide-react";

interface Props {
  report: GapReport;
  sections: SectionCheck[];
}

export default function GapReportView({ report, sections }: Props) {
  const score = report.overall_score ?? 0;
  const scoreColor =
    score >= 80 ? "text-emerald-400" :
    score >= 60 ? "text-yellow-400" : "text-red-400";

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-gray-300">AI Gap Report</h2>
        <div className="text-right">
          <span className={`text-2xl font-bold ${scoreColor}`}>{score}</span>
          <span className="text-gray-500 text-sm">/100</span>
        </div>
      </div>

      {/* Similarity */}
      <div className="flex items-center gap-2 mb-4 text-sm">
        <span className="text-gray-500">Similarity to winners:</span>
        <span className="font-bold text-indigo-400">{report.similarity_to_winners ?? 0}%</span>
        {(report.similarity_to_winners ?? 0) >= 95 && (
          <span className="text-emerald-400 text-xs">✔ Target achieved!</span>
        )}
      </div>

      {/* Sections */}
      <div className="space-y-2 mb-4">
        {sections.map((s) => (
          <div key={s.section_name} className="flex items-start gap-2">
            {s.present ? (
              <CheckCircle size={14} className="text-emerald-400 mt-0.5 shrink-0" />
            ) : (
              <XCircle size={14} className="text-red-400 mt-0.5 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-300">{s.section_name}</span>
                <span className={`text-xs font-bold ${s.score >= 60 ? "text-emerald-400" : "text-red-400"}`}>
                  {s.score.toFixed(0)}
                </span>
              </div>
              {s.feedback && (
                <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{s.feedback}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Top improvements */}
      {report.top_improvements?.length > 0 && (
        <div className="bg-gray-800 rounded-lg p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <AlertCircle size={12} className="text-yellow-400" />
            <span className="text-xs font-semibold text-yellow-400">Top Improvements</span>
          </div>
          <ul className="space-y-1">
            {report.top_improvements.map((tip, i) => (
              <li key={i} className="text-xs text-gray-300">
                {i + 1}. {tip}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
