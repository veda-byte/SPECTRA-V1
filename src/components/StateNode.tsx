import React from "react";
import { Handle, Position } from "@xyflow/react";
import { CheckCircle2, AlertTriangle, RefreshCw, Slash, Globe } from "lucide-react";
import { StateMachineState } from "../types";

interface StateNodeData {
  label: string;
  url: string;
  status: StateMachineState;
  step_number: number;
  visit_count: number;
  summary: string;
  screenshot_svg?: string;
}

export const StateNode: React.FC<{ data: StateNodeData }> = ({ data }) => {
  const getStatusStyle = (status: StateMachineState) => {
    switch (status) {
      case "GOAL_REACHED":
        return {
          border: "border-emerald-300",
          bg: "bg-emerald-50/95",
          badgeBg: "bg-emerald-100 text-emerald-700 border-emerald-200",
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
          tag: "GOAL REACHED"
        };
      case "LOOP_DETECTED":
        return {
          border: "border-amber-300",
          bg: "bg-amber-50/95",
          badgeBg: "bg-amber-100 text-amber-700 border-amber-200",
          icon: <RefreshCw className="w-3.5 h-3.5 text-amber-500" />,
          tag: "LOOP DETECTED"
        };
      case "DEAD_END":
        return {
          border: "border-rose-300",
          bg: "bg-rose-50/95",
          badgeBg: "bg-rose-100 text-rose-700 border-rose-200",
          icon: <Slash className="w-3.5 h-3.5 text-rose-500" />,
          tag: "DEAD END"
        };
      case "BLOCKED":
        return {
          border: "border-purple-300",
          bg: "bg-purple-50/95",
          badgeBg: "bg-purple-100 text-purple-700 border-purple-200",
          icon: <AlertTriangle className="w-3.5 h-3.5 text-purple-500" />,
          tag: "SAFETY BLOCKED"
        };
      default:
        return {
          border: "border-pink-200",
          bg: "bg-white/95",
          badgeBg: "bg-pink-100 text-pink-700 border-pink-200",
          icon: <Globe className="w-3.5 h-3.5 text-pink-500" />,
          tag: "NORMAL"
        };
    }
  };

  const style = getStatusStyle(data.status);

  return (
    <div
      className={`w-64 rounded-2xl border ${style.border} ${style.bg} p-3 shadow-[0_10px_28px_-14px_rgba(219,39,119,0.28)] backdrop-blur-md transition-all hover:scale-[1.03] cursor-pointer text-left`}
    >
      <Handle type="target" position={Position.Left} className="!bg-pink-500 !w-2.5 !h-2.5" />

      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white text-[#542e5c] border border-pink-200 tabular-nums font-bold">
            Step {data.step_number}
          </span>
          {data.visit_count > 1 && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 tabular-nums font-bold">
              {data.visit_count}x
            </span>
          )}
        </div>
        <span
          className={`flex items-center gap-1 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${style.badgeBg}`}
        >
          {style.icon}
          {style.tag}
        </span>
      </div>

      <h4 className="text-xs font-bold text-[#2e1433] truncate mb-1">{data.label}</h4>
      <div className="text-[10px] text-[#7e5884] font-mono truncate mb-2">{data.url}</div>

      {data.screenshot_svg && (
        <div
          className="w-full h-16 rounded-xl border border-pink-200 bg-white overflow-hidden flex items-center justify-center"
          dangerouslySetInnerHTML={{ __html: data.screenshot_svg }}
        />
      )}

      <Handle type="source" position={Position.Right} className="!bg-purple-500 !w-2.5 !h-2.5" />
    </div>
  );
};
