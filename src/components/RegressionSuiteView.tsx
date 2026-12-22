import React, { useState, useEffect } from "react";
import { Play, CheckCircle2, AlertTriangle, Trash2, RefreshCw, ShieldAlert } from "lucide-react";
import { SavedJourney, JourneyReplayResult } from "../types";

interface RegressionSuiteViewProps {
  onSelectAudit?: (id: string) => void;
  onNewAuditClick?: () => void;
}

export const RegressionSuiteView: React.FC<RegressionSuiteViewProps> = ({
  onNewAuditClick
}) => {
  const [journeys, setJourneys] = useState<SavedJourney[]>([]);
  const [loading, setLoading] = useState(true);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [replayResult, setReplayResult] = useState<JourneyReplayResult | null>(null);
  const [selectedJourney, setSelectedJourney] = useState<SavedJourney | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchJourneys = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/journeys");
      if (res.ok) {
        const data = await res.json();
        setJourneys(data);
        if (data.length > 0 && !selectedJourney) {
          setSelectedJourney(data[0]);
        }
      }
    } catch (e: any) {
      setErrorMsg(e.message || "Failed to load saved journeys");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJourneys();
  }, []);

  const handleReplay = async (journey: SavedJourney) => {
    setReplayingId(journey.id);
    setReplayResult(null);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/journeys/${journey.id}/replay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_simulated: journey.target_url.includes("demo-app") || journey.target_url.includes("localhost")
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Replay failed (HTTP ${res.status})`);
      }

      const result: JourneyReplayResult = await res.json();
      setReplayResult(result);
    } catch (e: any) {
      setErrorMsg(e.message || "Failed to execute journey replay");
    } finally {
      setReplayingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/journeys/${id}`, { method: "DELETE" });
      if (res.ok) {
        setJourneys(prev => prev.filter(j => j.id !== id));
        if (selectedJourney?.id === id) {
          setSelectedJourney(null);
          setReplayResult(null);
        }
      }
    } catch (e) {
      console.error("Failed to delete journey", e);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2 h-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-500" />
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-pink-600">
              Deterministic Regression Engine
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#2e1433]">
            Saved Journeys &amp; Regression Suite
          </h1>
          <p className="text-xs sm:text-sm text-[#66416d] mt-1">
            Re-run verified autonomous navigation paths to detect broken selectors, missing steps, or flow regressions.
          </p>
        </div>

        <button
          onClick={fetchJourneys}
          className="px-4 py-2 rounded-full bg-white/85 hover:bg-pink-50 border border-pink-200 text-[#542e5c] text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer shadow-sm"
        >
          <RefreshCw className="w-3.5 h-3.5 text-pink-500" />
          Refresh Suite
        </button>
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="spectra-panel rounded-3xl p-12 text-center text-[#7e5884]">
          <div className="w-7 h-7 border-[3px] border-pink-400 border-t-purple-500 rounded-full animate-spin mx-auto mb-3" />
          <div className="text-sm font-semibold">Loading regression test suite...</div>
        </div>
      ) : journeys.length === 0 ? (
        <div className="spectra-panel rounded-3xl p-12 text-center text-[#7e5884]">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-pink-100 to-purple-100 border border-pink-200 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-7 h-7 text-pink-500" />
          </div>
          <h3 className="font-display text-base font-bold text-[#2e1433] mb-1.5">
            No Saved Journeys Yet
          </h3>
          <p className="text-xs text-[#66416d] max-w-md mx-auto mb-6 leading-relaxed">
            When an autonomous audit reaches its goal, click{" "}
            <strong className="text-pink-700">&ldquo;Save Baseline&rdquo;</strong> to persist its optimal path here for automated regression testing.
          </p>
          {onNewAuditClick && (
            <button
              onClick={onNewAuditClick}
              className="px-6 py-2.5 rounded-full spectra-btn-primary text-xs font-bold transition-all cursor-pointer"
            >
              Start New Audit
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] px-1">
              Active Baselines ({journeys.length})
            </div>

            {journeys.map((j) => {
              const isSelected = selectedJourney?.id === j.id;
              const isReplaying = replayingId === j.id;

              return (
                <div
                  key={j.id}
                  onClick={() => setSelectedJourney(j)}
                  className={`border rounded-2xl p-4 cursor-pointer transition-all backdrop-blur-md ${
                    isSelected
                      ? "bg-white border-pink-400 shadow-[0_10px_28px_-14px_rgba(236,72,153,0.4)]"
                      : "bg-white/75 hover:bg-white border-pink-200/80 hover:border-pink-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="font-mono text-xs text-pink-600 font-semibold truncate max-w-[200px]">
                          {j.target_url}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold uppercase">
                          {j.baseline_metrics.effort_level}
                        </span>
                      </div>
                      <h4 className="text-xs sm:text-sm font-bold text-[#2e1433] line-clamp-2">
                        {j.raw_goal}
                      </h4>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(j.id);
                      }}
                      className="text-[#a984ae] hover:text-rose-500 p-1 transition-colors cursor-pointer"
                      title="Delete saved journey"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-pink-100 text-[11px] text-[#7e5884]">
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span><strong className="text-[#2e1433]">{j.baseline_metrics.step_count}</strong> steps</span>
                      <span className="text-pink-300">&bull;</span>
                      <span><strong className="text-[#2e1433]">{j.baseline_metrics.duration_sec}s</strong></span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedJourney(j);
                        handleReplay(j);
                      }}
                      disabled={isReplaying}
                      className="px-3.5 py-1 rounded-full spectra-btn-primary disabled:opacity-50 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
                    >
                      {isReplaying ? (
                        <>
                          <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Testing...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" />
                          <span>Replay</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            {selectedJourney ? (
              <div className="spectra-panel rounded-3xl p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-pink-200/70">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-pink-600 block mb-1">
                      Target Flow
                    </span>
                    <h3 className="font-display text-base font-bold text-[#2e1433]">
                      {selectedJourney.raw_goal}
                    </h3>
                    <div className="text-xs text-[#7e5884] font-mono mt-0.5 truncate">
                      {selectedJourney.target_url}
                    </div>
                  </div>

                  <button
                    onClick={() => handleReplay(selectedJourney)}
                    disabled={replayingId === selectedJourney.id}
                    className="px-5 py-2.5 rounded-full spectra-btn-primary disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 transition-all self-start sm:self-auto cursor-pointer flex-shrink-0"
                  >
                    {replayingId === selectedJourney.id ? (
                      <>
                        <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Running Replay...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Run Regression Test</span>
                      </>
                    )}
                  </button>
                </div>

                {replayResult && (
                  <div
                    className={`p-4 rounded-2xl border ${
                      replayResult.status === "SUCCESS" && !replayResult.potential_flow_regression
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-rose-50 border-rose-200 text-rose-900"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {replayResult.status === "SUCCESS" && !replayResult.potential_flow_regression ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                              replayResult.status === "SUCCESS" && !replayResult.potential_flow_regression
                                ? "bg-emerald-200/70 text-emerald-800"
                                : "bg-rose-200/70 text-rose-800"
                            }`}
                          >
                            {replayResult.status === "SUCCESS" && !replayResult.potential_flow_regression
                              ? "Flow Intact & Passing"
                              : "Regression Detected"}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm font-medium mb-3">
                          {replayResult.status === "SUCCESS"
                            ? "All semantic steps matched expected interface transitions without divergence."
                            : replayResult.failure_reason || "Flow diverged from baseline behavior."}
                        </p>

                        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-black/5 text-xs font-mono tabular-nums">
                          <div>
                            <span className="opacity-70 block text-[10px] uppercase">Baseline Steps</span>
                            <span className="font-bold">{replayResult.baseline_metrics.step_count} steps</span>
                          </div>
                          <div>
                            <span className="opacity-70 block text-[10px] uppercase">Replayed Steps</span>
                            <span className="font-bold">{replayResult.steps_completed} steps</span>
                          </div>
                          <div>
                            <span className="opacity-70 block text-[10px] uppercase">Baseline Duration</span>
                            <span className="font-bold">{replayResult.baseline_metrics.duration_sec}s</span>
                          </div>
                          <div>
                            <span className="opacity-70 block text-[10px] uppercase">Replayed Duration</span>
                            <span className="font-bold">{replayResult.duration_sec}s</span>
                          </div>
                        </div>

                        {replayResult.failed_at_step && (
                          <div className="mt-3 p-3 rounded-xl bg-white/80 border border-rose-200 text-xs text-rose-800">
                            <span className="text-rose-600 font-bold block mb-1">Step Divergence</span>
                            Failed at step {replayResult.failed_at_step}
                            {replayResult.failed_action && ` on "${replayResult.failed_action.target}"`}:{" "}
                            {replayResult.failure_reason}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] mb-3 flex items-center justify-between">
                    <span>
                      Baseline Steps ({selectedJourney.recommended_journey.ordered_semantic_actions.length})
                    </span>
                    <span className="text-[11px] text-[#9e7ca3] font-sans font-normal normal-case tracking-normal">
                      Deterministic semantic matching
                    </span>
                  </div>

                  <div className="space-y-2">
                    {selectedJourney.recommended_journey.ordered_semantic_actions.map((act, idx) => (
                      <div key={idx} className="spectra-well rounded-2xl p-3 flex items-start gap-3 text-xs">
                        <span className="w-6 h-6 rounded-full bg-gradient-to-br from-pink-500 to-purple-500 flex items-center justify-center font-mono font-bold text-white text-[11px] flex-shrink-0 tabular-nums">
                          {act.step_number}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 rounded-full font-mono font-bold uppercase text-[10px] bg-pink-100 text-pink-700 border border-pink-200">
                              {act.action}
                            </span>
                            <span className="font-bold text-[#2e1433] font-mono truncate">
                              &ldquo;{act.target}&rdquo;
                            </span>
                          </div>

                          {act.observed_state && (
                            <div className="text-[#66416d] line-clamp-1">{act.observed_state}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="spectra-panel rounded-3xl p-10 text-center text-[#7e5884]">
                Select a journey from the left to view details or run regression tests.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
