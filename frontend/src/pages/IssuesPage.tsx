import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/apiClient";
import type { Issue } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import clsx from "clsx";
import {
  Zap, Clock, ExternalLink, GitPullRequest, ChevronDown, ChevronRight,
  Lightbulb, Target, Trophy, BookOpen, Star,
} from "lucide-react";

// ─── Difficulty config ───────────────────────────────────────────────────────
const DIFF: Record<string, { bg: string; text: string; badge: string; tip: string }> = {
  easy:   { bg: "rgba(16,185,129,0.08)", text: "text-emerald-400", badge: "bg-emerald-900/60 text-emerald-300 border-emerald-700/40", tip: "Perfect for first-time contributors" },
  medium: { bg: "rgba(245,158,11,0.06)", text: "text-yellow-400",  badge: "bg-yellow-900/60  text-yellow-300  border-yellow-700/40",  tip: "Good once you have 1 easy PR merged"  },
  hard:   { bg: "rgba(249,115,22,0.06)", text: "text-orange-400",  badge: "bg-orange-900/60  text-orange-300  border-orange-700/40",  tip: "Tackle these after 2–3 contributions"  },
};

// ─── Win-rate context for new contributors ────────────────────────────────────
const BEGINNER_STEPS = [
  { n: 1, icon: "🔍", title: "Pick an Easy issue",       desc: "Filter by Easy below. Score < 45 means no scary complexity."        },
  { n: 2, icon: "🏠", title: "Set up the project locally", desc: "Follow README → clone → install → run. Ask on Discord if stuck."  },
  { n: 3, icon: "🛠",  title: "Fix it, test it",           desc: "Keep changes small. One fix per PR. Add a test if possible."       },
  { n: 4, icon: "📬", title: "Open your PR",               desc: "Reference the issue number: 'Fixes #123'. Be polite & concise."    },
  { n: 5, icon: "💬", title: "Respond fast to reviews",    desc: "Mentors notice contributors who iterate quickly.  Speed = trust."  },
  { n: 6, icon: "🎯", title: "Repeat 3× then apply",       desc: "3 merged PRs in the same org = strong selection signal."           },
];

export default function IssuesPage() {
  const [difficulty, setDifficulty] = useState<string>("easy");  // default to easy
  const [search, setSearch] = useState("");
  const [showGuide, setShowGuide] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ["issues", difficulty, search],
    queryFn: () =>
      api.get<{ results: Issue[] }>("/api/repo-intel/issues/", {
        params: {
          nlp_difficulty: difficulty || undefined,
          search: search || undefined,
          ordering: "difficulty_score",
          page_size: 50,
        },
      }).then((r) => {
        // Handle both paginated and non-paginated response
        const d = r.data as any;
        return Array.isArray(d) ? d : (d.results ?? []);
      }),
  });

  const issues: Issue[] = data ?? [];

  return (
    <div className="min-h-full" style={{ background: "var(--space-bg)" }}>
      {/* Header */}
      <div className="px-8 py-6" style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <div className="max-w-5xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <GitPullRequest size={16} className="text-emerald-400" />
              <h1 className="text-xl font-bold text-white">Good First Issues — GFI 2.0</h1>
            </div>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              NLP-ranked by true difficulty · your fastest path to getting selected
            </p>
          </div>
          <button
            onClick={() => setShowGuide((v) => !v)}
            className="btn-ghost text-xs flex items-center gap-1"
          >
            <Lightbulb size={13} className="text-yellow-400" />
            {showGuide ? "Hide" : "Show"} Winning Guide
            {showGuide ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-8 py-6 space-y-5">

        {/* Beginner's Winning Guide */}
        {showGuide && (
          <div className="rounded-2xl p-5"
            style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
            <div className="flex items-center gap-2 mb-4">
              <Trophy size={15} className="text-yellow-400" />
              <h2 className="text-sm font-bold text-white">The 6-Step Formula to Get Selected</h2>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400 border border-yellow-500/20 ml-1">
                BEGINNER GUIDE
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {BEGINNER_STEPS.map((s) => (
                <div key={s.n} className="flex gap-3 p-3 rounded-xl"
                  style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                  <div className="shrink-0 w-6 h-6 rounded-full bg-indigo-900/60 flex items-center justify-center
                     text-[11px] font-bold text-indigo-300 border border-indigo-700/40">
                    {s.n}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white mb-0.5">
                      {s.icon} {s.title}
                    </div>
                    <div className="text-[10px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                      {s.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 p-3 rounded-xl flex items-center gap-2"
              style={{ background: "rgba(99,102,241,0.08)", border: "1px solid rgba(99,102,241,0.2)" }}>
              <Star size={12} className="text-indigo-400 shrink-0" />
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                <strong className="text-indigo-300">Pro tip:</strong> Start with <span className="text-emerald-400 font-semibold">Easy issues</span> in orgs you want to target.
                Even 1 merged PR in the right org <span className="text-white font-medium">doubles</span> your selection odds vs. candidates with no contributions.
              </p>
            </div>
          </div>
        )}

        {/* Score legend */}
        <div className="flex gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            <Zap size={11} className="text-emerald-400" />
            <span className="text-emerald-400 font-medium">Score 0–44</span> = Easy (start here)
          </div>
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            <Clock size={11} className="text-yellow-400" />
            <span className="text-yellow-400 font-medium">Score 45–64</span> = Medium (after 1 PR)
          </div>
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            <Target size={11} className="text-orange-400" />
            <span className="text-orange-400 font-medium">Score 65+</span> = Hard (experienced only)
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            <BookOpen size={11} />
            Lower score = easier to close
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-2 flex-wrap items-center">
          {[
            { val: "easy",   label: "⚡ Easy (Start Here)", active: "bg-emerald-700/60 text-emerald-200 border-emerald-600/50" },
            { val: "medium", label: "🔶 Medium",            active: "bg-yellow-700/60  text-yellow-200  border-yellow-600/50"  },
            { val: "hard",   label: "🔴 Hard",              active: "bg-orange-700/60  text-orange-200  border-orange-600/50"  },
            { val: "",       label: "All Issues",           active: "bg-indigo-700/60  text-indigo-200  border-indigo-600/50"  },
          ].map((btn) => (
            <button
              key={btn.val}
              onClick={() => setDifficulty(btn.val)}
              className={clsx(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-all border",
                difficulty === btn.val
                  ? btn.active
                  : "border-transparent text-gray-500 hover:text-gray-300"
              )}
              style={difficulty !== btn.val ? { background: "var(--card-bg)" } : {}}
            >
              {btn.label}
              {btn.val === "easy" && issues.length > 0 && difficulty === "easy" && (
                <span className="ml-1.5 text-[10px] bg-emerald-900/60 text-emerald-400 rounded px-1">
                  {issues.length}
                </span>
              )}
            </button>
          ))}
          <input
            type="text"
            placeholder="Search issues…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ml-auto px-3 py-1.5 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-500 w-52"
            style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}
          />
        </div>

        {/* Issue list */}
        {isLoading ? (
          <div className="flex justify-center py-16"><LoadingSpinner /></div>
        ) : (
          <div className="space-y-2.5">
            {issues.map((issue, idx) => (
              <IssueCard key={issue.id} issue={issue} rank={idx + 1} />
            ))}
            {issues.length === 0 && (
              <div className="text-center py-16 rounded-2xl"
                style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="text-4xl mb-3">🔍</div>
                <h3 className="text-white font-semibold mb-2">No issues found</h3>
                <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>
                  {search
                    ? `No issues match "${search}". Try clearing the search.`
                    : "Try the 'All Issues' filter, or sync more organizations from your dashboard."}
                </p>
                <button onClick={() => { setDifficulty(""); setSearch(""); }}
                  className="btn-primary text-xs">
                  Show All Issues
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Issue Card ───────────────────────────────────────────────────────────────
function IssueCard({ issue, rank }: { issue: Issue; rank: number }) {
  const [expanded, setExpanded] = useState(false);
  const diff = DIFF[issue.nlp_difficulty] ?? DIFF.medium;
  const score = issue.difficulty_score;

  return (
    <div
      className="rounded-xl overflow-hidden transition-all duration-200"
      style={{ background: diff.bg, border: "1px solid var(--border-dim)" }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#6366f1"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-dim)"; }}
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          {/* Rank */}
          <div className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold"
            style={{ background: "var(--card-bg)", color: "var(--text-muted)" }}>
            {rank}
          </div>

          <div className="flex-1 min-w-0">
            {/* Meta row */}
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className={clsx("text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-lg border", diff.badge)}>
                {issue.nlp_difficulty === "easy" ? "⚡ Easy" : issue.nlp_difficulty}
              </span>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {issue.org_name}
              </span>
              <span style={{ color: "var(--border-dim)" }}>·</span>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {issue.repo_full_name?.split("/")[1]}
              </span>
              {issue.has_gfi_label && (
                <span className="text-[10px] bg-emerald-900/40 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-800/40">
                  GFI
                </span>
              )}
            </div>

            {/* Title */}
            <div className="text-sm font-medium text-white mb-2 leading-snug">
              #{issue.number} {issue.title}
            </div>

            {/* Tech tags */}
            <div className="flex gap-1 flex-wrap">
              {(issue.tech_tags ?? []).slice(0, 5).map((t) => (
                <span key={t} className="text-[10px] px-1.5 py-0.5 rounded"
                  style={{ background: "var(--card-bg)", color: "var(--text-muted)", border: "1px solid var(--border-dim)" }}>
                  {t}
                </span>
              ))}
            </div>

            {/* Context tip on expand */}
            {expanded && (
              <div className="mt-3 p-3 rounded-xl text-xs" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="flex items-center gap-1.5 mb-2">
                  <Lightbulb size={11} className="text-yellow-400" />
                  <span className="text-yellow-400 font-semibold text-[11px]">Why this is a good start:</span>
                </div>
                <p style={{ color: "var(--text-secondary)" }}>
                  {diff.tip}. Difficulty score of <strong className="text-white">{score.toFixed(0)}</strong> means{" "}
                  {score < 30
                    ? "this is very beginner-friendly — minimal codebase knowledge needed."
                    : score < 45
                    ? "this requires understanding the relevant module but no complex architecture changes."
                    : "you'll need some familiarity with the codebase before diving in."}
                </p>
                {issue.labels?.length > 0 && (
                  <div className="flex gap-1 flex-wrap mt-2">
                    {issue.labels
                      .filter((l: string) => {
                        // Strip old-year program markers (e.g. "GSoC'24", "gsoc-2024", "gsoc2024")
                        const lower = l.toLowerCase();
                        const CURRENT_YEAR  = new Date().getFullYear();
                        const programYearRe = /^(gsoc|c4gt|bsoc|esoc|outreachy|lfx)['\-_]?(\d{2,4})$/;
                        const m = lower.match(programYearRe);
                        if (!m) return true; // keep non-program labels
                        const y = parseInt(m[2]);
                        // normalise 2-digit year
                        const full = y < 100 ? 2000 + y : y;
                        return full >= CURRENT_YEAR; // hide past-year labels
                      })
                      .map((l: string) => (
                        <span key={l} className="bg-gray-800 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">{l}</span>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right side: score + actions */}
          <div className="shrink-0 flex flex-col items-end gap-2">
            <div className="text-right">
              <div className={clsx("text-xl font-bold tabular-nums font-mono", diff.text)}>
                {score.toFixed(0)}
              </div>
              <div className="text-[9px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                difficulty
              </div>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={() => setExpanded((v) => !v)}
                className="text-[10px] px-2 py-1 rounded-lg transition-colors"
                style={{ background: "var(--card-bg)", color: "var(--text-muted)", border: "1px solid var(--border-dim)" }}
              >
                {expanded ? "less" : "tips"}
              </button>
              <a
                href={issue.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary text-[10px] px-2.5 py-1 flex items-center gap-1"
              >
                Open <ExternalLink size={9} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


const DIFFICULTY_BADGE: Record<string, string> = {
  easy: "bg-emerald-900/50 text-emerald-400",
  medium: "bg-yellow-900/50 text-yellow-400",
  hard: "bg-orange-900/50 text-orange-400",
  anti_gfi: "bg-red-900/50 text-red-400",
};

