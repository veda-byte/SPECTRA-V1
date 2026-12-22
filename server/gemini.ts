/**
 * SPECTRA - Gemini 3.8 Flash Client
 * Structured reasoning, perception, goal parsing, and action selection.
 */
import { GoogleGenAI, Type } from "@google/genai";
import { DOMElementCandidate } from "./browser";
import { SemanticActionType, StructuredGoal } from "../src/types";
import { parseGoal, parseGoalDeterministically } from "./goalParser";
import { generateSearchQueryForState } from "./queryGenerator";

let geminiClient: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return geminiClient;
}

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

export interface ActionDecisionResponse {
  action_type: SemanticActionType;
  target: string;
  selector?: string;
  input_text?: string;
  option?: string;
  key?: string;
  value?: string | number;
  observed: string;
  reasoning: string;
  goal_reached: boolean;
  goal_evidence?: string;
  current_subgoal?: string;
  candidates: Array<{
    target_semantic: string;
    action_type: string;
    goal_relevance: number;
    novelty: number;
    estimated_success: number;
    unexplored_coverage: number;
  }>;
}

const VALID_ACTION_TYPES: SemanticActionType[] = [
  "navigate", "click", "type", "search", "select_option", "toggle", "set_value",
  "choose_date", "activate_tab", "focus_editor", "insert_code", "press_key",
  "scroll", "back", "wait", "verify"
];

/**
 * Entry point for Goal Parsing.
 * Uses Gemini structured generation (Tier 1) with deterministic fallback (Tier 2).
 */
export async function parseGoalWithGemini(
  rawGoal: string,
  entryUrl: string,
  maxSteps: number = 10,
  maxPaths: number = 3
): Promise<StructuredGoal> {
  return parseGoal(rawGoal, entryUrl, maxSteps, maxPaths);
}

export async function selectNextActionWithGemini(params: {
  structuredGoal: StructuredGoal;
  current_url: string;
  page_title: string;
  elements: DOMElementCandidate[];
  step_number: number;
  history: string[];
  current_subgoal?: string;
  screenshot_data_url?: string;
}): Promise<ActionDecisionResponse> {
  const { structuredGoal, current_url, page_title, elements, step_number, history, current_subgoal, screenshot_data_url } = params;
  const ai = getGemini();

  // Prepare a concise summary of visible interactive elements
  const elementsSummary = elements.slice(0, 25).map((el, i) => 
    `[${i+1}] ${el.tag.toUpperCase()} selector="${el.selector}" text="${el.text || el.accessibleName}" role="${el.role || ''}" widget="${el.widgetType || ''}" state="${el.state || ''}" value="${el.value || ''}" options="${(el.options || []).join(", ")}" bbox=(${el.bbox.x},${el.bbox.y},${el.bbox.width},${el.bbox.height})`
  ).join("\n");

  if (!ai) {
    return fallbackHeuristicAction(structuredGoal, current_url, page_title, elements, step_number, history, current_subgoal);
  }

  // Build subgoal context for prompt
  const goalPlan = structuredGoal.goal_plan;
  const subgoalContext = goalPlan?.subgoals ? 
    goalPlan.subgoals.map((sg, idx) => {
      const marker = sg.status === "COMPLETED" ? "✓" : sg.status === "IN_PROGRESS" ? "●" : "○";
      return `  ${marker} [${idx + 1}] ${sg.title} (${sg.status})`;
    }).join("\n") : "";

  try {
    const activeSubgoal = current_subgoal || structuredGoal.current_subgoal || "Explore interface";
    const prompt = `Current URL: ${current_url}
Page Title: ${page_title}
Step Number: ${step_number}

OVERALL USER GOAL: "${structuredGoal.raw_goal}"

GOAL MILESTONES:
${subgoalContext || `- Search and navigate to: ${structuredGoal.semantic_search_query}`}

CURRENT ACTIVE SUBGOAL (focus ALL actions on this):
"${activeSubgoal}"

Semantic Search Query for the active milestone: "${generateSearchQueryForState({ structuredGoal, currentUrl: current_url, pageTitle: page_title, activeSubgoal }).query}"
Attributes Required: ${JSON.stringify(structuredGoal.attributes)}
Constraints: ${JSON.stringify(structuredGoal.constraints)}

Recent Action History (last 5):
${JSON.stringify(history.slice(-5))}

Detected Interactive Page Elements (top 30):
${elementsSummary || "(No prominent interactive elements detected)"}
`;

    const content: any[] = [{ text: prompt }];
    if (screenshot_data_url) {
      const match = screenshot_data_url.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) content.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: content,
      config: {
        systemInstruction: `You are SPECTRA's Autonomous Black-Box UI Tester with milestone-aware action selection.

CORE RULES:
1. CURRENT SUBGOAL IS THE PRIMARY DRIVER: Always choose the action that best advances the CURRENT ACTIVE SUBGOAL, not a random goal-relevant action.
   - If current subgoal is "Search catalog": find and use the search input immediately.
   - If current subgoal is "Filter by size/color/price": find and click the matching filter button.
   - If current subgoal is "Open matching product": click the product card/title for the matching item.
   - If current subgoal is "Add to cart": find and click the "Add to Cart" / "Add to Bag" button.
   - If current subgoal is "Verify cart": look for cart confirmation text or navigate to cart.

2. SEARCH QUERY RULE: When typing in a search box, use ONLY the semantic search query (e.g. "${structuredGoal.semantic_search_query}"). NEVER use conversational filler.

3. SELECTOR PRIORITY: Always include a CSS selector when you can identify one from the element list.

4. GOAL_REACHED RULE: 
   - Do NOT mark goal_reached=true just because search results appeared.
   - For PURCHASE goals: goal is reached ONLY when item is in cart and cart is visible.
   - For FIND goals: goal is reached when matching result is visibly present.
   - For OPEN goals: goal is reached when target page/detail is open.

5. ANTI-SCROLL RULE: Prefer meaningful actions (click, type, filter) over scrolling whenever a relevant element is visible.

6. BREADTH OVER DEPTH: If the same action failed before (in action history), try a different element.

Action types: "navigate", "click", "type", "search", "select_option", "toggle", "set_value", "choose_date", "activate_tab", "focus_editor", "insert_code", "press_key", "scroll", "back", "wait", "verify".
Use "insert_code" for code editors and contenteditable regions; use "select_option", "toggle", "set_value", "choose_date", and "activate_tab" for their corresponding semantic widgets. Use "press_key" for submit/run/keyboard-only controls.
Always use DOM/accessibility evidence together with the screenshot when choosing a target.
Return strict JSON.
Return strict JSON.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            action_type: { type: Type.STRING },
            target: { type: Type.STRING },
            selector: { type: Type.STRING },
            input_text: { type: Type.STRING },
            option: { type: Type.STRING },
            key: { type: Type.STRING },
            value: { type: Type.STRING },
            observed: { type: Type.STRING },
            reasoning: { type: Type.STRING },
            current_subgoal: { type: Type.STRING },
            goal_reached: { type: Type.BOOLEAN },
            goal_evidence: { type: Type.STRING },
            candidates: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  target_semantic: { type: Type.STRING },
                  action_type: { type: Type.STRING },
                  goal_relevance: { type: Type.NUMBER },
                  novelty: { type: Type.NUMBER },
                  estimated_success: { type: Type.NUMBER },
                  unexplored_coverage: { type: Type.NUMBER }
                },
                required: ["target_semantic", "action_type", "goal_relevance", "novelty", "estimated_success", "unexplored_coverage"]
              }
            }
          },
          required: ["action_type", "target", "observed", "reasoning", "goal_reached"]
        }
      }
    });

    const parsed = JSON.parse(response.text?.trim() || "{}");
    const action_type: SemanticActionType = VALID_ACTION_TYPES.includes(parsed.action_type) ? parsed.action_type : "click";

    // Double-check input_text to ensure no conversational filler slipped through
    let inputText = parsed.input_text;
    if (action_type === "type" || action_type === "search") {
      const generated = generateSearchQueryForState({
        structuredGoal,
        currentUrl: current_url,
        pageTitle: page_title,
        activeSubgoal: current_subgoal
      });
      // If the model returned conversational filler in input_text, replace with generated semantic query
      if (!inputText || /\b(try|find|look|want|please|help|can you)\b/i.test(inputText)) {
        inputText = generated.query;
      }
    }

    return {
      action_type,
      target: parsed.target || "Interactive element",
      selector: parsed.selector,
      input_text: inputText,
      option: parsed.option,
      key: parsed.key,
      value: parsed.value,
      observed: parsed.observed || `Viewing ${page_title}`,
      reasoning: parsed.reasoning || `Exploring page matching "${structuredGoal.raw_goal}"`,
      current_subgoal: parsed.current_subgoal || current_subgoal || structuredGoal.current_subgoal,
      goal_reached: Boolean(parsed.goal_reached),
      goal_evidence: parsed.goal_evidence,
      candidates: Array.isArray(parsed.candidates) ? parsed.candidates : []
    };
  } catch (err) {
    console.warn("Gemini action selector failed, using heuristic fallback:", err);
    return fallbackHeuristicAction(structuredGoal, current_url, page_title, elements, step_number, history, current_subgoal);
  }
}

function fallbackHeuristicAction(
  structuredGoal: StructuredGoal,
  url: string,
  title: string,
  elements: DOMElementCandidate[],
  step: number,
  history: string[],
  currentSubgoal?: string
): ActionDecisionResponse {
  const queryInfo = generateSearchQueryForState({ structuredGoal, currentUrl: url, pageTitle: title, activeSubgoal: currentSubgoal });
  const targetKeywords = structuredGoal.target_keywords || [];
  const subgoalLower = (currentSubgoal || "").toLowerCase();
  const color = structuredGoal.attributes?.color?.toLowerCase();
  const size = structuredGoal.attributes?.size?.toUpperCase();
  const maxPrice = structuredGoal.constraints?.max_price;
  const category = structuredGoal.category?.toLowerCase();

  // Helper: find element by text/selector keywords, with history deduplication
  function findEl(keywords: string[], exclude: string[] = [], notInHistory = false): DOMElementCandidate | undefined {
    return elements.find(el => {
      const txt = `${el.text || ''} ${el.accessibleName || ''} ${el.selector || ''}`.toLowerCase();
      const matches = keywords.some(kw => kw && txt.includes(kw.toLowerCase()));
      const excluded = exclude.some(ex => ex && txt.includes(ex.toLowerCase()));
      const inHistory = notInHistory && history.some(h => h.toLowerCase().includes((el.text || el.selector || "").toLowerCase().slice(0, 20)));
      return matches && !excluded && !inHistory;
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 1: SUBGOAL-DIRECTED (highest priority — always check current milestone first)
  // ─────────────────────────────────────────────────────────────────────────

  // A. ADD TO CART / BAG subgoal
  if (subgoalLower.includes("add") || subgoalLower.includes("cart") || subgoalLower.includes("bag")) {
    // First look inside modal (product detail modal) if open
    const modalCartBtn = findEl(["modal-add-cart-btn", "addcurrentmodaltocart", "add to bag", "add to cart"]);
    const regularCartBtn = findEl(["add to bag", "add to cart", "add-to-cart", "addtocart"], ["search", "address"]);
    const cartEl = modalCartBtn || regularCartBtn;
    if (cartEl) {
      return mkAction("click", cartEl, `Add to cart: "${cartEl.text || cartEl.accessibleName}"`, currentSubgoal || "Add product to cart", false);
    }
    // If no direct button, look for product card that needs to be opened first
    const productCard = findEl([color || "", category || "dress", "view-btn", "Details"], ["cart", "search", "filter"], true);
    if (productCard) {
      return mkAction("click", productCard, `Opening product to access Add to Cart`, currentSubgoal || "Open product to add to cart", false);
    }
  }

  // B. VERIFY CART / CHECKOUT subgoal
  if (subgoalLower.includes("verify") || subgoalLower.includes("checkout") || subgoalLower.includes("order summary")) {
    const cartBtn = findEl(["open-cart-btn", "cart", "bag", "proceed to checkout", "checkout"]);
    if (cartBtn) {
      return mkAction("click", cartBtn, `Opening cart to verify order`, currentSubgoal || "Verify cart", false);
    }
  }

  // C. FILTER subgoal — apply color, size, price filters in order
  if (subgoalLower.includes("filter") || subgoalLower.includes("apply")) {
    // Try color filter first
    if (color) {
      const colorFilter = findEl([`${color} only`, `filter-${color}`, color], ["search", "product-title", "product-price"], true);
      if (colorFilter) {
        return mkAction("click", colorFilter, `Applying color filter: ${color}`, currentSubgoal || `Filter by ${color}`, false);
      }
    }
    // Then size filter
    if (size) {
      const sizeFilter = findEl([`size ${size.toLowerCase()}`, `size-${size.toLowerCase()}`, `filter-size-${size.toLowerCase()}`, size], ["search", "product-title"], true);
      if (sizeFilter) {
        return mkAction("click", sizeFilter, `Applying size filter: ${size}`, currentSubgoal || `Filter by size ${size}`, false);
      }
    }
    // Then price filter
    if (maxPrice) {
      const priceFilter = findEl([String(maxPrice), `filter-price-${maxPrice}`, "under", "price"], ["product-price", "search"], true);
      if (priceFilter) {
        return mkAction("click", priceFilter, `Applying price filter: under ${maxPrice}`, currentSubgoal || `Filter by price`, false);
      }
    }
  }

  // D. OPEN / SELECT product subgoal
  if (subgoalLower.includes("open") || subgoalLower.includes("select") || subgoalLower.includes("detail") || subgoalLower.includes("product")) {
    // Prefer product that matches color and category
    const specificProduct = elements.find(el => {
      const txt = `${el.text || ''} ${el.accessibleName || ''} ${el.selector || ''}`.toLowerCase();
      const hasColor = color ? txt.includes(color) : true;
      const hasCat = category ? txt.includes(category) : true;
      const isCard = txt.includes("view-btn") || txt.includes("detail") || txt.includes("title-") || el.tag === "h3" || el.tag === "button";
      return (hasColor || hasCat) && isCard && !txt.includes("cart") && !txt.includes("search");
    });
    if (specificProduct) {
      return mkAction("click", specificProduct, `Opening product: "${specificProduct.text?.slice(0, 40)}"`, currentSubgoal || "Open matching product", false);
    }
  }

  // Rich controls are resolved semantically before generic keyword fallback.
  const editor = elements.find(el => el.widgetType === "code_editor" || el.isContentEditable);
  const codeInserted = history.some(entry => /insert_code/i.test(entry));
  if (codeInserted) {
    const runControl = findEl(["run", "execute", "compile"]);
    if (runControl) {
      return mkAction("click", runControl, `Running the inserted program via "${runControl.text || runControl.accessibleName}"`, currentSubgoal || "Run program", false);
    }
    return {
      ...mkAction("press_key", editor || elements[0] || ({ selector: "", text: "Run", accessibleName: "Run" } as DOMElementCandidate), "Submitting the program with the keyboard", currentSubgoal || "Run program", false),
      key: "ControlOrMeta+Enter"
    };
  }
  if (editor && /code|program|write|edit|editor|python|javascript|html/i.test(subgoalLower)) {
    return {
      ...mkAction("insert_code", editor, `Inserting code into ${editor.accessibleName || editor.widgetType || "editor"}`, currentSubgoal || "Edit code", false),
      input_text: extractCodeFromGoal(structuredGoal.raw_goal)
    };
  }
  const dropdown = elements.find(el => el.widgetType === "dropdown" && (el.options?.length || 0) > 0);
  if (dropdown && /select|choose|language|mode|option/i.test(subgoalLower)) {
    const option = (dropdown.options || []).find(option => subgoalLower.includes(option.toLowerCase())) || dropdown.options?.[0];
    return { ...mkAction("select_option", dropdown, `Selecting option "${option || "available"}"`, currentSubgoal || "Select option", false), option };
  }
  const tab = elements.find(el => el.widgetType === "tab" && !history.some(h => h.toLowerCase().includes((el.text || "").toLowerCase())));
  if (tab && /tab|view|panel|editor/i.test(subgoalLower)) return mkAction("activate_tab", tab, `Activating tab "${tab.text || tab.accessibleName}"`, currentSubgoal || "Activate tab", false);

  // E. SEARCH subgoal
  const hasSearched = history.some(h => h.toLowerCase().includes("type") || h.toLowerCase().includes("search for"));
  if (!hasSearched && (subgoalLower.includes("search") || step <= 2)) {
    const searchInput = elements.find(el =>
      el.tag === "input" && (
        el.role === "searchbox" ||
        el.accessibleName?.toLowerCase().includes("search") ||
        el.selector.toLowerCase().includes("search") ||
        el.selector.toLowerCase().includes("twotabsearchtextbox")
      )
    );
    if (searchInput) {
      return {
        action_type: "type",
        target: `Search input (${searchInput.accessibleName || searchInput.selector})`,
        selector: searchInput.selector,
        input_text: queryInfo.query,
        observed: `Search input available on "${title}"`,
        reasoning: `Searching for "${queryInfo.query}" to start goal execution.`,
        current_subgoal: `Search catalog for "${queryInfo.query}"`,
        goal_reached: false,
        candidates: [{ target_semantic: `Search: ${queryInfo.query}`, action_type: "type", goal_relevance: 0.98, novelty: 0.95, estimated_success: 0.95, unexplored_coverage: 0.9 }]
      };
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2: GENERIC KEYWORD-SCORED ELEMENT SELECTION (fallback)
  // ─────────────────────────────────────────────────────────────────────────

  // After typing, click search submit
  if (hasSearched) {
    const submitBtn = elements.find(el => {
      const txt = `${el.text || ''} ${el.accessibleName || ''}`.toLowerCase();
      return (txt.includes("search") && el.tag === "button") || el.selector.includes("search-submit") || el.selector.includes("search-btn");
    });
    if (submitBtn) {
      return mkAction("click", submitBtn, `Submitting search`, "Submit search query", false);
    }
  }

  // Keyword-score all elements
  let bestEl: DOMElementCandidate | null = null;
  let bestScore = -1;

  for (const el of elements) {
    const combined = `${el.text} ${el.accessibleName || ''}`.toLowerCase();
    let score = 0;
    for (const w of targetKeywords) { if (combined.includes(w)) score += 2; }
    if (color && combined.includes(color)) score += 4;
    if (size && combined.includes(size.toLowerCase())) score += 3;
    if (category && combined.includes(category)) score += 2;
    // Penalize already-visited
    if (history.some(h => h.toLowerCase().includes(combined.slice(0, 15)))) score -= 3;
    if (score > bestScore) { bestScore = score; bestEl = el; }
  }

  if (bestEl && bestScore > 0) {
    return mkAction("click", bestEl, `Clicking "${bestEl.text || bestEl.accessibleName}" (score: ${bestScore})`, currentSubgoal || "Advance toward goal", false);
  }

  // Scroll as last resort
  return {
    action_type: "scroll",
    target: "Page content",
    observed: `On "${title}" — ${elements.length} interactive elements visible`,
    reasoning: `Scrolling to reveal more content and potential matches for "${queryInfo.query}".`,
    current_subgoal: currentSubgoal || `Discover elements for ${structuredGoal.category}`,
    goal_reached: false,
    candidates: [{ target_semantic: "Scroll page", action_type: "scroll", goal_relevance: 0.4, novelty: 0.6, estimated_success: 0.5, unexplored_coverage: 0.9 }]
  };
}

function mkAction(
  type: SemanticActionType,
  el: DOMElementCandidate,
  observed: string,
  subgoal: string,
  goalReached: boolean
): ActionDecisionResponse {
  return {
    action_type: type,
    target: el.text || el.accessibleName || el.selector,
    selector: el.selector,
    observed,
    reasoning: `Advancing subgoal: "${subgoal}"`,
    current_subgoal: subgoal,
    goal_reached: goalReached,
    candidates: [{ target_semantic: el.text || el.selector, action_type: type, goal_relevance: 0.9, novelty: 0.8, estimated_success: 0.85, unexplored_coverage: 0.75 }]
  };
}

function extractCodeFromGoal(goal: string): string {
  const quoted = goal.match(/[`"]([\s\S]*?)[`"]/)?.[1];
  if (quoted && /print|def |import |console\.|<\w+/i.test(quoted)) return quoted;
  if (/python/i.test(goal) && /hello world/i.test(goal)) return 'print("Hello World")';
  return "";
}

export async function auditUXStepWithGemini(
  stepNumber: number,
  url: string,
  viewSummary: string,
  actionTaken: string,
  reasoning: string
) {
  const ai = getGemini();
  if (!ai) return [];

  try {
    const prompt = `Step: ${stepNumber}\nURL: ${url}\nView: ${viewSummary}\nAction: ${actionTaken}\nReasoning: ${reasoning}`;
    const res = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: `You are SPECTRA's Black-Box UX Auditor. Identify visual hierarchy flaws, misleading affordances, high cognitive load, or discoverability barriers on the audited page. Every finding must be categorized explicitly as "AI_INFERRED" or "OBSERVED". Return strict JSON.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                  confidence: { type: Type.NUMBER }
                },
                required: ["id", "category", "severity", "title", "description", "recommendation"]
              }
            }
          }
        }
      }
    });

    const parsed = JSON.parse(res.text?.trim() || "{}");
    return parsed.findings || [];
  } catch (e) {
    return [];
  }
}
