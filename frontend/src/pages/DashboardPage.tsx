import React, { useEffect, useRef, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import type {
  PlatformStats, RecommendedOrg, Issue, Proposal,
  UserJourney, SelectionProbability, ReadinessScore,
} from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import {
  TrendingUp, GitPullRequest, FileText, Zap, Building2, GitFork,
  BarChart2, Star, ChevronRight, RefreshCw, Route, ArrowUpRight,
  Shield, Clock, Target, Sparkles, BookOpen, ExternalLink,
  Activity, Users, CheckCircle2, AlertCircle, Info, Calendar,
  Crosshair, Flame, Trophy, ChevronDown, ChevronUp,
} from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";

// ─── Animated counter ────────────────────────────────────────────────────────
function AnimatedNumber({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = value;
    const duration = 900;
    const step = (timestamp: number, startTime: number) => {
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(eased * target) + suffix;
      if (progress < 1) requestAnimationFrame((t) => step(t, startTime));
    };
    requestAnimationFrame((t) => step(t, t));
  }, [value, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

// ─── SVG Probability Gauge ───────────────────────────────────────────────────
function ProbabilityGauge({ score, maxScore = 98 }: { score: number; maxScore?: number }) {
  const animRef = useRef<number>(0);
  const [displayPct, setDisplayPct] = useState(0);
  const pct = Math.min(1, score / maxScore);

  useEffect(() => {
    let start: number | null = null;
    const animate = (ts: number) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / 1200, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayPct(eased * pct);
      if (progress < 1) animRef.current = requestAnimationFrame(animate);
    };
    animRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animRef.current);
  }, [pct]);

  // Semicircle arc geometry (cx=100, cy=100, r=75)
  const cx = 100, cy = 100, r = 75;
  const arcX = (p: number) => cx + r * Math.cos(Math.PI - p * Math.PI);
  const arcY = (p: number) => cy - r * Math.sin(p * Math.PI);
  const startX = cx - r, startY = cy;   // left tip (0%)
  const endX = cx + r, endY = cy;       // right tip (100%)
  const fillX = arcX(displayPct), fillY = arcY(displayPct);
  const largeArc = displayPct > 0.5 ? 1 : 0;

  const scoreColor =
    score >= 80 ? "#10b981" :
    score >= 60 ? "#6366f1" :
    score >= 40 ? "#f59e0b" :
    "#ef4444";

  const scoreLabel =
    score >= 80 ? "ELITE CONTENDER" :
    score >= 60 ? "STRONG CANDIDATE" :
    score >= 40 ? "BUILDING PROFILE" :
    "GETTING STARTED";

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 110" width="200" height="110" className="overflow-visible">
        {/* Track arc */}
        <path
          d={`M ${startX},${startY} A ${r},${r} 0 0 1 ${endX},${endY}`}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Fill arc */}
        {displayPct > 0.002 && (
          <path
            d={`M ${startX},${startY} A ${r},${r} 0 ${largeArc} 1 ${fillX},${fillY}`}
            fill="none"
            stroke={scoreColor}
            strokeWidth="12"
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 6px ${scoreColor}80)` }}
          />
        )}
        {/* Needle dot */}
        {displayPct > 0.005 && (
          <circle cx={fillX} cy={fillY} r="6" fill={scoreColor}
            style={{ filter: `drop-shadow(0 0 8px ${scoreColor})` }} />
        )}
        {/* Centre score */}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="30" fontWeight="700"
          fill={scoreColor} fontFamily="monospace">
          {Math.round(displayPct * maxScore)}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.4)">
          / {maxScore} pts
        </text>
      </svg>
      <div className="text-center -mt-1">
        <div className="text-[10px] font-bold tracking-widest" style={{ color: scoreColor }}>
          {scoreLabel}
        </div>
        <div className="text-[10px] mt-0.5" style={{ color: "var(--text-muted)" }}>
          Selection Probability Score
        </div>
      </div>
    </div>
  );
}

// ─── Battle-plan action row ───────────────────────────────────────────────────
function BattlePlanItem({
  action, impact, priority, index,
}: { action: string; impact: string; priority: string; index: number }) {
  const meta: Record<string, { color: string; bg: string; Icon: React.ElementType }> = {
    critical: { color: "#ef4444", bg: "rgba(239,68,68,0.1)",  Icon: AlertCircle },
    high:     { color: "#f59e0b", bg: "rgba(245,158,11,0.1)", Icon: Flame },
    medium:   { color: "#6366f1", bg: "rgba(99,102,241,0.1)", Icon: Target },
    low:      { color: "#6b7280", bg: "rgba(107,114,128,0.1)",Icon: Info },
  };
  const m = meta[priority] ?? meta.low;
  return (
    <div
      className="flex items-center gap-3 p-3 rounded-xl animate-fade-up"
      style={{ background: m.bg, border: `1px solid ${m.color}30`, animationDelay: `${index * 0.08}s` }}
    >
      <div className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center"
        style={{ background: `${m.color}25` }}>
        <m.Icon size={11} style={{ color: m.color }} />
      </div>
      <span className="flex-1 text-xs leading-snug" style={{ color: "var(--text-secondary)" }}>
        {action}
      </span>
      <span className="text-xs font-bold tabular-nums shrink-0" style={{ color: m.color }}>
        {impact}
      </span>
    </div>
  );
}

// ─── Factor progress bar ──────────────────────────────────────────────────────
function FactorBar({ label, pts, max }: { label: string; pts: number; max: number }) {
  const pct = Math.round((pts / max) * 100);
  const color = pct >= 80 ? "#10b981" : pct >= 50 ? "#6366f1" : pct >= 20 ? "#f59e0b" : "#ef4444";
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] w-28 shrink-0" style={{ color: "var(--text-muted)" }}>{label}</span>
      <div className="flex-1 h-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.07)" }}>
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 4px ${color}80` }} />
      </div>
      <span className="text-[10px] tabular-nums w-10 text-right shrink-0" style={{ color: "var(--text-muted)" }}>
        {pts}/{max}
      </span>
    </div>
  );
}

// ─── Countdown card ───────────────────────────────────────────────────────────
function CountdownCard({ item }: { item: SelectionProbability["timeline"][0] }) {
  const PROG_STYLE: Record<string, { bg: string; text: string }> = {
    gsoc:      { bg: "bg-blue-950/40",   text: "text-blue-300"   },
    c4gt:      { bg: "bg-green-950/40",  text: "text-green-300"  },
    bsoc:      { bg: "bg-purple-950/40", text: "text-purple-300" },
    esoc:      { bg: "bg-orange-950/40", text: "text-orange-300" },
    lfx:       { bg: "bg-pink-950/40",   text: "text-pink-300"   },
    outreachy: { bg: "bg-teal-950/40",   text: "text-teal-300"   },
  };
  const s = PROG_STYLE[item.code] ?? PROG_STYLE.gsoc;
  const isOpen = item.phase === "open";
  const isClosed = item.phase === "closed";

  return (
    <div className={clsx("rounded-xl p-3 border transition-all", s.bg,
      isOpen ? "border-indigo-700/50" : "border-transparent"
    )}>
      <div className="flex items-center justify-between mb-2">
        <span className={clsx("text-xs font-bold uppercase tracking-wide", s.text)}>{item.code}</span>
        <span className={clsx(
          "text-[9px] font-bold uppercase px-1.5 py-0.5 rounded",
          isOpen  ? "bg-emerald-500/20 text-emerald-400" :
          isClosed ? "bg-red-500/20 text-red-400" :
                     "bg-indigo-500/20 text-indigo-400"
        )}>
          {isOpen ? "OPEN" : isClosed ? "CLOSED" : "UPCOMING"}
        </span>
      </div>
      {isClosed ? (
        <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Apps closed · Next cycle soon</p>
      ) : isOpen ? (
        <div>
          <div className={clsx("text-2xl font-mono font-bold tabular-nums", s.text)}>
            {item.days_to_close}
          </div>
          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>days to apply</div>
        </div>
      ) : (
        <div>
          <div className={clsx("text-2xl font-mono font-bold tabular-nums", s.text)}>
            {item.days_to_open}
          </div>
          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>days until open</div>
          <div className="text-[10px] mt-1" style={{ color: "var(--text-muted)" }}>
            closes {new Date(item.apps_close).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Phase label map ─────────────────────────────────────────────────────────
const PHASE_META: Record<string, { label: string; color: string; pct: number }> = {
  explore:     { label: "Exploring", color: "text-blue-400",    pct: 10 },
  first_issue: { label: "First PR",  color: "text-emerald-400", pct: 35 },
  regular:     { label: "Building",  color: "text-purple-400",  pct: 65 },
  proposal:    { label: "Proposing", color: "text-yellow-400",  pct: 85 },
  submitted:   { label: "Submitted", color: "text-indigo-400",  pct: 95 },
  selected:    { label: "Selected!", color: "text-emerald-300", pct: 100 },
};

const PROGRAM_STYLE: Record<string, { bg: string; text: string; activeBg: string }> = {
  gsoc:      { bg: "bg-blue-950/30",   text: "text-blue-300",   activeBg: "bg-blue-700/40"   },
  c4gt:      { bg: "bg-green-950/30",  text: "text-green-300",  activeBg: "bg-green-700/40"  },
  bsoc:      { bg: "bg-purple-950/30", text: "text-purple-300", activeBg: "bg-purple-700/40" },
  esoc:      { bg: "bg-orange-950/30", text: "text-orange-300", activeBg: "bg-orange-700/40" },
  lfx:       { bg: "bg-pink-950/30",   text: "text-pink-300",   activeBg: "bg-pink-700/40"   },
  outreachy: { bg: "bg-teal-950/30",   text: "text-teal-300",   activeBg: "bg-teal-700/40"   },
};

const ALL_PROGRAMS = ["gsoc", "c4gt", "bsoc", "esoc", "lfx", "outreachy"];

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user, setUser } = useAuthStore();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showFactors, setShowFactors] = useState(true);
  const targetPrograms: string[] = (user as any)?.target_programs ?? [];

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: stats } = useQuery<PlatformStats>({
    queryKey: ["platform-stats"],
    queryFn: () => api.get<PlatformStats>("/api/repo-intel/stats/").then((r) => r.data),
    refetchInterval: 60_000,
  });

  const { data: probability, isLoading: probLoading } = useQuery<SelectionProbability>({
    queryKey: ["selection-probability"],
    queryFn: () => api.get<SelectionProbability>("/api/repo-intel/selection-probability/").then((r) => r.data),
    refetchInterval: 120_000,
  });

  const { data: recommendations } = useQuery<RecommendedOrg[]>({
    queryKey: ["recommendations"],
    queryFn: () => api.get<RecommendedOrg[]>("/api/repo-intel/recommendations/?limit=6").then((r) => r.data),
  });

  const { data: journeys } = useQuery<UserJourney[]>({
    queryKey: ["journeys"],
    queryFn: () => api.get<UserJourney[]>("/api/repo-intel/journey/").then((r) => r.data),
  });

  const { data: issues } = useQuery<Issue[]>({
    queryKey: ["issues-top5"],
    queryFn: () =>
      api.get<{ results: Issue[] }>("/api/repo-intel/issues/", {
        params: { ordering: "difficulty_score", page_size: 5, nlp_difficulty: "easy" },
      }).then((r) => r.data.results ?? []),
  });

  const { data: proposals } = useQuery<Proposal[]>({
    queryKey: ["proposals-recent"],
    queryFn: () =>
      api.get<{ results: Proposal[] }>("/api/proposal/proposals/", {
        params: { page_size: 3 },
      }).then((r) => r.data.results ?? []),
  });

  const { data: readiness } = useQuery<ReadinessScore>({
    queryKey: ["readiness-score"],
    queryFn: () => api.get<ReadinessScore>("/api/repo-intel/readiness/").then((r) => r.data),
    refetchInterval: 120_000,
  });

  // ── Mutations ─────────────────────────────────────────────────────────────
  const profileMutation = useMutation({
    mutationFn: (programs: string[]) =>
      api.patch("/api/auth/profile/", { target_programs: programs }),
    onSuccess: (_data, programs) => {
      if (user) setUser({ ...(user as any), target_programs: programs });
      qc.invalidateQueries({ queryKey: ["recommendations"] });
      qc.invalidateQueries({ queryKey: ["selection-probability"] });
      const label = programs.length
        ? `Targeting: ${programs.map((p) => p.toUpperCase()).join(", ")}`
        : "No programs targeted";
      toast.success(label, { duration: 2500, icon: "🎯" });
    },
    onError: () => {
      toast.error("Couldn't save targeting — please try again.");
    },
  });

  const toggleProgram = useCallback((code: string) => {
    const updated = targetPrograms.includes(code)
      ? targetPrograms.filter((p) => p !== code)
      : [...targetPrograms, code];
    profileMutation.mutate(updated);
  }, [targetPrograms, profileMutation]);

  const syncMutation = useMutation({
    mutationFn: () => api.post("/api/repo-intel/admin/sync/", { all: true }),
    onSuccess: (data: any) => {
      toast.success(data?.message ?? "Sync started — stats will refresh in ~30s.", { duration: 5000 });
      qc.invalidateQueries({ queryKey: ["platform-stats"] });
      qc.invalidateQueries({ queryKey: ["recommendations"] });
      // Re-fetch stats after background sync likely finishes
      setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["platform-stats"] });
        qc.invalidateQueries({ queryKey: ["recommendations"] });
      }, 30000);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error ?? "Sync failed. Check your GitHub token.");
    },
  });

  const discoverMutation = useMutation({
    mutationFn: () => api.post("/api/repo-intel/admin/discover/", { sync: true, sync_limit: 8 }),
    onSuccess: (data: any) => {
      toast.success(data?.message ?? "Discovery started — new orgs will appear in ~60s.", { duration: 6000 });
      setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["platform-stats"] });
        qc.invalidateQueries({ queryKey: ["recommendations"] });
      }, 15000);
      setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["platform-stats"] });
        qc.invalidateQueries({ queryKey: ["recommendations"] });
      }, 60000);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error ?? "Discovery failed. Check your GitHub token.");
    },
  });

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="min-h-full" style={{ background: "var(--space-bg)" }}>

      {/* ─── Hero Header ──────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden px-8 py-7"
        style={{ borderBottom: "1px solid var(--border-dim)", background: "var(--deep-bg)" }}>
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full opacity-10 blur-3xl"
          style={{ background: "radial-gradient(circle, #6366f1, #a855f7)" }} />
        <div className="relative max-w-6xl mx-auto">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Sparkles size={13} className="text-indigo-400" />
                <span className="text-sm" style={{ color: "var(--text-muted)" }}>
                  {greeting},{" "}
                  <span className="text-indigo-300 font-medium">{user?.username ?? "contributor"}</span>
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-2">
                Selection{" "}<span className="gradient-text">Command Center</span>
              </h1>
              {/* Program switcher */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-widest font-medium"
                  style={{ color: "var(--text-muted)" }}>Targeting:</span>
                {ALL_PROGRAMS.map((code) => {
                  const s = PROGRAM_STYLE[code] ?? PROGRAM_STYLE.gsoc;
                  const active = targetPrograms.includes(code);
                  return (
                    <button
                      key={code}
                      onClick={() => toggleProgram(code)}
                      disabled={profileMutation.isPending}
                      className={clsx(
                        "px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wide border transition-all duration-200",
                        active ? [s.activeBg, s.text, "border-current shadow-lg scale-105"] :
                                 [s.bg, "text-gray-500", "border-transparent hover:border-gray-700/50 hover:text-gray-400"]
                      )}
                    >
                      {active && <span className="mr-1">✓</span>}{code}
                    </button>
                  );
                })}
                {profileMutation.isPending && (
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>saving…</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => discoverMutation.mutate()}
                disabled={discoverMutation.isPending} className="btn-ghost text-xs">
                <Activity size={13} className={discoverMutation.isPending ? "animate-pulse" : ""} />
                {discoverMutation.isPending ? "Discovering…" : "Discover Orgs"}
              </button>
              <button onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending} className="btn-primary text-xs">
                <RefreshCw size={13} className={syncMutation.isPending ? "animate-spin" : ""} />
                {syncMutation.isPending ? "Syncing…" : "Sync Data"}
              </button>
            </div>
          </div>

          {/* Stats row */}
          {stats && (
            <div className="grid grid-cols-4 gap-3 mt-5">
              {[
                { label: "Orgs Tracked",   value: stats.total_orgs,                    icon: <Building2 size={14} />, color: "text-indigo-400", glow: "#6366f1" },
                { label: "Open Issues",    value: stats.total_issues,                  icon: <GitFork size={14} />,   color: "text-blue-400",   glow: "#3b82f6" },
                { label: "Easy GFI",       value: stats.easy_issues,                   icon: <Zap size={14} />,       color: "text-emerald-400",glow: "#10b981" },
                { label: "Orgs Synced",    value: stats.synced_orgs,                   icon: <BarChart2 size={14} />, color: "text-yellow-400", glow: "#f59e0b" },
              ].map((s) => (
                <div key={s.label} className="card animate-fade-up"
                  style={{ boxShadow: `0 0 20px ${s.glow}15` }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={s.color}>{s.icon}</span>
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>{s.label}</span>
                  </div>
                  <div className={`text-2xl font-bold tabular-nums ${s.color}`}>
                    <AnimatedNumber value={s.value} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ─── Probability Command Row ───────────────────────────────────────── */}
      <div className="max-w-6xl mx-auto px-8 pt-6">
        <div className="rounded-2xl p-5 mb-5"
          style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)",
            boxShadow: "0 0 40px rgba(99,102,241,0.08)" }}>
          <div className="flex items-center gap-2 mb-4">
            <Crosshair size={15} className="text-indigo-400" />
            <h2 className="text-sm font-semibold text-gray-200">Your Selection Probability</h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/20">
              LIVE
            </span>
          </div>

          {probLoading ? (
            <div className="flex items-center justify-center h-32">
              <LoadingSpinner size="md" />
            </div>
          ) : probability ? (
            <div className="grid grid-cols-3 gap-5">
              {/* Gauge */}
              <div className="flex flex-col items-center justify-center">
                <ProbabilityGauge score={probability.score} maxScore={probability.max_score} />
                <div className="text-center mt-2">
                  <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {probability.journeys_count} org{probability.journeys_count !== 1 ? "s" : ""} tracked ·{" "}
                    {probability.total_steps} steps done
                  </span>
                </div>
              </div>

              {/* Factor bars + expand */}
              <div className="flex flex-col justify-center gap-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    Score Breakdown
                  </span>
                  <button onClick={() => setShowFactors((v) => !v)}
                    className="text-[10px] text-indigo-400 flex items-center gap-0.5">
                    {showFactors ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                    {showFactors ? "less" : "details"}
                  </button>
                </div>
                {Object.entries(probability.factors)
                  .filter((_, i) => showFactors || i < 4)
                  .map(([key, f]) => (
                    <FactorBar key={key} label={f.label} pts={f.pts} max={f.max} />
                  ))}
                <div className="mt-1 pt-2" style={{ borderTop: "1px solid var(--border-dim)" }}>
                  <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    Total: <span className="text-indigo-300 font-bold">{probability.score}</span> / 98 pts
                    · <span className="text-indigo-300 font-bold">{probability.pct}%</span>
                  </div>
                </div>
              </div>

              {/* Battle Plan */}
              <div className="flex flex-col justify-center">
                <div className="flex items-center gap-1.5 mb-2">
                  <Trophy size={13} className="text-yellow-400" />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-yellow-400/90">
                    Battle Plan
                  </span>
                </div>
                <div className="space-y-1.5">
                  {probability.next_actions.map((a, i) => (
                    <BattlePlanItem
                      key={i}
                      action={a.action}
                      impact={a.impact}
                      priority={a.priority}
                      index={i}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                Start tracking an org to see your selection probability
              </p>
              <Link to="/discovery" className="btn-primary text-xs mt-3 inline-flex">
                Go to Discovery →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* ─── Main Grid ────────────────────────────────────────────────────── */}
      <div className="max-w-6xl mx-auto px-8 pb-8 grid grid-cols-3 gap-5">

        {/* ── Left 2/3 ── */}
        <div className="col-span-2 space-y-5">

          {/* Recommendations */}
          <Section
            title="Recommended for You"
            subtitle={`Based on your ${(user as any)?.preferred_stacks?.join(", ") || "skills"}`}
            icon={<Target size={15} className="text-indigo-400" />}
            action={<Link to="/discovery" className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
              Full discovery <ChevronRight size={12} />
            </Link>}
          >
            {recommendations ? (
              <div className="grid grid-cols-2 gap-3">
                {recommendations.slice(0, 6).map((org, i) => (
                  <RecommendationCard key={org.id} org={org} delay={i} />
                ))}
                {recommendations.length === 0 && <EmptyRecommendations />}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {[1,2,3,4].map((i) => (
                  <div key={i} className="h-24 skeleton rounded-xl" />
                ))}
              </div>
            )}
          </Section>

          {/* Active Journeys */}
          {journeys && journeys.length > 0 && (
            <Section
              title="Active Journeys"
              subtitle="Your contribution roadmaps in progress"
              icon={<Route size={15} className="text-purple-400" />}
              action={<Link to="/roadmap" className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
                View all <ChevronRight size={12} />
              </Link>}
            >
              <div className="space-y-2">
                {journeys.slice(0, 3).map((j) => (
                  <JourneyCard key={j.id} journey={j} />
                ))}
              </div>
            </Section>
          )}

          {/* Good First Issues */}
          <Section
            title="Good First Issues"
            subtitle="AI-ranked by ease of contribution"
            icon={<GitPullRequest size={15} className="text-emerald-400" />}
            action={<Link to="/issues" className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
              All issues <ChevronRight size={12} />
            </Link>}
          >
            {issues ? (
              <div className="space-y-1.5">
                {issues.map((issue, i) => (
                  <IssueRow key={issue.id} issue={issue} delay={i} />
                ))}
                {issues.length === 0 && (
                  <p className="text-center py-6 text-sm" style={{ color: "var(--text-muted)" }}>
                    No issues yet — sync an org to populate
                  </p>
                )}
              </div>
            ) : <LoadingSpinner size="sm" />}
          </Section>
        </div>

        {/* ── Right 1/3 ── */}
        <div className="space-y-5">

          {/* ── Selection Readiness Checklist ── */}
          {readiness && (
            <Section
              title="Selection Readiness"
              icon={<CheckCircle2 size={15} className="text-emerald-400" />}
            >
              {/* Score bar */}
              <div className="flex items-center gap-3 mb-3">
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold" style={{ color: readiness.tier_color }}>
                      {readiness.tier}
                    </span>
                    <span className="text-xs font-bold tabular-nums" style={{ color: readiness.tier_color }}>
                      {readiness.passed}/{readiness.total}
                    </span>
                  </div>
                  <div className="progress-bar h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${readiness.score}%`,
                        background: readiness.tier_color,
                      }}
                    />
                  </div>
                </div>
              </div>
              {/* Checklist */}
              <div className="space-y-1.5">
                {Object.entries(readiness.checks).map(([key, check]) => (
                  <div key={key}
                    className="flex items-start gap-2 rounded-lg p-2"
                    style={{ background: "var(--card-bg)" }}
                    title={check.tip}
                  >
                    {check.pass
                      ? <CheckCircle2 size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                      : <AlertCircle  size={13} className="text-red-400 shrink-0 mt-0.5" />}
                    <div className="flex-1 min-w-0 text-[11px]">
                      <span className={check.pass ? "text-gray-300" : "text-gray-400"}>
                        {check.label}
                      </span>
                      {!check.pass && check.target > 0 && (
                        <span className="ml-1.5 tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {check.value}/{check.target}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/tracker"
                className="flex items-center justify-center gap-2 mt-3 text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
                Track Active Sessions <ChevronRight size={12} />
              </Link>
            </Section>
          )}

          {/* Deadline Countdowns */}
          {probability && probability.timeline.length > 0 && (
            <Section
              title="Application Deadlines"
              icon={<Calendar size={15} className="text-yellow-400" />}
            >
              <div className="grid grid-cols-2 gap-2">
                {probability.timeline.map((item) => (
                  <CountdownCard key={item.code} item={item} />
                ))}
              </div>
              {targetPrograms.length === 0 && (
                <p className="text-[10px] text-center mt-2" style={{ color: "var(--text-muted)" }}>
                  Select target programs above to personalise countdowns
                </p>
              )}
            </Section>
          )}

          {/* Programs */}
          <Section
            title="Programs"
            icon={<TrendingUp size={15} className="text-indigo-400" />}
          >
            <div className="space-y-2">
              {stats
                ? Object.entries(stats.programs).map(([code, prog]) => {
                    const style = PROGRAM_STYLE[code] ?? PROGRAM_STYLE["gsoc"];
                    const isTarget = targetPrograms.includes(code);
                    return (
                      <Link
                        key={code}
                        to={`/discovery?program=${code}`}
                        className={clsx(
                          "flex items-center justify-between p-3 rounded-xl transition-all border",
                          style.bg,
                          isTarget ? "border-indigo-700/40" : "border-transparent",
                          "hover:opacity-90"
                        )}
                      >
                        <div className="flex items-center gap-2">
                          {isTarget && <Star size={11} className="text-indigo-400 fill-indigo-400" />}
                          <span className={`text-sm font-semibold uppercase ${style.text}`}>{code}</span>
                        </div>
                        <div className="text-right">
                          <div className={`text-lg font-bold tabular-nums ${style.text}`}>
                            {(prog as any).org_count}
                          </div>
                          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>orgs</div>
                        </div>
                      </Link>
                    );
                  })
                : <LoadingSpinner size="sm" />}
            </div>
          </Section>

          {/* Selection Tips */}
          <Section title="Selection Tips" icon={<BookOpen size={15} className="text-yellow-400" />}>
            <div className="space-y-2">
              {[
                { tip: "Start 3–4 months before apps open",              icon: <Clock size={12} />,       color: "text-blue-400"    },
                { tip: "Get 3+ small PRs merged before applying",        icon: <GitPullRequest size={12} />, color: "text-emerald-400" },
                { tip: "Join org's Discord/mailing list early",          icon: <Users size={12} />,       color: "text-purple-400"  },
                { tip: "Discuss proposal idea with mentors first",       icon: <Target size={12} />,      color: "text-yellow-400"  },
                { tip: "Reference merged PRs in your proposal",          icon: <Shield size={12} />,      color: "text-indigo-400"  },
              ].map((t, i) => (
                <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg"
                  style={{ background: "var(--card-bg)" }}>
                  <span className={clsx("mt-0.5 shrink-0", t.color)}>{t.icon}</span>
                  <span className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {t.tip}
                  </span>
                </div>
              ))}
            </div>
          </Section>

          {/* Proposals */}
          <Section
            title="My Proposals"
            icon={<FileText size={15} className="text-yellow-400" />}
            action={<Link to="/proposals" className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
              View all <ChevronRight size={12} />
            </Link>}
          >
            {proposals ? (
              proposals.length > 0 ? (
                <div className="space-y-2">
                  {proposals.map((p) => (
                    <Link key={p.id} to={`/proposals/${p.id}`}
                      className="flex items-center justify-between p-2.5 rounded-lg hover:opacity-80 transition-opacity"
                      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-200 truncate">{p.title}</div>
                        <div className="text-[10px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {p.organization_name} · {p.program?.toUpperCase()}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <div className="text-sm font-bold text-indigo-400">{p.similarity_score.toFixed(0)}%</div>
                        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>match</div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-5">
                  <p className="text-sm mb-3" style={{ color: "var(--text-muted)" }}>No proposals yet</p>
                  <Link to="/proposals/new" className="btn-primary text-xs py-1.5">
                    Start Writing →
                  </Link>
                </div>
              )
            ) : <LoadingSpinner size="sm" />}
          </Section>
        </div>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function Section({ title, subtitle, icon, action, children }: {
  title: string; subtitle?: string; icon: React.ReactNode;
  action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl p-5"
      style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-2">
          {icon}
          <div>
            <h2 className="text-sm font-semibold text-gray-200">{title}</h2>
            {subtitle && <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function RecommendationCard({ org, delay }: { org: RecommendedOrg; delay: number }) {
  return (
    <Link
      to={`/discovery/${org.id}`}
      className="block p-3.5 rounded-xl transition-all duration-200 group animate-fade-up"
      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)", animationDelay: `${delay * 0.06}s` }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "#6366f1";
        (e.currentTarget as HTMLElement).style.boxShadow = "0 0 16px rgba(99,102,241,0.12)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.borderColor = "var(--border-dim)";
        (e.currentTarget as HTMLElement).style.boxShadow = "";
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate group-hover:text-indigo-200 transition-colors">
            {org.name}
          </div>
          <div className="text-[10px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
            @{org.github_org}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-sm font-bold text-indigo-400 tabular-nums">{org.match_score.toFixed(0)}</div>
          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>match</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {org.program_tags.slice(0, 2).map((p) => (
          <span key={p} className={`badge badge-${p}`}>{p}</span>
        ))}
        {org.matched_skills.slice(0, 2).map((s) => (
          <span key={s} className="chip text-emerald-400/70 border-emerald-900/40">{s}</span>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="progress-bar flex-1">
          <div className="progress-fill" style={{ width: `${org.skill_match_pct}%` }} />
        </div>
        <span className="text-[10px] tabular-nums" style={{ color: "var(--text-muted)" }}>
          {org.skill_match_pct}%
        </span>
      </div>
    </Link>
  );
}

function JourneyCard({ journey }: { journey: UserJourney }) {
  const phase = PHASE_META[journey.current_phase] ?? PHASE_META["explore"];
  return (
    <Link to={`/discovery/${journey.org_id}`}
      className="flex items-center gap-3 p-3 rounded-xl transition-all"
      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-200 truncate">{journey.org_name}</span>
          {journey.starred && <Star size={11} className="text-yellow-400 fill-yellow-400 shrink-0" />}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className={`text-[11px] font-medium ${phase.color}`}>{phase.label}</span>
          <div className="progress-bar flex-1 h-1">
            <div className="progress-fill h-full" style={{ width: `${phase.pct}%` }} />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {journey.program_tags?.slice(0, 1).map((p) => (
          <span key={p} className={`badge badge-${p}`}>{p}</span>
        ))}
        <ChevronRight size={14} style={{ color: "var(--text-muted)" }} />
      </div>
    </Link>
  );
}

function IssueRow({ issue, delay }: { issue: Issue; delay: number }) {
  return (
    <a href={issue.url} target="_blank" rel="noopener noreferrer"
      className="flex items-center gap-3 p-2.5 rounded-xl group transition-all animate-fade-up"
      style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)", animationDelay: `${delay * 0.05}s` }}>
      <div className={clsx("w-2 h-2 rounded-full shrink-0",
        issue.has_gfi_label ? "bg-emerald-400" : "bg-indigo-400")} />
      <div className="flex-1 min-w-0">
        <div className="text-sm text-gray-300 truncate group-hover:text-white transition-colors">{issue.title}</div>
        <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
          {issue.repo_full_name} · score {issue.difficulty_score.toFixed(0)}
        </div>
      </div>
      <ExternalLink size={12} style={{ color: "var(--text-muted)" }}
        className="shrink-0 group-hover:text-indigo-400 transition-colors" />
    </a>
  );
}

function EmptyRecommendations() {
  return (
    <div className="col-span-2 text-center py-8">
      <div className="text-3xl mb-2">🔭</div>
      <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
        No recommendations yet — discover organizations to get personalized matches
      </p>
    </div>
  );
}
