import React, { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Issue } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import toast from "react-hot-toast";
import { ExternalLink, Sparkles } from "lucide-react";

const DIFFICULTY_COLOR: Record<string, string> = {
  easy: "bg-emerald-900/40 text-emerald-400 border-emerald-800",
  medium: "bg-yellow-900/40 text-yellow-400 border-yellow-800",
  hard: "bg-orange-900/40 text-orange-400 border-orange-800",
  anti_gfi: "bg-red-900/40 text-red-400 border-red-800",
};

export default function IssueDetailPage() {
  const { issueId } = useParams<{ issueId: string }>();
  const navigate = useNavigate();

  const { data: issue, isLoading, refetch } = useQuery({
    queryKey: ["issue", issueId],
    queryFn: () => api.get<Issue>(`/api/repo-intel/issues/${issueId}/`).then((r) => r.data),
  });

  const generateContext = useMutation({
    mutationFn: () => api.post(`/api/repo-intel/issues/${issueId}/context/`),
    onSuccess: () => { toast.success("Context generated!"); refetch(); },
    onError: () => toast.error("Failed to generate context."),
  });

  const startSession = useMutation({
    mutationFn: () =>
      api.post("/api/contribution/sessions/", { issue: issueId, status: "exploring" }),
    onSuccess: (res) => {
      toast.success("Contribution session started!");
      navigate(`/issues`);
    },
  });

  if (isLoading) return <LoadingSpinner />;
  if (!issue) return <div className="p-6 text-gray-400">Issue not found.</div>;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-4">
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-2">
          <span>{issue.org_name}</span>
          <span>/</span>
          <span>{issue.repo_full_name}</span>
        </div>
        <h1 className="text-xl font-bold text-white">
          #{issue.number} {issue.title}
        </h1>
        <div className="flex items-center gap-3 mt-3 flex-wrap">
          <span className={`text-xs border rounded-full px-2.5 py-0.5 ${DIFFICULTY_COLOR[issue.nlp_difficulty]}`}>
            {issue.nlp_difficulty.replace("_", " ")}
          </span>
          <span className="text-xs text-gray-400">
            Score: <strong className="text-white">{issue.difficulty_score.toFixed(0)}/100</strong>
          </span>
          {issue.labels.map((l) => (
            <span key={l} className="text-[11px] bg-gray-800 text-gray-300 px-2 py-0.5 rounded-full">{l}</span>
          ))}
        </div>
      </div>

      {/* Complexity Clues Warning */}
      {issue.complexity_clues_found.length > 0 && (
        <div className="bg-red-900/20 border border-red-800 rounded-xl p-4 mb-5 text-sm text-red-300">
          <strong className="text-red-400">⚠ Complexity Clues Detected:</strong>{" "}
          {issue.complexity_clues_found.join(", ")}. This may not be a true beginner issue.
        </div>
      )}

      {/* AI Context */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 mb-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
            <Sparkles size={14} className="text-indigo-400" />
            AI Context Brief
          </h2>
          {!issue.context_summary && (
            <button
              onClick={() => generateContext.mutate()}
              disabled={generateContext.isPending}
              className="text-xs text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
            >
              {generateContext.isPending ? "Generating…" : "Generate →"}
            </button>
          )}
        </div>
        {issue.context_summary ? (
          <p className="text-sm text-gray-300 whitespace-pre-wrap">{issue.context_summary}</p>
        ) : (
          <p className="text-sm text-gray-600 italic">
            Click "Generate" to get an AI-powered context summary for this issue.
          </p>
        )}
      </div>

      {/* Relevant Files */}
      {issue.relevant_files.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 mb-5">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Relevant Files</h2>
          <ul className="space-y-1">
            {issue.relevant_files.map((f) => (
              <li key={f} className="text-xs font-mono text-indigo-300">
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <a
          href={issue.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-5 py-2.5 border border-gray-700 text-gray-300 hover:border-gray-500 rounded-lg text-sm transition-colors"
        >
          View on GitHub <ExternalLink size={13} />
        </a>
        <button
          onClick={() => startSession.mutate()}
          disabled={startSession.isPending}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm transition-colors disabled:opacity-50"
        >
          {startSession.isPending ? "Starting…" : "Start Working on This →"}
        </button>
      </div>
    </div>
  );
}
