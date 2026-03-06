import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Organization, UserJourney } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import toast from "react-hot-toast";
import { RefreshCw, ExternalLink, Route, CheckCircle, Zap, Target, TrendingUp, Users, Clock } from "lucide-react";
import clsx from "clsx";

// ── Selection intelligence engine ──────────────────────────────────────────
function getSelectionInsights(org: Organization, journeys: UserJourney[]) {
  const already = journeys.find(j => j.org_id === org.id);
  const score = org.goldilocks_score ?? 0;
  const mri = org.avg_mri_hours ?? 999;
  const busFactor = org.bus_factor_flag ?? "";

  const pros: string[] = [];
  const actions: { icon: string; text: string; urgency: "high" | "med" | "low" }[] = [];

  if (score >= 60) pros.push("High Goldilocks score — mentors are active and accessible");
  else if (score >= 35) pros.push("Moderate acceptance rate — competitive but winnable");
  if (mri < 48) pros.push(`Fast mentor response (avg ${Math.round(mri)}h) — you'll get guidance quickly`);
  if (mri < 72 && mri >= 48) pros.push(`Mentors respond within ${Math.round(mri)}h — reasonable turnaround`);
  if (busFactor === "safe") pros.push("Healthy codebase bus factor — multiple mentors to learn from");

  if (!already) {
    actions.push({ icon: "1", text: "Click Track Journey above to start your roadmap for this org", urgency: "high" });
  }
  if (mri < 48) {
    actions.push({ icon: "2", text: "Comment on an open issue today — mentors reply fast here", urgency: "high" });
  }
  actions.push({ icon: already ? "2" : "3", text: "Fix one Easy issue before writing your proposal draft", urgency: "high" });
  actions.push({ icon: already ? "3" : "4", text: "Join their community channel and introduce yourself", urgency: "med" });
  actions.push({ icon: already ? "4" : "5", text: "Read the last 3 GSoC project ideas for this org to spot patterns", urgency: "low" });

  let selectionOdds = "Moderate";
  let oddsColor = "text-yellow-400";
  if (score >= 65 && mri < 72) { selectionOdds = "High"; oddsColor = "text-emerald-400"; }
  else if (score < 30 || mri > 200) { selectionOdds = "Low — act now"; oddsColor = "text-red-400"; }

  return { pros, actions, selectionOdds, oddsColor, alreadyTracking: !!already };
}

export default function OrgDetailPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const qc = useQueryClient();
  const [tracked, setTracked] = useState(false);

  const { data: org, isLoading } = useQuery({
    queryKey: ["organization", orgId],
    queryFn: () => api.get<Organization>(`/api/repo-intel/organizations/${orgId}/`).then((r) => r.data),
  });

  const { data: journeyData } = useQuery({
    queryKey: ["journeys"],
    queryFn: () => api.get<any>("/api/repo-intel/journey/").then((r) => r.data),
  });

  const reAnalyze = useMutation({
    mutationFn: () => api.post(`/api/repo-intel/organizations/${orgId}/analyze/`),
    onSuccess: () => {
      toast.success("Analysis queued! Refresh in a few minutes.");
      qc.invalidateQueries({ queryKey: ["organization", orgId] });
    },
  });

  const trackJourney = useMutation({
    mutationFn: () => api.post("/api/repo-intel/journey/", { org_id: orgId, target_program: "gsoc" }),
    onSuccess: () => {
      setTracked(true);
      toast.success("Journey tracked! Go to My Roadmap to see your steps.");
      qc.invalidateQueries({ queryKey: ["journeys"] });
    },
    onError: () => toast.error("Could not track — try again."),
  });

  if (isLoading) return <LoadingSpinner />;
  if (!org) return (
    <div className="p-8 text-center">
      <div className="text-4xl mb-3">404</div>
      <p className="text-white font-semibold mb-1">Organization not found</p>
      <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>This org may not be synced yet.</p>
      <Link to="/discovery" className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg">Browse Orgs</Link>
    </div>
  );

  const journeys: UserJourney[] = journeyData?.journeys ?? journeyData ?? [];
  const alreadyTracking = journeys.some((j: any) => j.org_id === org.id || j.org_id === orgId) || tracked;
  const insights = getSelectionInsights(org, journeys);

  const heatmapData = Object.entries(
    org.success_heatmap && typeof org.success_heatmap === "object" ? org.success_heatmap : {}
  )
    .sort((a, b) => (b[1] as number) - (a[1] as number))
    .slice(0, 15)
    .map(([dir, score]) => ({ dir: dir.replace(/^src\//, ""), score }));

  const commitData = (Array.isArray(org.commit_data_52w) ? org.commit_data_52w : [])
    .slice(0, 10)
    .map((c: any) => ({ name: c.login, commits: c.commits, pct: c.pct }));

  const urgencyColor = { high: "text-red-400", med: "text-yellow-400", low: "text-emerald-400" };

  return (
    <div style={{ background: "var(--space-bg)", minHeight: "100vh" }}>
      {/* Header */}
      <div className="px-8 py-6" style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <div className="flex items-start justify-between max-w-5xl mx-auto">
          <div>
            <h1 className="text-2xl font-bold text-white">{org.name}</h1>
            <a
              href={`https://github.com/${org.github_org}`}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 text-indigo-400 text-sm mt-1 hover:text-indigo-300"
            >
              @{org.github_org} <ExternalLink size={12} />
            </a>
            <p className="text-sm mt-2 max-w-xl" style={{ color: "var(--text-muted)" }}>{org.description}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => reAnalyze.mutate()}
              disabled={reAnalyze.isPending}
              className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg transition-colors"
              style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)", color: "var(--text-secondary)" }}
            >
              <RefreshCw size={12} className={reAnalyze.isPending ? "animate-spin" : ""} />
              Re-analyze
            </button>
            {alreadyTracking ? (
              <Link
                to="/roadmap"
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors bg-emerald-700 hover:bg-emerald-600 text-white"
              >
                <CheckCircle size={14} />
                Tracked — View Roadmap
              </Link>
            ) : (
              <button
                onClick={() => trackJourney.mutate()}
                disabled={trackJourney.isPending}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
              >
                <Route size={14} />
                {trackJourney.isPending ? "Tracking..." : "Track Journey"}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="px-8 py-6 max-w-5xl mx-auto">
        {/* Metric Cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <MetricCard title="Goldilocks Score" value={`${org.goldilocks_score.toFixed(1)}/100`} color="indigo" />
          <MetricCard title="Mentor Response" value={`${org.avg_mri_hours.toFixed(0)}h avg`}
            sub={org.mri_rating} color={org.avg_mri_hours < 48 ? "green" : "yellow"} />
          <MetricCard title="Bus Factor" value={org.bus_factor_flag.replace("_", " ")}
            sub={`${org.top_contributor_pct?.toFixed(0)}% by top contributor`}
            color={org.bus_factor_flag === "safe" ? "green" : org.bus_factor_flag === "high_risk" ? "red" : "yellow"} />
        </div>

        {/* ── Selection Intelligence Panel ─────────────────────────────────── */}
        <div className="rounded-2xl p-5 mb-6" style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.1), rgba(139,92,246,0.06))", border: "1px solid rgba(99,102,241,0.3)" }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Target size={16} className="text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Your Selection Intelligence</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>Selection Odds:</span>
              <span className={`text-sm font-bold ${insights.oddsColor}`}>{insights.selectionOdds}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Why this org is good for you */}
            <div>
              <p className="text-xs font-semibold text-emerald-400 mb-2 flex items-center gap-1"><TrendingUp size={11} /> Why this org works for you</p>
              <div className="space-y-1.5">
                {insights.pros.map((p, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                    <span className="text-emerald-400 shrink-0 mt-0.5">✓</span>
                    {p}
                  </div>
                ))}
                {insights.pros.length === 0 && (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>Sync more data to see personalized insights.</p>
                )}
              </div>
            </div>

            {/* What to do next */}
            <div>
              <p className="text-xs font-semibold text-indigo-400 mb-2 flex items-center gap-1"><Zap size={11} /> Exactly what to do next</p>
              <div className="space-y-1.5">
                {insights.actions.map((a, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    <span className={`font-bold shrink-0 ${urgencyColor[a.urgency]}`}>{a.icon}.</span>
                    <span style={{ color: "var(--text-secondary)" }}>{a.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Success Heatmap */}
        {heatmapData.length > 0 && (
          <Section title="Success Heatmap — Where Past Students Contributed">
            <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>Darker bars = more student PRs merged there. Start here for your first contribution.</p>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={heatmapData} layout="vertical">
                <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 11 }} />
                <YAxis type="category" dataKey="dir" width={130} tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }} labelStyle={{ color: "#f9fafb" }} />
                <Bar dataKey="score" radius={[0, 4, 4, 0]}>
                  {heatmapData.map((entry, i) => (
                    <Cell key={i} fill={(entry.score as number) > 3 ? "#6366f1" : (entry.score as number) > 0 ? "#4f46e5" : "#1f2937"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Section>
        )}

        {/* Commit Distribution */}
        {commitData.length > 0 && (
          <Section title="Commit Distribution (52 weeks) — Who owns this codebase">
            <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>A safe bus factor means the codebase is spread across many contributors — easier to get attention from a mentor.</p>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={commitData}>
                <XAxis dataKey="name" tick={{ fill: "#6b7280", fontSize: 11 }} />
                <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }} />
                <Bar dataKey="commits" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Section>
        )}

        {/* CTA row */}
        <div className="flex gap-3 mt-6">
          <Link
            to={`/issues?org=${org.github_org}`}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg transition-colors text-sm"
          >
            Browse Easy Issues for this Org →
          </Link>
          {alreadyTracking && (
            <Link
              to="/roadmap"
              className="px-5 py-2.5 text-sm font-medium rounded-lg transition-colors"
              style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)", color: "var(--text-secondary)" }}
            >
              View My Roadmap →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, sub, color }: {
  title: string; value: string; sub?: string;
  color: "indigo" | "green" | "red" | "yellow";
}) {
  const colorMap = { indigo: "text-indigo-400", green: "text-emerald-400", red: "text-red-400", yellow: "text-yellow-400" };
  return (
    <div className="rounded-xl p-4" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
      <div className="text-xs uppercase tracking-wide mb-1" style={{ color: "var(--text-muted)" }}>{title}</div>
      <div className={`text-2xl font-bold capitalize ${colorMap[color]}`}>{value}</div>
      {sub && <div className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>{sub}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl p-5 mb-4" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
      <h2 className="text-sm font-semibold text-gray-300 mb-2">{title}</h2>
      {children}
    </div>
  );
}
