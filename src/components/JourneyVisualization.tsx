import React, { useState } from "react";
import { CheckCircle2, ArrowRight, Eye, ShieldCheck, BookmarkPlus, Play, Download } from "lucide-react";
import { SuccessfulPath, StepRecord } from "../types";

interface JourneyVisualizationProps {
  journey: SuccessfulPath;
  steps?: StepRecord[];
  onInspectStep?: (stepNumber: number) => void;
  onSaveJourney?: () => void;
  onReplayJourney?: () => void;
  onExportJourney?: () => void;
  isSavingJourney?: boolean;
  journeySaved?: boolean;
  isReplaying?: boolean;
}

export const JourneyVisualization: React.FC<JourneyVisualizationProps> = ({
  journey,
  steps = [],
  onInspectStep,
  onSaveJourney,
  onReplayJourney,
  onExportJourney,
  isSavingJourney = false,
  journeySaved = false,
  isReplaying = false
}) => {
  const [viewLayout, setViewLayout] = useState<"cards" | "timeline">("cards");
  const actions = journey.ordered_semantic_actions || [];

  const getActionColor = (action: string) => {
    switch (action.toLowerCase()) {
      case "click":
        return "bg-pink-100 text-pink-700 border-pink-300";
      case "type":
        return "bg-amber-100 text-amber-700 border-amber-300";
      case "navigate":
        return "bg-purple-100 text-purple-700 border-purple-300";
      case "back":
        return "bg-rose-100 text-rose-700 border-rose-300";
      default:
        return "bg-teal-100 text-teal-700 border-teal-300";
    }
  };

  return (
    <div className="spectra-panel rounded-3xl p-6 sm:p-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-pink-200/70">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Recommended Journey
            </span>
            <span className="text-xs text-[#7e5884] font-mono tabular-nums">
              {journey.step_count} steps &bull; {journey.duration_sec}s &bull; {journey.backtracks} backtracks &bull; {journey.loop_count} loops
            </span>
          </div>
          <h2 className="font-display text-lg font-bold text-[#2e1433]">
            Optimal Autonomous Navigation Path
          </h2>
          <p className="text-xs text-[#66416d] mt-0.5">
            Deterministic semantic sequence for:{" "}
            <strong className="text-[#2e1433]">&ldquo;{journey.original_user_goal}&rdquo;</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          {onReplayJourney && (
            <button
              onClick={onReplayJourney}
              disabled={isReplaying}
              className="px-4 py-2 rounded-full spectra-btn-primary text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isReplaying ? "Replaying..." : "Replay"}</span>
            </button>
          )}

          {onExportJourney && (
            <button
              onClick={onExportJourney}
              className="px-3.5 py-2 rounded-full bg-white hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-pink-500" />
              <span>Export</span>
            </button>
          )}

          {onSaveJourney && (
            <button
              onClick={onSaveJourney}
              disabled={isSavingJourney || journeySaved}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all border ${
                journeySaved
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default"
                  : "bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200 cursor-pointer"
              }`}
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>{journeySaved ? "Saved" : isSavingJourney ? "Saving..." : "Save Baseline"}</span>
            </button>
          )}

          <div className="flex items-center bg-white border border-pink-200 rounded-full p-1">
            <button
              onClick={() => setViewLayout("cards")}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                viewLayout === "cards"
                  ? "bg-pink-100 text-pink-700"
                  : "text-[#8c6a92] hover:text-pink-600"
              }`}
            >
              Cards
            </button>
            <button
              onClick={() => setViewLayout("timeline")}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                viewLayout === "timeline"
                  ? "bg-pink-100 text-pink-700"
                  : "text-[#8c6a92] hover:text-pink-600"
              }`}
            >
              Timeline
            </button>
          </div>
        </div>
      </div>

      {viewLayout === "cards" ? (
        <div className="pt-6 space-y-4">
          {actions.map((act, index) => {
            const isLast = index === actions.length - 1;
            const matchingStep = steps.find(s => s.step_number === act.step_number);

            return (
              <div key={index} className="relative">
                {!isLast && (
                  <div className="absolute left-6 top-16 bottom-0 w-0.5 bg-gradient-to-b from-pink-400/70 via-purple-300/60 to-pink-200/40 -mb-4 z-0 pointer-events-none" />
                )}

                <div className="relative z-10 bg-white/85 hover:bg-white border border-pink-200/80 hover:border-pink-400/70 rounded-2xl p-4 sm:p-5 transition-all shadow-[0_8px_22px_-16px_rgba(219,39,119,0.22)]">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-500 flex items-center justify-center text-xs font-mono font-bold text-white flex-shrink-0 mt-0.5 tabular-nums shadow-sm">
                        {act.step_number}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider border ${getActionColor(act.action)}`}>
                            {act.action}
                          </span>

                          <span className="text-sm font-bold text-[#2e1433] font-mono">
                            &ldquo;{act.target}&rdquo;
                          </span>

                          {act.value && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 font-mono">
                              Value: &ldquo;{act.value}&rdquo;
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-[#7e5884] flex flex-wrap items-center gap-x-2 gap-y-1 mb-2 font-mono">
                          <span className="text-[#542e5c] font-semibold truncate max-w-sm">
                            {act.page_title || act.url || "Page"}
                          </span>
                          {act.url && (
                            <span className="text-[#9e7ca3] truncate max-w-xs">&bull; {act.url}</span>
                          )}
                        </div>

                        {act.observed_state && (
                          <div className="spectra-well rounded-xl p-3 text-xs text-[#4b2b52] flex items-start gap-2">
                            <span className="text-pink-600 font-bold flex-shrink-0">Observed:</span>
                            <span className="leading-relaxed">{act.observed_state}</span>
                          </div>
                        )}

                        {act.reason && (
                          <div className="mt-2 text-xs text-[#8c6a92] leading-relaxed italic">
                            &ldquo;{act.reason}&rdquo;
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 flex-shrink-0">
                      {matchingStep && onInspectStep && (
                        <button
                          onClick={() => onInspectStep(act.step_number)}
                          className="px-3 py-1.5 rounded-full bg-pink-50 hover:bg-pink-100 text-pink-700 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-pink-200 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      )}

                      {act.screenshot_ref && (
                        <div
                          onClick={() => matchingStep && onInspectStep?.(act.step_number)}
                          className="w-24 h-15 rounded-xl overflow-hidden border border-pink-200 cursor-pointer hover:border-pink-400 transition-all relative group/img hidden sm:block"
                        >
                          {act.screenshot_ref.startsWith("<svg") ? (
                            <div
                              className="w-full h-full scale-[0.35] origin-top-left pointer-events-none"
                              dangerouslySetInnerHTML={{ __html: act.screenshot_ref }}
                            />
                          ) : (
                            <img
                              src={act.screenshot_ref}
                              alt={`Step ${act.step_number}`}
                              className="w-full h-full object-cover object-top"
                            />
                          )}
                          <div className="absolute inset-0 bg-pink-500/20 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                            <Eye className="w-4 h-4 text-white drop-shadow" />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="relative pt-2">
            <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-pink-50 border border-emerald-200 rounded-2xl p-5">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-600 flex-shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-700 mb-1">
                    Goal State Verified
                  </div>
                  <div className="text-sm font-bold text-[#2e1433] mb-2">
                    All verifiable user goal requirements were satisfied along this path.
                  </div>
                  <div className="space-y-1.5">
                    {(journey.success_criteria_evidence || []).map((ev, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-[#4b2b52]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                        <span>{ev}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="pt-6">
          <div className="overflow-x-auto pb-4">
            <div className="flex items-center gap-3 min-w-max">
              {actions.map((act, index) => {
                const isLast = index === actions.length - 1;
                return (
                  <React.Fragment key={index}>
                    <div
                      onClick={() => onInspectStep?.(act.step_number)}
                      className="bg-white/90 border border-pink-200 hover:border-pink-400 rounded-2xl p-4 w-64 flex-shrink-0 cursor-pointer transition-all shadow-sm"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-pink-600 font-mono tabular-nums">
                          Step {act.step_number}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${getActionColor(act.action)}`}>
                          {act.action}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#2e1433] truncate mb-1" title={act.target}>
                        {act.target}
                      </div>
                      <div className="text-xs text-[#66416d] line-clamp-2">
                        {act.observed_state || act.reason || act.page_title}
                      </div>
                    </div>

                    {!isLast && <ArrowRight className="w-4 h-4 text-pink-400 flex-shrink-0" />}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
