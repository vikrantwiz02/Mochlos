import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { UserJourney, OrgRoadmap } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import { Route, CheckCircle, Circle, ChevronDown, ChevronRight, Star, ExternalLink, Plus, Flame } from "lucide-react";
import clsx from "clsx";
import toast from "react-hot-toast";

// ─── Phase colour mapping ─────────────────────────────────────────────────────
const PHASE_META: Record<string, { label: string; color: string; bg: string; pct: number }> = {
  explore:     { label: "Exploring",        color: "text-blue-400",    bg: "phase-blue",    pct: 10  },
  first_issue: { label: "First PR",         color: "text-emerald-400", bg: "phase-emerald", pct: 35  },
  regular:     { label: "Building Cred",    color: "text-purple-400",  bg: "phase-purple",  pct: 65  },
  proposal:    { label: "Proposal Phase",   color: "text-yellow-400",  bg: "phase-yellow",  pct: 85  },
  submitted:   { label: "Submitted!",       color: "text-indigo-400",  bg: "phase-blue",    pct: 95  },
  selected:    { label: "SELECTED 🎉",      color: "text-emerald-300", bg: "phase-emerald", pct: 100 },
};

const ROADMAP_PHASES = [
  { key: "explore",          emoji: "🔭", title: "Explore & Understand",  color: "blue"    },
  { key: "first_issue",      emoji: "⚡", title: "First Contribution",    color: "emerald" },
  { key: "regular",          emoji: "🚀", title: "Build Credibility",     color: "purple"  },
  { key: "proposal",         emoji: "📝", title: "Proposal Submission",   color: "yellow"  },
];

// ─── Journey detail panel ─────────────────────────────────────────────────────
function JourneyDetail({ journey }: { journey: UserJourney }) {
  const qc = useQueryClient();
  const [expandedPhase, setExpandedPhase] = useState<string | null>(null);

  const { data: roadmap, isLoading } = useQuery<OrgRoadmap>({
    queryKey: ["roadmap", journey.org_id],
    queryFn: () =>
      api.get<OrgRoadmap>(`/api/repo-intel/organizations/${journey.org_id}/roadmap/`).then((r) => r.data),
    enabled: !!journey.org_id,
  });

  const stepMutation = useMutation({
    mutationFn: (step_id: string) =>
      api.post("/api/repo-intel/journey/", {
        org_id: journey.org_id,
        step_id,
        target_program: journey.target_program,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journeys"] });
      toast.success("Step marked complete!");
    },
  });

  const completedSet = new Set(journey.completed_steps);
  const totalSteps = roadmap?.roadmap?.reduce((acc, p) => acc + p.steps.length, 0) ?? 0;
  const completedCount = completedSet.size;

  return (
    <div>
      {/* Journey header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-white">{journey.org_name}</h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
            @{journey.org_github} · {journey.target_program?.toUpperCase()}
          </p>
        </div>
        <div className="text-right">
          <div className="text-sm font-bold text-indigo-400">{completedCount}/{totalSteps}</div>
          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>steps done</div>
        </div>
      </div>

      {/* Overall progress */}
      <div className="mb-5">
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${totalSteps ? (completedCount / totalSteps) * 100 : 0}%` }} />
        </div>
      </div>

      {/* Skill match */}
      {roadmap?.skill_match && (
        <div className="rounded-xl p-3 mb-4" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-300">Skill Match</span>
            <span className="text-sm font-bold text-indigo-400">{roadmap.skill_match.score}%</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {roadmap.skill_match.matched.map((s) => (
              <span key={s} className="chip text-emerald-400/80 border-emerald-900/40">✓ {s}</span>
            ))}
            {roadmap.skill_match.missing.slice(0, 4).map((s) => (
              <span key={s} className="chip" style={{ color: "var(--text-muted)", borderColor: "var(--border-dim)" }}>○ {s}</span>
            ))}
          </div>
        </div>
      )}

      {/* Roadmap phases */}
      {isLoading ? (
        <LoadingSpinner size="sm" />
      ) : roadmap?.roadmap?.length ? (
        <div className="space-y-2">
          {roadmap.roadmap.map((phase) => {
            const phaseStepsDone = phase.steps.filter((s) => completedSet.has(s.id)).length;
            const expanded = expandedPhase === phase.phase;
            return (
              <div key={phase.phase} className="rounded-xl overflow-hidden"
                style={{ border: `1px solid var(--border-dim)` }}>
                <button
                  className="w-full flex items-center justify-between p-3 text-left transition-colors"
                  style={{ background: expanded ? "var(--card-bg)" : "transparent" }}
                  onClick={() => setExpandedPhase(expanded ? null : phase.phase)}
                >
                  <div className="flex items-center gap-2">
                    <span>{phase.emoji}</span>
                    <span className={`text-sm font-medium phase-${phase.color} text-${phase.color}-400`}>
                      {phase.title}
                    </span>
                    <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>{phase.duration}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400 tabular-nums">{phaseStepsDone}/{phase.steps.length}</span>
                    {expanded ? <ChevronDown size={13} className="text-gray-500" /> : <ChevronRight size={13} className="text-gray-500" />}
                  </div>
                </button>
                {expanded && (
                  <div className="px-3 pb-3 space-y-1.5" style={{ background: "var(--card-bg)" }}>
                    {phase.steps.map((step) => {
                      const done = completedSet.has(step.id);
                      return (
                        <div key={step.id}
                          className="flex items-start gap-2.5 p-2.5 rounded-lg cursor-pointer group transition-all"
                          style={{
                            background: done ? "rgba(16,185,129,0.05)" : "transparent",
                            border: `1px solid ${done ? "rgba(16,185,129,0.2)" : "var(--border-dim)"}`,
                          }}
                          onClick={() => !done && stepMutation.mutate(step.id)}
                        >
                          {done
                            ? <CheckCircle size={14} className="text-emerald-400 mt-0.5 shrink-0" />
                            : <Circle size={14} className="text-gray-600 mt-0.5 shrink-0 group-hover:text-indigo-400 transition-colors" />}
                          <div className="flex-1 min-w-0">
                            <div className={clsx("text-sm", done ? "line-through text-gray-500" : "text-gray-200")}>
                              {step.title}
                            </div>
                            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                              {step.detail}
                            </div>
                            {step.link && (
                              <a href={step.link} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 mt-1">
                                <ExternalLink size={10} /> Open
                              </a>
                            )}
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{step.effort}</div>
                            <div className={clsx("text-[9px] mt-0.5 font-medium uppercase",
                              step.priority === "high" ? "text-red-400" :
                              step.priority === "medium" ? "text-yellow-400" : "text-gray-500"
                            )}>{step.priority}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-6">
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>Roadmap loading…</p>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function RoadmapPage() {
  const [selected, setSelected] = useState<string | null>(null);

  const { data: journeys, isLoading } = useQuery<UserJourney[]>({
    queryKey: ["journeys"],
    queryFn: () => api.get<UserJourney[]>("/api/repo-intel/journey/").then((r) => r.data),
  });

  // Auto-select first journey
  React.useEffect(() => {
    if (journeys && journeys.length > 0 && !selected) {
      setSelected(journeys[0].id);
    }
  }, [journeys]);

  const selectedJourney = journeys?.find((j) => j.id === selected);

  return (
    <div className="min-h-full" style={{ background: "var(--space-bg)" }}>
      {/* Header */}
      <div className="px-8 py-6" style={{ borderBottom: "1px solid var(--border-dim)", background: "var(--deep-bg)" }}>
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Route size={20} className="text-indigo-400" />
            <div>
              <h1 className="text-xl font-bold gradient-text">My Roadmaps</h1>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Step-by-step guides to get selected in each program
              </p>
            </div>
          </div>
          <Link to="/discovery" className="btn-primary text-xs">
            <Plus size={12} /> Track New Org
          </Link>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-8 py-6">
        {isLoading ? (
          <LoadingSpinner fullScreen />
        ) : !journeys || journeys.length === 0 ? (
          /* ── Rich empty state ── */
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Phase overview */}
            <div className="rounded-2xl p-5"
              style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
              <div className="flex items-center gap-2 mb-4">
                <Route size={15} className="text-purple-400" />
                <h2 className="text-sm font-bold text-white">Your 4-Phase Path to Selection</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-400 border border-purple-500/20 ml-1">
                  ROADMAP PREVIEW
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { phase: "1", emoji: "🔭", label: "Explore", color: "text-blue-400",    bg: "rgba(59,130,246,0.08)",  desc: "Clone the project. Read docs. Open issues. Join Discord."  },
                  { phase: "2", emoji: "⚡", label: "First PR", color: "text-emerald-400", bg: "rgba(16,185,129,0.08)", desc: "Fix an Easy issue. Get it merged. Build trust."              },
                  { phase: "3", emoji: "🚀", label: "Build Cred",color: "text-purple-400", bg: "rgba(168,85,247,0.08)", desc: "2–3 more PRs. Attend community calls. Discuss features."      },
                  { phase: "4", emoji: "📝", label: "Propose",   color: "text-yellow-400", bg: "rgba(245,158,11,0.08)", desc: "Write proposal. Share with mentor. Iterate to 95%+ match."   },
                ].map((p) => (
                  <div key={p.phase} className="rounded-xl p-3.5"
                    style={{ background: p.bg, border: "1px solid var(--border-dim)" }}>
                    <div className="text-2xl mb-2">{p.emoji}</div>
                    <div className={`text-xs font-bold mb-1 ${p.color}`}>Phase {p.phase}: {p.label}</div>
                    <div className="text-[10px] leading-relaxed" style={{ color: "var(--text-muted)" }}>{p.desc}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-center gap-3">
                <div className="h-px flex-1" style={{ background: "var(--border-dim)" }} />
                <span className="text-[11px] px-3" style={{ color: "var(--text-muted)" }}>
                  Each phase automatically unlocks the next milestone checklist
                </span>
                <div className="h-px flex-1" style={{ background: "var(--border-dim)" }} />
              </div>
            </div>

            {/* How to start */}
            <div className="rounded-2xl p-5"
              style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
              <div className="flex items-center gap-2 mb-4">
                <Plus size={15} className="text-indigo-400" />
                <h2 className="text-sm font-bold text-white">How to Start Your First Journey</h2>
              </div>
              <div className="space-y-2.5">
                {[
                  { step: "1", text: "Go to Discovery → browse orgs by program (GSoC, C4GT, etc.)",           cta: "Go to Discovery →", link: "/discovery" },
                  { step: "2", text: "Click an org you like → read their idea list + tech stack",              cta: null, link: null },
                  { step: "3", text: "Click 'Track Journey' on that org's page to start your roadmap",      cta: null, link: null },
                  { step: "4", text: "Come back here → your personalised 4-phase roadmap will appear",        cta: null, link: null },
                ].map((s) => (
                  <div key={s.step} className="flex items-center gap-3 p-3 rounded-xl"
                    style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                      style={{ background: "var(--deep-bg)", color: "var(--text-muted)", border: "1px solid var(--border-dim)" }}>
                      {s.step}
                    </div>
                    <span className="flex-1 text-xs" style={{ color: "var(--text-secondary)" }}>{s.text}</span>
                    {s.cta && (
                      <Link to={s.link!} className="btn-primary text-[11px] px-3 py-1 shrink-0">{s.cta}</Link>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Big CTA */}
            <div className="text-center py-5">
              <Link to="/discovery" className="btn-primary inline-flex items-center gap-2">
                Browse Organizations and Start →
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-5 items-start">
            {/* Journey list */}
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
                Active Journeys ({journeys.length})
              </h2>
              {journeys.map((j) => {
                const phase = PHASE_META[j.current_phase] ?? PHASE_META["explore"];
                const isActive = selected === j.id;
                return (
                  <button
                    key={j.id}
                    className="w-full text-left p-3.5 rounded-xl transition-all"
                    style={{
                      background: isActive ? "var(--deep-bg)" : "var(--card-bg)",
                      border: `1px solid ${isActive ? "#6366f1" : "var(--border-dim)"}`,
                      boxShadow: isActive ? "0 0 16px rgba(99,102,241,0.15)" : "",
                    }}
                    onClick={() => setSelected(j.id)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {j.starred && <Star size={11} className="text-yellow-400 fill-yellow-400" />}
                          <span className="text-sm font-medium text-gray-200 truncate">{j.org_name}</span>
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {j.target_program?.toUpperCase()} · {j.completed_steps.length} steps done
                        </div>
                      </div>
                      <span className={clsx("text-[10px] font-medium mt-0.5", phase.color)}>{phase.label}</span>
                    </div>
                    <div className="progress-bar mt-2.5">
                      <div className="progress-fill" style={{ width: `${phase.pct}%` }} />
                    </div>
                  </button>
                );
              })}

              {/* Selection tips panel — bottom of list */}
              <div className="mt-4 p-4 rounded-xl" style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="flex items-center gap-2 mb-3">
                  <Flame size={13} className="text-orange-400" />
                  <span className="text-xs font-semibold text-gray-300">Success Formula</span>
                </div>
                <div className="space-y-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  {[
                    "Start 3 months before applications",
                    "Merge 3+ PRs before writing proposal",
                    "Discuss idea with mentor early",
                    "Reference PRs directly in proposal",
                    "Join org chat channels first week",
                  ].map((tip, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <span className="text-indigo-400 mt-0.5 shrink-0">{i + 1}.</span>
                      <span>{tip}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Journey detail */}
            <div className="col-span-2 p-5 rounded-2xl"
              style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
              {selectedJourney ? (
                <JourneyDetail journey={selectedJourney} />
              ) : (
                <div className="flex items-center justify-center h-40">
                  <span className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Select a journey to view roadmap
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
