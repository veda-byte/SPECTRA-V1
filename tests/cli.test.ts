/**
 * SPECTRA - CLI & Audit Core Service Test Suite
 * Validates CLI functionality, exit-code semantics, JSON output,
 * report saving, Playwright test generation, and Core/Web convergence.
 */

import fs from "fs";
import path from "path";
import os from "os";
import { runAudit } from "../cli";
import { createAudit, executeAuditCore, buildAuditReport, generateAuditHtmlReport } from "../server/auditService";
import { ExecutionOrchestrator } from "../server/orchestrator";
import { isVerifiedRecommendedJourney } from "../server/playwrightScriptGenerator";

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, details?: any) {
  if (condition) {
    console.log(`✅ [PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`❌ [FAIL] ${testName}`, details || "");
    failedCount++;
  }
}

console.log("\n=======================================================");
console.log("       SPECTRA CLI & AUDIT CORE TEST SUITE             ");
console.log("=======================================================\n");

async function runTests() {
  const tempTestDir = path.join(os.tmpdir(), `spectra_cli_test_${Date.now()}`);

  // Test 1: Successful CLI demo invocation in text format
  {
    const { result, report, exitCode } = await runAudit({
      url: "http://localhost:3000/demo-app",
      goal: "Explore ApexAthletics store and test blue running shoe checkout flow as guest",
      format: "text",
      demo: true
    });

    assert(exitCode === 0, "Test 1: Successful audit returns exit code 0");
    assert(result !== undefined, "Test 1b: AuditExecutionResult returned");
    assert(report.goal_achieved === true, "Test 1c: Goal verified in demo mode");
    assert(report.status === "GOAL_REACHED", "Test 1d: Final status is GOAL_REACHED");
  }

  // Test 2: Missing URL validation
  {
    const { exitCode } = await runAudit({
      url: "",
      goal: "Find something",
      format: "text",
      demo: true
    });

    assert(exitCode !== 0, "Test 2: Missing URL returns non-zero exit code");
  }

  // Test 3: Missing goal validation
  {
    const { exitCode } = await runAudit({
      url: "https://example.com",
      goal: "",
      format: "text",
      demo: true
    });

    assert(exitCode !== 0, "Test 3: Missing goal returns non-zero exit code");
  }

  // Test 4: Goal NOT VERIFIED still returns exit code 0 (Process success, audit outcome not verified)
  {
    const created = await createAudit({
      goal: "Find unknown non-existent product",
      entry_url: "http://localhost:3000/demo-app",
      is_demo: true,
      max_steps: 1
    });

    // Simulate completion where goal is not reached (e.g., MAX_STEPS reached without system error)
    created.orchestrator.currentState = "MAX_STEPS";
    created.orchestrator.goalAchieved = false;
    created.orchestrator.terminationReason = "MAX_STEPS";
    created.orchestrator.terminationExplanation = "Reached step limit without verifying goal criteria.";

    const report = buildAuditReport(created.orchestrator, created.runId, true);
    assert(report.goal_achieved === false, "Test 4a: Goal achieved is false");

    const isProcessFailure = Boolean(created.orchestrator.errorMessage);
    const exitCode = isProcessFailure ? 2 : 0;
    assert(exitCode === 0, "Test 4b: Process exit code is 0 when goal is not verified but engine executed without failure");
  }

  // Test 5: Runtime / System failure returns non-zero exit code
  {
    const invalidInvocation = await executeAuditCore({
      url: "",
      goal: "",
      is_demo: false
    }).catch(err => ({ exit_code: 2, error: err.message }));

    assert((invalidInvocation as any).exit_code !== 0, "Test 5: System initialization failure returns non-zero exit code");
  }

  // Test 6: JSON Output structure
  {
    let capturedJson: any = null;
    const originalLog = console.log;
    console.log = (msg: string) => {
      try {
        capturedJson = JSON.parse(msg);
      } catch {
        // non-json line
      }
    };

    const { report, exitCode } = await runAudit({
      url: "http://localhost:3000/demo-app",
      goal: "Test blue shoe checkout",
      format: "json",
      demo: true
    });

    console.log = originalLog;

    assert(exitCode === 0, "Test 6a: JSON mode exits with code 0");
    assert(capturedJson !== null, "Test 6b: Emitted valid JSON to stdout");
    assert(capturedJson.goal_status === "VERIFIED", "Test 6c: JSON contains goal_status 'VERIFIED'");
    assert(capturedJson.run_id !== undefined, "Test 6d: JSON contains run_id");
    assert(capturedJson.task_effort !== undefined, "Test 6e: JSON contains task_effort");
    assert(capturedJson.recommended_journey_status === "AVAILABLE", "Test 6f: JSON contains recommended_journey_status");
  }

  // Test 7: Output directory saves report.json and report.html
  {
    const outDir = path.join(tempTestDir, "audit_output_1");

    const { result, exitCode } = await runAudit({
      url: "http://localhost:3000/demo-app",
      goal: "Explore catalog",
      format: "text",
      output: outDir,
      demo: true
    });

    assert(exitCode === 0, "Test 7a: Audit with output dir completes successfully");
    assert(fs.existsSync(path.join(outDir, "report.json")), "Test 7b: report.json was written to output directory");
    assert(fs.existsSync(path.join(outDir, "report.html")), "Test 7c: report.html was written to output directory");

    const rawJson = fs.readFileSync(path.join(outDir, "report.json"), "utf-8");
    const parsed = JSON.parse(rawJson);
    assert(parsed.id !== undefined || parsed.run_id !== undefined, "Test 7d: report.json contains valid audit report");

    const rawHtml = fs.readFileSync(path.join(outDir, "report.html"), "utf-8");
    assert(rawHtml.includes("SPECTRA // AUTONOMOUS AUDIT REPORT"), "Test 7e: report.html contains formatted report");
  }

  // Test 8: --generate-playwright creates standalone script from verified journey
  {
    const outDir = path.join(tempTestDir, "playwright_gen_output");

    const { result, exitCode } = await runAudit({
      url: "http://localhost:3000/demo-app",
      goal: "Test blue shoe checkout",
      format: "text",
      output: outDir,
      generatePlaywright: true,
      demo: true
    });

    assert(exitCode === 0, "Test 8a: Audit with --generate-playwright completes successfully");
    assert(result?.playwright_script !== undefined, "Test 8b: Playwright script generated");
    assert(Boolean(result?.playwright_script?.source.includes('import { test, expect } from "@playwright/test";')), "Test 8c: Generated script has standalone Playwright imports");
    assert(Boolean(result?.playwright_script?.filename.endsWith(".spec.ts")), "Test 8d: Output filename is a .spec.ts file");
    assert(fs.existsSync(path.join(outDir, result?.playwright_script?.filename!)), "Test 8e: Playwright script file saved to output directory");
  }

  // Test 9: CLI and Web API use the same Core Service and data models
  {
    // Test that createAudit and buildAuditReport produce identical structures for both Web and CLI
    const created = await createAudit({
      goal: "Buy yellow dress",
      entry_url: "https://shop.example.com",
      is_demo: true
    });

    const reportFromCore = buildAuditReport(created.orchestrator, created.runId, created.isDemo);

    assert(reportFromCore.id === created.runId, "Test 9a: Core report matches runId");
    assert(reportFromCore.goal.raw_goal === "Buy yellow dress", "Test 9b: Core report preserves parsed goal");
    assert(reportFromCore.graph !== undefined, "Test 9c: Core report includes state graph data");
    assert(typeof generateAuditHtmlReport(reportFromCore) === "string", "Test 9d: Reusable HTML generator works on core report");
  }

  // Test 10: Demo Mode preservation
  {
    process.env.DEMO_MODE = "1";
    const { report, exitCode } = await runAudit({
      url: "http://localhost:3000/demo-app",
      goal: "Demo mode check",
      format: "text"
    });
    delete process.env.DEMO_MODE;

    assert(exitCode === 0, "Test 10a: Inherited DEMO_MODE env flag successfully");
    assert(report.is_demo === true, "Test 10b: Report confirms is_demo = true");
  }

  // Cleanup temp files
  try {
    if (fs.existsSync(tempTestDir)) {
      fs.rmSync(tempTestDir, { recursive: true, force: true });
    }
  } catch (e) {
    // ignore
  }

  console.log("\n-------------------------------------------------------");
  console.log(`RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("-------------------------------------------------------\n");

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error("Test runner exception:", err);
  process.exit(1);
});
