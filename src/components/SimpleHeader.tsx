import React from "react";
import { Plus, FileCheck, Compass, BookmarkCheck } from "lucide-react";

interface SimpleHeaderProps {
  currentView: "new" | "live" | "results" | "regression";
  setCurrentView: (view: "new" | "live" | "results" | "regression") => void;
  isRunning: boolean;
  hasActiveAudit: boolean;
  onNewAuditClick: () => void;
}

export const SimpleHeader: React.FC<SimpleHeaderProps> = ({
  currentView,
  setCurrentView,
  isRunning,
  hasActiveAudit,
  onNewAuditClick,
}) => {
  const navItems: Array<{
    id: "new" | "live" | "results" | "regression";
    label: string;
    disabled?: boolean;
    icon: React.ReactNode;
    activeClass: string;
  }> = [
    {
      id: "new",
      label: "New Audit",
      icon: <Compass className="w-3.5 h-3.5" />,
      activeClass: "bg-gradient-to-r from-pink-100 to-fuchsia-100 text-pink-700 border-pink-300/80 shadow-sm",
    },
    {
      id: "live",
      label: "Live Audit",
      disabled: !hasActiveAudit,
      icon: (
        <span className="relative flex h-2 w-2">
          {isRunning && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-500 opacity-75" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              isRunning ? "bg-pink-500" : "bg-pink-300"
            }`}
          />
        </span>
      ),
      activeClass: "bg-gradient-to-r from-rose-100 to-pink-100 text-rose-700 border-rose-300/80 shadow-sm",
    },
    {
      id: "results",
      label: "Audit Results",
      disabled: !hasActiveAudit,
      icon: <FileCheck className="w-3.5 h-3.5" />,
      activeClass: "bg-gradient-to-r from-purple-100 to-pink-100 text-purple-700 border-purple-300/80 shadow-sm",
    },
    {
      id: "regression",
      label: "Regression",
      icon: <BookmarkCheck className="w-3.5 h-3.5" />,
      activeClass: "bg-gradient-to-r from-orange-100 to-pink-100 text-rose-700 border-pink-300/80 shadow-sm",
    },
  ];

  return (
    <header className="bg-white/70 backdrop-blur-xl border-b border-pink-200/70 px-4 sm:px-6 py-3 sticky top-0 z-40 shadow-[0_6px_30px_-18px_rgba(219,39,119,0.22)]">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        {/* Brand Mark */}
        <button
          type="button"
          onClick={onNewAuditClick}
          className="flex items-center gap-3 text-left group cursor-pointer select-none focus:outline-none"
        >
          <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-100 via-white to-purple-100 border border-pink-300/70 flex items-center justify-center shadow-[0_8px_20px_-8px_rgba(236,72,153,0.45)] transition-all group-hover:scale-[1.06] group-hover:shadow-[0_10px_24px_-6px_rgba(192,132,252,0.55)]">
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden="true">
              <defs>
                <linearGradient id="spectraPrismGrad" x1="3" y1="3" x2="21" y2="19" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#ec4899" />
                  <stop offset="0.55" stopColor="#a855f7" />
                  <stop offset="1" stopColor="#fb923c" />
                </linearGradient>
              </defs>
              <path
                d="M12 3L20.5 18.5H3.5L12 3Z"
                stroke="url(#spectraPrismGrad)"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="url(#spectraPrismGrad)"
                fillOpacity="0.14"
              />
              <path
                d="M12 3L14.5 18.5"
                stroke="#ec4899"
                strokeWidth="1.25"
                strokeOpacity="0.7"
              />
              <path
                d="M7.5 14L20.5 11.5"
                stroke="#a855f7"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeOpacity="0.85"
              />
              <circle cx="12" cy="12" r="1.75" fill="#ec4899" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-extrabold tracking-[0.12em] text-sm bg-gradient-to-r from-pink-600 via-fuchsia-600 to-purple-600 bg-clip-text text-transparent">
                SPECTRA
              </span>
              <span className="text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded-full bg-gradient-to-r from-pink-100 to-purple-100 text-pink-600 border border-pink-200/90">
                v1.0
              </span>
            </div>
            <span className="text-[11px] text-[#7e5884] hidden sm:block leading-tight font-medium">
              Autonomous UI/UX Testing
            </span>
          </div>
        </button>

        {/* Navigation Pill Bar */}
        <nav className="flex items-center gap-1 bg-white/75 p-1 rounded-full border border-pink-200/80 shadow-[inset_0_1px_2px_rgba(236,72,153,0.08)]">
          {navItems.map((item) => {
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                disabled={item.disabled}
                className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 border disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                  isActive
                    ? item.activeClass
                    : "border-transparent text-[#6f4b75] hover:text-pink-700 hover:bg-pink-50/80"
                }`}
              >
                {item.icon}
                <span className={item.id === "results" || item.id === "regression" ? "hidden sm:inline" : ""}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Primary Action */}
        <button
          onClick={onNewAuditClick}
          className="px-4 py-2 rounded-full spectra-btn-primary font-bold text-xs flex items-center gap-1.5 transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
          <span className="hidden sm:inline">Start Audit</span>
        </button>
      </div>
    </header>
  );
};
