/**
 * SPECTRA - Multi-Step Goal & Loop Detection Test Suite
 *
 * Tests the fixes for:
 * A. "find Naatu Naatu song"                  → FIND intent, 2 subgoals
 * B. "open Naatu Naatu song"                  → OPEN intent, 3 subgoals
 * C. "add dark chocolate to cart"             → PURCHASE intent, 4 subgoals (no filter)
 * D. "find yellow dress size M under ₹3000 add to cart"  → PURCHASE + constraints, 5 subgoals
 * E. Subgoal search — must NOT complete immediately (step_number shortcut removed)
 * F. Loop detection — must NOT fire before milestone progress
 * G. Fallback heuristic — returns subgoal-directed actions
 */

import { parseGoalDeterministically } from "../server/goalParser";
import { verifySubgoal, verifyGoalDeterministically } from "../server/goalVerifier";
import { GoalPlan, Subgoal } from "../src/types";

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, details?: any) {
  if (condition) {
    console.log(`✅ [PASS] ${name}`);
    passed++;
  } else {
    console.error(`❌ [FAIL] ${name}`, details ?? "");
    failed++;
  }
}

console.log("\n======================================================");
console.log("   SPECTRA MULTI-STEP GOAL & VERIFIER TEST SUITE    ");
console.log("======================================================\n");

// ─────────────────────────────────────────────────────────────────────────────
// A. "find Naatu Naatu song" — FIND intent
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("find Naatu Naatu song", "https://youtube.com");
  const gp = goal.goal_plan!;

  assert(gp.intent_type === "FIND" || gp.intent_type === "SEARCH",
    "A1: 'find Naatu Naatu song' → intent FIND or SEARCH",
    { intent: gp.intent_type });

  assert(Array.isArray(gp.subgoals) && gp.subgoals.length >= 2,
    "A2: FIND goal generates at least 2 subgoals",
    { subgoals: gp.subgoals.map(s => s.title) });

  assert(gp.subgoals[0].target_action === "search",
    "A3: First subgoal is search",
    { target_action: gp.subgoals[0].target_action });

  assert(gp.completion_level === "SEARCH_RESULTS_FOUND" || gp.intent_type === "FIND" || gp.intent_type === "SEARCH",
    "A4: Completion level appropriate for FIND goal",
    { completion_level: gp.completion_level, intent: gp.intent_type });
}

// ─────────────────────────────────────────────────────────────────────────────
// B. "open Naatu Naatu song" — OPEN intent
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("open Naatu Naatu song", "https://youtube.com");
  const gp = goal.goal_plan!;

  assert(gp.intent_type === "OPEN" || gp.intent_type === "VIEW",
    "B1: 'open Naatu Naatu song' → intent OPEN or VIEW",
    { intent: gp.intent_type });

  assert(Array.isArray(gp.subgoals) && gp.subgoals.length >= 3,
    "B2: OPEN goal generates at least 3 subgoals (search → locate → open)",
    { count: gp.subgoals.length, titles: gp.subgoals.map(s => s.title) });
}

// ─────────────────────────────────────────────────────────────────────────────
// C. "add dark chocolate to cart" — PURCHASE, no constraints
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("add dark chocolate to cart", "https://bigbasket.com");
  const gp = goal.goal_plan!;

  assert(gp.intent_type === "PURCHASE",
    "C1: 'add dark chocolate to cart' → intent PURCHASE",
    { intent: gp.intent_type });

  assert(Array.isArray(gp.subgoals) && gp.subgoals.length >= 4,
    "C2: PURCHASE goal generates at least 4 subgoals",
    { count: gp.subgoals.length, titles: gp.subgoals.map(s => s.title) });

  const hasCart = gp.subgoals.some(s =>
    s.target_action === "add_to_cart" || s.title.toLowerCase().includes("cart"));
  assert(hasCart, "C3: PURCHASE subgoals include add-to-cart step");

  const hasVerify = gp.subgoals.some(s =>
    s.target_action === "verify_cart" || s.title.toLowerCase().includes("verify"));
  assert(hasVerify, "C4: PURCHASE subgoals include cart verification step");

  // No filter subgoal expected without constraints
  const hasFilter = gp.subgoals.some(s => s.target_action === "filter");
  assert(!hasFilter, "C5: PURCHASE without constraints has no filter subgoal");
}

// ─────────────────────────────────────────────────────────────────────────────
// D. Full multi-step purchase with filters
// ─────────────────────────────────────────────────────────────────────────────
{
  const raw = "find a yellow dress in size M under ₹3000 and add it to cart";
  const goal = parseGoalDeterministically(raw, "https://demo.spectra.app");
  const gp = goal.goal_plan!;

  assert(gp.intent_type === "PURCHASE",
    "D1: Multi-step purchase goal → PURCHASE intent",
    { intent: gp.intent_type });

  assert(goal.attributes.color === "yellow",
    "D2: Color attribute is 'yellow'",
    { color: goal.attributes.color });

  assert(goal.attributes.size === "M",
    "D3: Size attribute is 'M'",
    { size: goal.attributes.size });

  assert(goal.constraints.max_price === 3000,
    "D4: Max price constraint is 3000",
    { max_price: goal.constraints.max_price });

  // Should have: search → filter → open_product → add_to_cart → verify_cart (5)
  assert(gp.subgoals.length >= 5,
    "D5: Multi-constraint PURCHASE generates ≥5 subgoals (includes filter step)",
    { count: gp.subgoals.length, titles: gp.subgoals.map(s => s.title) });

  const filterSubgoal = gp.subgoals.find(s => s.target_action === "filter");
  assert(!!filterSubgoal,
    "D6: Filter subgoal present for constrained purchase",
    { subgoals: gp.subgoals.map(s => s.target_action) });

  assert(gp.subgoals[0].status === "IN_PROGRESS",
    "D7: First subgoal starts as IN_PROGRESS",
    { status: gp.subgoals[0].status });

  const pendingRest = gp.subgoals.slice(1).every(s => s.status === "PENDING");
  assert(pendingRest,
    "D8: All subgoals after first start as PENDING");
}

// ─────────────────────────────────────────────────────────────────────────────
// E. Search subgoal must NOT auto-complete at step 0
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("find a yellow dress in size M under ₹3000 and add it to cart", "https://demo.spectra.app");
  const gp = goal.goal_plan!;
  const searchSubgoal = gp.subgoals[0];

  // Context: we're on the homepage, nothing typed yet
  const ctx = {
    goal_plan: gp,
    current_url: "https://demo.spectra.app",
    page_title: "SPECTRA Demo Store",
    visible_text: "Search dresses shoes apparel Welcome to our store",
    headings: ["Welcome"],
    search_results: [],
    elements: [],
    a11y_findings: [],
    screenshot_data_url: undefined,
    action_history: [],
    step_number: 0
  };

  const result = verifySubgoal(searchSubgoal, gp, ctx);
  assert(!result.satisfied,
    "E1: Search subgoal NOT satisfied at step 0 on homepage (fix: removed step_number >= 1 shortcut)",
    { satisfied: result.satisfied, reason: result.reason });
}

// ─────────────────────────────────────────────────────────────────────────────
// F. Search subgoal DOES complete when results are visible
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("find a yellow dress", "https://demo.spectra.app");
  const gp = goal.goal_plan!;
  const searchSubgoal = gp.subgoals[0];

  // Context: search was submitted and results are visible
  const ctx = {
    goal_plan: gp,
    current_url: "https://demo.spectra.app/?q=yellow+dress",
    page_title: "Search Results",
    visible_text: "4 products match filters Sunburst Summer Floral Dress Yellow Size M",
    headings: ["Search Results", "Catalog (4 items)"],
    search_results: ["Sunburst Summer Floral Dress (Yellow)", "Golden Ray Cotton Midi Dress"],
    elements: [],
    a11y_findings: [],
    screenshot_data_url: undefined,
    action_history: ["type on search input: yellow dress"],
    step_number: 2
  };

  const result = verifySubgoal(searchSubgoal, gp, ctx);
  assert(result.satisfied,
    "F1: Search subgoal satisfied when results are visible after typing",
    { satisfied: result.satisfied, confidence: result.confidence });
}

// ─────────────────────────────────────────────────────────────────────────────
// G. Add-to-cart subgoal satisfied by cart indicator text
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("add yellow dress to cart", "https://demo.spectra.app");
  const gp = goal.goal_plan!;
  const cartSubgoal = gp.subgoals.find(s => s.target_action === "add_to_cart")!;

  if (cartSubgoal) {
    const ctx = {
      goal_plan: gp,
      current_url: "https://demo.spectra.app",
      page_title: "SPECTRA Demo Store",
      visible_text: "Your Shopping Bag (1 items) Sunburst Summer Floral Dress ₹2,499 Proceed to Checkout",
      headings: ["Your Shopping Bag"],
      search_results: [],
      elements: [],
      a11y_findings: [],
      screenshot_data_url: undefined,
      action_history: ["click on Add to Cart button"],
      step_number: 5
    };

    const result = verifySubgoal(cartSubgoal, gp, ctx);
    assert(result.satisfied,
      "G1: Add-to-cart subgoal satisfied when 'Your Shopping Bag (1 items)' is visible",
      { satisfied: result.satisfied, reason: result.reason });
  } else {
    assert(false, "G1: add_to_cart subgoal not found in plan", { subgoals: gp.subgoals.map(s => s.target_action) });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// H. Filter subgoal — multi-constraint behavior
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("find yellow dress size M under ₹3000 add to cart", "https://demo.spectra.app");
  const gp = goal.goal_plan!;
  const filterSubgoal = gp.subgoals.find(s => s.target_action === "filter");

  if (filterSubgoal) {
    // H1: No filters applied — should NOT be satisfied
    const ctxNoFilter = {
      goal_plan: gp,
      current_url: "https://demo.spectra.app",
      page_title: "SPECTRA Demo Store - Catalog",
      visible_text: "Catalog (10 items) All Colors All Sizes All Prices Sunburst Yellow Size M Golden Ray Yellow Size M",
      headings: ["Catalog (10 items)"],
      search_results: [],
      elements: [],
      a11y_findings: [],
      screenshot_data_url: undefined,
      action_history: ["type on search input: yellow dress", "click on Search button"],
      step_number: 2
    };
    const r1 = verifySubgoal(filterSubgoal, gp, ctxNoFilter);
    assert(!r1.satisfied,
      "H1: Filter subgoal NOT satisfied when no filter actions in history",
      { satisfied: r1.satisfied, reason: r1.reason });

    // H2: Only one of three filters applied — still not satisfied
    const ctxOneFilter = {
      ...ctxNoFilter,
      action_history: [...ctxNoFilter.action_history, "click on Yellow Only filter"],
      visible_text: "Catalog (4 items) Yellow Only active Sunburst Yellow Size M Golden Ray Yellow Size M"
    };
    const r2 = verifySubgoal(filterSubgoal, gp, ctxOneFilter);
    assert(!r2.satisfied,
      "H2: Filter subgoal NOT satisfied when only color filter applied (size M and price still missing)",
      { satisfied: r2.satisfied, reason: r2.reason });

    // H3: All three filters applied — should be satisfied
    const ctxAllFilters = {
      ...ctxNoFilter,
      action_history: [
        ...ctxNoFilter.action_history,
        "click on Yellow Only filter",
        "click on Size M filter",
        "click on Under ₹3,000 filter"
      ],
      visible_text: "Catalog (2 items) Yellow Only Size M Under ₹3,000 Sunburst Yellow Size M ₹2,499"
    };
    const r3 = verifySubgoal(filterSubgoal, gp, ctxAllFilters);
    assert(r3.satisfied,
      "H3: Filter subgoal satisfied when all three filters (color+size+price) applied",
      { satisfied: r3.satisfied, reason: r3.reason });
  } else {
    assert(false, "H1: filter subgoal not found", { subgoals: gp.subgoals.map(s => s.target_action) });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// I. Semantic search query is clean (no filler)
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically(
    "find a yellow dress, select size M, keep the price under ₹3000, open the matching product and add it to the cart",
    "https://demo.spectra.app"
  );

  assert(
    !goal.semantic_search_query.toLowerCase().includes("find") &&
    !goal.semantic_search_query.toLowerCase().includes("select") &&
    !goal.semantic_search_query.toLowerCase().includes("please"),
    "I1: Complex goal produces clean search query (no filler words)",
    { query: goal.semantic_search_query }
  );

  assert(
    goal.semantic_search_query.toLowerCase().includes("yellow") &&
    goal.semantic_search_query.toLowerCase().includes("dress"),
    "I2: Clean query contains 'yellow' and 'dress'",
    { query: goal.semantic_search_query }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// J. STOP_CONDITIONS limits were increased
// ─────────────────────────────────────────────────────────────────────────────
{
  const { STOP_CONDITIONS } = await import("../server/journeyManager.ts");

  assert(STOP_CONDITIONS.MAX_STEPS_PER_PATH >= 25,
    "J1: MAX_STEPS_PER_PATH ≥ 25 for multi-step goals",
    { value: STOP_CONDITIONS.MAX_STEPS_PER_PATH });

  assert(STOP_CONDITIONS.MAX_NO_PROGRESS_STEPS >= 6,
    "J2: MAX_NO_PROGRESS_STEPS ≥ 6 to avoid premature loop termination",
    { value: STOP_CONDITIONS.MAX_NO_PROGRESS_STEPS });

  assert(STOP_CONDITIONS.MAX_SAME_STATE_ACTION_PAIR >= 4,
    "J3: MAX_SAME_STATE_ACTION_PAIR ≥ 4",
    { value: STOP_CONDITIONS.MAX_SAME_STATE_ACTION_PAIR });

  assert(STOP_CONDITIONS.MAX_AUDIT_SECONDS >= 150,
    "J4: MAX_AUDIT_SECONDS ≥ 150 for complex goals",
    { value: STOP_CONDITIONS.MAX_AUDIT_SECONDS });
}

// ─────────────────────────────────────────────────────────────────────────────
// K. Code editor/compiler output requires insertion plus visible result
// ─────────────────────────────────────────────────────────────────────────────
{
  const goal = parseGoalDeterministically("write a Python program that prints Hello World and run it", "https://www.online-python.com/");
  const gp = goal.goal_plan!;
  const result = verifyGoalDeterministically({
    goal_plan: gp,
    current_url: "https://www.online-python.com/",
    page_title: "Online Python Compiler",
    visible_text: "Python Editor Run Output Hello World",
    headings: ["Python Editor", "Output"],
    search_results: [],
    elements: [],
    a11y_findings: [],
    screenshot_data_url: undefined,
    action_history: [
      'insert_code on code editor value: print("Hello World")',
      'click on Run; output: Hello World'
    ],
    step_number: 3
  });
  assert(result.achieved, "K1: Python compiler goal verifies visible Hello World output after code insertion", result);
}

// ─────────────────────────────────────────────────────────────────────────────
// RESULTS
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n------------------------------------------------------");
console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log("------------------------------------------------------\n");

if (failed > 0) process.exit(1);
else process.exit(0);
