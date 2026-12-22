import { generatePlaywrightScript, isVerifiedRecommendedJourney } from "../server/playwrightScriptGenerator";
import { validateGeneratedPlaywrightScript } from "../server/playwrightScriptValidator";
import { SuccessfulPath } from "../src/types";

const journey = {
  path_id: "path_success",
  audit_id: "audit_1",
  target_url: "https://example.test",
  original_user_goal: "Click Continue Shopping, fill the search form, and run the program",
  structured_goal: {} as any,
  ordered_semantic_actions: [
    { step_number: 1, action: "click", target: "Continue Shopping", url: "https://example.test" },
    { step_number: 2, action: "type", target: "Search query", value: "yellow dress" },
    { step_number: 3, action: "press_key", target: "Enter", value: "Enter" },
    { step_number: 4, action: "verify", target: "Result" }
  ],
  observed_states: [],
  timestamps: [],
  evidence_references: [],
  step_count: 4,
  duration_sec: 2,
  backtracks: 0,
  repeated_actions: 0,
  recovery_actions: 0,
  dead_ends_encountered: 0,
  loop_count: 0,
  action_failures: 0,
  goal_progress: 100,
  success_criteria_evidence: ["Verified result is visible"],
  task_effort: {} as any,
  ranking_score: 100,
  is_recommended: true
} satisfies SuccessfulPath;

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

const generated = generatePlaywrightScript(journey);
assert(generated.source.includes('import { test, expect } from "@playwright/test";'), "generates valid Playwright test imports");
assert(generated.source.includes("test(\"Click Continue Shopping, fill the search form, and run the program\""), "preserves the natural-language goal");
assert(generated.source.includes("getByRole(\"button\", { name: \"Continue Shopping\" })"), "uses a resilient semantic click locator");
assert(generated.source.includes("keyboard.press(\"Enter\")"), "translates keyboard actions");
assert(generated.source.includes("toBeVisible") || generated.source.includes("toHaveURL"), "generates meaningful assertions");
assert(isVerifiedRecommendedJourney(true, journey), "accepts a verified recommended journey");
assert(!isVerifiedRecommendedJourney(false, journey), "rejects a journey when the audit did not achieve its goal");
assert(!isVerifiedRecommendedJourney(true, { ...journey, is_recommended: false }), "rejects a non-recommended successful path");
assert(!isVerifiedRecommendedJourney(true, { ...journey, goal_progress: 60 }), "rejects an incomplete path");

const manual = generatePlaywrightScript({
  ...journey,
  ordered_semantic_actions: [{ step_number: 1, action: "click", target: "Interactive element" }]
});
assert(manual.manual_review_steps.length > 0, "marks unresolvable actions for manual review");
assert(manual.source.includes("Manual review required"), "includes manual-review guidance in generated source");

const editor = generatePlaywrightScript({
  ...journey,
  ordered_semantic_actions: [{
    step_number: 1,
    action: "insert_code",
    target: "Python editor",
    selector: "div.ace_editor",
    value: 'print("Hello World")'
  }]
});
assert(editor.source.includes('keyboard.insertText("print(\\"Hello World\\")")'), "uses keyboard insertion for code editors");

const mismatched = await validateGeneratedPlaywrightScript(journey, { ...generated, source: generated.source + "\n// changed" });
assert(mismatched.status === "FAIL" && mismatched.steps_completed === 0, "does not report PASS for a modified generated script");

const needsReview = await validateGeneratedPlaywrightScript(journey, {
  ...generated,
  manual_review_steps: [{ step_number: 2, reason: "Unresolvable target" }]
});
assert(needsReview.status === "FAIL" && needsReview.failed_step === 2, "reports manual-review steps as validation failures");
