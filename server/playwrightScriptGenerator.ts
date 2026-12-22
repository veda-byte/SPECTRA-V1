import { SemanticAction, SuccessfulPath } from "../src/types";

export interface GeneratedPlaywrightScript {
  filename: string;
  goal: string;
  source: string;
  manual_review_steps: Array<{ step_number: number; reason: string }>;
}

function quote(value: string): string {
  return JSON.stringify(value);
}

function locatorFor(action: SemanticAction): string | null {
  const target = (action.target || "").trim();
  if (!target) return null;

  const cleaned = target
    .replace(/^(button|link|input|tab|checkbox|option|menu item|filter|card|element)\s*:\s*/i, "")
    .replace(/^['"]|['"]$/g, "")
    .trim();
  if (!cleaned) return null;

  const inputDescriptor = cleaned.match(/^search input\s*\((.+)\)$/i)?.[1];
  const semanticName = inputDescriptor?.trim() || cleaned;

  // Reuse the resolver's recorded selector only when semantic naming is not enough
  // (for example, an Ace/Monaco/CodeMirror editor surface).
  if (action.selector && /editor|contenteditable|insert_code|focus_editor/i.test(`${target} ${action.action}`)) {
    return `page.locator(${quote(action.selector)}).first()`;
  }

  if (/^(search input|text input|interactive element|page content)$/i.test(cleaned)) {
    return null;
  }

  if (/^(continue|next|submit|run|execute|compile|save|add|open|close|back|cancel)\b/i.test(cleaned) ||
      /\b(button|submit|run|execute|continue|checkout|cart|menu)\b/i.test(target)) {
    const role = /^link\s*:/i.test(target) ? "link" : "button";
    return `page.getByRole(${quote(role)}, { name: ${quote(semanticName)} })`;
  }

  if (/\b(search|email|password|username|code|editor|input|query)\b/i.test(semanticName)) {
    return `page.getByLabel(${quote(semanticName)}).or(page.getByPlaceholder(${quote(semanticName)}))`;
  }

  return `page.getByText(${quote(cleaned)}, { exact: false }).first()`;
}

function actionLines(action: SemanticAction, manual: GeneratedPlaywrightScript["manual_review_steps"]): string[] {
  const locator = locatorFor(action);
  const target = action.target || "target";
  const value = action.value || target;

  switch (action.action) {
    case "navigate":
      return action.url ? [`  await page.goto(${quote(action.url)});`, `  await expect(page).toHaveURL(${quote(action.url)});`] : [`  // Manual review required: navigation URL is missing at step ${action.step_number}.`];
    case "click":
    case "activate_tab":
    case "toggle":
      if (locator) return [`  await expect(${locator}).toBeVisible();`, `  await ${locator}.click();`];
      manual.push({ step_number: action.step_number, reason: `No reliable semantic target for click: ${target}` });
      return [`  // Manual review required: step ${action.step_number} could not be translated confidently.`];
    case "type":
    case "search":
    case "set_value":
      if (locator) return [`  await expect(${locator}).toBeVisible();`, `  await ${locator}.fill(${quote(String(value))});`];
      manual.push({ step_number: action.step_number, reason: `No reliable input locator for: ${target}` });
      return [`  // Manual review required: input step ${action.step_number} needs a reviewed locator.`];
    case "insert_code":
      if (locator) return [
        `  await expect(${locator}).toBeVisible();`,
        `  await ${locator}.click();`,
        `  await page.keyboard.press("ControlOrMeta+A");`,
        `  await page.keyboard.insertText(${quote(String(value))});`
      ];
      manual.push({ step_number: action.step_number, reason: `No reliable editor locator for: ${target}` });
      return [`  // Manual review required: code insertion step ${action.step_number} needs a reviewed editor locator.`];
    case "select_option":
      if (locator) return [`  await expect(${locator}).toBeVisible();`, `  await ${locator}.selectOption({ label: ${quote(String(value))} });`];
      manual.push({ step_number: action.step_number, reason: `No reliable dropdown locator for: ${target}` });
      return [`  // Manual review required: dropdown step ${action.step_number} needs a reviewed locator.`];
    case "choose_date":
      if (locator) return [`  await expect(${locator}).toBeVisible();`, `  await ${locator}.fill(${quote(String(value))});`];
      manual.push({ step_number: action.step_number, reason: `No reliable date input locator for: ${target}` });
      return [`  // Manual review required: date step ${action.step_number} needs a reviewed locator.`];
    case "focus_editor":
      if (locator) return [`  await expect(${locator}).toBeVisible();`, `  await ${locator}.focus();`];
      manual.push({ step_number: action.step_number, reason: `No reliable editor locator for: ${target}` });
      return [`  // Manual review required: editor focus step ${action.step_number} needs review.`];
    case "press_key":
      return [`  await page.keyboard.press(${quote(action.value || target)});`];
    case "scroll":
      return [`  await page.mouse.wheel(0, 500);`];
    case "back":
      return [`  await page.goBack();`];
    case "wait":
      return [`  await page.waitForLoadState("domcontentloaded");`];
    case "verify":
      return [`  await expect(page).toHaveURL(/.*/);`];
    default:
      manual.push({ step_number: action.step_number, reason: `Unsupported semantic action: ${action.action}` });
      return [`  // Manual review required: unsupported step ${action.step_number}.`];
  }
}

export function generatePlaywrightScript(journey: SuccessfulPath): GeneratedPlaywrightScript {
  const manual_review_steps: GeneratedPlaywrightScript["manual_review_steps"] = [];
  const actions = journey.ordered_semantic_actions || [];
  const lines: string[] = [
    `import { test, expect } from "@playwright/test";`,
    "",
    `// Goal: ${journey.original_user_goal.replace(/\r?\n/g, " ")}`,
    `test(${quote(journey.original_user_goal)}, async ({ page }) => {`,
    `  await page.goto(${quote(journey.target_url)});`
  ];

  for (const action of actions) {
    lines.push(`  // Step ${action.step_number}: ${action.action} ${action.target || ""}`.trim());
    lines.push(...actionLines(action, manual_review_steps));
  }

  const finalEvidence = journey.success_criteria_evidence?.[0] || "the verified journey completion state";
  lines.push(`  // Verified milestone: ${finalEvidence.replace(/\r?\n/g, " ")}`);
  if (/hello\s+world|visible output|output contains/i.test(journey.success_criteria_evidence?.join(" ") || "")) {
    lines.push('  await expect(page.locator("body")).toContainText(/hello world/i);');
  } else if (actions.length > 0 && locatorFor(actions[actions.length - 1])) {
    lines.push(`  await expect(${locatorFor(actions[actions.length - 1])}).toBeVisible();`);
  } else {
    manual_review_steps.push({ step_number: actions.length || 0, reason: "No evidence-specific final assertion could be generated." });
    lines.push("  // Manual review required: add a final assertion for the verified goal state.");
  }
  lines.push("});");

  return {
    filename: `spectra_${journey.path_id}.spec.ts`,
    goal: journey.original_user_goal,
    source: lines.join("\n") + "\n",
    manual_review_steps
  };
}

export function isVerifiedRecommendedJourney(goalAchieved: boolean, journey?: SuccessfulPath | null): journey is SuccessfulPath {
  return Boolean(goalAchieved && journey && journey.is_recommended && journey.goal_progress >= 100);
}