import React from "react";
import { X, Image as ImageIcon } from "lucide-react";
import { FullAuditRun, UXFinding, StepRecord } from "../types";

interface EvidenceModalProps {
  audit: FullAuditRun;
  finding?: UXFinding | null;
  step?: StepRecord | null;
  onClose: () => void;
}

export const EvidenceModal: React.FC<EvidenceModalProps> = ({
  audit,
  finding,
  step,
  onClose,
}) => {
  const steps = audit.steps || [];
  const activeStep = step || (finding ? steps.find(s => s.step_number === finding.step_number) : steps[steps.length - 1]);

  return (
    <div className="fixed inset-0 z-50 bg-[#2e1433]/35 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="bg-white/95 backdrop-blur-xl border border-pink-200 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-pink-50 via-white to-purple-50 px-6 py-4 border-b border-pink-200/70 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-gradient-to-br from-purple-100 to-pink-100 border border-purple-200 text-purple-600 flex-shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-[#2e1433]">Visual Evidence Inspection</h2>
              <p className="text-xs text-[#7e5884] font-mono truncate">
                {activeStep ? `Step ${activeStep.step_number} • ${activeStep.url}` : audit.goal.entry_url}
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

        <div className="p-6 overflow-y-auto space-y-5">
          {finding && (
            <div className="spectra-well rounded-2xl p-4">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-rose-100 text-rose-700 border border-rose-200">
                  {finding.severity}
                </span>
                <span className="text-xs font-mono text-purple-700 font-semibold">{finding.wcag_rule || finding.category}</span>
                <span className="text-xs text-[#7e5884] font-medium tabular-nums">
                  Confidence: {Math.round((finding.confidence || 0.9) * 100)}%
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#2e1433] mb-1">{finding.title}</h3>
              <p className="text-xs text-[#4b2b52] leading-relaxed mb-3">{finding.description}</p>
              <div className="bg-white border border-pink-200 p-3 rounded-xl text-xs text-[#4b2b52]">
                <strong className="text-emerald-600 mr-1.5 font-bold">Remediation:</strong>
                {finding.recommendation}
              </div>
            </div>
          )}

          <div className="bg-pink-50/50 border border-pink-200 rounded-2xl overflow-hidden aspect-[16/10] flex items-center justify-center relative">
            {activeStep?.screenshot_data_url ? (
              <img
                src={activeStep.screenshot_data_url}
                alt="Captured State Screenshot"
                className="w-full h-full object-contain bg-white"
              />
            ) : activeStep?.screenshot_svg ? (
              <div
                dangerouslySetInnerHTML={{ __html: activeStep.screenshot_svg }}
                className="w-full h-full flex items-center justify-center"
              />
            ) : (
              <span className="text-xs text-[#8c6a92]">No screenshot recorded for this state</span>
            )}

            {activeStep && (
              <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm border border-pink-200 px-3 py-1 rounded-full text-xs font-mono text-pink-700 font-semibold tabular-nums shadow-sm">
                Step {activeStep.step_number} of {steps.length}
              </div>
            )}
          </div>

          {activeStep && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
              <div className="spectra-well p-3.5 rounded-2xl">
                <div className="text-[#8c6a92] uppercase text-[10px] mb-1 font-bold tracking-wider">Action Taken</div>
                <div className="text-pink-600 font-bold">
                  {activeStep.action_type.toUpperCase()} &rarr; {activeStep.semantic_target}
                </div>
              </div>
              <div className="spectra-well p-3.5 rounded-2xl">
                <div className="text-[#8c6a92] uppercase text-[10px] mb-1 font-bold tracking-wider">Target State URL</div>
                <div className="text-[#2e1433] truncate font-medium">{activeStep.url}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
