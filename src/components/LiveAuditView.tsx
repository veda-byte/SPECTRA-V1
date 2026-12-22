import React, { useState } from "react";
import {
  Play, Pause, Square, ArrowRight,
  CheckCircle2, ChevronRight, ChevronDown, Activity, AlertCircle, Target, Circle, Lock
} from "lucide-react";
import { StepRecord, FullAuditRun, Subgoal } from "../types";

interface LiveAuditViewProps {
  audit: FullAuditRun;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onViewResults: () => void;
  isPaused: boolean;
}

const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, "");

function SubgoalBadge({
  subgoal,
  isCurrent,
  isActive,
}: {
  subgoal: Subgoal;
  isCurrent: boolean;
  isActive: boolean;
}) {
  const isComplete = subgoal.status === "COMPLETED";

  return (
    <div
      className={`flex items-start gap-2.5 py-2.5 px-3.5 rounded-2xl border transition-all ${
        isComplete
          ? "bg-emerald-50/90 border-emerald-200"
          : isCurrent && isActive
          ? "bg-gradient-to-r from-pink-50 to-purple-50 border-pink-300 shadow-[0_6px_18px_-10px_rgba(236,72,153,0.45)]"
          : isCurrent
          ? "bg-rose-50/70 border-rose-200"
          : "bg-white/60 border-pink-100"
      }`}
    >
      <div className="flex-shrink-0 mt-0.5">
        {isComplete ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
        ) : isCurrent && isActive ? (
          <div className="w-4 h-4 rounded-full border-2 border-pink-500 border-t-transparent animate-spin" />
        ) : isCurrent ? (
          <AlertCircle className="w-4 h-4 text-rose-400" />
        ) : (
          <Circle className="w-4 h-4 text-pink-300" />
        )}
      </div>
      <div className="min-w-0">
        <span
          className={`text-xs leading-snug block ${
            isComplete
              ? "text-emerald-700 font-semibold"
              : isCurrent && isActive
              ? "text-[#2e1433] font-bold"
              : isCurrent
              ? "text-rose-700 font-semibold"
              : "text-[#8c6a92]"
          }`}
        >
          {subgoal.title}
        </span>
      </div>
    </div>
  );
}

export const LiveAuditView: React.FC<LiveAuditViewProps> = ({
  audit,
  onPause,
  onResume,
  onStop,
  onViewResults,
  isPaused,
}) => {
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const steps = audit.steps || [];
  const currentStepRecord: StepRecord | undefined = steps[steps.length - 1];
  const isRunning = audit.status === "RUNNING";
  const isGoalReached = audit.goal_achieved || audit.status === "GOAL_REACHED";

  const goalPlan = audit.goal?.goal_plan || audit.goal_plan;
  const subgoals: Subgoal[] = goalPlan?.subgoals || [];
  const currentSubgoalIndex = goalPlan?.current_subgoal_index ?? 0;
  const completedCount = subgoals.filter(s => s.status === "COMPLETED").length;
  const progressPct = subgoals.length > 0 ? Math.round((completedCount / subgoals.length) * 100) : 0;

  const currentAction = currentStepRecord?.action_type || "navigate";
  const currentTarget = currentStepRecord?.semantic_target || `Connect to ${audit.goal?.entry_url}`;
  const currentSubgoalText = currentStepRecord?.current_subgoal || audit.goal?.current_subgoal || "Exploring...";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Top Status Bar */}
      <div className="spectra-panel rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="relative flex h-2.5 w-2.5">
              {isRunning && !isPaused && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  isGoalReached
                    ? "bg-emerald-500"
                    : isRunning
                    ? isPaused
                      ? "bg-amber-400"
                      : "bg-pink-500"
                    : "bg-purple-400"
                }`}
              />
            </span>
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-pink-600">
              {isGoalReached
                ? "Goal Achieved"
                : isRunning
                ? isPaused
                  ? "Audit Paused"
                  : "Live Exploration"
                : `Audit ${audit.status}`}
            </span>
            {audit.is_demo && (
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 font-bold">
                Demo Target
              </span>
            )}
          </div>
          <h1 className="font-display text-lg sm:text-xl font-bold text-[#2e1433] truncate">
            {audit.goal?.raw_goal}
          </h1>
          <div className="text-xs text-[#7e5884] mt-1 font-mono truncate">
            <span className="text-[#9e7ca3]">Target:</span>{" "}
            <span className="text-pink-600 font-semibold">{currentStepRecord?.url || audit.goal?.entry_url}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {isRunning ? (
            <>
              {isPaused ? (
                <button
                  onClick={onResume}
                  className="px-4 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Resume
                </button>
              ) : (
                <button
                  onClick={onPause}
                  className="px-4 py-2 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" /> Pause
                </button>
              )}
              <button
                onClick={onStop}
                className="px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Square className="w-3 h-3 fill-rose-500 text-rose-500" /> Stop
              </button>
            </>
          ) : (
            <button
              onClick={onViewResults}
              className="px-5 py-2.5 rounded-full spectra-btn-primary text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              View Full Results <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Goal Achieved Banner */}
      {isGoalReached && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-pink-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 shadow-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-display font-bold text-emerald-700 tracking-wide mb-0.5">
              Goal Achieved
            </div>
            <div className="text-xs sm:text-sm text-emerald-900/80">
              {audit.termination_explanation || audit.audit_summary?.why_terminated || "All goal milestones completed successfully."}
            </div>
          </div>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Browser Viewport */}
        <div className="lg:col-span-7 flex flex-col spectra-panel rounded-3xl overflow-hidden">
          {/* Browser Chrome */}
          <div className="bg-gradient-to-r from-pink-50/95 via-white/95 to-purple-50/95 border-b border-pink-200/70 px-4 py-2.5 flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-300" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
            <div className="flex-1 bg-white border border-pink-200/80 rounded-full px-3 py-1 text-xs font-mono text-[#542e5c] truncate flex items-center gap-2">
              <Lock className="w-3 h-3 text-pink-400 flex-shrink-0" />
              <span className="truncate">{currentStepRecord?.url || audit.goal?.entry_url}</span>
              <span className="ml-auto text-[10px] text-[#8c6a92] uppercase font-sans hidden sm:inline flex-shrink-0">
                {currentStepRecord?.page_title?.slice(0, 26) || "Live Page"}
              </span>
            </div>
            <span className="text-[11px] font-mono font-bold text-pink-700 px-2.5 py-0.5 rounded-full bg-pink-100 border border-pink-200 tabular-nums">
              Step {audit.current_step || 1}
            </span>
          </div>

          {/* Browser Screen */}
          <div className="relative aspect-[16/10] bg-gradient-to-br from-pink-50 via-white to-purple-50 flex items-center justify-center overflow-hidden">
            {currentStepRecord?.screenshot_data_url ? (
              <img
                src={currentStepRecord.screenshot_data_url}
                alt="Target Website Live State"
                className="w-full h-full object-contain bg-white"
              />
            ) : currentStepRecord?.screenshot_svg ? (
              <div
                dangerouslySetInnerHTML={{ __html: currentStepRecord.screenshot_svg }}
                className="w-full h-full flex items-center justify-center"
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <div className="w-9 h-9 border-[3px] border-pink-400 border-t-purple-500 rounded-full animate-spin mb-3" />
                <p className="text-sm font-semibold text-[#2e1433]">Acquiring live browser viewport...</p>
                <p className="text-xs text-[#7e5884] mt-1 max-w-sm">
                  Navigating to {audit.goal?.entry_url} and analyzing DOM semantics.
                </p>
              </div>
            )}
            {audit.error_message && (
              <div className="absolute inset-0 bg-white/92 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
                <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center mb-3">
                  <AlertCircle className="w-6 h-6 text-rose-500" />
                </div>
                <h3 className="font-display text-base font-bold text-rose-700 mb-1.5">Execution Interrupted</h3>
                <p className="text-xs text-rose-700/90 max-w-md leading-relaxed bg-rose-50 border border-rose-200 rounded-xl p-3 font-mono break-words">
                  {stripAnsi(audit.error_message)}
                </p>
              </div>
            )}
          </div>

          {/* Current Action Strip */}
          <div className="bg-white/80 border-t border-pink-200/70 px-4 py-3 flex items-center gap-3">
            <div
              className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                isRunning && !isPaused ? "bg-pink-500 animate-pulse" : "bg-pink-200"
              }`}
            />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-wider text-pink-600 font-bold">
                {currentAction}
              </span>
              <p className="text-xs font-semibold text-[#2e1433] truncate">{currentTarget}</p>
            </div>
            {currentStepRecord?.reasoning && (
              <p className="text-[11px] text-[#7e5884] hidden sm:block ml-auto max-w-xs truncate">
                {currentStepRecord.reasoning}
              </p>
            )}
          </div>
        </div>

        {/* RIGHT: Goal Progress + Active Step */}
        <div className="lg:col-span-5 space-y-4">
          <div className="spectra-panel rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-pink-500" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#542e5c]">
                  Goal Progress
                </h3>
              </div>
              {subgoals.length > 0 && (
                <span className="text-xs font-bold text-pink-600 font-mono tabular-nums">
                  {completedCount}/{subgoals.length}
                </span>
              )}
            </div>

            <div className="spectra-well rounded-2xl p-3 mb-3.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#8c6a92] font-bold mb-1">
                Objective
              </div>
              <p className="text-xs font-semibold text-[#2e1433] leading-relaxed">
                {audit.goal?.raw_goal}
              </p>
            </div>

            {subgoals.length > 0 && (
              <div className="mb-3.5">
                <div className="flex items-center justify-between text-[11px] text-[#7e5884] mb-1.5 font-mono">
                  <span>Completion</span>
                  <span className="text-pink-600 font-bold tabular-nums">{progressPct}%</span>
                </div>
                <div className="h-2 bg-pink-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-pink-500 via-fuchsia-500 to-purple-500 rounded-full transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {subgoals.length > 0 ? (
              <div className="space-y-2">
                {subgoals.map((sg, idx) => (
                  <SubgoalBadge
                    key={sg.id}
                    subgoal={sg}
                    isActive={isRunning && !isPaused && !audit.error_message}
                    isCurrent={
                      sg.status === "IN_PROGRESS" ||
                      (idx === currentSubgoalIndex && sg.status !== "COMPLETED")
                    }
                  />
                ))}
              </div>
            ) : (
              <div className="spectra-well rounded-2xl p-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#8c6a92] font-bold mb-1">
                  Current Subgoal
                </div>
                <p className="text-xs text-pink-700 font-semibold">{currentSubgoalText}</p>
              </div>
            )}
          </div>

          <div className="spectra-panel rounded-3xl p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-purple-500" />
              <h3 className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#542e5c]">
                Active Step
              </h3>
              <span className="ml-auto font-mono text-[10px] text-[#8c6a92] tabular-nums">
                STEP {audit.current_step || 1}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="bg-gradient-to-r from-pink-50 to-purple-50 border border-pink-200 rounded-2xl p-3">
                <span className="text-[10px] font-mono text-pink-600 uppercase tracking-wider font-bold block mb-0.5">
                  {currentAction.toUpperCase()}
                </span>
                <span className="font-bold text-[#2e1433]">{currentTarget}</span>
              </div>

              {currentStepRecord?.observed && (
                <div className="spectra-well rounded-2xl p-3">
                  <span className="text-[10px] font-mono text-[#8c6a92] uppercase tracking-wider font-bold block mb-0.5">
                    Observed
                  </span>
                  <p className="text-[#4b2b52] leading-relaxed">{currentStepRecord.observed}</p>
                </div>
              )}

              {currentStepRecord?.reasoning && (
                <div className="spectra-well rounded-2xl p-3">
                  <span className="text-[10px] font-mono text-[#8c6a92] uppercase tracking-wider font-bold block mb-0.5">
                    Reasoning
                  </span>
                  <p className="text-[#4b2b52] leading-relaxed">{currentStepRecord.reasoning}</p>
                </div>
              )}
            </div>
          </div>

          {/* METRICS STRIP */}
          <div className="spectra-panel rounded-3xl p-3 grid grid-cols-4 gap-2 text-center tabular-nums">
            <div className="py-1.5">
              <div className="font-display text-lg font-extrabold text-pink-600">{steps.length}</div>
              <div className="text-[10px] font-mono text-[#8c6a92] uppercase tracking-wider font-semibold">Steps</div>
            </div>
            <div className="py-1.5 border-l border-pink-200/70">
              <div className="font-display text-lg font-extrabold text-emerald-600">{completedCount}</div>
              <div className="text-[10px] font-mono text-[#8c6a92] uppercase tracking-wider font-semibold">Goals</div>
            </div>
            <div className="py-1.5 border-l border-pink-200/70">
              <div className="font-display text-lg font-extrabold text-purple-600">
                {Math.max(1, audit.graph?.edges?.length || 1)}
              </div>
              <div className="text-[10px] font-mono text-[#8c6a92] uppercase tracking-wider font-semibold">Paths</div>
            </div>
            <div className="py-1.5 border-l border-pink-200/70">
              <div className="font-display text-lg font-extrabold text-orange-500">
                {audit.findings?.length || 0}
              </div>
              <div className="text-[10px] font-mono text-[#8c6a92] uppercase tracking-wider font-semibold">Issues</div>
            </div>
          </div>

          {/* TECH DETAILS */}
          <div className="border border-pink-200/80 rounded-2xl overflow-hidden bg-white/75 backdrop-blur-md">
            <button
              onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
              className="w-full hover:bg-pink-50/70 px-4 py-2.5 text-xs text-[#66416d] hover:text-pink-700 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="font-mono uppercase tracking-wider text-[11px] font-semibold">Technical telemetry</span>
              {showTechnicalDetails ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
            {showTechnicalDetails && (
              <div className="p-3.5 bg-pink-50/50 font-mono text-[11px] text-[#66416d] space-y-1.5 border-t border-pink-200/70">
                <div>
                  State ID: <span className="text-[#2e1433] font-semibold">{currentStepRecord?.state_id || "initializing"}</span>
                </div>
                <div>
                  Status: <span className="text-pink-600 font-semibold">{audit.status}</span>
                </div>
                <div className="tabular-nums">
                  Step Latency: <span className="text-[#2e1433] font-semibold">{currentStepRecord?.latency_ms || 0}ms</span>
                </div>
                <div className="tabular-nums">
                  Candidates:{" "}
                  <span className="text-[#2e1433] font-semibold">
                    {currentStepRecord?.active_candidates?.length || 0} ranked
                  </span>
                </div>
                <div>
                  Intent: <span className="text-[#2e1433] font-semibold">{audit.goal?.intent || "–"}</span>
                </div>
                {audit.goal?.semantic_search_query && (
                  <div>
                    Query: <span className="text-purple-700 font-semibold">&ldquo;{audit.goal.semantic_search_query}&rdquo;</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
