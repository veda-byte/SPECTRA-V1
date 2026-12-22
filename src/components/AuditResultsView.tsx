import React, { useState } from "react";
import {
  CheckCircle2, AlertTriangle, XCircle, ShieldCheck, Download,
  ExternalLink, Network, Image as ImageIcon, Plus, ArrowRight,
  BookmarkPlus, RefreshCw, Sparkles, Play, Check, Sliders, FileText, X
} from "lucide-react";
import { UXFinding, FullAuditRun, SuccessfulPath, JourneyReplayResult, GeneratedTestValidationResult } from "../types";
import { JourneyVisualization } from "./JourneyVisualization";
import { JourneyPlayer } from "./JourneyPlayer";

interface AuditResultsViewProps {
  audit: FullAuditRun;
  onOpenStateGraph: () => void;
  onOpenEvidence: () => void;
  onNewAudit: () => void;
  onInspectFinding: (finding: UXFinding) => void;
  onInspectStep?: (stepNumber: number) => void;
  onGoToRegressionSuite?: () => void;
}

export const AuditResultsView: React.FC<AuditResultsViewProps> = ({
  audit,
  onOpenStateGraph,
  onOpenEvidence,
  onNewAudit,
  onInspectFinding,
  onInspectStep,
  onGoToRegressionSuite
}) => {
  const [currentLevel, setCurrentLevel] = useState<1 | 2 | 3>(1);
  const [findingsFilter, setFindingsFilter] = useState<"ALL" | "A11Y" | "UX" | "NAV">("ALL");

  const [isSavingJourney, setIsSavingJourney] = useState(false);
  const [journeySaved, setJourneySaved] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<JourneyReplayResult | null>(null);
  const [isReplayModalOpen, setIsReplayModalOpen] = useState(false);
  const [generatedScript, setGeneratedScript] = useState<{ filename: string; source: string; manual_review_steps: Array<{ step_number: number; reason: string }> } | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [scriptCopied, setScriptCopied] = useState(false);
  const [isValidatingScript, setIsValidatingScript] = useState(false);
  const [scriptValidation, setScriptValidation] = useState<GeneratedTestValidationResult | null>(null);

  const isGoalReached = Boolean(audit.goal_achieved || audit.status === "GOAL_REACHED");
  const allFindings = audit.findings || [];

  const a11yFindings = allFindings.filter(f => f.category === "DETERMINISTIC" || Boolean(f.wcag_rule));
  const uxFindings = allFindings.filter(f => f.category === "AI_INFERRED" || f.category === "OBSERVED");
  const navFindings = allFindings.filter(f => f.category === "SYSTEM" || f.category === "BROWSER");

  const effort = audit.task_effort || {
    level: "LOW" as const,
    score: 10,
    explanation: "Task executed directly with minimal interaction friction.",
    metrics: {
      interactions: audit.current_step,
      elapsed_time_sec: audit.duration_sec,
      backtracks: audit.friction_metrics?.backtrack_count || 0,
      repeated_actions: 0,
      navigation_transitions: audit.steps?.length || 0,
      recovery_actions: 0,
      dead_ends: audit.stats?.dead_ends_count || 0,
      loops: audit.stats?.loops_count || 0
    }
  };

  const getEffortColor = (level: string) => {
    switch (level) {
      case "LOW":
        return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "MODERATE":
        return "bg-amber-100 text-amber-700 border-amber-200";
      case "HIGH":
        return "bg-rose-100 text-rose-700 border-rose-200";
      default:
        return "bg-purple-100 text-purple-700 border-purple-200";
    }
  };

  const primaryJourney: SuccessfulPath | null =
    audit.recommended_journey ||
    (audit.successful_paths && audit.successful_paths[0]) ||
    audit.best_attempted_path ||
    null;

  const whyStopped: string =
    audit.audit_summary?.why_stopped ||
    audit.audit_summary?.why_terminated ||
    audit.termination_explanation ||
    (isGoalReached
      ? "Target success criteria verified along the autonomous path."
      : "Exploration ended before satisfying all required conditions.");

  const keyMilestones: string[] =
    audit.audit_summary?.key_milestones_achieved || audit.goal.success_conditions || ["Target page accessed"];
  const unmetConditions: string[] =
    audit.audit_summary?.remaining_unmet_conditions || (!isGoalReached ? ["Target criteria not fully verified in DOM"] : []);
  const evidenceItems: string[] =
    audit.audit_summary?.evidence ||
    audit.audit_summary?.evidence_summary ||
    primaryJourney?.evidence_references?.map(e => e.caption) ||
    [];
  const nextAction: string =
    audit.audit_summary?.next_recommended_action ||
    (isGoalReached
      ? "Save this verified path into your regression suite to monitor for flow regressions."
      : "Inspect the state graph or loosen strict filter keywords to allow broader exploration.");

  const handleSaveJourney = async () => {
    setIsSavingJourney(true);
    try {
      const res = await fetch(`/api/audits/${audit.id}/save-journey`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: ["autonomous-baseline"] })
      });
      if (res.ok) {
        setJourneySaved(true);
      }
    } catch (e) {
      console.error("Failed to save journey:", e);
    } finally {
      setIsSavingJourney(false);
    }
  };

  const handleExportJourney = () => {
    window.open(`/api/audits/${audit.id}/export-journey`, "_blank");
  };

  const handleReplayJourney = async () => {
    setIsReplaying(true);
    setIsReplayModalOpen(true);
    setReplayResult(null);

    try {
      const res = await fetch(`/api/audits/${audit.id}/replay-journey`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_simulated: audit.is_demo || audit.goal.entry_url.includes("demo-app")
        })
      });

      if (res.ok) {
        const data = await res.json();
        setReplayResult(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setReplayResult({
          replay_id: "err",
          journey_id: primaryJourney?.path_id || "path",
          target_url: audit.goal.entry_url,
          goal: audit.goal.raw_goal,
          status: "FAILED",
          potential_flow_regression: true,
          steps_completed: 0,
          total_planned_steps: primaryJourney?.step_count || 1,
          duration_sec: 0,
          failure_reason: err.error || "Failed to execute semantic replay.",
          baseline_metrics: {
            step_count: primaryJourney?.step_count || 1,
            duration_sec: primaryJourney?.duration_sec || 1,
            backtracks: 0,
            loops: 0
          },
          current_metrics: {
            step_count: 0,
            duration_sec: 0,
            backtracks: 0,
            loops: 0
          },
          step_history: []
        });
      }
    } catch (e: any) {
      console.error("Replay error:", e);
    } finally {
      setIsReplaying(false);
    }
  };

  const handleGeneratePlaywrightScript = async () => {
    if (!audit.goal_achieved || !audit.recommended_journey) return;
    setIsGeneratingScript(true);
    setScriptCopied(false);
    try {
      const res = await fetch(`/api/audits/${audit.id}/playwright-script`);
      if (res.ok) {
        setGeneratedScript(await res.json());
        setScriptValidation(null);
        setCurrentLevel(2);
      } else {
        console.error("Playwright script generation failed:", await res.text());
      }
    } catch (e) {
      console.error("Playwright script generation failed:", e);
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleValidateGeneratedScript = async () => {
    if (!generatedScript) return;
    setIsValidatingScript(true);
    setScriptValidation(null);
    try {
      const res = await fetch(`/api/audits/${audit.id}/playwright-script/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(generatedScript)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setScriptValidation(data);
      } else {
        setScriptValidation({
          status: "FAIL",
          target_url: audit.goal.entry_url,
          journey_id: audit.recommended_journey?.path_id || "unknown",
          steps_completed: 0,
          total_steps: audit.recommended_journey?.step_count || 0,
          failure_reason: data.error || "Generated test validation failed.",
          duration_sec: 0,
          assertions_checked: 0,
          step_results: []
        });
      }
    } catch (error: any) {
      setScriptValidation({
        status: "FAIL",
        target_url: audit.goal.entry_url,
        journey_id: audit.recommended_journey?.path_id || "unknown",
        steps_completed: 0,
        total_steps: audit.recommended_journey?.step_count || 0,
        failure_reason: error.message || "Unable to execute generated test.",
        duration_sec: 0,
        assertions_checked: 0,
        step_results: []
      });
    } finally {
      setIsValidatingScript(false);
    }
  };

  const handleCopyScript = async () => {
    if (!generatedScript) return;
    await navigator.clipboard.writeText(generatedScript.source);
    setScriptCopied(true);
    window.setTimeout(() => setScriptCopied(false), 1800);
  };

  const handleDownloadScript = () => {
    if (!generatedScript) return;
    const blob = new Blob([generatedScript.source], { type: "text/typescript" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = generatedScript.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHTML = () => {
    window.open(`/api/audits/${audit.id}/report/html`, "_blank");
  };

  const displayedFindings = allFindings.filter(f => {
    if (findingsFilter === "A11Y") return f.category === "DETERMINISTIC" || Boolean(f.wcag_rule);
    if (findingsFilter === "UX") return f.category === "AI_INFERRED" || f.category === "OBSERVED";
    if (findingsFilter === "NAV") return f.category === "SYSTEM" || f.category === "BROWSER";
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-pink-100 to-purple-100 text-pink-700 border border-pink-200 tracking-wider">
              Audit Report
            </span>
            <span className="text-xs text-[#8c6a92] font-mono">ID: {audit.id}</span>
            {audit.is_demo && (
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 font-bold">
                Demo Fixture
              </span>
            )}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#2e1433] leading-snug">
            {audit.goal.raw_goal}
          </h1>
          <div className="text-xs text-[#7e5884] mt-1.5 flex items-center gap-2 font-mono">
            <span className="text-[#9e7ca3]">Target:</span>
            <a
              href={audit.goal.entry_url}
              target="_blank"
              rel="noreferrer"
              className="text-pink-600 hover:text-purple-600 hover:underline inline-flex items-center gap-1 font-semibold truncate"
            >
              {audit.goal.entry_url}
              <ExternalLink className="w-3 h-3 flex-shrink-0" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            onClick={onOpenStateGraph}
            className="px-3.5 py-2 rounded-full bg-white/85 hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <Network className="w-3.5 h-3.5 text-pink-500" />
            <span>State Graph</span>
          </button>
          <button
            onClick={onOpenEvidence}
            className="px-3.5 py-2 rounded-full bg-white/85 hover:bg-purple-50 border border-purple-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <ImageIcon className="w-3.5 h-3.5 text-purple-500" />
            <span>Evidence</span>
          </button>
          <button
            onClick={handleExportHTML}
            className="px-3.5 py-2 rounded-full bg-white/85 hover:bg-orange-50 border border-orange-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-orange-500" />
            <span>Export HTML</span>
          </button>
          <button
            onClick={onNewAudit}
            className="px-4 py-2 rounded-full spectra-btn-primary text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
            <span>New Audit</span>
          </button>
        </div>
      </div>

      {/* 3-Level Progressive Disclosure Tabs */}
      <div className="bg-white/80 backdrop-blur-md border border-pink-200/80 rounded-full p-1.5 flex items-center gap-1 overflow-x-auto shadow-sm">
        <button
          onClick={() => setCurrentLevel(1)}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer border ${
            currentLevel === 1
              ? "bg-gradient-to-r from-pink-100 to-fuchsia-100 text-pink-700 border-pink-300 shadow-sm"
              : "border-transparent text-[#6f4b75] hover:text-pink-700 hover:bg-pink-50"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-pink-500" />
          <span>1. Executive Summary</span>
        </button>

        <button
          onClick={() => setCurrentLevel(2)}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer border ${
            currentLevel === 2
              ? "bg-gradient-to-r from-purple-100 to-pink-100 text-purple-700 border-purple-300 shadow-sm"
              : "border-transparent text-[#6f4b75] hover:text-purple-700 hover:bg-purple-50"
          }`}
        >
          <Play className="w-3.5 h-3.5 text-purple-500 fill-current" />
          <span>2. Journey &amp; Replay</span>
        </button>

        <button
          onClick={() => setCurrentLevel(3)}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer border ${
            currentLevel === 3
              ? "bg-gradient-to-r from-orange-100 to-rose-100 text-rose-700 border-rose-300 shadow-sm"
              : "border-transparent text-[#6f4b75] hover:text-rose-700 hover:bg-rose-50"
          }`}
        >
          <Sliders className="w-3.5 h-3.5 text-rose-500" />
          <span>3. Technical Audit ({allFindings.length})</span>
        </button>
      </div>

      {/* LEVEL 1 */}
      {currentLevel === 1 && (
        <div className="space-y-5">
          <div
            className={`border rounded-3xl p-6 sm:p-7 backdrop-blur-xl shadow-[0_18px_40px_-22px_rgba(219,39,119,0.22)] ${
              isGoalReached
                ? "bg-gradient-to-br from-emerald-50/90 via-white/85 to-pink-50/85 border-emerald-200"
                : "bg-gradient-to-br from-rose-50/90 via-white/85 to-orange-50/85 border-rose-200"
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div className="flex items-start gap-4">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 mt-0.5 border ${
                    isGoalReached
                      ? "bg-emerald-100 border-emerald-200 text-emerald-600"
                      : "bg-rose-100 border-rose-200 text-rose-600"
                  }`}
                >
                  {isGoalReached ? <CheckCircle2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-display text-xl sm:text-2xl font-extrabold tracking-tight ${
                        isGoalReached ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {isGoalReached ? "Goal Achieved" : "Goal Not Achieved"}
                    </span>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white text-[#542e5c] border border-pink-200 font-semibold">
                      {audit.termination_reason || (isGoalReached ? "GOAL_REACHED" : "INCOMPLETE")}
                    </span>
                    {audit.completion_level && (
                      <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200 font-semibold">
                        {audit.completion_level}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-[#8c6a92] mb-1">
                      Why SPECTRA Stopped
                    </div>
                    <p className="text-sm sm:text-base text-[#2e1433] font-medium leading-relaxed max-w-3xl">
                      {whyStopped}
                    </p>
                  </div>

                  {keyMilestones && keyMilestones.length > 0 && (
                    <div className="pt-1.5">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-[#8c6a92] mb-1.5">
                        Verified Milestones
                      </div>
                      <div className="space-y-1">
                        {keyMilestones.map((m: string, i: number) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-[#4b2b52]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                            <span>{m}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {unmetConditions && unmetConditions.length > 0 && (
                    <div className="pt-1">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-rose-500 mb-1.5">
                        Unverified Criteria
                      </div>
                      <div className="space-y-1">
                        {unmetConditions.map((u: string, i: number) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-[#4b2b52]">
                            <XCircle className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
                            <span>{u}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 flex-shrink-0">
                <button
                  onClick={() => setCurrentLevel(2)}
                  className="px-5 py-3 rounded-full spectra-btn-primary text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Watch Replay</span>
                </button>

                {isGoalReached && (
                  <button
                    onClick={handleSaveJourney}
                    disabled={isSavingJourney || journeySaved}
                    className="px-4 py-2.5 rounded-full bg-white hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-pink-500" />
                    <span>{journeySaved ? "Journey Saved" : isSavingJourney ? "Saving..." : "Save Baseline"}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {(() => {
            const gp = audit.goal?.goal_plan || audit.goal_plan;
            const sgs = gp?.subgoals;
            if (!sgs || sgs.length === 0) return null;
            const completed = sgs.filter((s: any) => s.status === "COMPLETED");
            return (
              <div className="spectra-panel rounded-3xl p-5">
                <div className="flex items-center justify-between mb-3.5">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#542e5c]">
                    Goal Milestones
                  </h3>
                  <span className="text-xs font-mono font-bold text-pink-600 tabular-nums">
                    {completed.length}/{sgs.length} completed
                  </span>
                </div>
                <div className="space-y-2">
                  {sgs.map((sg: any, idx: number) => (
                    <div
                      key={idx}
                      className={`flex items-start gap-3 p-3 rounded-2xl border ${
                        sg.status === "COMPLETED"
                          ? "bg-emerald-50 border-emerald-200"
                          : sg.status === "IN_PROGRESS"
                          ? "bg-pink-50 border-pink-200"
                          : "bg-white/60 border-pink-100"
                      }`}
                    >
                      <div className="flex-shrink-0 mt-0.5">
                        {sg.status === "COMPLETED" ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : sg.status === "IN_PROGRESS" ? (
                          <div className="w-4 h-4 rounded-full border-2 border-pink-500 border-dashed" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-pink-200" />
                        )}
                      </div>
                      <div>
                        <div
                          className={`text-xs font-semibold ${
                            sg.status === "COMPLETED"
                              ? "text-emerald-700"
                              : sg.status === "IN_PROGRESS"
                              ? "text-pink-700"
                              : "text-[#8c6a92]"
                          }`}
                        >
                          {sg.title}
                        </div>
                        {sg.status !== "PENDING" && sg.description && (
                          <div className="text-[11px] text-[#7e5884] mt-0.5">{sg.description}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="spectra-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884]">
                  Interaction Effort
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${getEffortColor(effort.level)}`}>
                  {effort.level}
                </span>
              </div>

              <div className="font-display text-3xl font-extrabold text-[#2e1433] tabular-nums">
                {effort.score} <span className="text-sm font-semibold text-[#8c6a92]">/ 100</span>
              </div>
              <p className="text-xs text-[#66416d] leading-relaxed">{effort.explanation}</p>

              <div className="pt-2 border-t border-pink-200/70 grid grid-cols-3 gap-2 text-center text-xs font-mono tabular-nums">
                <div className="spectra-well p-2 rounded-xl">
                  <div className="font-bold text-pink-600">{effort.metrics.interactions}</div>
                  <div className="text-[10px] text-[#8c6a92]">Actions</div>
                </div>
                <div className="spectra-well p-2 rounded-xl">
                  <div className="font-bold text-purple-600">{effort.metrics.elapsed_time_sec}s</div>
                  <div className="text-[10px] text-[#8c6a92]">Duration</div>
                </div>
                <div className="spectra-well p-2 rounded-xl">
                  <div className="font-bold text-orange-500">{effort.metrics.backtracks}</div>
                  <div className="text-[10px] text-[#8c6a92]">Backtracks</div>
                </div>
              </div>
            </div>

            <div className="spectra-panel rounded-3xl p-5 space-y-3 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] mb-3">
                  Exploration Scope
                </div>
                <div className="grid grid-cols-2 gap-3 text-center tabular-nums">
                  <div className="bg-pink-50/90 border border-pink-200 p-3.5 rounded-2xl">
                    <div className="font-display text-3xl font-extrabold text-pink-600">{audit.steps?.length || 0}</div>
                    <div className="text-[11px] text-[#7e5884] mt-0.5 font-medium">Steps</div>
                  </div>
                  <div className="bg-purple-50/90 border border-purple-200 p-3.5 rounded-2xl">
                    <div className="font-display text-3xl font-extrabold text-purple-600">
                      {audit.successful_paths?.length || (isGoalReached ? 1 : 0)}
                    </div>
                    <div className="text-[11px] text-[#7e5884] mt-0.5 font-medium">Paths</div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-pink-200/70 flex items-center justify-between text-xs font-mono text-[#7e5884] tabular-nums">
                <span>Dead Ends: <strong className="text-[#2e1433]">{audit.stats?.dead_ends_count || 0}</strong></span>
                <span>Loops: <strong className="text-[#2e1433]">{audit.stats?.loops_count || 0}</strong></span>
                <span>Blocked: <strong className="text-[#2e1433]">{audit.stats?.blocked_states_count || 0}</strong></span>
              </div>
            </div>

            <div className="spectra-panel rounded-3xl p-5 space-y-3 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-pink-500" />
                  <span>Next Step</span>
                </div>
                <p className="text-xs text-[#4b2b52] leading-relaxed mt-2">{nextAction}</p>
              </div>

              <div className="pt-3 border-t border-pink-200/70">
                <button
                  onClick={() => setCurrentLevel(2)}
                  className="w-full py-2.5 rounded-full bg-gradient-to-r from-pink-100 to-purple-100 hover:from-pink-200 hover:to-purple-200 border border-pink-200 text-pink-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Inspect Journey Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {audit.path_analysis && (
            <div className="spectra-panel rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884]">
                  Exploration Evidence
                </span>
                <span className="text-[11px] text-pink-600 font-mono font-semibold">
                  Recommended replay: {audit.path_analysis.recommended_path_id || "none"}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs tabular-nums">
                <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5">
                  <div className="text-amber-800 font-semibold">Accessibility-affected paths</div>
                  <div className="font-display text-2xl text-amber-600 font-extrabold mt-1">
                    {audit.path_analysis.accessibility_affected.length}
                  </div>
                </div>
                <div className="bg-rose-50/80 border border-rose-200 rounded-2xl p-3.5">
                  <div className="text-rose-800 font-semibold">Loops and dead ends</div>
                  <div className="font-display text-2xl text-rose-600 font-extrabold mt-1">
                    {audit.path_analysis.loops_and_dead_ends.length}
                  </div>
                </div>
                <div className="bg-purple-50/80 border border-purple-200 rounded-2xl p-3.5">
                  <div className="text-purple-800 font-semibold">Path variability</div>
                  <div className="text-purple-700 mt-2 font-mono text-[11px]">
                    {audit.path_analysis.variability.unique_urls} URL states, {audit.path_analysis.variability.unique_action_sequences} sequence(s)
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* LEVEL 2 */}
      {currentLevel === 2 && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-pink-500 fill-current" />
                <h2 className="font-display text-base font-bold text-[#2e1433]">
                  Visual Demonstration Replay
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {primaryJourney && (
                  <button
                    onClick={handleReplayJourney}
                    disabled={isReplaying}
                    className="px-3.5 py-1.5 rounded-full bg-white hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-pink-500 ${isReplaying ? "animate-spin" : ""}`} />
                    <span>Run Live Replay</span>
                  </button>
                )}
                {isGoalReached && audit.recommended_journey && (
                  <button
                    onClick={handleGeneratePlaywrightScript}
                    disabled={isGeneratingScript}
                    className="px-4 py-1.5 rounded-full spectra-btn-primary text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{isGeneratingScript ? "Generating..." : "Generate Playwright Script"}</span>
                  </button>
                )}
                {primaryJourney && (
                  <button
                    onClick={handleExportJourney}
                    className="px-3.5 py-1.5 rounded-full bg-white hover:bg-purple-50 border border-purple-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-purple-500" />
                    <span>Export JSON</span>
                  </button>
                )}
              </div>
            </div>

            {generatedScript && (
              <div className="spectra-panel border-pink-300 rounded-3xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#2e1433]">Standalone Playwright Test</h3>
                    <p className="text-xs text-[#7e5884] mt-0.5">
                      Generated from SPECTRA&apos;s Recommended Journey
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleCopyScript}
                      className="px-3 py-1.5 rounded-full bg-white hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> {scriptCopied ? "Copied" : "Copy"}
                    </button>
                    <button
                      onClick={handleDownloadScript}
                      className="px-3.5 py-1.5 rounded-full spectra-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download .spec.ts
                    </button>
                    <button
                      onClick={handleValidateGeneratedScript}
                      disabled={isValidatingScript}
                      className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 ${isValidatingScript ? "animate-pulse" : ""}`} />
                      {isValidatingScript ? "Validating..." : "Validate Test"}
                    </button>
                  </div>
                </div>
                <pre className="max-h-96 overflow-auto rounded-2xl bg-[#2a1230] border border-pink-300/40 p-4 text-[11px] leading-relaxed text-pink-100 font-mono whitespace-pre-wrap">
                  <code>{generatedScript.source}</code>
                </pre>
                {generatedScript.manual_review_steps.length > 0 && (
                  <div className="text-xs text-amber-800 border border-amber-200 bg-amber-50 rounded-xl p-3">
                    Manual review required:{" "}
                    {generatedScript.manual_review_steps
                      .map(step => `step ${step.step_number}: ${step.reason}`)
                      .join("; ")}
                  </div>
                )}
                {scriptValidation && (
                  <div
                    className={`rounded-2xl border p-3.5 text-xs ${
                      scriptValidation.status === "PASS"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    <div className="font-bold flex items-center gap-2">
                      {scriptValidation.status === "PASS" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500" />
                      )}
                      Generated test {scriptValidation.status}
                    </div>
                    <div className="mt-1">
                      {scriptValidation.status === "PASS"
                        ? `${scriptValidation.steps_completed}/${scriptValidation.total_steps} steps and ${scriptValidation.assertions_checked} assertions passed in ${scriptValidation.duration_sec}s.`
                        : `Failed at step ${scriptValidation.failed_step ?? "unknown"}: ${scriptValidation.failure_reason || "Runtime or assertion failure."}`}
                    </div>
                    {(scriptValidation.step_results || []).length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {(scriptValidation.step_results || []).map((step) => (
                          <div key={step.step_number} className="flex items-start gap-2 rounded-xl bg-white/80 border border-pink-100 p-2.5">
                            {step.status === "PASS" ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-[#2e1433]">
                                Step {step.step_number}: {step.status} &middot; {step.action}
                              </div>
                              <div className="text-[#66416d] break-words">Target: {step.target}</div>
                              {step.observed && <div className="text-[#8c6a92] break-words">Observed: {step.observed}</div>}
                              {step.failure_reason && <div className="text-rose-600 break-words">Reason: {step.failure_reason}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <JourneyPlayer steps={audit.steps || []} journey={primaryJourney} autoPlay={false} />
          </div>

          {evidenceItems && evidenceItems.length > 0 && (
            <div className="spectra-panel rounded-3xl p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-emerald-600">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verification Evidence</span>
              </div>
              <div className="space-y-2 pt-1">
                {evidenceItems.map((ev: string, idx: number) => (
                  <div key={idx} className="spectra-well p-3 rounded-xl text-xs text-[#4b2b52] font-mono flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 flex-shrink-0" />
                    <span>{ev}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {primaryJourney && (
            <JourneyVisualization
              journey={primaryJourney}
              steps={audit.steps}
              onInspectStep={onInspectStep}
              onSaveJourney={handleSaveJourney}
              onReplayJourney={handleReplayJourney}
              onExportJourney={handleExportJourney}
              isSavingJourney={isSavingJourney}
              journeySaved={journeySaved}
              isReplaying={isReplaying}
            />
          )}
        </div>
      )}

      {/* LEVEL 3 */}
      {currentLevel === 3 && (
        <div className="space-y-5">
          <div className="spectra-panel rounded-3xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#2e1433]">
                  Findings &amp; Heuristics
                </h2>
                <p className="text-xs text-[#66416d] mt-0.5">
                  Independent diagnostic categories with WCAG accessibility separated from task effort.
                </p>
              </div>

              <div className="flex items-center gap-1 bg-white border border-pink-200 rounded-full p-1 text-xs">
                {(
                  [
                    { id: "ALL", label: `All (${allFindings.length})`, active: "bg-pink-100 text-pink-700" },
                    { id: "A11Y", label: `A11y (${a11yFindings.length})`, active: "bg-purple-100 text-purple-700" },
                    { id: "UX", label: `UX (${uxFindings.length})`, active: "bg-amber-100 text-amber-700" },
                    { id: "NAV", label: `Nav (${navFindings.length})`, active: "bg-sky-100 text-sky-700" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setFindingsFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                      findingsFilter === tab.id ? tab.active : "text-[#8c6a92] hover:text-pink-700"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs font-mono tabular-nums">
              <div className="bg-purple-50 border border-purple-200 p-3.5 rounded-2xl flex items-center justify-between">
                <span className="text-purple-700 font-semibold">WCAG Accessibility</span>
                <strong className="text-purple-700 text-base">{a11yFindings.length}</strong>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-2xl flex items-center justify-between">
                <span className="text-amber-700 font-semibold">UX Friction</span>
                <strong className="text-amber-700 text-base">{uxFindings.length}</strong>
              </div>
              <div className="bg-sky-50 border border-sky-200 p-3.5 rounded-2xl flex items-center justify-between">
                <span className="text-sky-700 font-semibold">Navigation / System</span>
                <strong className="text-sky-700 text-base">{navFindings.length}</strong>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {displayedFindings.length === 0 ? (
              <div className="spectra-panel rounded-3xl p-10 text-center text-[#7e5884]">
                <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-[#2e1433]">No Violations Found</h3>
                <p className="text-xs text-[#8c6a92] mt-1">
                  No findings detected under the selected filter criteria.
                </p>
              </div>
            ) : (
              displayedFindings.map((finding) => (
                <div
                  key={finding.id}
                  onClick={() => onInspectFinding(finding)}
                  className="bg-white/85 hover:bg-white border border-pink-200/80 hover:border-pink-400 rounded-2xl p-5 transition-all cursor-pointer space-y-2 group shadow-sm"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                          finding.severity === "CRITICAL"
                            ? "bg-rose-100 text-rose-700 border-rose-200"
                            : finding.severity === "HIGH"
                            ? "bg-amber-100 text-amber-700 border-amber-200"
                            : "bg-pink-50 text-pink-700 border-pink-200"
                        }`}
                      >
                        {finding.severity}
                      </span>
                      {finding.wcag_rule && (
                        <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200 font-semibold">
                          {finding.wcag_rule}
                        </span>
                      )}
                      <span className="text-xs sm:text-sm font-bold text-[#2e1433]">{finding.title}</span>
                    </div>

                    <div className="text-xs text-pink-500 group-hover:text-purple-600 flex items-center gap-1 font-semibold flex-shrink-0 transition-colors">
                      <span>Inspect</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </div>

                  <p className="text-xs text-[#4b2b52] leading-relaxed">{finding.description}</p>

                  {(finding.dom_selector || finding.element_selector) && (
                    <div className="text-[11px] font-mono text-[#66416d] spectra-well px-3 py-2 rounded-xl truncate">
                      {finding.dom_selector || finding.element_selector}
                    </div>
                  )}

                  {finding.recommendation && (
                    <div className="text-xs text-emerald-700 pt-1 flex items-start gap-1.5">
                      <span className="font-bold flex-shrink-0">Remediation:</span>
                      <span className="text-[#4b2b52]">{finding.recommendation}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Live Replay Modal */}
      {isReplayModalOpen && (
        <div className="fixed inset-0 bg-[#2e1433]/35 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white/95 backdrop-blur-xl border border-pink-200 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-gradient-to-r from-pink-50 via-white to-purple-50 border-b border-pink-200/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Play className="w-4 h-4 text-pink-500 fill-current" />
                <h3 className="font-display text-base font-bold text-[#2e1433]">
                  Semantic Journey Replay
                </h3>
              </div>
              <button
                onClick={() => setIsReplayModalOpen(false)}
                className="p-1.5 rounded-full text-[#8c6a92] hover:text-pink-600 hover:bg-pink-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {isReplaying ? (
                <div className="py-12 text-center space-y-4">
                  <RefreshCw className="w-9 h-9 text-pink-500 animate-spin mx-auto" />
                  <div className="text-sm font-bold text-[#2e1433]">
                    Replaying Journey Semantically...
                  </div>
                  <p className="text-xs text-[#7e5884] max-w-md mx-auto">
                    Resolving semantic action targets against the live DOM, verifying element accessibility, and comparing against baseline metrics.
                  </p>
                </div>
              ) : replayResult ? (
                <div className="space-y-4">
                  {replayResult.status === "SUCCESS" ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-bold text-emerald-700">Flow Intact &amp; Passing</div>
                        <div className="text-xs text-emerald-800/80 mt-0.5">
                          All {replayResult.steps_completed} semantic actions were successfully resolved and executed.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-bold text-rose-700">Potential Flow Regression Detected</div>
                        <div className="text-xs text-rose-800/80 mt-0.5">
                          {replayResult.failure_reason || "Journey failed or diverged during semantic action replay."}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs font-mono spectra-well p-4 rounded-2xl tabular-nums">
                    <div>
                      <span className="text-[#8c6a92] block mb-0.5">Baseline Steps</span>
                      <strong className="text-[#2e1433] text-sm">{replayResult.baseline_metrics?.step_count} steps</strong>
                    </div>
                    <div>
                      <span className="text-[#8c6a92] block mb-0.5">Replay Steps</span>
                      <strong className="text-[#2e1433] text-sm">
                        {replayResult.steps_completed} of {replayResult.total_planned_steps}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#8c6a92] block mb-0.5">Baseline Time</span>
                      <strong className="text-[#2e1433] text-sm">{replayResult.baseline_metrics?.duration_sec}s</strong>
                    </div>
                    <div>
                      <span className="text-[#8c6a92] block mb-0.5">Replay Time</span>
                      <strong className="text-[#2e1433] text-sm">{replayResult.duration_sec}s</strong>
                    </div>
                  </div>

                  {replayResult.step_history && replayResult.step_history.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-mono font-bold text-[#7e5884] uppercase tracking-wider">
                        Replayed Semantic Actions
                      </div>
                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1 font-mono text-xs">
                        {replayResult.step_history.map((st, i) => (
                          <div
                            key={i}
                            className={`p-2.5 rounded-xl border flex items-center justify-between ${
                              st.status === "RESOLVED"
                                ? "bg-emerald-50/70 border-emerald-200 text-emerald-800"
                                : "bg-rose-50/70 border-rose-200 text-rose-800"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {st.status === "RESOLVED" ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
                              )}
                              <span className="truncate">
                                Step {st.step_number}: {st.action.action} &ldquo;{st.action.target}&rdquo;
                              </span>
                            </div>
                            <span className="text-[10px] uppercase font-bold opacity-70 ml-2 flex-shrink-0">
                              {st.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="px-6 py-3.5 bg-pink-50/60 border-t border-pink-200/70 flex items-center justify-between">
              <button
                onClick={() => {
                  setIsReplayModalOpen(false);
                  if (onGoToRegressionSuite) onGoToRegressionSuite();
                }}
                className="text-xs text-pink-600 hover:text-purple-600 hover:underline font-semibold cursor-pointer"
              >
                View in Regression Suite &rarr;
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsReplayModalOpen(false)}
                  className="px-4 py-2 rounded-full bg-white hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={handleReplayJourney}
                  disabled={isReplaying}
                  className="px-4 py-2 rounded-full spectra-btn-primary text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isReplaying ? "animate-spin" : ""}`} />
                  <span>Re-run Replay</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
