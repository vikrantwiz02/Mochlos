import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/apiClient";
import type { SentimentClue, DailyDigest } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import ReactMarkdown from "react-markdown";
import { formatDistanceToNow } from "date-fns";
import clsx from "clsx";

const CLUE_COLOR: Record<string, string> = {
  prefer: "bg-blue-900/30 text-blue-400 border-blue-800",
  want: "bg-emerald-900/30 text-emerald-400 border-emerald-800",
  avoid: "bg-red-900/30 text-red-400 border-red-800",
  tech: "bg-purple-900/30 text-purple-400 border-purple-800",
  general: "bg-gray-800 text-gray-400 border-gray-700",
};

const KNOWN_SIGNALS = [
  { type: "want",   org: "CircuitVerse", signal: "Looking for students who have already fixed a bug before applying",         tip: "Fix at least 1 small bug and link it in your proposal introduction." },
  { type: "prefer", org: "AsyncAPI",    signal: "Prefer applicants who reviewed spec docs and commented on issues",           tip: "Comment on 2-3 AsyncAPI spec issues to create a visible engagement trail." },
  { type: "avoid",  org: "All orgs",    signal: "Avoid copy-paste proposals — mentors can spot them immediately",             tip: "Customise every section to that org's specific tech stack and roadmap." },
  { type: "want",   org: "Zulip",       signal: "Want contributors who know the codebase from actually fixing issues",        tip: "Fix a Zulip issue before you write a single word of your proposal." },
  { type: "prefer", org: "OpenMRS",     signal: "Prefer students comfortable with both Java Spring Boot and React",           tip: "Contribute to at least one frontend and one backend ticket to show range." },
  { type: "want",   org: "Public Lab",  signal: "Community engagement counts as much as code quality",                       tip: "Post on their Discourse forum before submitting — mentors notice this." },
  { type: "prefer", org: "Wikimedia",   signal: "Even a small PHP documentation fix signals real commitment",                tip: "A docs PR on a MediaWiki extension is a fast way to get on mentor radar." },
  { type: "want",   org: "C4GT",        signal: "Reference Indian public systems context in your proposal",                   tip: "Show you understand the end-user (govt, citizen) not just the code." },
];

type Tab = "clues" | "digest";

export default function SentimentPage() {
  const [tab, setTab] = useState<Tab>("clues");
  const [org, setOrg] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  const { data: clues, isLoading: cluesLoading } = useQuery({
    queryKey: ["clues", org],
    queryFn: () =>
      api.get<{ results: SentimentClue[] }>("/api/sentiment/clues/", {
        params: org ? { "channel__organization_name": org } : {},
      }).then((r) => r.data.results),
    enabled: tab === "clues",
  });

  const { data: digests, isLoading: digestLoading } = useQuery({
    queryKey: ["digests", org],
    queryFn: () =>
      api.get<{ results: DailyDigest[] }>("/api/sentiment/digests/", {
        params: org ? { organization_name: org } : {},
      }).then((r) => r.data.results),
    enabled: tab === "digest",
  });

  return (
    <div style={{ background: "var(--space-bg)", minHeight: "100vh" }}>
      <div className="px-8 py-6" style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <h1 className="text-2xl font-bold text-white">Community Sentiment Monitor</h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
          Live mentor signals from Slack &amp; Discord &middot; Insider knowledge from past selection cycles
        </p>
      </div>

      <div className="px-8 py-6">
        <div className="flex gap-2 mb-6">
          {(["clues", "digest"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={clsx(
                "px-4 py-1.5 rounded-full text-sm font-medium transition-colors",
                tab === t ? "bg-indigo-600 text-white" : "text-white hover:bg-white/10"
              )}
              style={tab !== t ? { background: "var(--card-bg)", border: "1px solid var(--border-dim)" } : {}}
            >
              {t === "clues" ? "Live Signals" : "Daily Digest"}
            </button>
          ))}
          <input
            type="text"
            placeholder="Filter by org..."
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            className="ml-auto px-3 py-1.5 rounded-full text-xs text-white focus:outline-none w-48"
            style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}
          />
        </div>

        {tab === "clues" && (cluesLoading ? <LoadingSpinner /> : (
          <div className="space-y-3">
            {(clues ?? []).map((c) => (
              <div key={c.id} className="rounded-xl p-4" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="flex items-start gap-3">
                  <span className={clsx("text-xs border rounded-full px-2 py-0.5 shrink-0 mt-0.5", CLUE_COLOR[c.clue_type])}>
                    {c.clue_type}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-indigo-400 font-medium text-sm">@{c.author}</span>
                      <span style={{ color: "var(--border-dim)" }}>&middot;</span>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>{c.organization_name}</span>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>{c.platform}</span>
                      <span className="text-xs ml-auto" style={{ color: "var(--text-muted)" }}>
                        {formatDistanceToNow(new Date(c.timestamp), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-sm text-white font-medium">{c.extracted_signal}</p>
                    <p className="text-xs mt-1 italic" style={{ color: "var(--text-muted)" }}>"{c.raw_text.slice(0, 120)}..."</p>
                    {c.tech_entity && (
                      <span className="mt-2 inline-block text-[11px] bg-purple-900/30 text-purple-300 px-2 py-0.5 rounded-full">
                        {c.tech_entity}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {(clues ?? []).length === 0 && (
              <div>
                <div className="rounded-2xl p-5 mb-4" style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-yellow-400">&#9889;</span>
                    <h2 className="text-sm font-bold text-white">Why This Page Matters</h2>
                  </div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Most applicants read the same project ideas page. The students who win also read the mentor Slack/Discord.
                    Live signals appear once channels are connected. Until then, here is what mentors said in past GSoC cycles:
                  </p>
                </div>

                <div className="space-y-2 mb-6">
                  {KNOWN_SIGNALS.map((s, i) => {
                    const badgeCls =
                      s.type === "want"   ? "bg-emerald-900/40 text-emerald-400 border-emerald-800/40"
                      : s.type === "prefer" ? "bg-blue-900/40 text-blue-400 border-blue-800/40"
                      : "bg-red-900/40 text-red-400 border-red-800/40";
                    return (
                      <div key={i} className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border-dim)" }}>
                        <div
                          className="flex items-center gap-3 p-3 cursor-pointer"
                          style={{ background: "var(--card-bg)" }}
                          onClick={() => setExpanded(expanded === i ? null : i)}
                        >
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${badgeCls}`}>{s.type}</span>
                          <span className="text-xs font-semibold w-24 shrink-0 text-white">{s.org}</span>
                          <span className="text-xs flex-1" style={{ color: "var(--text-secondary)" }}>"{s.signal}"</span>
                          <span className="text-xs ml-2" style={{ color: "var(--text-muted)" }}>{expanded === i ? "v" : ">"}</span>
                        </div>
                        {expanded === i && (
                          <div className="px-4 py-3" style={{ background: "var(--deep-bg)", borderTop: "1px solid var(--border-dim)" }}>
                            <p className="text-xs font-semibold text-indigo-400 mb-1">Action Tip</p>
                            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{s.tip}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl p-5" style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.12), rgba(139,92,246,0.08))", border: "1px solid rgba(99,102,241,0.25)" }}>
                  <p className="text-xs font-bold text-indigo-400 mb-2">How to Get Live Signals</p>
                  <ol className="space-y-1">
                    {[
                      "Join the org official Slack/Discord (links on their GSoC page)",
                      "Watch the #gsoc, #contributors, or #mentors channels",
                      "Note any phrases like 'we prefer', 'please avoid', 'red flag for us'",
                      "Add those notes to your proposal — it shows you did your homework",
                    ].map((step, idx) => (
                      <li key={idx} className="flex gap-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                        <span className="text-indigo-400 font-bold shrink-0">{idx + 1}.</span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>
        ))}

        {tab === "digest" && (digestLoading ? <LoadingSpinner /> : (
          <div className="space-y-6">
            {(digests ?? []).map((d) => (
              <div key={d.id} className="rounded-xl p-6" style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-white font-semibold">{d.organization_name}</h2>
                  <div className="flex items-center gap-3">
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>{d.clues_count} signals</span>
                    <span className="text-xs text-indigo-400">{d.date}</span>
                  </div>
                </div>
                <div className="prose prose-invert prose-sm max-w-none">
                  <ReactMarkdown>{d.report_markdown}</ReactMarkdown>
                </div>
              </div>
            ))}
            {(digests ?? []).length === 0 && (
              <div className="text-center py-16 rounded-2xl" style={{ background: "var(--deep-bg)", border: "1px solid var(--border-dim)" }}>
                <div className="text-4xl mb-3">&#128203;</div>
                <p className="text-sm font-semibold text-white mb-2">No digests yet</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Digests auto-generate once live Slack or Discord channels are connected.
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
