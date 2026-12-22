/**
 * SPECTRA - Express API Router
 * Dynamic Autonomous Testing API
 */

import { Router, Request, Response } from "express";
import { parseGoalWithGemini } from "./gemini";
import { ExecutionOrchestrator } from "./orchestrator";
import { getApexAthleticsDemoGoal } from "./demoFixture";
import { journeyStorage, replaySavedJourney } from "./journeyManager";
import { SavedJourney } from "../src/types";
import { generatePlaywrightScript, isVerifiedRecommendedJourney } from "./playwrightScriptGenerator";
import { validateGeneratedPlaywrightScript } from "./playwrightScriptValidator";
import { createAudit, buildAuditReport, generateAuditHtmlReport } from "./auditService";

export const apiRouter = Router();

// In-memory run repository
export const runs = new Map<string, {
  id: string;
  orchestrator: ExecutionOrchestrator;
  createdAt: number;
  isDemo: boolean;
}>();

// 1. Create Audit Run
apiRouter.post("/audits", async (req: Request, res: Response) => {
  try {
    const {
      goal,
      entry_url,
      is_demo = false,
      max_steps = 10,
      max_paths = 3
    } = req.body;

    const { runId, parsedGoal, orchestrator, isDemo } = await createAudit({
      goal,
      entry_url,
      is_demo,
      max_steps,
      max_paths
    });

    runs.set(runId, {
      id: runId,
      orchestrator,
      createdAt: Date.now(),
      isDemo
    });

    res.status(201).json({
      run_id: runId,
      goal: parsedGoal,
      is_demo: isDemo,
      status: "READY"
    });
  } catch (err: any) {
    const status = err.message?.includes("required") ? 400 : 500;
    res.status(status).json({ error: err.message || "Failed to create audit" });
  }
});

// 2. Quick Demo Launcher
apiRouter.post("/audits/demo", async (_req: Request, res: Response) => {
  try {
    const demoData = getApexAthleticsDemoGoal();
    const runId = `demo_${Date.now().toString(36)}`;
    const orchestrator = new ExecutionOrchestrator(runId, demoData as any, true);
    
    runs.set(runId, {
      id: runId,
      orchestrator,
      createdAt: Date.now(),
      isDemo: true
    });

    res.status(201).json({
      run_id: runId,
      goal: demoData,
      is_demo: true,
      status: "READY"
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to launch demo" });
  }
});

// 3. List Audits
apiRouter.get("/audits", (_req: Request, res: Response) => {
  const list = Array.from(runs.values()).map(r => {
    const orch = r.orchestrator;
    const duration = orch.steps.length > 0 ? (Date.now() - orch.startTime) / 1000 : 0;
    const friction = orch.computeFrictionMetrics(duration);

    return {
      id: r.id,
      goal: orch.goal,
      is_demo: r.isDemo,
      status: orch.isRunning ? "RUNNING" : (orch.currentState || "READY"),
      goal_achieved: orch.goalAchieved,
      completion_level: orch.successfulPaths[0]?.completion_level || orch.goal.completion_level,
      termination_reason: orch.terminationReason,
      termination_explanation: orch.terminationExplanation,
      step_count: orch.currentStep,
      duration_sec: Math.round(duration * 10) / 10,
      task_effort: orch.taskEffort,
      friction_index: friction.spectra_friction_index,
      findings_count: orch.findings.length,
      successful_paths_count: orch.successfulPaths.length,
      audit_summary: orch.auditSummary,
      createdAt: r.createdAt,
      error_message: orch.errorMessage
    };
  }).sort((a, b) => b.createdAt - a.createdAt);

  res.json(list);
});

// 4. Get Single Audit
apiRouter.get("/audits/:id", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  const duration = orch.steps.length > 0 ? (Date.now() - orch.startTime) / 1000 : 0;
  const friction = orch.computeFrictionMetrics(duration);

  const runStats = {
    paths_explored: orch.edges.length + 1,
    successful_paths_count: orch.successfulPaths.length,
    dead_ends_count: orch.deadEndCount,
    loops_count: orch.loopCount,
    blocked_states_count: orch.blockedStatesCount,
    action_failures_count: orch.actionFailuresCount
  };

  res.json({
    id: item.id,
    goal: orch.goal,
    is_demo: item.isDemo,
    status: orch.isRunning ? "RUNNING" : orch.currentState,
    goal_achieved: orch.goalAchieved,
    completion_level: orch.successfulPaths[0]?.completion_level || orch.goal.completion_level,
    termination_reason: orch.terminationReason,
    termination_explanation: orch.terminationExplanation,
    current_step: orch.currentStep,
    duration_sec: Math.round(duration * 10) / 10,
    task_effort: orch.taskEffort,
    friction_metrics: friction,
    successful_paths: orch.successfulPaths,
    recommended_journey: orch.recommendedJourney,
    path_analysis: orch.getPathAnalysis(),
    best_attempted_path: orch.recommendedJourney || orch.successfulPaths[0] || null,
    audit_summary: orch.auditSummary,
    stats: runStats,
    findings: orch.findings,
    graph: orch.getGraph(),
    steps: orch.steps,
    error_message: orch.errorMessage
  });
});

// 5. Start Audit
apiRouter.post("/audits/:id/start", async (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  if (!orch.isRunning) {
    orch.start().catch((err) => {
      console.error("Audit start error:", err);
    });
  }

  res.json({ status: "STARTED", run_id: item.id });
});

// 6. Stop Audit
apiRouter.post("/audits/:id/stop", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  item.orchestrator.stop();
  res.json({ status: "STOPPED", run_id: item.id });
});

// 7. Pause / Resume
apiRouter.post("/audits/:id/pause", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });
  item.orchestrator.pause();
  res.json({ status: "PAUSED" });
});

apiRouter.post("/audits/:id/resume", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });
  item.orchestrator.resume();
  res.json({ status: "RESUMED" });
});

// 8. Server-Sent Events (SSE)
apiRouter.get("/audits/:id/events", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).send("Audit not found");

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  const listener = (event: any) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  item.orchestrator.addEventListener(listener);

  // Send current initial sync
  res.write(`data: ${JSON.stringify({
    type: "INITIAL_SYNC",
    run_id: item.id,
    status: item.orchestrator.currentState,
    goal_achieved: item.orchestrator.goalAchieved,
    termination_reason: item.orchestrator.terminationReason,
    current_step: item.orchestrator.currentStep,
    is_running: item.orchestrator.isRunning,
    task_effort: item.orchestrator.taskEffort,
    successful_paths: item.orchestrator.successfulPaths,
    recommended_journey: item.orchestrator.recommendedJourney,
    path_analysis: item.orchestrator.getPathAnalysis(),
    graph: item.orchestrator.getGraph(),
    steps: item.orchestrator.steps,
    findings: item.orchestrator.findings,
    error_message: item.orchestrator.errorMessage
  })}\n\n`);

  req.on("close", () => {
    item.orchestrator.removeEventListener(listener);
  });
});

// 9. Save Recommended Journey for Regression Testing
apiRouter.post("/audits/:id/save-journey", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  const journey = orch.recommendedJourney || orch.successfulPaths[0];

  if (!journey) {
    return res.status(400).json({ error: "No successful journey available to save for this audit." });
  }

  const saved: SavedJourney = {
    id: `journey_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
    created_at: Date.now(),
    target_url: orch.goal.entry_url,
    raw_goal: orch.goal.raw_goal,
    structured_goal: orch.goal,
    recommended_journey: journey,
    expected_success_criteria: orch.goal.success_conditions || ["Verify goal requirements"],
    baseline_metrics: {
      step_count: journey.step_count,
      duration_sec: journey.duration_sec,
      backtracks: journey.backtracks,
      loops: journey.loop_count,
      effort_level: journey.task_effort?.level || "LOW",
      findings_count: orch.findings.length
    },
    tags: req.body.tags || ["autonomous-baseline"]
  };

  journeyStorage.save(saved);
  res.status(201).json(saved);
});

// 9b. Replay Audit's Recommended Journey Directly
apiRouter.post("/audits/:id/replay-journey", async (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  const journey = orch.recommendedJourney || orch.successfulPaths[0];

  if (!journey) {
    return res.status(400).json({ error: "No successful journey available to replay for this audit." });
  }

  try {
    const isSimulated = req.body.is_simulated ?? (item.isDemo || journey.target_url.includes("demo-app"));
    const result = await replaySavedJourney(journey, {
      targetUrlOverride: req.body.target_url_override,
      isSimulated: isSimulated
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to replay journey" });
  }
});

// 9c. Export Audit's Recommended Journey as JSON
apiRouter.get("/audits/:id/export-journey", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  const journey = orch.recommendedJourney || orch.successfulPaths[0];

  if (!journey) {
    return res.status(400).json({ error: "No successful journey available to export." });
  }

  res.setHeader("Content-Disposition", `attachment; filename="spectra_journey_${item.id.slice(0, 8)}.json"`);
  res.setHeader("Content-Type", "application/json");
  res.send(JSON.stringify(journey, null, 2));
});

// 9d. Generate a standalone Playwright test from the verified Recommended Journey
apiRouter.get("/audits/:id/playwright-script", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  const journey = orch.recommendedJourney;
  if (!isVerifiedRecommendedJourney(orch.goalAchieved, journey)) {
    return res.status(409).json({ error: "A verified Recommended Journey is required to generate a Playwright script." });
  }

  res.json(generatePlaywrightScript(journey));
});

// 9e. Execute the generated script against the same target and report real status
apiRouter.post("/audits/:id/playwright-script/validate", async (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const orch = item.orchestrator;
  const journey = orch.recommendedJourney;
  if (!isVerifiedRecommendedJourney(orch.goalAchieved, journey)) {
    return res.status(409).json({ error: "A verified Recommended Journey is required to validate a Playwright script." });
  }

  const generated = req.body;
  if (!generated || typeof generated.source !== "string") {
    return res.status(400).json({ error: "Generated Playwright source is required." });
  }

  try {
    res.json(await validateGeneratedPlaywrightScript(journey, generated));
  } catch (error: any) {
    res.status(500).json({
      status: "FAIL",
      error: `Unable to validate generated test: ${error.message || "runtime error"}`
    });
  }
});

// 10. List Saved Journeys
apiRouter.get("/journeys", (_req: Request, res: Response) => {
  res.json(journeyStorage.list());
});

// 11. Get Single Saved Journey
apiRouter.get("/journeys/:id", (req: Request, res: Response) => {
  const item = journeyStorage.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Saved journey not found" });
  res.json(item);
});

// 12. Replay Journey (Regression Flow Verification)
apiRouter.post("/journeys/:id/replay", async (req: Request, res: Response) => {
  const item = journeyStorage.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Saved journey not found" });

  try {
    const isSimulated = req.body.is_simulated ?? item.target_url.includes("demo-app");
    const result = await replaySavedJourney(item, {
      targetUrlOverride: req.body.target_url_override,
      isSimulated: isSimulated
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to replay journey" });
  }
});

// 13. Delete Saved Journey
apiRouter.delete("/journeys/:id", (req: Request, res: Response) => {
  const success = journeyStorage.delete(req.params.id);
  if (!success) return res.status(404).json({ error: "Saved journey not found" });
  res.json({ status: "DELETED", id: req.params.id });
});

// 14. Structured Report JSON
apiRouter.get("/audits/:id/report", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Audit not found" });

  const report = buildAuditReport(item.orchestrator, item.id, item.isDemo);
  res.json(report);
});

// 10. Standalone HTML Report
apiRouter.get("/audits/:id/report/html", (req: Request, res: Response) => {
  const item = runs.get(req.params.id);
  if (!item) return res.status(404).send("Audit not found");

  const report = buildAuditReport(item.orchestrator, item.id, item.isDemo);
  const html = generateAuditHtmlReport(report);

  res.setHeader("Content-Type", "text/html");
  res.send(html);
});
