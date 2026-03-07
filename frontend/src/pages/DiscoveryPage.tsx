import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Organization, ProgramMeta, PlatformStats } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import {
  ShieldCheck, ShieldAlert, Clock, TrendingUp, Search,
  RefreshCw, ExternalLink, Code2, GitFork, Zap,
  Route, CheckCircle, ChevronRight, Target,
} from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";

const MRI_META: Record<string, { text: string; cls: string }> = {
  excellent: { text: "< 12h",   cls: "text-emerald-400" },
  good:      { text: "12–48h",  cls: "text-green-400"   },
  fair:      { text: "1–3 days",cls: "text-yellow-400"  },
  poor:      { text: "3+ days", cls: "text-red-400"     },
};
const MRI_COLOR: Record<string, string> = {
  excellent: "text-emerald-400", good: "text-green-400",
  fair: "text-yellow-400",       poor: "text-red-400",
};
const BF_COLOR: Record<string, string> = {
  safe: "text-emerald-400", medium: "text-yellow-400",
  high_risk: "text-red-400", unknown: "text-gray-400",
};
const PROGRAM_COLOR: Record<string, string> = {
  gsoc: "bg-blue-900/40 text-blue-300 border-blue-800",
  c4gt: "bg-green-900/40 text-green-300 border-green-800",
  bsoc: "bg-purple-900/40 text-purple-300 border-purple-800",
  esoc: "bg-orange-900/40 text-orange-300 border-orange-800",
};
const PROGRAM_TAB_ACTIVE: Record<string, string> = {
  all: "border-indigo-500 text-indigo-400",
  gsoc: "border-blue-500 text-blue-400",
  c4gt: "border-green-500 text-green-400",
  bsoc: "border-purple-500 text-purple-400",
  esoc: "border-orange-500 text-orange-400",
};
function goldilocksColor(s: number) {
  return s >= 65 ? "text-emerald-400" : s >= 40 ? "text-indigo-400" : s >= 20 ? "text-yellow-400" : "text-red-400";
}
function goldilocksLabel(s: number) {
  if (s >= 65) return { l: "Highly Accessible", tip: "Strong community — great for first-time contributors" };
  if (s >= 40) return { l: "Good Opportunity",  tip: "Active mentors, moderate competition" };
  if (s >= 20) return { l: "Competitive",       tip: "High quality org — needs solid PRs first" };
  return             { l: "Very Competitive",   tip: "Only experienced contributors get selected" };
}

export default function DiscoveryPage() {
  const [search, setSearch] = useState("");
  const [activeProgram, setActiveProgram] = useState<string>("all");
  const qc = useQueryClient();

  const { data: programs } = useQuery<ProgramMeta[]>({
    queryKey: ["programs"],
    queryFn: () => api.get<ProgramMeta[]>("/api/repo-intel/programs/").then((r) => r.data),
  });

  const { data: stats } = useQuery<PlatformStats>({
    queryKey: ["platform-stats"],
    queryFn: () => api.get<PlatformStats>("/api/repo-intel/stats/").then((r) => r.data),
    refetchInterval: 30_000,
  });

  const { data, isLoading } = useQuery<Organization[]>({
    queryKey: ["organizations", search, activeProgram],
    queryFn: () => {
      const params: Record<string, string> = {
        ordering: "-goldilocks_score",
        ...(search ? { search } : {}),
        ...(activeProgram !== "all" ? { program: activeProgram } : {}),
      };
      return api
        .get<{ results: Organization[] } | Organization[]>("/api/repo-intel/organizations/", { params })
        .then((r) => (Array.isArray(r.data) ? r.data : (r.data as { results: Organization[] }).results ?? []));
    },
  });

  const { data: journeyData } = useQuery({
    queryKey: ["journeys"],
    queryFn: () => api.get("/api/repo-intel/journey/").then((r) => r.data),
  });
  const trackedIds = new Set<string>(
    ((journeyData as any)?.journeys ?? (Array.isArray(journeyData) ? journeyData : []) as any[])
      .map((j: any) => j.org_id)
  );

  const syncMutation = useMutation({
    mutationFn: () => api.post("/api/repo-intel/admin/sync/", { all: true }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["organizations"] });
      qc.invalidateQueries({ queryKey: ["platform-stats"] });
    },
  });

  const tabs = [
    { code: "all", label: "All Programs", count: stats?.total_orgs ?? 0 },
    ...(programs ?? []).map((p) => ({ code: p.code, label: p.short, count: p.org_count })),
  ];

  const activeProgMeta = programs?.find((p) => p.code === activeProgram);

  return (
    <div style={{ background: "var(--space-bg)", minHeight: "100vh" }}>
      {/* Header */}
      <div className="px-8 py-6" style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <div className="max-w-6xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-white">Org Discovery</h1>
            <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
              {stats ? (
                <>
                  <span className="text-white font-medium">{stats.total_orgs}</span> orgs ·{" "}
                  <span className="text-emerald-400 font-medium">{stats.easy_issues}</span> easy issues ready to claim
                </>
              ) : "Ranked by Goldilocks Score — easiest to get selected first"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} />
              <input
                type="text"
                placeholder="Search orgs…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-4 py-2 rounded-lg text-sm text-white focus:outline-none w-52"
                style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}
              />
            </div>
            <button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} className="btn-ghost text-xs">
              <RefreshCw size={13} className={syncMutation.isPending ? "animate-spin" : ""} />
              {syncMutation.isPending ? "Syncing…" : "Sync Live"}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-8 py-6">
        {/* Stats row */}
        {stats && stats.total_orgs > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: "Organizations", value: stats.total_orgs,                    icon: <TrendingUp size={14} />, color: "text-indigo-400" },
              { label: "Open Issues",   value: stats.total_issues,                  icon: <GitFork size={14} />,   color: "text-blue-400"   },
              { label: "Easy GFI",      value: stats.easy_issues,                   icon: <Zap size={14} />,       color: "text-emerald-400"},
              { label: "Avg Score",     value: stats.avg_goldilocks_score.toFixed(0),icon: <Code2 size={14} />,    color: "text-yellow-400" },
            ].map((s) => (
              <div key={s.label} className="card flex items-center gap-3 p-4">
                <span className={s.color}>{s.icon}</span>
                <div>
                  <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                  <div className="text-xs" style={{ color: "var(--text-muted)" }}>{s.label}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Program tabs */}
        <div className="flex gap-1 mb-5 overflow-x-auto" style={{ borderBottom: "1px solid var(--border-dim)" }}>
          {tabs.map((tab) => (
            <button
              key={tab.code}
              onClick={() => setActiveProgram(tab.code)}
              className={clsx(
                "px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors -mb-px",
                activeProgram === tab.code
                  ? (PROGRAM_TAB_ACTIVE[tab.code] ?? "border-indigo-500 text-indigo-400")
                  : "border-transparent hover:text-gray-300"
              )}
              style={activeProgram !== tab.code ? { color: "var(--text-muted)" } : {}}
            >
              {tab.label}
              {tab.count > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px]"
                  style={{ background: "var(--card-bg)", color: "var(--text-muted)" }}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Active program info */}
        {activeProgMeta && (
          <div className="mb-5 rounded-xl p-4 flex items-start justify-between gap-4 flex-wrap"
            style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-white font-semibold">{activeProgMeta.label}</span>
                <a href={activeProgMeta.website} target="_blank" rel="noopener noreferrer"
                  style={{ color: "var(--text-muted)" }} className="hover:text-indigo-400">
                  <ExternalLink size={12} />
                </a>
              </div>
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>{activeProgMeta.description}</p>
            </div>
            <div className="text-right shrink-0 text-xs space-y-1" style={{ color: "var(--text-muted)" }}>
              <div><span className="text-gray-300">Stipend:</span> {activeProgMeta.stipend}</div>
              <div><span className="text-gray-300">Duration:</span> {activeProgMeta.duration}</div>
              <div><span className="text-gray-300">Eligible:</span> {activeProgMeta.eligibility}</div>
            </div>
          </div>
        )}

        {/* Goldilocks legend */}
        <div className="flex items-center gap-5 mb-4 flex-wrap">
          <span className="text-[10px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-muted)" }}>Score key:</span>
          {[
            { r: "65+",   l: "Highly Accessible", c: "text-emerald-400" },
            { r: "40–64", l: "Good Opportunity",  c: "text-indigo-400"  },
            { r: "20–39", l: "Competitive",       c: "text-yellow-400"  },
            { r: "< 20",  l: "Very Competitive",  c: "text-red-400"     },
          ].map((g) => (
            <div key={g.r} className="flex items-center gap-1 text-[11px]">
              <span className={`font-bold ${g.c}`}>{g.r}</span>
              <span style={{ color: "var(--text-muted)" }}>{g.l}</span>
            </div>
          ))}
        </div>

        {/* Org list */}
        {isLoading ? <LoadingSpinner /> : (
          <div className="space-y-2">
            {(data ?? []).map((org, idx) => (
              <OrgCard key={org.id} org={org} rank={idx + 1} isTracked={trackedIds.has(org.id)} qc={qc} />
            ))}
            {(data ?? []).length === 0 && (
              <div className="text-center py-20 rounded-2xl" style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="text-4xl mb-3">🔍</div>
                <p className="font-medium text-white mb-2">No organizations found</p>
                {(!stats || stats.total_orgs === 0) ? (
                  <div className="space-y-2">
                    <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                      The database is empty. Click <strong className="text-white">Sync Live</strong> to load real data.
                    </p>
                    <button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} className="btn-primary text-xs mt-2">
                      {syncMutation.isPending ? "Syncing…" : "Start Sync →"}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>Try a different search or program filter.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function OrgCard({ org, rank, isTracked, qc }: {
  org: Organization; rank: number; isTracked: boolean; qc: any;
}) {
  const [tracked, setTracked] = useState(isTracked);
  const mriRating = org.mri_rating ?? "poor";
  const mri = MRI_META[mriRating] ?? MRI_META.poor;
  const gColor = goldilocksColor(org.goldilocks_score);
  const gLabel = goldilocksLabel(org.goldilocks_score);

  const trackMutation = useMutation({
    mutationFn: () => api.post("/api/repo-intel/journey/", {
      org_id: org.id, target_program: org.program_tags?.[0] ?? "gsoc",
    }),
    onSuccess: () => {
      setTracked(true);
      toast.success(`Tracking ${org.name} — check My Roadmap!`);
      qc.invalidateQueries({ queryKey: ["journeys"] });
    },
    onError: () => toast.error("Could not track — try again."),
  });

  return (
    <div
      className="group rounded-xl transition-all duration-200"
      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "rgba(99,102,241,0.45)";
        (e.currentTarget as HTMLElement).style.boxShadow = "0 0 18px rgba(99,102,241,0.07)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "var(--border-dim)";
        (e.currentTarget as HTMLElement).style.boxShadow = "";
      }}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          {/* Rank + name */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className="text-lg font-bold w-7 text-center shrink-0 mt-0.5 tabular-nums"
              style={{ color: "var(--border-bright)" }}>{rank}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <Link to={`/discovery/${org.id}`}
                  className="text-white font-semibold hover:text-indigo-300 transition-colors">
                  {org.name}
                </Link>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>@{org.github_org}</span>
                {org.last_synced_at && (
                  <span className="text-[10px]" style={{ color: "var(--border-bright)" }}>
                    synced {new Date(org.last_synced_at).toLocaleDateString()}
                  </span>
                )}
                {(org.tracker_count ?? 0) > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full"
                    style={{ background: "rgba(99,102,241,0.15)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.2)" }}
                    title="Other Mochlos users tracking this org">
                    {org.tracker_count} tracking
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {org.program_tags.map((p) => (
                  <span key={p} className={`badge badge-${p}`}>{p}</span>
                ))}
                {(org.tech_tags ?? []).slice(0, 4).map((t) => (
                  <span key={t} className="chip text-[10px] py-0.5">{t}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Score + track */}
          <div className="text-right shrink-0 flex flex-col items-end gap-2">
            <div>
              <div className={`text-2xl font-bold tabular-nums ${gColor}`}>
                {org.goldilocks_score.toFixed(0)}
              </div>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>Goldilocks</div>
            </div>
            {tracked ? (
              <Link to="/roadmap"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                style={{ background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.3)", color: "#10b981" }}>
                <CheckCircle size={11} /> Tracked
              </Link>
            ) : (
              <button
                onClick={(e) => { e.preventDefault(); trackMutation.mutate(); }}
                disabled={trackMutation.isPending}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ background: "rgba(99,102,241,0.2)", border: "1px solid rgba(99,102,241,0.4)", color: "#818cf8" }}>
                <Route size={11} /> {trackMutation.isPending ? "…" : "Track"}
              </button>
            )}
          </div>
        </div>

        {/* Metrics row */}
        <div className="flex items-center gap-5 mt-3 text-xs flex-wrap pl-10">
          <div className="flex items-center gap-1.5">
            {org.bus_factor_flag === "safe"
              ? <ShieldCheck size={12} className={BF_COLOR[org.bus_factor_flag]} />
              : <ShieldAlert  size={12} className={BF_COLOR[org.bus_factor_flag] ?? "text-gray-400"} />}
            <span className={`font-medium ${BF_COLOR[org.bus_factor_flag] ?? "text-gray-400"}`}>
              {org.bus_factor_flag.replace("_", " ")}
            </span>
            <span style={{ color: "var(--text-muted)" }}>bus factor</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock size={12} className={MRI_COLOR[mriRating]} />
            <span className={`font-medium ${MRI_COLOR[mriRating]}`}>{mri.text}</span>
            <span style={{ color: "var(--text-muted)" }}>response</span>
          </div>
          <div className="flex items-center gap-1" title={gLabel.tip}>
            <Target size={11} className={gColor} />
            <span className={`font-medium ${gColor}`}>{gLabel.l}</span>
          </div>
          <Link to={`/discovery/${org.id}`}
            className="ml-auto flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity text-[11px]"
            style={{ color: "var(--text-muted)" }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = "#818cf8")}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-muted)")}>
            View details <ChevronRight size={11} />
          </Link>
        </div>
      </div>

      {/* Smart insight bar */}
      {org.goldilocks_score >= 45 && (
        <div className="px-4 pb-3 pl-10">
          <div className="flex items-center gap-2 text-[11px] rounded-lg px-3 py-1.5"
            style={{ background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.12)" }}>
            <span className="text-emerald-500">✓</span>
            <span style={{ color: "var(--text-muted)" }}>
              {org.avg_mri_hours < 48
                ? `Mentors reply within ${Math.round(org.avg_mri_hours)}h — comment on an issue today for fast feedback`
                : `Accessible codebase with multiple Easy issues — good starting point`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
