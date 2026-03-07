import React, { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../lib/apiClient";
import type { Proposal, GanttTask } from "../types";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import ReactMarkdown from "react-markdown";
import { useDropzone } from "react-dropzone";
import toast from "react-hot-toast";
import { CheckCircle, XCircle, UploadCloud, RefreshCw, BarChart2 } from "lucide-react";
import GanttChartView from "../components/Proposal/GanttChartView";
import GapReportView from "../components/Proposal/GapReportView";

export default function ProposalEditorPage() {
  const { proposalId } = useParams<{ proposalId?: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isNew = !proposalId;

  const [form, setForm] = useState({
    title: "",
    organization_name: "",
    program: "gsoc",
    project_type: "350h" as "175h" | "350h",
    raw_text: "",
  });

  const { data: proposal, isLoading } = useQuery<Proposal>({
    queryKey: ["proposal", proposalId],
    queryFn: () => api.get<Proposal>(`/api/proposal/proposals/${proposalId}/`).then((r) => r.data),
    enabled: !!proposalId,
  });

  useEffect(() => {
    if (proposal) {
      setForm({
        title: proposal.title,
        organization_name: proposal.organization_name,
        program: proposal.program,
        project_type: proposal.project_type,
        raw_text: proposal.raw_text,
      });
    }
  }, [proposal]);

  const createMutation = useMutation({
    mutationFn: (payload: typeof form) => api.post<Proposal>("/api/proposal/proposals/", payload),
    onSuccess: (res) => {
      toast.success("Proposal created! Analysis running…");
      navigate(`/proposals/${res.data.id}`);
    },
    onError: () => toast.error("Failed to create proposal."),
  });

  const redteamMutation = useMutation({
    mutationFn: () =>
      api.post(`/api/proposal/proposals/${proposalId}/redteam/`, { raw_text: form.raw_text }),
    onSuccess: () => {
      toast.success("Red-team pass queued!");
      qc.invalidateQueries({ queryKey: ["proposal", proposalId] });
    },
  });

  // File upload via react-dropzone
  const onDrop = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => setForm((f) => ({ ...f, raw_text: (e.target?.result as string) ?? "" }));
    reader.readAsText(file);
    toast.success(`Loaded ${file.name}`);
  }, []);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { "text/markdown": [".md"], "text/plain": [".txt"] }, maxFiles: 1,
  });

  if (!isNew && isLoading) return <LoadingSpinner />;

  const activeProposal = isNew ? null : proposal;
  const isAnalyzing = activeProposal?.status === "analyzing";

  return (
    <div style={{ background: "var(--space-bg)", minHeight: "100vh" }}>
      <div className="px-6 py-4" style={{ background: "var(--deep-bg)", borderBottom: "1px solid var(--border-dim)" }}>
        <h1 className="text-xl font-bold text-white">
          {isNew ? "New Proposal" : form.title || "Edit Proposal"}
        </h1>
      </div>

      <div className="p-6 max-w-6xl mx-auto">

        <div className="grid grid-cols-2 gap-6">
          {/* Left: Editor */}
          <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Title</label>
              <input className="input" value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div>
              <label className="label">Organization</label>
              <input className="input" value={form.organization_name}
                onChange={(e) => setForm((f) => ({ ...f, organization_name: e.target.value }))} />
            </div>
            <div>
              <label className="label">Program</label>
              <select className="input" value={form.program}
                onChange={(e) => setForm((f) => ({ ...f, program: e.target.value }))}>
                {["gsoc", "bsoc", "esoc", "c4gt"].map((p) => (
                  <option key={p} value={p}>{p.toUpperCase()}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Project Type</label>
              <select className="input" value={form.project_type}
                onChange={(e) => setForm((f) => ({ ...f, project_type: e.target.value as any }))}>
                <option value="175h">175 Hours</option>
                <option value="350h">350 Hours</option>
              </select>
            </div>
          </div>

          {/* Drag & Drop upload */}
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
              isDragActive ? "border-indigo-500" : "border-gray-700 hover:border-gray-600"
            }`}
            style={{ background: isDragActive ? "rgba(99,102,241,0.08)" : "var(--deep-bg)" }}
          >
            <input {...getInputProps()} />
            <UploadCloud size={20} className="mx-auto mb-2 text-gray-500" />
            <p className="text-xs text-gray-500">
              Drop a <code>.md</code> draft here, or click to select
            </p>
          </div>

          <div>
            <label className="label">Proposal Draft (Markdown)</label>
            <textarea
              className="input font-mono text-xs min-h-[320px] resize-y"
              value={form.raw_text}
              onChange={(e) => setForm((f) => ({ ...f, raw_text: e.target.value }))}
              placeholder="# My GSoC Proposal&#10;&#10;## Deliverables&#10;…"
            />
          </div>

          <div className="flex gap-3">
            {isNew ? (
              <button
                onClick={() => createMutation.mutate(form)}
                disabled={createMutation.isPending || !form.title || !form.raw_text}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium rounded-lg text-sm transition-colors"
              >
                {createMutation.isPending ? "Submitting…" : "Submit & Analyze →"}
              </button>
            ) : (
              <button
                onClick={() => redteamMutation.mutate()}
                disabled={redteamMutation.isPending || isAnalyzing}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium rounded-lg text-sm transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw size={14} className={isAnalyzing ? "animate-spin" : ""} />
                {isAnalyzing ? "Analyzing…" : "Red-Team This Draft"}
              </button>
            )}
          </div>
        </div>

        {/* Right: Analysis */}
        <div className="space-y-4">
          {activeProposal?.gap_report_json?.overall_score !== undefined && (
            <GapReportView report={activeProposal.gap_report_json} sections={activeProposal.section_checks} />
          )}
          {(activeProposal?.gantt_chart_json?.tasks?.length ?? 0) > 0 && activeProposal && (
            <GanttChartView gantt={activeProposal.gantt_chart_json} />
          )}
          {isAnalyzing && (
            <div className="rounded-xl p-6 text-center"
              style={{ background: "var(--card-bg)", border: "1px solid rgba(99,102,241,0.3)" }}>
              <LoadingSpinner size="sm" />
              <p className="text-sm text-gray-400 mt-3">AI is analyzing your proposal…</p>
            </div>
          )}

          {/* Live markdown preview */}
          {form.raw_text && !activeProposal && (
            <div className="rounded-xl p-5 max-h-96 overflow-y-auto"
              style={{ background: "var(--card-bg)", border: "1px solid var(--border-dim)" }}>
              <h3 className="text-xs text-gray-500 uppercase mb-3">Preview</h3>
              <div className="prose prose-invert prose-sm max-w-none">
                <ReactMarkdown>{form.raw_text}</ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}
