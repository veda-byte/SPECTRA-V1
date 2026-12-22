/**
 * SPECTRA - Unified Audit Core Service
 * Central orchestration boundary shared by both Web REST/SSE API and CLI.
 */

import fs from "fs";
import path from "path";
import { parseGoalWithGemini } from "./gemini";
import { ExecutionOrchestrator } from "./orchestrator";
import { getApexAthleticsDemoGoal } from "./demoFixture";
import { generatePlaywrightScript, isVerifiedRecommendedJourney, GeneratedPlaywrightScript } from "./playwrightScriptGenerator";
import { FullAuditRun, AuditSummary, StructuredGoal, UXFinding, TaskEffort } from "../src/types";

export interface CreateAuditParams {
  goal: string;
  entry_url: string;
  is_demo?: boolean;
  max_steps?: number;
  max_paths?: number;
}

export interface CreatedAudit {
  runId: string;
  parsedGoal: StructuredGoal;
  orchestrator: ExecutionOrchestrator;
  isDemo: boolean;
}

export interface ExecuteAuditOptions {
  url: string;
  goal: string;
  is_demo?: boolean;
  max_steps?: number;
  max_paths?: number;
  output_dir?: string;
  generate_playwright?: boolean;
  on_event?: (event: any) => void;
}

export interface AuditExecutionResult {
  run_id: string;
  report: FullAuditRun;
  orchestrator: ExecutionOrchestrator;
  goal_achieved: boolean;
  is_demo: boolean;
  playwright_script?: GeneratedPlaywrightScript;
  playwright_generation_status?: "GENERATED" | "SKIPPED_NOT_VERIFIED" | "ERROR";
  output_files?: string[];
  exit_code: number;
  error_message?: string | null;
}

/**
 * 1. Prepares and creates an Audit instance with parsed structured goal.
 * Used by both Web API (POST /api/audits) and CLI execution.
 */
export async function createAudit(params: CreateAuditParams): Promise<CreatedAudit> {
  let targetUrl = (params.entry_url || "").trim();
  let targetGoal = (params.goal || "").trim();
  const isDemoRun = Boolean(params.is_demo);
  const maxSteps = params.max_steps || 10;
  const maxPaths = params.max_paths || 3;

  if (isDemoRun && !targetUrl) {
    const demoData = getApexAthleticsDemoGoal();
    targetUrl = demoData.entry_url;
    if (!targetGoal) targetGoal = demoData.raw_goal;
  }

  if (!targetUrl) {
    throw new Error("Target URL is required.");
  }
  if (!targetGoal) {
    throw new Error("User goal is required.");
  }

  // Ensure valid protocol for real web exploration
  if (!isDemoRun && !/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`;
  }

  const runId = isDemoRun 
    ? `demo_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`
    : `run_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;

  const parsedGoal = await parseGoalWithGemini(targetGoal, targetUrl, maxSteps, maxPaths);
  const orchestrator = new ExecutionOrchestrator(runId, parsedGoal, isDemoRun);

  return {
    runId,
    parsedGoal,
    orchestrator,
    isDemo: isDemoRun
  };
}

/**
 * 2. Builds a standardized, structured FullAuditRun object from an orchestrator state.
 */
export function buildAuditReport(orch: ExecutionOrchestrator, runId?: string, isDemo?: boolean): FullAuditRun {
  const duration = orch.steps.length > 0 ? (Date.now() - orch.startTime) / 1000 : 0;
  const friction = orch.computeFrictionMetrics(duration);

  const defaultEffort: TaskEffort = {
    level: "LOW",
    score: 0,
    explanation: "Initial state",
    metrics: {
      interactions: orch.currentStep,
      elapsed_time_sec: Math.round(duration * 10) / 10,
      backtracks: orch.backtrackCount,
      repeated_actions: orch.repeatedActionsCount,
      navigation_transitions: orch.steps.length,
      recovery_actions: orch.recoveryActionsCount,
      dead_ends: orch.deadEndCount,
      loops: orch.loopCount
    }
  };

  const runStats = {
    paths_explored: orch.edges.length + 1,
    successful_paths_count: orch.successfulPaths.length,
    dead_ends_count: orch.deadEndCount,
    loops_count: orch.loopCount,
    blocked_states_count: orch.blockedStatesCount,
    action_failures_count: orch.actionFailuresCount
  };

  return {
    id: runId || orch.runId,
    goal: orch.goal,
    is_demo: isDemo !== undefined ? isDemo : orch.isDemo,
    status: orch.isRunning ? "RUNNING" : orch.currentState,
    goal_achieved: orch.goalAchieved,
    completion_level: orch.successfulPaths[0]?.completion_level || orch.goal.completion_level,
    termination_reason: orch.terminationReason || undefined,
    termination_explanation: orch.terminationExplanation || undefined,
    current_step: orch.currentStep,
    duration_sec: Math.round(duration * 10) / 10,
    task_effort: orch.taskEffort || defaultEffort,
    friction_metrics: friction,
    successful_paths: orch.successfulPaths,
    recommended_journey: orch.recommendedJourney,
    best_attempted_path: orch.recommendedJourney || orch.successfulPaths[0] || null,
    audit_summary: orch.auditSummary || undefined,
    stats: runStats,
    findings: orch.findings,
    graph: orch.getGraph(),
    steps: orch.steps,
    error_message: orch.errorMessage
  };
}

/**
 * 3. Generates standalone HTML report from audit run data.
 */
export function generateAuditHtmlReport(report: FullAuditRun): string {
  const orch = report;
  const a11yFindings = orch.findings.filter(f => f.category === "DETERMINISTIC");
  const uxFindings = orch.findings.filter(f => f.category === "OBSERVED" || f.category === "AI_INFERRED");

  const renderFindingList = (list: typeof orch.findings) => {
    if (list.length === 0) return `<p style="color:#64748b; font-size:13px;">No violations detected.</p>`;
    return list.map(f => `
      <div style="background:#0f172a; border:1px solid #1e293b; border-radius:8px; padding:14px; margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
          <div>
            <span style="background:${f.severity === 'CRITICAL' || f.severity === 'HIGH' ? '#dc2626' : '#d97706'}; color:white; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">${f.severity}</span>
            <span style="color:#94a3b8; font-size:12px; margin-left:8px;">${f.wcag_rule || f.category}</span>
          </div>
          <span style="color:#64748b; font-size:12px;">Step ${f.step_number}</span>
        </div>
        <h4 style="color:#f8fafc; font-size:14px; margin:6px 0;">${f.title}</h4>
        <p style="color:#94a3b8; font-size:13px; margin:4px 0 8px 0;">${f.description}</p>
        <div style="background:#1e293b; padding:8px 12px; border-radius:4px; font-size:12px; color:#cbd5e1;">
          <strong>Remediation:</strong> ${f.recommendation}
        </div>
      </div>
    `).join("");
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>SPECTRA Audit Report - ${orch.goal.entry_url}</title>
  <style>
    body { background:#020617; color:#f8fafc; font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding:40px; max-width:960px; margin:0 auto; line-height:1.6; }
    .header { border-bottom:1px solid #1e293b; padding-bottom:24px; margin-bottom:32px; }
    .metrics { display:grid; grid-template-columns:repeat(4, 1fr); gap:16px; margin-bottom:36px; }
    .m-card { background:#0f172a; border:1px solid #1e293b; border-radius:8px; padding:20px; text-align:center; }
    .m-val { font-size:32px; font-weight:700; color:#38bdf8; }
    .m-lbl { font-size:12px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.5px; margin-top:4px; }
    h2 { font-size:18px; color:#e2e8f0; margin:32px 0 16px 0; border-bottom:1px solid #1e293b; padding-bottom:8px; }
  </style>
</head>
<body>
  <div class="header">
    <div style="font-size:14px; font-weight:700; color:#38bdf8; letter-spacing:1px;">SPECTRA // AUTONOMOUS AUDIT REPORT</div>
    <h1 style="font-size:24px; margin:12px 0 8px 0;">${orch.goal.raw_goal}</h1>
    <div style="color:#94a3b8; font-size:14px;">
      Target: <strong style="color:#f8fafc;">${orch.goal.entry_url}</strong> &bull; Status: <strong style="color:#10b981;">${orch.status}</strong>
    </div>
  </div>

  <div class="metrics">
    <div class="m-card">
      <div class="m-val">${orch.steps.length}</div>
      <div class="m-lbl">States Explored</div>
    </div>
    <div class="m-card">
      <div class="m-val">${orch.stats?.paths_explored ?? (orch.steps.length > 0 ? 1 : 0)}</div>
      <div class="m-lbl">Paths Explored</div>
    </div>
    <div class="m-card">
      <div class="m-val">${orch.findings.length}</div>
      <div class="m-lbl">Total Findings</div>
    </div>
    <div class="m-card">
      <div class="m-val">${orch.friction_metrics?.spectra_friction_index ?? 0}</div>
      <div class="m-lbl">UX Friction (0-100)</div>
    </div>
  </div>

  <h2>Accessibility Findings (WCAG 2.1)</h2>
  ${renderFindingList(a11yFindings)}

  <h2>UX & Interaction Friction Findings</h2>
  ${renderFindingList(uxFindings)}
</body>
</html>`;
}

/**
 * 4. Executes an entire audit to completion.
 * Used directly by CLI, scripts, or programmatic runners.
 */
export async function executeAuditCore(options: ExecuteAuditOptions): Promise<AuditExecutionResult> {
  const {
    url,
    goal,
    is_demo = false,
    max_steps = 10,
    max_paths = 3,
    output_dir,
    generate_playwright = false,
    on_event
  } = options;

  const { runId, orchestrator, isDemo } = await createAudit({
    entry_url: url,
    goal: goal,
    is_demo: is_demo,
    max_steps: max_steps,
    max_paths: max_paths
  });

  if (on_event) {
    orchestrator.addEventListener(on_event);
  }

  // Promise that resolves when orchestrator emits terminal event
  let terminalEvent: any = null;
  const completionPromise = new Promise<any>(resolve => {
    const terminalListener = (ev: any) => {
      if (!ev || !ev.type) return;
      if (ev.type === "RUN_COMPLETED" || ev.type === "RUN_FAILED" || ev.type === "RUN_STOPPED") {
        terminalEvent = ev;
        orchestrator.removeEventListener(terminalListener);
        resolve(ev);
      }
    };
    orchestrator.addEventListener(terminalListener);
  });

  // Start orchestrator execution
  await orchestrator.start().catch((err: any) => {
    // Error caught and emitted by orchestrator
  });

  await completionPromise;

  const report = buildAuditReport(orchestrator, runId, isDemo);
  const outputFiles: string[] = [];

  // Playwright Test Generation
  let playwrightScript: GeneratedPlaywrightScript | undefined;
  let playwrightGenStatus: "GENERATED" | "SKIPPED_NOT_VERIFIED" | "ERROR" | undefined;

  if (generate_playwright) {
    const journey = orchestrator.recommendedJourney;
    if (isVerifiedRecommendedJourney(orchestrator.goalAchieved, journey)) {
      try {
        playwrightScript = generatePlaywrightScript(journey);
        playwrightGenStatus = "GENERATED";
      } catch (e) {
        playwrightGenStatus = "ERROR";
      }
    } else {
      playwrightGenStatus = "SKIPPED_NOT_VERIFIED";
    }
  }

  // File Writing if output_dir specified
  if (output_dir) {
    const resolvedDir = path.resolve(output_dir);
    if (!fs.existsSync(resolvedDir)) {
      fs.mkdirSync(resolvedDir, { recursive: true });
    }

    const reportJsonPath = path.join(resolvedDir, "report.json");
    fs.writeFileSync(reportJsonPath, JSON.stringify(report, null, 2), "utf-8");
    outputFiles.push(reportJsonPath);

    const reportHtmlPath = path.join(resolvedDir, "report.html");
    fs.writeFileSync(reportHtmlPath, generateAuditHtmlReport(report), "utf-8");
    outputFiles.push(reportHtmlPath);

    if (playwrightScript) {
      const scriptPath = path.join(resolvedDir, playwrightScript.filename);
      fs.writeFileSync(scriptPath, playwrightScript.source, "utf-8");
      outputFiles.push(scriptPath);
    }
  }

  // Process Exit Code Semantics:
  // - Goal VERIFIED or NOT VERIFIED -> exit 0 (process success)
  // - Runtime/system/engine failure -> non-zero exit (e.g. 2)
  const isProcessFailure = Boolean(orchestrator.errorMessage || (terminalEvent && terminalEvent.type === "RUN_FAILED"));
  const exitCode = isProcessFailure ? 2 : 0;

  return {
    run_id: runId,
    report,
    orchestrator,
    goal_achieved: orchestrator.goalAchieved,
    is_demo: isDemo,
    playwright_script: playwrightScript,
    playwright_generation_status: playwrightGenStatus,
    output_files: outputFiles.length > 0 ? outputFiles : undefined,
    exit_code: exitCode,
    error_message: orchestrator.errorMessage
  };
}
