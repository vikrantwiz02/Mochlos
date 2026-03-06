import React from "react";
import type { GanttChart, GanttTask } from "../../types";
import { Flag } from "lucide-react";

interface Props {
  gantt: GanttChart;
}

const PHASE_COLORS = ["bg-indigo-500", "bg-emerald-500", "bg-yellow-500",
  "bg-pink-500", "bg-cyan-500", "bg-purple-500", "bg-orange-500", "bg-teal-500"];
const FIXED_COLORS = ["bg-blue-900/60", "bg-gray-700"];

export default function GanttChartView({ gantt }: Props) {
  const totalWks = gantt.total_weeks;

  function barStyle(start: number, end: number) {
    const left = ((start - 1) / totalWks) * 100;
    const width = ((end - start + 1) / totalWks) * 100;
    return { left: `${left}%`, width: `${Math.max(width, 2)}%` };
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-300">Gantt Chart</h2>
        <span className="text-xs text-gray-500">
          {gantt.total_hours}h · {gantt.total_weeks} weeks · {gantt.working_weeks} working weeks
        </span>
      </div>

      {/* Week ruler */}
      <div className="flex text-[10px] text-gray-600 mb-2 pl-36">
        {Array.from({ length: totalWks }, (_, i) => (
          <div key={i} className="flex-1 text-center border-l border-gray-800">
            {i + 1}
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        {/* Fixed phases */}
        {gantt.phases.map((phase, idx) => (
          <GanttRow
            key={`phase-${phase.id}`}
            label={phase.title}
            start={phase.start_week}
            end={phase.end_week}
            totalWks={totalWks}
            color={FIXED_COLORS[idx % 2]}
            isPhase
          />
        ))}
        {/* Tasks */}
        {gantt.tasks.map((task, idx) => (
          <GanttRow
            key={task.id}
            label={task.title}
            start={task.start_week}
            end={task.end_week}
            totalWks={totalWks}
            color={PHASE_COLORS[idx % PHASE_COLORS.length]}
            milestone={task.milestone}
          />
        ))}
      </div>

      {/* Summary */}
      <div className="mt-3 pt-3 border-t border-gray-800 flex gap-6 text-xs text-gray-500">
        <span>{gantt.summary.task_count} tasks</span>
        <span>~{gantt.summary.estimated_hours}h estimated</span>
        <span>Last task ends week {gantt.summary.last_task_end_week}</span>
      </div>
    </div>
  );
}

function GanttRow({
  label, start, end, totalWks, color, isPhase = false, milestone = false,
}: {
  label: string; start: number; end: number; totalWks: number;
  color: string; isPhase?: boolean; milestone?: boolean;
}) {
  const left = ((start - 1) / totalWks) * 100;
  const width = ((end - start + 1) / totalWks) * 100;

  return (
    <div className="flex items-center gap-2">
      <div className={`text-[11px] shrink-0 text-right truncate ${isPhase ? "text-gray-500 italic" : "text-gray-400"}`}
        style={{ width: 136 }}>
        {label}
      </div>
      <div className="flex-1 relative h-5">
        <div
          className={`absolute top-0 h-full rounded ${color} opacity-80 flex items-center px-1.5`}
          style={{ left: `${left}%`, width: `${Math.max(width, 2)}%` }}
        >
          {milestone && <Flag size={10} className="text-white ml-auto shrink-0" />}
        </div>
      </div>
    </div>
  );
}
