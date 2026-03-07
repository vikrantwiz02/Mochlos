import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { ContributionSession } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import toast from "react-hot-toast";
import {
  GitPullRequest, Clock, CheckCircle, XCircle, AlertCircle,
  ExternalLink, ChevronRight, Edit3, GitBranch, Link as LinkIcon,
  FileText, Zap, CheckSquare, Shield,
} from "lucide-react";

// ─── Status meta ─────────────────────────────────────────────────────────────
const STATUS_META: Record<string, { label: string; color: string; bg: string; border: string; icon: React.ReactNode }> = {
  exploring: { label: "Exploring",   color: "#6366f1", bg: "rgba(99,102,241,0.12)",  border: "rgba(99,102,241,0.3)",  icon: <Zap size={12} /> },
  coding:    { label: "Coding",      color: "#f59e0b", bg: "rgba(245,158,11,0.12)",  border: "rgba(245,158,11,0.3)",  icon: <Edit3 size={12} /> },
  pr_ready:  { label: "PR Ready",    color: "#8b5cf6", bg: "rgba(139,92,246,0.12)",  border: "rgba(139,92,246,0.3)",  icon: <GitPullRequest size={12} /> },
  pr_merged: { label: "PR Merged ✓", color: "#10b981", bg: "rgba(16,185,129,0.12)",  border: "rgba(16,185,129,0.3)",  icon: <CheckCircle size={12} /> },
  abandoned: { label: "Abandoned",   color: "#6b7280", bg: "rgba(107,114,128,0.1)",  border: "rgba(107,114,128,0.25)", icon: <XCircle size={12} /> },
};

const STATUS_FLOW: Array<ContributionSession["status"]> = [
  "exploring", "coding", "pr_ready", "pr_merged",
];

// ─── Validation run indicator ─────────────────────────────────────────────────
function ValidationBadge({ check }: { check: "pass" | "fail" | "warn" }) {
  if (check === "pass") return <CheckCircle size={11} className="text-emerald-400" />;
  if (check === "warn") return <AlertCircle size={11} className="text-yellow-400" />;
  return <XCircle size={11} className="text-red-400" />;
}

// ─── Elapsed time helper ──────────────────────────────────────────────────────
function elapsed(start: string): string {
  const ms = Date.now() - new Date(start).getTime();
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  if (d > 0) return `${d}d ${h}h`;
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// ─── Single session card ──────────────────────────────────────────────────────
function SessionCard({ session }: { session: ContributionSession }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    status:      session.status,
    branch_name: session.branch_name,
    pr_url:      session.pr_url,
    notes:       session.notes,
  });

  const meta        = STATUS_META[session.status] ?? STATUS_META.exploring;
  const latestRun   = session.validation_runs[session.validation_runs.length - 1];

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<typeof form>) =>
      api.patch(`/api/contribution/sessions/${session.id}/`, payload),
    onSuccess: () => {
      toast.success("Session updated");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["contribution-sessions"] });
      qc.invalidateQueries({ queryKey: ["readiness-score"] });
    },
    onError: () => toast.error("Update failed"),
  });

  const abandonMutation = useMutation({
    mutationFn: () => api.patch(`/api/contribution/sessions/${session.id}/`, { status: "abandoned" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contribution-sessions"] });
      qc.invalidateQueries({ queryKey: ["readiness-score"] });
    },
  });

  // Next status in the flow
  const flowIdx  = STATUS_FLOW.indexOf(session.status as any);
  const nextStat = flowIdx >= 0 && flowIdx < STATUS_FLOW.length - 1 ? STATUS_FLOW[flowIdx + 1] : null;

  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>

      {/* Header strip */}
      <div className="flex items-center justify-between px-4 py-2.5"
        style={{ background: meta.bg, borderBottom: `1px solid ${meta.border}` }}>
        <div className="flex items-center gap-2">
          <span style={{ color: meta.color }}>{meta.icon}</span>
          <span className="text-xs font-semibold" style={{ color: meta.color }}>{meta.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
            <Clock size={10} /> {elapsed(session.created_at)}
          </span>
          {session.status !== "pr_merged" && session.status !== "abandoned" && (
            <button onClick={() => abandonMutation.mutate()}
              disabled={abandonMutation.isPending}
              className="text-[10px] px-2 py-0.5 rounded"
              style={{ color: "var(--text-muted)", background: "rgba(107,114,128,0.15)" }}>
              Abandon
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        {/* Issue title */}
        <div>
          <div className="flex items-center gap-2">
            {session.issue_url ? (
              <a href={session.issue_url} target="_blank" rel="noopener noreferrer"
                className="font-semibold text-sm text-white hover:text-indigo-300 transition-colors flex items-center gap-1.5">
                {session.issue_title || "Untitled issue"} <ExternalLink size={11} />
              </a>
            ) : (
              <span className="font-semibold text-sm text-white">{session.issue_title || "No issue linked"}</span>
            )}
          </div>
        </div>

        {/* Editing form OR display row */}
        {editing ? (
          <div className="space-y-2.5">
            <div>
              <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: "var(--text-muted)" }}>
                Status
              </label>
              <select
                className="w-full text-sm rounded-lg px-3 py-2 text-white"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as any }))}
              >
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: "var(--text-muted)" }}>
                Branch name
              </label>
              <input
                className="w-full text-sm font-mono rounded-lg px-3 py-2 text-white"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}
                placeholder="gsoc26/issue-42/your-name"
                value={form.branch_name}
                onChange={(e) => setForm((f) => ({ ...f, branch_name: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: "var(--text-muted)" }}>
                PR URL
              </label>
              <input
                className="w-full text-sm rounded-lg px-3 py-2 text-white"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}
                placeholder="https://github.com/org/repo/pull/123"
                value={form.pr_url}
                onChange={(e) => setForm((f) => ({ ...f, pr_url: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: "var(--text-muted)" }}>
                Notes
              </label>
              <textarea
                className="w-full text-sm rounded-lg px-3 py-2 text-white resize-none"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}
                rows={2}
                placeholder="What have you done so far?"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
            <div className="flex gap-2">
              <button
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate(form)}
                className="btn-primary text-xs px-3 py-1.5 rounded-lg disabled:opacity-50">
                {updateMutation.isPending ? "Saving…" : "Save"}
              </button>
              <button onClick={() => setEditing(false)}
                className="btn-ghost text-xs px-3 py-1.5 rounded-lg">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Quick-advance status button */}
            {nextStat && (
              <button
                onClick={() => updateMutation.mutate({ status: nextStat })}
                disabled={updateMutation.isPending}
                className="w-full flex items-center justify-between text-xs px-3 py-2 rounded-lg transition-all"
                style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)", color: "#818cf8" }}>
                <span className="flex items-center gap-1.5">
                  <ChevronRight size={12} />
                  Advance to: <strong>{STATUS_META[nextStat]?.label}</strong>
                </span>
                {updateMutation.isPending ? <Clock size={11} className="animate-spin" /> : null}
              </button>
            )}

            {/* Branch / PR row */}
            <div className="flex flex-wrap gap-3 text-[11px]">
              {session.branch_name && (
                <span className="flex items-center gap-1 font-mono"
                  style={{ color: "var(--text-secondary)" }}>
                  <GitBranch size={11} /> {session.branch_name}
                </span>
              )}
              {session.pr_url && (
                <a href={session.pr_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 transition-colors">
                  <LinkIcon size={11} /> View PR <ExternalLink size={9} />
                </a>
              )}
            </div>

            {session.notes && (
              <p className="text-[11px] leading-relaxed"
                style={{ color: "var(--text-muted)" }}>{session.notes}</p>
            )}

            {/* Validation runs */}
            {latestRun && (
              <div className="rounded-lg px-3 py-2 text-[11px]"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Shield size={11} className="text-indigo-400" />
                  <span className="font-medium text-white">Latest Validation</span>
                  <span className="ml-auto" style={{ color: "var(--text-muted)" }}>
                    {new Date(latestRun.created_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex gap-3">
                  {[
                    { label: "Commit", v: latestRun.commit_message_check },
                    { label: "Branch", v: latestRun.branch_name_check },
                    { label: "Lint",   v: latestRun.lint_check },
                  ].map(({ label, v }) => (
                    <div key={label} className="flex items-center gap-1">
                      <ValidationBadge check={v as any} />
                      <span style={{ color: "var(--text-muted)" }}>{label}</span>
                    </div>
                  ))}
                  <div className="ml-auto flex items-center gap-1">
                    <ValidationBadge check={latestRun.overall as any} />
                    <span className="font-semibold" style={{
                      color: latestRun.overall === "pass" ? "#10b981" : "#ef4444"
                    }}>
                      {latestRun.overall.toUpperCase()}
                    </span>
                  </div>
                </div>
                {latestRun.overall !== "pass" && latestRun.lint_output && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[10px]" style={{ color: "var(--text-muted)" }}>
                      View lint output
                    </summary>
                    <pre className="mt-1 text-[10px] overflow-x-auto whitespace-pre-wrap"
                      style={{ color: "var(--text-secondary)" }}>
                      {latestRun.lint_output}
                    </pre>
                  </details>
                )}
              </div>
            )}

            <button onClick={() => setEditing(true)}
              className="text-[11px] flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}>
              <Edit3 size={11} /> Edit details
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function ContributionTrackerPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | ContributionSession["status"]>("all");

  const { data: sessions, isLoading } = useQuery<ContributionSession[]>({
    queryKey: ["contribution-sessions"],
    queryFn: () =>
      api.get<{ results: ContributionSession[] } | ContributionSession[]>(
        "/api/contribution/sessions/"
      ).then((r) => Array.isArray(r.data) ? r.data : (r.data as any).results ?? []),
    refetchInterval: 30_000,
  });

  const filtered = sessions?.filter(
    (s) => filter === "all" || s.status === filter
  ) ?? [];

  // summary counts
  const counts = sessions
    ? Object.keys(STATUS_META).reduce((acc, k) => {
        acc[k] = sessions.filter((s) => s.status === k).length;
        return acc;
      }, {} as Record<string, number>)
    : {};

  return (
    <div style={{ background: "var(--space-bg)", minHeight: "100vh" }}>
      {/* Top bar */}
      <div className="px-6 py-4"
        style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl font-bold text-white flex items-center gap-2">
                <GitPullRequest size={18} className="text-indigo-400" />
                Contribution Tracker
              </h1>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                Your active issue sessions — advance status as you progress
              </p>
            </div>
            <Link to="/issues" className="btn-primary text-xs px-4 py-2">
              Browse Issues →
            </Link>
          </div>

          {/* Status filter tabs */}
          <div className="flex items-center gap-2 mt-4 flex-wrap">
            {[
              { key: "all", label: `All (${sessions?.length ?? 0})`, color: "var(--text-secondary)" },
              ...Object.entries(STATUS_META).map(([k, v]) => ({
                key: k, label: `${v.label} (${counts[k] ?? 0})`, color: v.color,
              })),
            ].map(({ key, label, color }) => (
              <button
                key={key}
                onClick={() => setFilter(key as any)}
                className="text-[11px] px-3 py-1.5 rounded-lg border transition-all"
                style={{
                  color: filter === key ? color : "var(--text-muted)",
                  background: filter === key ? `${color}20` : "transparent",
                  borderColor: filter === key ? `${color}50` : "var(--border-dim)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">
        {isLoading ? (
          <div className="flex items-center justify-center h-48">
            <LoadingSpinner />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 rounded-2xl"
            style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
            <CheckSquare size={40} className="mx-auto mb-4 text-indigo-400 opacity-50" />
            <h3 className="text-lg font-semibold text-white mb-2">No sessions yet</h3>
            <p className="text-sm mb-6" style={{ color: "var(--text-muted)" }}>
              Click "Start Working on This" on any issue to create a session.
            </p>
            <Link to="/issues" className="btn-primary text-sm px-6 py-2.5">
              Find an Easy Issue →
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Progress summary bar */}
            <div className="grid grid-cols-4 gap-3 mb-2">
              {STATUS_FLOW.map((s) => {
                const m = STATUS_META[s];
                const n = counts[s] ?? 0;
                return (
                  <div key={s} className="rounded-xl p-3 text-center"
                    style={{ background: m.bg, border: `1px solid ${m.border}` }}>
                    <div className="text-2xl font-bold tabular-nums" style={{ color: m.color }}>{n}</div>
                    <div className="text-[10px] mt-0.5" style={{ color: m.color }}>{m.label}</div>
                  </div>
                );
              })}
            </div>

            {/* Cards */}
            {filtered.map((session) => (
              <SessionCard key={session.id} session={session} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
