#!/usr/bin/env node
/**
 * SPECTRA - Autonomous UI/UX & Accessibility Testing CLI
 * Invokes the unified SPECTRA Audit Core Service directly without HTTP dependencies.
 */

import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import path from "path";
import { fileURLToPath } from "url";
import { executeAuditCore, AuditExecutionResult } from "./server/auditService";

export interface CLIOptions {
  url: string;
  goal: string;
  format?: "text" | "json" | string;
  output?: string;
  generatePlaywright?: boolean;
  demo?: boolean;
  chromeExe?: string;
}

export async function runAudit(opts: CLIOptions): Promise<{ result?: AuditExecutionResult; report?: any; exitCode: number }> {
  const isJson = opts.format === "json";

  if (!opts.url || typeof opts.url !== "string" || !opts.url.trim()) {
    const errorMsg = "Error: --url is required.";
    if (isJson) {
      console.log(JSON.stringify({ error: errorMsg, status: "FAILED_PRECHECK" }, null, 2));
    } else {
      console.error(errorMsg);
    }
    return { exitCode: 2 };
  }

  if (!opts.goal || typeof opts.goal !== "string" || !opts.goal.trim()) {
    const errorMsg = "Error: --goal is required.";
    if (isJson) {
      console.log(JSON.stringify({ error: errorMsg, status: "FAILED_PRECHECK" }, null, 2));
    } else {
      console.error(errorMsg);
    }
    return { exitCode: 2 };
  }

  const isDemo = Boolean(opts.demo) || process.env.DEMO_MODE === "1" || process.env.DEMO_MODE === "true";

  if (opts.chromeExe) {
    process.env.PLAYWRIGHT_EXECUTABLE_PATH = opts.chromeExe;
  }

  // Event listener for human progress in text mode
  const onEvent = (ev: any) => {
    if (isJson || !ev || !ev.type) return;

    switch (ev.type) {
      case "RUN_STARTED":
        console.log(`Audit started: ${ev.run_id}`);
        break;
      case "ACTIVITY_LOG":
        console.log(`* ${ev.message}`);
        break;
      case "SUBGOAL_COMPLETED":
        console.log(`✓ Subgoal [${(ev.subgoal_index ?? 0) + 1}/${ev.total_subgoals || '?'}] Completed: ${ev.subgoal?.title || ''}`);
        break;
      case "STEP_PROGRESS":
        console.log(`Step ${ev.step}: ${ev.action?.type} on "${ev.action?.target}" [Status: ${ev.status}]`);
        break;
      case "GOAL_REACHED":
        console.log(`★ GOAL VERIFIED: ${ev.evidence || 'Success criteria satisfied'}`);
        break;
      case "RUN_FAILED":
        console.error(`✖ Run failed: ${ev.error || 'Execution error'}`);
        break;
      case "RUN_STOPPED":
        console.log(`■ Run stopped: ${ev.termination_reason || 'Stopped'}`);
        break;
      case "RUN_COMPLETED":
        console.log(`✓ Audit completed: status=${ev.final_status} steps=${ev.total_steps} duration=${ev.duration_sec}s`);
        break;
    }
  };

  try {
    const result = await executeAuditCore({
      url: opts.url,
      goal: opts.goal,
      is_demo: isDemo,
      output_dir: opts.output,
      generate_playwright: Boolean(opts.generatePlaywright),
      on_event: onEvent
    });

    const report = result.report;
    const goalStatus = result.goal_achieved ? "VERIFIED" : "NOT VERIFIED";
    const recommendedJourneyStatus = result.orchestrator.recommendedJourney ? "AVAILABLE" : "NOT AVAILABLE";
    const taskEffortLevel = report.task_effort?.level || "UNKNOWN";

    if (isJson) {
      const jsonOutput = {
        run_id: result.run_id,
        url: report.goal?.entry_url || opts.url,
        goal: report.goal?.raw_goal || opts.goal,
        goal_status: goalStatus,
        goal_achieved: result.goal_achieved,
        explored_paths: report.stats?.paths_explored ?? (report.steps?.length ? 1 : 0),
        successful_paths: report.successful_paths?.length ?? 0,
        dead_ends: report.stats?.dead_ends_count ?? 0,
        loops: report.stats?.loops_count ?? 0,
        task_effort: taskEffortLevel,
        accessibility_findings_count: report.findings?.length ?? 0,
        findings: report.findings || [],
        recommended_journey_status: recommendedJourneyStatus,
        recommended_journey: report.recommended_journey || null,
        playwright_generation_status: result.playwright_generation_status,
        playwright_script: result.playwright_script ? {
          filename: result.playwright_script.filename,
          source: result.playwright_script.source,
          manual_review_steps: result.playwright_script.manual_review_steps
        } : undefined,
        output_files: result.output_files,
        report: report
      };

      console.log(JSON.stringify(jsonOutput, null, 2));
    } else {
      console.log("\n--- Final Summary ---");
      console.log(`Original goal:\n${report.goal?.raw_goal || opts.goal}\n`);
      console.log(`Goal status:\n${goalStatus}\n`);
      console.log(`Explored paths:\n${report.stats?.paths_explored ?? (report.steps?.length ? 1 : 0)}\n`);
      console.log(`Successful paths:\n${report.successful_paths?.length ?? 0}\n`);
      console.log(`Dead ends:\n${report.stats?.dead_ends_count ?? 0}\n`);
      console.log(`Loops:\n${report.stats?.loops_count ?? 0}\n`);
      console.log(`Task effort:\n${taskEffortLevel}\n`);
      console.log(`Accessibility findings:\n${report.findings?.length ?? 0}\n`);
      console.log(`Recommended Journey:\n${recommendedJourneyStatus}`);

      if (opts.generatePlaywright) {
        if (result.playwright_script) {
          if (opts.output) {
            console.log(`\nPlaywright test saved to: ${path.join(path.resolve(opts.output), result.playwright_script.filename)}`);
          } else {
            console.log("\n--- Playwright Test ---\n" + result.playwright_script.source);
          }
        } else {
          console.log("\nPlaywright test generation skipped: Recommended Journey was not verified.");
        }
      }

      if (opts.output && result.output_files?.length) {
        console.log(`\nResults saved to directory: ${path.resolve(opts.output)}`);
      }
    }

    return {
      result,
      report,
      exitCode: result.exit_code
    };
  } catch (err: any) {
    const errorMsg = `SPECTRA Audit Failure: ${err?.message || err}`;
    if (isJson) {
      console.log(JSON.stringify({ error: errorMsg, status: "AUDIT_ERROR" }, null, 2));
    } else {
      console.error(errorMsg);
    }
    return { exitCode: 2 };
  }
}

// CLI Execution Entrypoint
const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] === __filename || process.argv[1] === path.resolve(__filename);

if (isMain) {
  const argv = yargs(hideBin(process.argv))
    .command("audit", "Run an autonomous UI/UX & accessibility audit", (y: any) => y
      .option("url", { type: "string", demandOption: true, describe: "Target website URL" })
      .option("goal", { type: "string", demandOption: true, describe: "Natural-language testing goal" })
      .option("format", { type: "string", choices: ["text", "json"], default: "text", describe: "Output format" })
      .option("output", { type: "string", describe: "Directory to save report.json, report.html, and tests" })
      .option("generate-playwright", { type: "boolean", default: false, describe: "Generate a standalone Playwright test from the verified journey" })
      .option("demo", { type: "boolean", default: false, describe: "Run in isolated demo simulation mode" })
      .option("chrome-exe", { type: "string", describe: "Custom path to Chromium executable" })
    )
    .demandCommand(1, "Please provide the 'audit' command.")
    .help()
    .argv as any;

  (async () => {
    try {
      const opts: CLIOptions = {
        url: argv.url,
        goal: argv.goal,
        format: argv.format,
        output: argv.output,
        generatePlaywright: argv["generate-playwright"],
        demo: argv.demo,
        chromeExe: argv["chrome-exe"]
      };

      const res = await runAudit(opts);
      process.exit(res.exitCode);
    } catch (err: any) {
      console.error(err?.message || err);
      process.exit(2);
    }
  })();
}
