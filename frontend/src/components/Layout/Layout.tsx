import React, { useState } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, Search, GitPullRequest,
  FileText, MessageSquare, LogOut, Zap,
  Route, Star, ChevronRight, CheckSquare,
} from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { api } from "../../lib/apiClient";
import clsx from "clsx";

const NAV = [
  { to: "/dashboard",      icon: LayoutDashboard, label: "Dashboard",  color: "text-indigo-400"  },
  { to: "/discovery",      icon: Search,           label: "Discovery",  color: "text-blue-400"   },
  { to: "/roadmap",        icon: Route,            label: "My Roadmap", color: "text-purple-400" },
  { to: "/issues",         icon: GitPullRequest,   label: "Issues",     color: "text-emerald-400" },
  { to: "/tracker",        icon: CheckSquare,      label: "Tracker",    color: "text-teal-400"   },
  { to: "/proposals",      icon: FileText,         label: "Proposals",  color: "text-yellow-400" },
  { to: "/sentiment",      icon: MessageSquare,    label: "Sentiment",  color: "text-pink-400"   },
];

const PROGRAM_DOTS: Record<string, string> = {
  gsoc:      "bg-blue-500",
  c4gt:      "bg-green-500",
  bsoc:      "bg-purple-500",
  esoc:      "bg-orange-500",
  lfx:       "bg-pink-500",
  outreachy: "bg-teal-500",
};

export default function Layout() {
  const { logout, user } = useAuthStore();
  const navigate = useNavigate();

  const { data: stats } = useQuery<{ total_orgs: number; easy_issues: number; synced_orgs: number }>({
    queryKey: ["platform-stats"],
    queryFn: () => api.get("/api/repo-intel/stats/").then((r) => r.data),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const targetPrograms: string[] = (user as any)?.target_programs ?? [];

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "var(--space-bg)" }}>
      {/* Sidebar */}
      <aside
        className="w-60 shrink-0 flex flex-col relative"
        style={{
          background: "var(--deep-bg)",
          borderRight: "1px solid var(--border-dim)",
        }}
      >
        {/* Dot grid background */}
        <div className="absolute inset-0 dot-grid opacity-40 pointer-events-none" />

        {/* Brand */}
        <div className="relative flex items-center gap-2.5 px-5 py-5" style={{ borderBottom: "1px solid var(--border-dim)" }}>
          <div className="relative">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: "linear-gradient(135deg, #6366f1, #a855f7)" }}>
              <Zap size={16} className="text-white" />
            </div>
            <div className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight gradient-text">Mochlos</div>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>Selection Engine</div>
          </div>
        </div>

        {/* Target programs strip */}
        {targetPrograms.length > 0 && (
          <div className="relative px-4 py-2.5 flex items-center gap-1.5 flex-wrap"
            style={{ borderBottom: "1px solid var(--border-dim)" }}>
            <span className="text-[10px] mr-0.5" style={{ color: "var(--text-muted)" }}>TARGETING</span>
            {targetPrograms.map((p) => (
              <span key={p} className={clsx(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase badge",
                `badge-${p}`
              )}>{p}</span>
            ))}
          </div>
        )}

        {/* Nav */}
        <nav className="relative flex-1 px-2 py-4 space-y-0.5 overflow-y-auto">
          {NAV.map(({ to, icon: Icon, label, color }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group relative",
                  isActive
                    ? "nav-active text-indigo-200"
                    : "hover:bg-white/5"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={16} className={isActive ? "text-indigo-300" : clsx(color, "opacity-70 group-hover:opacity-100")} />
                  <span className={isActive ? "text-indigo-100" : "text-gray-400 group-hover:text-gray-200"}>
                    {label}
                  </span>
                  {isActive && (
                    <ChevronRight size={12} className="ml-auto text-indigo-400 opacity-60" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Stats strip */}
        {stats && (
          <div className="relative mx-3 mb-3 rounded-xl p-3"
            style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
            <div className="text-[10px] font-semibold uppercase tracking-wider mb-2.5"
              style={{ color: "var(--text-muted)" }}>Platform</div>
            <div className="grid grid-cols-3 gap-1 text-center">
              {[
                { v: stats.total_orgs,    l: "orgs",   c: "text-indigo-400" },
                { v: stats.easy_issues,   l: "GFI",    c: "text-emerald-400" },
                { v: stats.synced_orgs,   l: "synced", c: "text-blue-400" },
              ].map((s) => (
                <div key={s.l}>
                  <div className={`text-base font-bold tabular-nums ${s.c}`}>{s.v}</div>
                  <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* User / logout */}
        <div className="relative px-3 pb-4" style={{ borderTop: "1px solid var(--border-dim)", paddingTop: "12px" }}>
          <div className="flex items-center gap-2.5 mb-2 px-2">
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold"
              style={{ background: "linear-gradient(135deg, #6366f1, #a855f7)" }}>
              {(user?.username ?? "U")[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-gray-200 truncate">{user?.username ?? "User"}</div>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {(user as any)?.github_username ? `@${(user as any).github_username}` : "No GitHub linked"}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm transition-colors"
            style={{ color: "var(--text-muted)" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.05)"; (e.currentTarget as HTMLElement).style.color = "#f0f4ff"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; (e.currentTarget as HTMLElement).style.color = ""; }}
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}

