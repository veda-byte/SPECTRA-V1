import React, { useState } from "react";
import { Globe, Target, ArrowRight, AlertCircle, History, Sparkles, ArrowUpRight, ShieldCheck, Gauge, Layers } from "lucide-react";
import { AuditRunSummary } from "../types";

interface NewAuditViewProps {
  onStartAudit: (url: string, goal: string, isDemo?: boolean) => Promise<void>;
  onSelectAudit: (id: string) => void;
  recentAudits: AuditRunSummary[];
  isStarting: boolean;
  errorMessage: string | null;
}

const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, "");

export const NewAuditView: React.FC<NewAuditViewProps> = ({
  onStartAudit,
  onSelectAudit,
  recentAudits,
  isStarting,
  errorMessage,
}) => {
  const [url, setUrl] = useState("");
  const [goal, setGoal] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const cleanUrl = url.trim();
    const cleanGoal = goal.trim();

    if (!cleanUrl) {
      setValidationError("Please enter a target website URL.");
      return;
    }
    if (!cleanGoal) {
      setValidationError("Please describe what user goal SPECTRA should test.");
      return;
    }

    onStartAudit(cleanUrl, cleanGoal, false);
  };

  const handleLaunchDemo = () => {
    onStartAudit("http://localhost:3000/demo-app", "Explore ApexAthletics store and test blue running shoe checkout flow as guest", true);
  };

  const handleSelectPreset = (presetUrl: string, presetGoal: string) => {
    setUrl(presetUrl);
    setGoal(presetGoal);
    setValidationError(null);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      {/* Hero Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/80 border border-pink-300/60 text-pink-600 text-[11px] font-mono uppercase tracking-[0.12em] font-semibold mb-5 shadow-[0_8px_24px_-10px_rgba(236,72,153,0.4)]">
          <span className="w-2 h-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-500 animate-pulse" />
          Autonomous UI/UX &amp; Accessibility Testing
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#2e1433] leading-[1.1]">
          Audit any web flow with{" "}
          <span className="bg-gradient-to-r from-pink-500 via-fuchsia-500 to-purple-500 bg-clip-text text-transparent">
            SPECTRA
          </span>
        </h1>
        <p className="mt-4 text-sm sm:text-base text-[#66416d] max-w-2xl mx-auto leading-relaxed">
          Give SPECTRA a website and a natural-language user goal. It explores live pages, maps states, captures visual evidence, and highlights UX &amp; WCAG issues beautifully.
        </p>

        {/* Colourful capability pills */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pink-100/80 text-pink-700 border border-pink-200/80">
            <Layers className="w-3.5 h-3.5 text-pink-500" />
            State graph mapping
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100/80 text-purple-700 border border-purple-200/80">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-500" />
            WCAG &amp; friction checks
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-100/80 text-orange-700 border border-orange-200/80">
            <Gauge className="w-3.5 h-3.5 text-orange-500" />
            Playwright export &amp; replay
          </span>
        </div>
      </div>

      {/* Error Alert */}
      {(errorMessage || validationError) && (
        <div className="mb-6 p-4 rounded-2xl bg-rose-50/95 border border-rose-300/80 flex items-start gap-3 text-rose-800 shadow-sm">
          <AlertCircle className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm leading-snug">
            <span className="font-bold block text-rose-700 mb-0.5">Audit Issue</span>
            {stripAnsi(errorMessage || validationError || "")}
          </div>
        </div>
      )}

      {/* Main Audit Form Card */}
      <div className="spectra-panel rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-pink-400 via-fuchsia-400 to-amber-300" />

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Target URL */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-[#542e5c] mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-pink-500" />
                Target Website URL
              </span>
              <span className="text-[11px] text-[#8c6a92] font-normal normal-case tracking-normal">
                Any public URL or local web app
              </span>
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.nykaa.com or https://example.com"
              className="w-full spectra-well rounded-2xl px-4 py-3.5 text-[#2e1433] placeholder-[#a984ae] text-sm focus:outline-none focus:border-pink-400 focus:ring-4 focus:ring-pink-200/60 font-mono transition-all"
              disabled={isStarting}
            />
          </div>

          {/* User Goal */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-[#542e5c] mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Target className="w-4 h-4 text-purple-500" />
                Natural-Language User Goal
              </span>
              <span className="text-[11px] text-[#8c6a92] font-normal normal-case tracking-normal">
                What task should the agent attempt?
              </span>
            </label>
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
              placeholder="e.g. Search for lip gloss under ₹500, open the first product, and inspect accessibility"
              className="w-full spectra-well rounded-2xl px-4 py-3 text-[#2e1433] placeholder-[#a984ae] text-sm focus:outline-none focus:border-purple-400 focus:ring-4 focus:ring-purple-200/60 leading-relaxed transition-all resize-none"
              disabled={isStarting}
            />
          </div>

          {/* Quick Presets */}
          <div className="pt-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#8c6a92] font-semibold block mb-2.5">
              Benchmark Presets
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLaunchDemo}
                className="text-xs bg-gradient-to-r from-pink-100 to-rose-100 hover:from-pink-200/90 hover:to-rose-200/90 text-pink-700 border border-pink-300/70 rounded-full px-3.5 py-1.5 transition-all text-left font-semibold cursor-pointer"
              >
                ApexAthletics &bull; Guest checkout fixture
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset("https://www.amazon.in", "Find a yellow dress in size M under ₹3000")}
                className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-full px-3.5 py-1.5 transition-all text-left font-semibold cursor-pointer"
              >
                Amazon &bull; Yellow dress under ₹3000
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset("https://news.ycombinator.com", "Browse top stories, search for AI news, and test comment navigation")}
                className="text-xs bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-full px-3.5 py-1.5 transition-all text-left font-medium cursor-pointer"
              >
                Hacker News &bull; Search stories
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset("https://en.wikipedia.org", "Find today's featured article and check sidebar accessibility")}
                className="text-xs bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-full px-3.5 py-1.5 transition-all text-left font-medium cursor-pointer"
              >
                Wikipedia &bull; Sidebar layout
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset("https://example.com", "Examine page semantics, link destinations, and contrast")}
                className="text-xs bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 rounded-full px-3.5 py-1.5 transition-all text-left font-medium cursor-pointer"
              >
                Example Domain &bull; Baseline audit
              </button>
            </div>
          </div>

          {/* Actions Bar */}
          <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-pink-200/70">
            <button
              type="button"
              onClick={handleLaunchDemo}
              disabled={isStarting}
              className="w-full sm:w-auto text-xs text-[#66416d] hover:text-pink-700 flex items-center justify-center gap-2 py-2.5 px-4 rounded-full border border-pink-200 hover:border-pink-300 bg-white/80 hover:bg-pink-50/80 transition-all cursor-pointer font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-500" />
              <span>
                Try bundled <strong className="text-pink-700">ApexAthletics Demo</strong>
              </span>
            </button>

            <button
              type="submit"
              disabled={isStarting}
              className="w-full sm:w-auto px-7 py-3 rounded-full spectra-btn-primary font-bold text-sm flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isStarting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Starting Audit...</span>
                </>
              ) : (
                <>
                  <span>Launch Autonomous Audit</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Recent Audits Section */}
      {recentAudits.length > 0 && (
        <div className="mt-14">
          <div className="flex items-center justify-between mb-4 px-1">
            <h2 className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#7e5884] flex items-center gap-2">
              <History className="w-4 h-4 text-pink-500" />
              Recent Audits
            </h2>
            <span className="text-xs font-mono text-[#8c6a92] tabular-nums">
              {recentAudits.length} recorded
            </span>
          </div>

          <div className="space-y-3">
            {recentAudits.map((audit) => {
              const isGoalDone = audit.status === "GOAL_REACHED" || audit.status === "COMPLETED";
              const isFailed = audit.status === "UNEXPECTED_STATE" || audit.status === "BLOCKED" || audit.status === "DEAD_END";
              const isRunning = audit.status === "RUNNING";

              return (
                <div
                  key={audit.id}
                  onClick={() => onSelectAudit(audit.id)}
                  className="bg-white/75 hover:bg-white/95 backdrop-blur-md border border-pink-200/70 hover:border-pink-400/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer transition-all group shadow-[0_8px_24px_-16px_rgba(219,39,119,0.2)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-xs text-pink-600 font-semibold truncate max-w-xs sm:max-w-sm">
                        {audit.goal.entry_url}
                      </span>
                      {audit.is_demo && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 font-bold">
                          DEMO
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full font-bold border ${
                          isGoalDone
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : isFailed
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : isRunning
                            ? "bg-pink-100 text-pink-700 border-pink-300 animate-pulse"
                            : "bg-purple-50 text-purple-700 border-purple-200"
                        }`}
                      >
                        {audit.status}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[#2e1433] line-clamp-1 group-hover:text-pink-700 transition-colors">
                      {audit.goal.raw_goal}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#7e5884] flex-shrink-0 tabular-nums font-mono">
                    <div>
                      <span className="text-[#2e1433] font-bold">{audit.step_count}</span>{" "}
                      <span className="text-[#8c6a92] font-sans">steps</span>
                    </div>
                    <div>
                      <span className="text-[#2e1433] font-bold">{audit.findings_count}</span>{" "}
                      <span className="text-[#8c6a92] font-sans">findings</span>
                    </div>
                    <div>
                      <span className="text-[#2e1433] font-bold">{audit.duration_sec}s</span>
                    </div>
                    <div className="text-pink-500 group-hover:text-pink-700 font-sans font-semibold flex items-center gap-0.5 pl-1 transition-colors">
                      Open <ArrowUpRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
