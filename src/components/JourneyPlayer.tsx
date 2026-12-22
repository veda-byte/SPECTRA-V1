import React, { useState, useEffect } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  MousePointer,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  Lock
} from "lucide-react";
import { StepRecord, SuccessfulPath } from "../types";

interface JourneyPlayerProps {
  steps: StepRecord[];
  journey?: SuccessfulPath | null;
  autoPlay?: boolean;
}

export const JourneyPlayer: React.FC<JourneyPlayerProps> = ({
  steps = [],
  journey,
  autoPlay = false
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlay);
  const [speed, setSpeed] = useState<number>(1);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [showRipple, setShowRipple] = useState<boolean>(false);

  const totalSteps = steps.length;
  const currentStep = steps[currentStepIndex] || null;

  useEffect(() => {
    if (!currentStep) return;

    let targetX = 50;
    let targetY = 50;

    if (currentStep.cursor_pos) {
      targetX = Math.min(95, Math.max(5, (currentStep.cursor_pos.x / 800) * 100));
      targetY = Math.min(90, Math.max(10, (currentStep.cursor_pos.y / 500) * 100));
    } else {
      if (currentStep.action_type === "type" || currentStep.action_type === "search") {
        targetX = 48;
        targetY = 22;
      } else if (currentStep.action_type === "click") {
        targetX = 42 + (currentStepIndex % 3) * 15;
        targetY = 38 + (currentStepIndex % 4) * 12;
      } else if (currentStep.action_type === "verify") {
        targetX = 50;
        targetY = 50;
      }
    }

    setCursorPos({ x: targetX, y: targetY });

    setShowRipple(true);
    const rippleTimer = setTimeout(() => setShowRipple(false), 900);
    return () => clearTimeout(rippleTimer);
  }, [currentStepIndex, currentStep]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    if (isPlaying && totalSteps > 0) {
      const intervalMs = Math.max(600, Math.round(2000 / speed));
      timer = setInterval(() => {
        setCurrentStepIndex((prev) => {
          if (prev >= totalSteps - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, intervalMs);
    }
    return () => clearInterval(timer);
  }, [isPlaying, totalSteps, speed]);

  if (!steps || totalSteps === 0) {
    return (
      <div className="spectra-panel rounded-3xl p-8 text-center text-[#7e5884]">
        <Clock className="w-10 h-10 text-pink-300 mx-auto mb-3" />
        <h3 className="text-sm font-bold text-[#2e1433]">No Journey Visuals Recorded</h3>
        <p className="text-xs text-[#8c6a92] mt-1">Start an audit to generate scrubbable playback evidence.</p>
      </div>
    );
  }

  const handleSeek = (index: number) => {
    setIsPlaying(false);
    setCurrentStepIndex(Math.max(0, Math.min(totalSteps - 1, index)));
  };

  const getActionColor = (actionType: string) => {
    switch (actionType?.toLowerCase()) {
      case "click":
        return "bg-pink-100 text-pink-700 border-pink-300";
      case "type":
      case "search":
        return "bg-amber-100 text-amber-700 border-amber-300";
      case "verify":
        return "bg-emerald-100 text-emerald-700 border-emerald-300";
      case "scroll":
        return "bg-purple-100 text-purple-700 border-purple-300";
      case "back":
        return "bg-rose-100 text-rose-700 border-rose-300";
      default:
        return "bg-sky-100 text-sky-700 border-sky-300";
    }
  };

  return (
    <div className="spectra-panel rounded-3xl overflow-hidden">
      {/* Player Controls */}
      <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-pink-50/90 via-white/90 to-purple-50/90 border-b border-pink-200/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="p-2.5 rounded-full spectra-btn-primary transition-all flex items-center justify-center cursor-pointer"
            title={isPlaying ? "Pause" : "Play Demonstration"}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            onClick={() => handleSeek(currentStepIndex - 1)}
            disabled={currentStepIndex === 0}
            className="p-2 rounded-full bg-white hover:bg-pink-50 text-[#542e5c] border border-pink-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Previous Step"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleSeek(currentStepIndex + 1)}
            disabled={currentStepIndex >= totalSteps - 1}
            className="p-2 rounded-full bg-white hover:bg-pink-50 text-[#542e5c] border border-pink-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Next Step"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleSeek(0)}
            className="p-2 rounded-full bg-white hover:bg-pink-50 text-[#542e5c] border border-pink-200 transition-colors cursor-pointer"
            title="Restart Journey"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="text-xs font-mono text-[#7e5884] ml-2 tabular-nums">
            <span className="font-bold text-pink-600">Step {currentStepIndex + 1}</span> / {totalSteps}
          </div>
        </div>

        {/* Speed Controls */}
        <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-pink-200 text-xs font-mono">
          {[0.5, 1, 2].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2.5 py-1 rounded-full transition-colors font-semibold cursor-pointer ${
                speed === s
                  ? "bg-gradient-to-r from-pink-100 to-purple-100 text-pink-700"
                  : "text-[#8c6a92] hover:text-pink-600"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-2">
          {journey?.verification_confidence && (
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              {journey.verification_confidence}
            </span>
          )}
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-mono font-semibold">
            {currentStep?.status || "NORMAL"}
          </span>
        </div>
      </div>

      {/* Scrub Slider */}
      <div className="px-5 py-2.5 bg-white/70 border-b border-pink-100 flex items-center gap-3">
        <span className="text-[11px] font-mono text-[#8c6a92] tabular-nums">1</span>
        <input
          type="range"
          min={0}
          max={totalSteps - 1}
          value={currentStepIndex}
          onChange={(e) => handleSeek(Number(e.target.value))}
          className="w-full spectra-slider cursor-pointer"
        />
        <span className="text-[11px] font-mono text-[#8c6a92] tabular-nums">{totalSteps}</span>
      </div>

      {/* Main Viewport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[440px]">
        <div className="lg:col-span-8 bg-gradient-to-br from-pink-50/90 via-purple-50/60 to-orange-50/70 p-4 sm:p-6 flex flex-col justify-center items-center relative border-b lg:border-b-0 lg:border-r border-pink-200/70">
          {/* Browser Chrome */}
          <div className="w-full max-w-2xl bg-white border border-pink-200 rounded-t-2xl px-3.5 py-2 flex items-center gap-2 text-xs font-mono text-[#7e5884] shadow-sm">
            <div className="flex items-center gap-1.5 mr-2">
              <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-amber-300" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
            <div className="flex-1 bg-pink-50/70 px-3 py-1 rounded-full border border-pink-200/80 truncate text-[11px] text-[#542e5c] flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-pink-400 flex-shrink-0" />
              <span className="truncate">{currentStep?.url?.replace(/^https?:\/\//, "") || "target.app"}</span>
            </div>
            <a
              href={currentStep?.url}
              target="_blank"
              rel="noreferrer"
              className="text-[#8c6a92] hover:text-pink-600 transition-colors p-1"
              title="Open Live URL in New Tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Browser Canvas */}
          <div className="relative w-full max-w-2xl aspect-[16/10] bg-white border-x border-b border-pink-200 rounded-b-2xl overflow-hidden flex items-center justify-center shadow-[0_18px_40px_-20px_rgba(219,39,119,0.28)] select-none">
            {currentStep?.screenshot_data_url ? (
              <img
                src={currentStep.screenshot_data_url}
                alt={`Step ${currentStep.step_number} screenshot`}
                className="w-full h-full object-contain bg-white"
              />
            ) : currentStep?.screenshot_svg ? (
              <div
                className="w-full h-full"
                dangerouslySetInnerHTML={{ __html: currentStep.screenshot_svg }}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-pink-50 to-purple-50">
                <Layers className="w-12 h-12 text-pink-300 mb-2" />
                <h4 className="text-sm font-bold text-[#2e1433]">{currentStep?.page_title || "Target Interface View"}</h4>
                <p className="text-xs text-[#8c6a92] max-w-xs mt-1 truncate">{currentStep?.url}</p>
                <div className="mt-4 px-3 py-1.5 rounded-full bg-white border border-pink-200 text-xs font-mono text-pink-600 font-semibold">
                  Target: {currentStep?.semantic_target}
                </div>
              </div>
            )}

            {/* Animated Cursor */}
            <div
              className="absolute pointer-events-none transition-all duration-500 ease-out z-30 transform -translate-x-1 -translate-y-1"
              style={{ left: `${cursorPos.x}%`, top: `${cursorPos.y}%` }}
            >
              <MousePointer className="w-6 h-6 text-pink-500 fill-pink-500 drop-shadow-[0_2px_8px_rgba(219,39,119,0.5)]" />
              {showRipple && currentStep?.action_type === "click" && (
                <span className="absolute -top-3 -left-3 w-12 h-12 rounded-full border-2 border-pink-400 bg-pink-400/20 animate-ping pointer-events-none" />
              )}
            </div>

            {/* Action Bubble */}
            {currentStep && (
              <div
                className="absolute z-20 pointer-events-none transition-all duration-300 transform -translate-x-1/2"
                style={{ left: `${cursorPos.x}%`, top: `${Math.max(8, cursorPos.y - 12)}%` }}
              >
                {currentStep.action_type === "type" || currentStep.action_type === "search" ? (
                  <div className="bg-amber-50/95 border border-amber-300 text-amber-800 text-xs font-mono px-3 py-1.5 rounded-full shadow-md backdrop-blur-sm whitespace-nowrap">
                    Type: &ldquo;<strong>{currentStep.semantic_target}</strong>&rdquo;
                  </div>
                ) : currentStep.action_type === "click" ? (
                  <div className="bg-pink-50/95 border border-pink-300 text-pink-800 text-xs font-mono px-3 py-1.5 rounded-full shadow-md backdrop-blur-sm whitespace-nowrap">
                    Click: &ldquo;<strong>{currentStep.semantic_target}</strong>&rdquo;
                  </div>
                ) : currentStep.action_type === "verify" ? (
                  <div className="bg-emerald-50/95 border border-emerald-300 text-emerald-800 text-xs font-mono px-3.5 py-1.5 rounded-full shadow-md backdrop-blur-sm whitespace-nowrap flex items-center gap-1.5 animate-pulse">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Goal Target Verified</span>
                  </div>
                ) : null}
              </div>
            )}

            {/* Bottom Caption */}
            <div className="absolute bottom-3 left-3 right-3 bg-white/90 backdrop-blur-md border border-pink-200 rounded-2xl p-3 shadow-lg z-20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={`text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded-full border ${getActionColor(currentStep?.action_type || "")}`}>
                    {currentStep?.action_type || "ACTION"}
                  </span>
                  <span className="text-xs font-bold text-[#2e1433] truncate">
                    {currentStep?.semantic_target}
                  </span>
                </div>
                <p className="text-[11px] text-[#66416d] truncate">
                  {currentStep?.observed || currentStep?.reasoning || "Observing interface updates"}
                </p>
              </div>

              {currentStep?.latency_ms ? (
                <div className="text-[10px] font-mono text-[#8c6a92] flex-shrink-0 tabular-nums">
                  {currentStep.latency_ms}ms
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right: Step Inspector */}
        <div className="lg:col-span-4 bg-white/80 p-5 flex flex-col justify-between space-y-4 overflow-y-auto">
          <div className="space-y-4">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8c6a92] mb-1.5">
                Semantic Step Action
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs uppercase font-mono font-bold px-2.5 py-1 rounded-full border ${getActionColor(currentStep?.action_type || "")}`}>
                  {currentStep?.action_type}
                </span>
                <span className="text-sm font-bold text-[#2e1433] truncate">
                  {currentStep?.semantic_target}
                </span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8c6a92] mb-1.5">
                Autonomous Decision Heuristic
              </div>
              <div className="text-xs text-[#4b2b52] spectra-well p-3 rounded-2xl leading-relaxed">
                {currentStep?.reasoning || "Autonomous action dispatched by SPECTRA perception engine."}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8c6a92] mb-1.5">
                Observed Outcome
              </div>
              <div className="text-xs text-[#4b2b52] spectra-well p-3 rounded-2xl leading-relaxed">
                {currentStep?.observed || "Interface state changed as expected."}
              </div>
            </div>

            {currentStep?.findings_in_step && currentStep.findings_in_step.length > 0 && (
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-600 mb-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  <span>Findings in Step ({currentStep.findings_in_step.length})</span>
                </div>
                <div className="space-y-1.5">
                  {currentStep.findings_in_step.map((f, i) => (
                    <div key={i} className="p-2.5 rounded-xl spectra-well text-xs">
                      <div className="font-bold text-[#2e1433]">{f.title}</div>
                      <div className="text-[10px] text-[#66416d] mt-0.5">{f.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-pink-200/70">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8c6a92] mb-2">
              Timeline Milestones
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
              {steps.map((s, idx) => (
                <button
                  key={s.step_number || idx}
                  onClick={() => handleSeek(idx)}
                  className={`p-1.5 rounded-xl text-center font-mono text-xs transition-all border tabular-nums cursor-pointer ${
                    idx === currentStepIndex
                      ? "bg-gradient-to-r from-pink-500 to-purple-500 text-white border-transparent font-bold shadow-sm"
                      : "bg-pink-50/70 text-[#66416d] border-pink-200 hover:border-pink-400"
                  }`}
                >
                  #{idx + 1}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
