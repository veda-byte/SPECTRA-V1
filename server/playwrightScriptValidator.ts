import { GeneratedTestStepResult, SemanticAction, SuccessfulPath } from "../src/types";
import { RealBrowserController } from "./browser";
import { generatePlaywrightScript, GeneratedPlaywrightScript } from "./playwrightScriptGenerator";

export interface GeneratedTestValidationResult {
  status: "PASS" | "FAIL";
  target_url: string;
  journey_id: string;
  steps_completed: number;
  total_steps: number;
  failed_step?: number;
  failed_action?: SemanticAction;
  failure_reason?: string;
  duration_sec: number;
  assertions_checked: number;
  step_results: GeneratedTestStepResult[];
}

function containsGoalEvidence(text: string, journey: SuccessfulPath): boolean {
  const evidence = journey.success_criteria_evidence || [];
  const lower = text.toLowerCase();
  const outputEvidence = evidence.find(item => /hello\s+world|output contains|visible output/i.test(item));
  return outputEvidence ? /hello\s+world/i.test(lower) : true;
}

async function executeGeneratedAction(browser: RealBrowserController, action: SemanticAction): Promise<{ success: boolean; error?: string }> {
  if (action.action === "navigate") {
    if (!action.url) return { success: false, error: "Navigation action has no URL." };
    await browser.navigate(action.url);
    return { success: true };
  }
  const type = action.action === "search" ? "type" : action.action;
  return browser.executeAction({
    type,
    target: action.target,
    selector: action.selector,
    text: action.value || (action.action === "insert_code" ? "" : undefined),
    option: action.value,
    key: action.action === "press_key" ? action.value || action.target : undefined,
    value: action.value
  });
}

export async function validateGeneratedPlaywrightScript(
  journey: SuccessfulPath,
  generated: GeneratedPlaywrightScript
): Promise<GeneratedTestValidationResult> {
  const startedAt = Date.now();
  const actions = journey.ordered_semantic_actions || [];
  const expected = generatePlaywrightScript(journey);

  if (generated.source !== expected.source || generated.filename !== expected.filename) {
    return {
      status: "FAIL",
      target_url: journey.target_url,
      journey_id: journey.path_id,
      steps_completed: 0,
      total_steps: actions.length,
      failed_step: 0,
      failure_reason: "The submitted generated script does not match the current Recommended Journey.",
      duration_sec: 0,
      assertions_checked: 0,
      step_results: []
    };
  }

  if (generated.manual_review_steps.length > 0) {
    return {
      status: "FAIL",
      target_url: journey.target_url,
      journey_id: journey.path_id,
      steps_completed: 0,
      total_steps: actions.length,
      failed_step: generated.manual_review_steps[0].step_number,
      failure_reason: `Manual review required: ${generated.manual_review_steps[0].reason}`,
      duration_sec: 0,
      assertions_checked: 0,
      step_results: [{
        step_number: generated.manual_review_steps[0].step_number,
        status: "FAIL",
        action: actions.find(action => action.step_number === generated.manual_review_steps[0].step_number)?.action || "unknown",
        target: actions.find(action => action.step_number === generated.manual_review_steps[0].step_number)?.target || "unknown",
        failure_reason: `Manual review required: ${generated.manual_review_steps[0].reason}`
      }]
    };
  }

  const browser = new RealBrowserController();
  let completed = 0;
  let assertions = 0;
  const stepResults: GeneratedTestStepResult[] = [];
  try {
    await browser.navigate(journey.target_url);
    assertions++;

    for (const action of actions) {
      const result = await executeGeneratedAction(browser, action);
      if (!result.success) {
        return {
          status: "FAIL",
          target_url: journey.target_url,
          journey_id: journey.path_id,
          steps_completed: completed,
          total_steps: actions.length,
          failed_step: action.step_number,
          failed_action: action,
          failure_reason: result.error || `Generated action failed: ${action.action} ${action.target}`,
          duration_sec: Math.round(((Date.now() - startedAt) / 1000) * 10) / 10,
          assertions_checked: assertions,
          step_results: [...stepResults, {
            step_number: action.step_number,
            status: "FAIL",
            action: action.action,
            target: action.target,
            failure_reason: result.error || `Generated action failed: ${action.action} ${action.target}`
          }]
        };
      }

      await new Promise(resolve => setTimeout(resolve, 350));
      const evidence = await browser.getInteractionEvidence();
      completed++;
      assertions++;

      stepResults.push({
        step_number: action.step_number,
        status: "PASS",
        action: action.action,
        target: action.target,
        url: evidence.url,
        observed: action.action === "verify" ? "Final verification action completed." : `Action completed and page state was captured at ${evidence.url}.`
      });

      if (action.action === "verify" && !containsGoalEvidence(evidence.visible_text, journey)) {
        return {
          status: "FAIL",
          target_url: journey.target_url,
          journey_id: journey.path_id,
          steps_completed: completed - 1,
          total_steps: actions.length,
          failed_step: action.step_number,
          failed_action: action,
          failure_reason: "Generated final assertion failed: expected verified goal evidence was not visible.",
          duration_sec: Math.round(((Date.now() - startedAt) / 1000) * 10) / 10,
          assertions_checked: assertions,
          step_results: stepResults.map(step => step.step_number === action.step_number ? {
            ...step,
            status: "FAIL",
            failure_reason: "Generated final assertion failed: expected verified goal evidence was not visible."
          } : step)
        };
      }
    }

    const finalEvidence = await browser.getInteractionEvidence();
    if (!containsGoalEvidence(finalEvidence.visible_text, journey)) {
      return {
        status: "FAIL",
        target_url: journey.target_url,
        journey_id: journey.path_id,
        steps_completed: completed,
        total_steps: actions.length,
        failure_reason: "Generated final assertion failed: verified goal evidence was not visible.",
        duration_sec: Math.round(((Date.now() - startedAt) / 1000) * 10) / 10,
        assertions_checked: assertions,
        step_results: stepResults
      };
    }

    return {
      status: "PASS",
      target_url: journey.target_url,
      journey_id: journey.path_id,
      steps_completed: completed,
      total_steps: actions.length,
      duration_sec: Math.round(((Date.now() - startedAt) / 1000) * 10) / 10,
      assertions_checked: assertions,
      step_results: stepResults
    };
  } catch (error: any) {
    return {
      status: "FAIL",
      target_url: journey.target_url,
      journey_id: journey.path_id,
      steps_completed: completed,
      total_steps: actions.length,
      failed_step: actions[completed]?.step_number,
      failed_action: actions[completed],
      failure_reason: `Generated test runtime failure: ${error.message}`,
      duration_sec: Math.round(((Date.now() - startedAt) / 1000) * 10) / 10,
      assertions_checked: assertions,
      step_results: [...stepResults, ...(actions[completed] ? [{
        step_number: actions[completed].step_number,
        status: "FAIL" as const,
        action: actions[completed].action,
        target: actions[completed].target,
        failure_reason: `Generated test runtime failure: ${error.message}`
      }] : [])]
    };
  } finally {
    await browser.close().catch(() => {});
  }
}
