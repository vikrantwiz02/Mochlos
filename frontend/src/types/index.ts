// ─── Shared TypeScript Interfaces ─────────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
  github_org: string;
  program_tags: string[];
  tech_tags: string[];
  bus_factor_flag: "safe" | "medium" | "high_risk" | "unknown";
  bus_factor_score: number;
  avg_mri_hours: number;
  mri_rating: "excellent" | "good" | "fair" | "poor";
  mri_sample_size: number;
  goldilocks_score: number;
  top_contributor_pct: number;
  last_synced_at: string | null;
  tracker_count?: number;
  // detail only
  description?: string;
  homepage_url?: string;
  success_heatmap?: Record<string, number>;
  commit_data_52w?: ContributorStat[];
  repositories?: Repository[];
}

export interface ContributorStat {
  login: string;
  commits: number;
  pct: number;
}

export interface Repository {
  id: string;
  full_name: string;
  description: string;
  stars: number;
  forks: number;
  open_issues_count: number;
  primary_language: string;
  topics: string[];
}

export interface Issue {
  id: string;
  github_id: number;
  number: number;
  title: string;
  url: string;
  state: string;
  labels: string[];
  tech_tags: string[];
  has_gfi_label: boolean;
  nlp_difficulty: "easy" | "medium" | "hard" | "anti_gfi";
  complexity_clues_found: string[];
  difficulty_score: number;
  context_summary: string;
  relevant_files: string[];
  org_name: string;
  org_id?: string;
  repo_full_name: string;
  github_created_at: string;
  org_success_heatmap?: Record<string, number>;
}

export interface Proposal {
  id: string;
  title: string;
  organization_name: string;
  program: string;
  project_type: "175h" | "350h";
  raw_text: string;
  gap_report_json: GapReport;
  gantt_chart_json: GanttChart;
  similarity_score: number;
  status: "draft" | "analyzing" | "gap_ready" | "finalized";
  section_checks: SectionCheck[];
  created_at: string;
  updated_at: string;
}

export interface GapReport {
  overall_score: number;
  section_analysis: Record<string, { present: boolean; score: number; feedback: string }>;
  missing_sections: string[];
  top_improvements: string[];
  similarity_to_winners: number;
}

export interface GanttTask {
  id: number;
  title: string;
  start_week: number;
  end_week: number;
  hours_estimate: number;
  depends_on: number[];
  milestone?: boolean;
}

export interface GanttChart {
  project_type: string;
  total_hours: number;
  total_weeks: number;
  working_weeks: number;
  phases: Array<{ id: number; title: string; start_week: number; end_week: number; type: string }>;
  tasks: GanttTask[];
  summary: { task_count: number; estimated_hours: number; last_task_end_week: number };
}

export interface SectionCheck {
  section_name: string;
  present: boolean;
  score: number;
  feedback: string;
}

export interface SentimentClue {
  id: string;
  organization_name: string;
  platform: string;
  author: string;
  raw_text: string;
  clue_type: string;
  extracted_signal: string;
  tech_entity: string;
  timestamp: string;
}

export interface DailyDigest {
  id: string;
  organization_name: string;
  date: string;
  report_markdown: string;
  clues_count: number;
  top_signals: Array<{
    author: string;
    signal: string;
    tech_entity: string;
    clue_type: string;
    timestamp: string;
  }>;
}

export interface ProgramMeta {
  code: string;
  label: string;
  short: string;
  description: string;
  stipend: string;
  duration: string;
  eligibility: string;
  color: "blue" | "green" | "purple" | "orange";
  website: string;
  org_count: number;
  issue_count: number;
}

export interface PlatformStats {
  total_orgs: number;
  total_repos: number;
  total_issues: number;
  easy_issues: number;
  gfi_issues: number;
  synced_orgs: number;
  programs: Record<string, { org_count: number; issue_count: number }>;
  avg_goldilocks_score: number;
  top_org: {
    name: string;
    github_org: string;
  } | null;
}

// ─── Roadmap & Journey ────────────────────────────────────────────────────────
export interface RoadmapStep {
  id: string;
  title: string;
  detail: string;
  link?: string;
  effort: string;
  priority: "critical" | "high" | "medium" | "low";
  issues?: Array<{
    id: string;
    number: number;
    title: string;
    url: string;
    difficulty_score: number;
    nlp_difficulty: string;
    has_gfi_label: boolean;
  }>;
}

export interface RoadmapPhase {
  phase: string;
  title: string;
  emoji: string;
  duration: string;
  color: "blue" | "emerald" | "purple" | "yellow";
  goal: string;
  steps: RoadmapStep[];
}

export interface OrgRoadmap {
  org: {
    id: string;
    name: string;
    github_org: string;
    goldilocks_score: number;
    bus_factor_flag: string;
    avg_mri_hours: number;
    program_tags: string[];
    tech_tags: string[];
    description: string;
  };
  skill_match: {
    score: number;
    matched: string[];
    missing: string[];
  };
  roadmap: RoadmapPhase[];
  journey: UserJourney | null;
}

export interface UserJourney {
  id: string;
  org_id?: string;
  org_name?: string;
  org_github?: string;
  goldilocks_score?: number;
  program_tags?: string[];
  target_program: string;
  current_phase: "explore" | "first_issue" | "regular" | "proposal" | "submitted" | "selected";
  completed_steps: string[];
  starred: boolean;
  notes: string;
  started_at?: string;
  updated_at?: string;
}

// ─── Recommendations ──────────────────────────────────────────────────────────
export interface RecommendedOrg {
  id: string;
  name: string;
  github_org: string;
  description: string;
  program_tags: string[];
  tech_tags: string[];
  goldilocks_score: number;
  bus_factor_flag: string;
  avg_mri_hours: number;
  last_synced_at: string | null;
  match_score: number;
  skill_match_pct: number;
  matched_skills: string[];
  missing_skills: string[];
}

// ─── Selection Probability ────────────────────────────────────────────────────
export interface ProbabilityFactor {
  pts: number;
  max: number;
  label: string;
}

export interface ProbabilityAction {
  action: string;
  impact: string;
  priority: "critical" | "high" | "medium" | "low";
}

export interface ProgramTimeline {
  code: string;
  name: string;
  apps_open: string;
  apps_close: string;
  days_to_close: number;
  days_to_open: number;
  phase: "upcoming" | "open" | "closed";
}

// ─── Readiness Checklist ─────────────────────────────────────────────────────
export interface ReadinessCheck {
  label: string;
  value: number;
  target: number;
  unit: string;
  pass: boolean;
  tip: string;
}

export interface ReadinessScore {
  score: number;
  passed: number;
  total: number;
  tier: string;
  tier_color: string;
  checks: Record<string, ReadinessCheck>;
}

// ─── Contribution Sessions ────────────────────────────────────────────────────
export interface GitValidationRun {
  id: string;
  commit_message_check: "pass" | "fail";
  lint_check: "pass" | "fail";
  branch_name_check: "pass" | "fail";
  commit_message: string;
  branch_name: string;
  lint_output: string;
  overall: "pass" | "fail" | "warn";
  created_at: string;
}

export interface ContributionSession {
  id: string;
  issue: string | null;
  issue_title: string;
  issue_url: string;
  status: "exploring" | "coding" | "pr_ready" | "pr_merged" | "abandoned";
  branch_name: string;
  pr_url: string;
  notes: string;
  validation_runs: GitValidationRun[];
  created_at: string;
  updated_at: string;
}

export interface SelectionProbability {
  score: number;
  max_score: number;
  pct: number;
  factors: Record<string, ProbabilityFactor>;
  next_actions: ProbabilityAction[];
  timeline: ProgramTimeline[];
  journeys_count: number;
  total_steps: number;
  best_phase: string;
}
