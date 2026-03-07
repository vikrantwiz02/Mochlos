import React from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useNavigate, Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Issue } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import toast from "react-hot-toast";
import {
  ExternalLink, Sparkles, AlertTriangle, FileCode,
  CheckSquare, MessageSquare, GitPullRequest, Eye, Clock,
  ChevronLeft, Zap, TrendingUp,
} from "lucide-react";

// ─── difficulty meta ────────────────────────────────────────────────────────
const DIFF_META: Record<string, { label: string; color: string; bg: string; border: string; tip: string }> = {
  easy:     { label: "Easy",     color: "#10b981", bg: "rgba(16,185,129,0.08)",  border: "rgba(16,185,129,0.25)",  tip: "Score 0–44 — accessible to first-time contributors" },
  medium:   { label: "Medium",   color: "#f59e0b", bg: "rgba(245,158,11,0.08)",  border: "rgba(245,158,11,0.25)",  tip: "Score 45–64 — requires some domain knowledge" },
  hard:     { label: "Hard",     color: "#f97316", bg: "rgba(249,115,22,0.08)",  border: "rgba(249,115,22,0.25)",  tip: "Score 65+ — complex change or deep expertise needed" },
  anti_gfi: { label: "Not GFI",  color: "#ef4444", bg: "rgba(239,68,68,0.08)",   border: "rgba(239,68,68,0.25)",   tip: "Marked good-first-issue but contains complexity clues" },
};

// ─── attack-plan steps ──────────────────────────────────────────────────────
const PLAN_STEPS = [
  {
    icon: Eye,
    title: "Read the full thread",
    detail: "Open the GitHub issue and read every comment, not just the title. Maintainers often drop hints, rejected approaches, or acceptance criteria in replies.",
    color: "#6366f1",
  },
  {
    icon: FileCode,
    title: "Locate the relevant code",
    detail: "Clone the repo and open the files listed below. Use your editor's 'Go to Definition' and the repo's search to trace the problem to its source.",
    color: "#8b5cf6",
  },
  {
    icon: MessageSquare,
    title: "Comment before you code",
    detail: `Post a short comment saying you'd like to work on this. Example: "Hi, I'd like to tackle this issue. My plan is [X]. Let me know if this sounds good!" This claims the issue and shows professionalism.`,
    color: "#06b6d4",
  },
  {
    icon: GitPullRequest,
    title: "Fix → test → PR",
    detail: "Make the minimal change needed, run the test suite (check CONTRIBUTING.md for commands), then open a PR. In the PR description, write 'Fixes #N' so it auto-closes the issue on merge.",
    color: "#10b981",
  },
  {
    icon: Clock,
    title: "Respond to review within 24 h",
    detail: "Most selection decisions happen in the week after your first PR. Reply to reviewer comments quickly, iterate graciously — this alone separates selected candidates from everyone else.",
    color: "#f59e0b",
  },
];

// ────────────────────────────────────────────────────────────────────────────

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
    onSuccess: () => {
      toast.success("Session started — good luck!");
      navigate("/issues");
    },
  });

  if (isLoading) return <LoadingSpinner />;
  if (!issue) return (
    <div className="p-8 text-center" style={{ color: "var(--text-muted)" }}>
      Issue not found. <Link to="/issues" className="text-indigo-400 hover:underline">Back to issues</Link>
    </div>
  );

  const diff = DIFF_META[issue.nlp_difficulty] ?? DIFF_META.medium;

  return (
    <div style={{ background: "var(--space-bg)", minHeight: "100vh" }}>
      {/* ── top bar ── */}
      <div className="px-6 py-3 flex items-center gap-3 text-xs"
        style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <Link to="/issues"
          className="flex items-center gap-1.5 hover:text-white transition-colors"
          style={{ color: "var(--text-muted)" }}>
          <ChevronLeft size={14} /> All Issues
        </Link>
        <span style={{ color: "var(--border-dim)" }}>/</span>
        <span style={{ color: "var(--text-secondary)" }}>{issue.org_name}</span>
        <span style={{ color: "var(--border-dim)" }}>/</span>
        <span style={{ color: "var(--text-secondary)" }}>{issue.repo_full_name}</span>
      </div>

      <div className="px-6 py-6 max-w-3xl mx-auto space-y-5">

        {/* ── hero header ── */}
        <div className="rounded-xl p-5" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-bold text-white leading-snug mb-3">
                <span style={{ color: "var(--text-muted)" }}>#{issue.number} </span>
                {issue.title}
              </h1>
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* difficulty badge */}
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                  style={{ color: diff.color, background: diff.bg, borderColor: diff.border }}
                  title={diff.tip}>
                  {diff.label}
                </span>
                <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Score: <strong className="text-white">{issue.difficulty_score.toFixed(0)}</strong><span style={{ color: "var(--text-muted)" }}>/100</span>
                </span>
                {issue.labels.map((l) => (
                  <span key={l} className="chip text-[10px]">{l}</span>
                ))}
              </div>
            </div>
            {/* score gauge */}
            <div className="text-center shrink-0">
              <div className="text-3xl font-bold tabular-nums" style={{ color: diff.color }}>
                {issue.difficulty_score.toFixed(0)}
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: "var(--text-muted)" }}>difficulty score</div>
              <div className="flex gap-0.5 mt-2">
                {[
                  { l: "Easy", c: "#10b981" },
                  { l: "Med", c: "#f59e0b" },
                  { l: "Hard", c: "#f97316" },
                ].map(({ l, c }) => (
                  <div key={l} className="text-[9px] px-1.5 py-0.5 rounded"
                    style={{
                      background: l === diff.label.slice(0, 3) || (l === "Easy" && diff.label === "Easy")
                        || (l === "Not" && diff.label === "Not GFI")
                        ? `rgba(${c === "#10b981" ? "16,185,129" : c === "#f59e0b" ? "245,158,11" : "249,115,22"},0.2)`
                        : "transparent",
                      color: c,
                    }}>
                    {l}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── complexity clues warning ── */}
        {issue.complexity_clues_found?.length > 0 && (
          <div className="rounded-xl p-4 flex items-start gap-3"
            style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.2)" }}>
            <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-red-400 mb-0.5">Complexity Clues Detected</div>
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {issue.complexity_clues_found.join(", ")} — read the full thread before claiming this issue; it may be harder than labelled.
              </div>
            </div>
          </div>
        )}

        {/* ── ATTACK PLAN ── */}
        <div className="rounded-xl overflow-hidden"
          style={{ border: "1px solid rgba(99,102,241,0.25)", background: "rgba(99,102,241,0.04)" }}>
          <div className="px-5 py-3 flex items-center gap-2"
            style={{ borderBottom: "1px solid rgba(99,102,241,0.15)", background: "rgba(99,102,241,0.08)" }}>
            <Zap size={15} className="text-indigo-400" />
            <span className="font-semibold text-white text-sm">Your Attack Plan</span>
            <span className="text-xs ml-auto" style={{ color: "var(--text-muted)" }}>5 steps to get this merged</span>
          </div>
          <div className="divide-y" style={{ borderColor: "rgba(99,102,241,0.1)" }}>
            {PLAN_STEPS.map((step, i) => (
              <div key={i} className="flex gap-4 px-5 py-4">
                <div className="shrink-0 flex flex-col items-center gap-1 pt-0.5">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
                    style={{ background: step.color }}>
                    {i + 1}
                  </div>
                  {i < PLAN_STEPS.length - 1 && (
                    <div className="w-px flex-1 mt-1" style={{ background: "var(--border-dim)" }} />
                  )}
                </div>
                <div className="pb-1">
                  <div className="flex items-center gap-2 mb-1">
                    <step.icon size={13} style={{ color: step.color }} />
                    <span className="text-white text-sm font-medium">{step.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {step.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── AI context brief ── */}
        <div className="rounded-xl p-5" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles size={14} className="text-indigo-400" />
              AI Context Brief
            </h2>
            {!issue.context_summary && (
              <button
                onClick={() => generateContext.mutate()}
                disabled={generateContext.isPending}
                className="btn-ghost text-xs px-3 py-1.5 rounded-lg disabled:opacity-40"
              >
                {generateContext.isPending ? "Generating…" : "Generate →"}
              </button>
            )}
          </div>
          {issue.context_summary ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap"
              style={{ color: "var(--text-secondary)" }}>
              {issue.context_summary}
            </p>
          ) : (
            <div className="rounded-lg p-4 text-center"
              style={{ background: "var(--deep-bg)", border: "1px dashed var(--border-dim)" }}>
              <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                Click "Generate" — get a plain-English explanation of what this issue involves and how to approach it.
              </p>
            </div>
          )}
        </div>

        {/* ── relevant files ── */}
        {issue.relevant_files?.length > 0 && (
          <div className="rounded-xl p-5" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <FileCode size={14} className="text-indigo-400" />
              Start Here — Relevant Files
            </h2>
            <div className="flex flex-wrap gap-2">
              {issue.relevant_files.map((f) => (
                <span key={f}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg"
                  style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)", color: "#a5b4fc" }}>
                  <FileCode size={10} className="text-indigo-400" /> {f}
                </span>
              ))}
            </div>
            <p className="text-xs mt-3" style={{ color: "var(--text-muted)" }}>
              Clone the repo and open these files first. They contain the code most likely affected by this issue.
            </p>
          </div>
        )}

        {/* ── PR success heatmap ── */}
        {(() => {
          const heatmap = issue.org_success_heatmap ?? {};
          const entries = Object.entries(heatmap)
            .sort(([, a], [, b]) => (b as number) - (a as number))
            .slice(0, 8);
          if (entries.length === 0) return null;
          const max = Math.max(...entries.map(([, v]) => v as number), 1);
          // highlight dirs that match relevant_files
          const matchedDirs = (issue.relevant_files ?? []).map(f => {
            const parts = f.split("/");
            return parts.length > 1 ? parts.slice(0, -1).join("/") + "/" : "";
          }).filter(Boolean);
          return (
            <div className="rounded-xl p-5" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
                <TrendingUp size={14} className="text-emerald-400" />
                Merge Success Heatmap
              </h2>
              <p className="text-[11px] mb-3" style={{ color: "var(--text-muted)" }}>
                Directories with the most historically merged PRs at this org
              </p>
              <div className="space-y-1.5">
                {entries.map(([dir, count]) => {
                  const pct = Math.round((count as number) / max * 100);
                  const isHot = matchedDirs.some(md => dir.startsWith(md) || md.startsWith(dir));
                  return (
                    <div key={dir}>
                      <div className="flex items-center justify-between text-[11px] mb-0.5">
                        <span className={`font-mono ${isHot ? "text-emerald-300 font-semibold" : ""}`}
                          style={{ color: isHot ? undefined : "var(--text-secondary)" }}>
                          {isHot && "★ "}{dir}
                        </span>
                        <span className="tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {count as number} merger{(count as number) !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <div className="progress-bar h-1.5 rounded-full overflow-hidden">
                        <div className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: isHot ? "#10b981" : "#6366f1",
                          }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {matchedDirs.length > 0 && (
                <p className="text-[11px] mt-3 flex items-center gap-1.5"
                  style={{ color: "var(--text-muted)" }}>
                  <span className="text-emerald-400">★</span> Directories matched to this issue's relevant files
                </p>
              )}
            </div>
          );
        })()}

        {/* ── actions ── */}
        <div className="flex gap-3 pb-8">
          <a
            href={issue.url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm"
          >
            View on GitHub <ExternalLink size={13} />
          </a>
          <button
            onClick={() => startSession.mutate()}
            disabled={startSession.isPending}
            className="btn-primary flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <CheckSquare size={14} />
            {startSession.isPending ? "Starting…" : "Start Working on This →"}
          </button>
        </div>

      </div>
    </div>
  );
}
