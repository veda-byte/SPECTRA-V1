import React, { useState } from "react";
import {
  Clock,
  ExternalLink,
  Layers,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { FullAuditRun, StepRecord, SuccessfulPath } from "../types";
import { JourneyPlayer } from "./JourneyPlayer";

interface ReplayViewProps {
  auditRun: FullAuditRun | null;
}

export const ReplayView: React.FC<ReplayViewProps> = ({ auditRun }) => {
  const steps: StepRecord[] = auditRun?.steps || [];
  const primaryJourney: SuccessfulPath | null =
    auditRun?.recommended_journey ||
    (auditRun?.successful_paths && auditRun.successful_paths[0]) ||
    null;

  if (!auditRun || steps.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 p-8 min-h-[500px]">
        <Clock className="w-12 h-12 text-zinc-600 mb-3" />
        <h3 className="text-base font-semibold text-zinc-300">No Replay Recorded</h3>
        <p className="text-xs text-zinc-500 mt-1">
          Execute an audit run to generate scrubbable playback evidence.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800">
              Interactive Visual Demonstration
            </span>
            <span className="text-xs text-zinc-400 font-mono">
              Audit ID: {auditRun.id}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-100">
            Goal Replay: {auditRun.goal.raw_goal}
          </h1>
          <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-2">
            <span>Target:</span>
            <a
              href={auditRun.goal.entry_url}
              target="_blank"
              rel="noreferrer"
              className="text-sky-400 hover:underline inline-flex items-center gap-1 font-mono"
            >
              {auditRun.goal.entry_url}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-zinc-950 px-3 py-2 rounded-xl border border-zinc-800 text-center">
            <div className="text-sm font-bold text-zinc-100">{steps.length}</div>
            <div className="text-[10px] text-zinc-500 uppercase font-mono">Total Steps</div>
          </div>
          <div className="bg-zinc-950 px-3 py-2 rounded-xl border border-zinc-800 text-center">
            <div className="text-sm font-bold text-zinc-100">{auditRun.duration_sec}s</div>
            <div className="text-[10px] text-zinc-500 uppercase font-mono">Duration</div>
          </div>
          <div className="bg-zinc-950 px-3 py-2 rounded-xl border border-zinc-800 text-center">
            <div className={`text-sm font-bold ${auditRun.goal_achieved ? "text-emerald-400" : "text-amber-400"}`}>
              {auditRun.goal_achieved ? "ACHIEVED" : "INCOMPLETE"}
            </div>
            <div className="text-[10px] text-zinc-500 uppercase font-mono">Outcome</div>
          </div>
        </div>
      </div>

      {/* Embedded Player */}
      <JourneyPlayer steps={steps} journey={primaryJourney} autoPlay={true} />
    </div>
  );
};
