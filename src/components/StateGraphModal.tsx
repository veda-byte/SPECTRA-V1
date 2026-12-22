import React, { useState } from "react";
import { X, Network, ArrowDown, Eye } from "lucide-react";
import { FullAuditRun, StepRecord } from "../types";

interface StateGraphModalProps {
  audit: FullAuditRun;
  onClose: () => void;
  onOpenStepEvidence: (step: StepRecord) => void;
}

export const StateGraphModal: React.FC<StateGraphModalProps> = ({
  audit,
  onClose,
  onOpenStepEvidence,
}) => {
  const steps = audit.steps || [];
  const [selectedStepIndex, setSelectedStepIndex] = useState<number>(0);
  const activeStep = steps[selectedStepIndex] || steps[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#2e1433]/35 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="bg-white/95 backdrop-blur-xl border border-pink-200 rounded-3xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-pink-50 via-white to-purple-50 px-6 py-4 border-b border-pink-200/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-pink-100 to-purple-100 border border-pink-200 text-pink-600">
              <Network className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-[#2e1433]">Exploration State Graph</h2>
              <p className="text-xs text-[#7e5884]">
                State transition sequence &bull; Click any state to inspect DOM actions &amp; evidence
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-[#8c6a92] hover:text-pink-600 hover:bg-pink-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
          <div className="md:col-span-5 border-r border-pink-200/70 p-5 overflow-y-auto space-y-3 bg-pink-50/40">
            <div className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] mb-2">
              Discovered State Sequence
            </div>

            <div className="p-3 rounded-2xl bg-white border border-pink-200 text-xs shadow-sm">
              <div className="flex items-center justify-between font-bold text-[#2e1433] mb-1">
                <span>START</span>
                <span className="text-[10px] text-[#8c6a92] font-mono">Entrypoint</span>
              </div>
              <div className="font-mono text-pink-600 truncate text-[11px] font-semibold">{audit.goal.entry_url}</div>
            </div>

            {steps.map((step, idx) => {
              const isSelected = idx === selectedStepIndex;
              const isGoalReached = step.status === "GOAL_REACHED";

              return (
                <React.Fragment key={step.state_id || idx}>
                  <div className="flex items-center gap-2 px-2 text-[11px] text-[#7e5884]">
                    <ArrowDown className="w-3.5 h-3.5 text-pink-400 flex-shrink-0" />
                    <span className="font-mono bg-white px-2.5 py-0.5 rounded-full border border-pink-200 truncate text-[#542e5c]">
                      {step.action_type}: {step.semantic_target.slice(0, 25)}
                    </span>
                  </div>

                  <div
                    onClick={() => setSelectedStepIndex(idx)}
                    className={`p-3.5 rounded-2xl border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? "bg-gradient-to-r from-pink-50 to-purple-50 border-pink-400 shadow-sm"
                        : "bg-white hover:bg-pink-50/50 border-pink-200/80"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-[#2e1433] truncate">
                        State {step.step_number}: {step.page_title ? step.page_title.slice(0, 20) : `View ${idx + 1}`}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                          isGoalReached
                            ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                            : step.status === "LOOP_DETECTED"
                            ? "bg-purple-100 text-purple-700 border-purple-200"
                            : "bg-pink-50 text-pink-700 border-pink-200"
                        }`}
                      >
                        {step.status}
                      </span>
                    </div>
                    <div className="font-mono text-[#7e5884] text-[11px] truncate mb-2">{step.url}</div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#8c6a92] tabular-nums">
                      <span>Latency: {step.latency_ms}ms</span>
                      <span className="text-orange-600 font-bold">
                        {step.findings_in_step?.length || 0} findings
                      </span>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}

            {steps.length > 0 && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center justify-between">
                <span className="font-semibold">Terminal Evaluation</span>
                <span className="font-mono font-bold">{audit.status}</span>
              </div>
            )}
          </div>

          <div className="md:col-span-7 p-6 overflow-y-auto space-y-5">
            {activeStep ? (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-pink-600 font-bold">
                      State Inspection &bull; Step {activeStep.step_number}
                    </span>
                    <h3 className="font-display text-base font-bold text-[#2e1433] mt-1">
                      {activeStep.page_title || "Discovered Page State"}
                    </h3>
                    <div className="font-mono text-xs text-[#7e5884] mt-0.5 truncate">{activeStep.url}</div>
                  </div>

                  <button
                    onClick={() => onOpenStepEvidence(activeStep)}
                    className="px-3.5 py-1.5 rounded-full bg-pink-50 hover:bg-pink-100 border border-pink-200 text-xs font-semibold text-pink-700 flex items-center gap-1.5 transition-colors flex-shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Full Screenshot
                  </button>
                </div>

                <div className="bg-pink-50/60 border border-pink-200 rounded-2xl overflow-hidden aspect-[16/10] flex items-center justify-center">
                  {activeStep.screenshot_data_url ? (
                    <img
                      src={activeStep.screenshot_data_url}
                      alt={`State ${activeStep.step_number}`}
                      className="w-full h-full object-contain bg-white"
                    />
                  ) : activeStep.screenshot_svg ? (
                    <div
                      dangerouslySetInnerHTML={{ __html: activeStep.screenshot_svg }}
                      className="w-full h-full flex items-center justify-center"
                    />
                  ) : (
                    <span className="text-xs text-[#8c6a92]">No screenshot available for this step</span>
                  )}
                </div>

                <div className="spectra-well rounded-2xl p-4 space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#8c6a92] font-bold block mb-0.5">
                      Action Executed
                    </span>
                    <span className="font-mono text-pink-600 font-bold text-sm">
                      {activeStep.action_type.toUpperCase()} &rarr; {activeStep.semantic_target}
                    </span>
                  </div>

                  {activeStep.observed && (
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#8c6a92] font-bold block mb-0.5">
                        Observed on Interface
                      </span>
                      <p className="text-[#4b2b52] leading-relaxed">{activeStep.observed}</p>
                    </div>
                  )}

                  {activeStep.reasoning && (
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#8c6a92] font-bold block mb-0.5">
                        Reasoning
                      </span>
                      <p className="text-[#4b2b52] leading-relaxed">{activeStep.reasoning}</p>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] mb-2.5">
                    Findings on this State ({activeStep.findings_in_step?.length || 0})
                  </h4>
                  {(!activeStep.findings_in_step || activeStep.findings_in_step.length === 0) ? (
                    <p className="text-xs text-[#66416d] spectra-well p-3.5 rounded-2xl">
                      No violations detected during this step.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeStep.findings_in_step.map(f => (
                        <div key={f.id} className="p-3 rounded-2xl spectra-well text-xs">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-100 text-rose-700 border border-rose-200">
                              {f.severity}
                            </span>
                            <span className="font-bold text-[#2e1433]">{f.title}</span>
                          </div>
                          <p className="text-[#66416d] text-[11px] leading-relaxed">{f.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="p-10 text-center text-[#7e5884]">
                Select a state from the left column to inspect details.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
