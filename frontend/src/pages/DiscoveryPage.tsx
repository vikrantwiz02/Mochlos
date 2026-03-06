import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Organization, ProgramMeta, PlatformStats } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import {
  ShieldCheck, ShieldAlert, Clock, TrendingUp, Search,
  RefreshCw, ExternalLink, Code2, GitFork, Zap,
} from "lucide-react";
import clsx from "clsx";

const MRI_COLOR: Record<string, string> = {
  excellent: "text-emerald-400",
  good: "text-green-400",
  fair: "text-yellow-400",
  poor: "text-red-400",
};

const BF_COLOR: Record<string, string> = {
  safe: "text-emerald-400",
  medium: "text-yellow-400",
  high_risk: "text-red-400",
  unknown: "text-gray-400",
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
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white">Org Discovery</h1>
          <p className="text-gray-400 text-sm mt-1">
            {stats ? (
              <>
                <span className="text-white font-medium">{stats.total_orgs}</span> organizations ·{" "}
                <span className="text-white font-medium">{stats.total_issues}</span> issues ·{" "}
                <span className="text-emerald-400 font-medium">{stats.easy_issues}</span> easy GFI
              </>
            ) : (
              "Ranked by Goldilocks Score – easiest to enter first"
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              placeholder="Search orgs…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500 w-52"
            />
          </div>
          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            title="Sync live data from GitHub"
            className="flex items-center gap-2 px-3 py-2 bg-gray-800 border border-gray-700 hover:border-indigo-500 text-gray-300 hover:text-white text-sm rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={syncMutation.isPending ? "animate-spin" : ""} />
            {syncMutation.isPending ? "Syncing…" : "Sync Live"}
          </button>
        </div>
      </div>

      {/* Platform Stats Strip */}
      {stats && stats.total_orgs > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: "Organizations", value: stats.total_orgs, icon: <TrendingUp size={14} />, color: "text-indigo-400" },
            { label: "Open Issues", value: stats.total_issues, icon: <GitFork size={14} />, color: "text-blue-400" },
            { label: "Easy GFI", value: stats.easy_issues, icon: <Zap size={14} />, color: "text-emerald-400" },
            { label: "Avg Goldilocks", value: stats.avg_goldilocks_score.toFixed(0), icon: <Code2 size={14} />, color: "text-yellow-400" },
          ].map((s) => (
            <div key={s.label} className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex items-center gap-3">
              <span className={s.color}>{s.icon}</span>
              <div>
                <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                <div className="text-xs text-gray-500">{s.label}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Program Tabs */}
      <div className="flex gap-1 mb-5 border-b border-gray-800 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.code}
            onClick={() => setActiveProgram(tab.code)}
            className={clsx(
              "px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors -mb-px",
              activeProgram === tab.code
                ? (PROGRAM_TAB_ACTIVE[tab.code] ?? "border-indigo-500 text-indigo-400")
                : "border-transparent text-gray-500 hover:text-gray-300"
            )}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className="ml-2 px-1.5 py-0.5 bg-gray-800 text-gray-400 text-xs rounded-full">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Active program info banner */}
      {activeProgMeta && (
        <div className="mb-5 bg-gray-900/60 border border-gray-800 rounded-xl p-4 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-white font-semibold">{activeProgMeta.label}</span>
              <a href={activeProgMeta.website} target="_blank" rel="noopener noreferrer" className="text-gray-500 hover:text-indigo-400">
                <ExternalLink size={12} />
              </a>
            </div>
            <p className="text-gray-400 text-sm">{activeProgMeta.description}</p>
          </div>
          <div className="text-right shrink-0 text-xs text-gray-500 space-y-1">
            <div><span className="text-gray-300">Stipend:</span> {activeProgMeta.stipend}</div>
            <div><span className="text-gray-300">Duration:</span> {activeProgMeta.duration}</div>
            <div><span className="text-gray-300">Eligible:</span> {activeProgMeta.eligibility}</div>
          </div>
        </div>
      )}

      {/* Org List */}
      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-3">
          {(data ?? []).map((org, idx) => (
            <OrgCard key={org.id} org={org} rank={idx + 1} />
          ))}
          {(data ?? []).length === 0 && (
            <div className="text-center py-16">
              <div className="text-4xl mb-3">🔍</div>
              <p className="text-gray-400 font-medium mb-2">No organizations found</p>
              {(!stats || stats.total_orgs === 0) ? (
                <div className="text-gray-500 text-sm space-y-2">
                  <p>The database is empty. Click <strong className="text-white">Sync Live</strong> to fetch real-time data from GitHub.</p>
                  <button
                    onClick={() => syncMutation.mutate()}
                    disabled={syncMutation.isPending}
                    className="mt-3 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm rounded-lg disabled:opacity-50"
                  >
                    {syncMutation.isPending ? "Syncing…" : "Start Live Sync →"}
                  </button>
                </div>
              ) : (
                <p className="text-gray-500 text-sm">Try a different search or program filter.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OrgCard({ org, rank }: { org: Organization; rank: number }) {
  const mriRating = org.mri_rating ?? "poor";
  return (
    <Link
      to={`/discovery/${org.id}`}
      className="block bg-gray-900 border border-gray-800 rounded-xl p-4 hover:border-indigo-600/70 hover:bg-gray-900/80 transition-all group"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xl font-bold text-gray-700 w-7 text-center shrink-0">{rank}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-white font-semibold group-hover:text-indigo-300 transition-colors truncate">
                {org.name}
              </h2>
              <span className="text-gray-600 text-xs shrink-0">@{org.github_org}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {org.program_tags.map((p) => (
                <span
                  key={p}
                  className={clsx(
                    "px-2 py-0.5 text-[10px] font-medium rounded border uppercase tracking-wide",
                    PROGRAM_COLOR[p] ?? "bg-gray-800 text-gray-400 border-gray-700"
                  )}
                >
                  {p}
                </span>
              ))}
              {(org.tech_tags ?? []).slice(0, 3).map((t) => (
                <span key={t} className="px-2 py-0.5 bg-gray-800 text-gray-400 text-[10px] rounded">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-bold text-indigo-400">{org.goldilocks_score.toFixed(0)}</div>
          <div className="text-[10px] text-gray-600">Goldilocks</div>
        </div>
      </div>

      <div className="flex items-center gap-5 mt-3 text-xs flex-wrap">
        <div className="flex items-center gap-1.5">
          {org.bus_factor_flag === "safe" ? (
            <ShieldCheck size={12} className={BF_COLOR[org.bus_factor_flag]} />
          ) : (
            <ShieldAlert size={12} className={BF_COLOR[org.bus_factor_flag]} />
          )}
          <span className={clsx("font-medium", BF_COLOR[org.bus_factor_flag])}>
            {org.bus_factor_flag.replace("_", " ")}
          </span>
          <span className="text-gray-600">bus factor</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock size={12} className={MRI_COLOR[mriRating]} />
          <span className={clsx("font-medium", MRI_COLOR[mriRating])}>
            {org.avg_mri_hours.toFixed(0)}h
          </span>
          <span className="text-gray-600">MRI</span>
        </div>
        {org.last_synced_at && (
          <span className="text-gray-700 ml-auto">
            synced {new Date(org.last_synced_at).toLocaleDateString()}
          </span>
        )}
      </div>
    </Link>
  );
}
