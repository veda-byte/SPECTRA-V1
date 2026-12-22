/**
 * SPECTRA - Semantic Goal Parser & Task Structuring Engine
 * Converts natural-language user goals into structured objectives,
 * extracts attributes (color, size, price, category), eliminates conversational filler,
 * and derives meaningful website search queries without raw-text leakage.
 */

import { GoogleGenAI, Type } from "@google/genai";
import { StructuredGoal, GoalIntent, GoalPlan, GoalIntentType, CompletionLevel, Subgoal } from "../src/types";

/**
 * Deterministically generates an ordered sequence of semantic subgoals for a GoalPlan.
 */
export function generateDeterministicSubgoals(
  intentType: GoalIntentType,
  entity: string,
  semanticSearchQuery: string,
  attributes: { color?: string; size?: string; [key: string]: any } = {},
  constraints: { max_price?: number; currency?: string; [key: string]: any } = {}
): Subgoal[] {
  const subgoals: Subgoal[] = [];
  let index = 0;

  if (intentType === "PURCHASE") {
    // 1. Search catalog for product
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Search catalog for "${semanticSearchQuery || entity}"`,
      description: `Locate search input and execute query "${semanticSearchQuery || entity}"`,
      status: "IN_PROGRESS",
      verification_criteria: `Catalog search query executed or product list displayed`,
      target_action: "search"
    });

    // 2. Filter & apply constraints (if color, size, or price specified)
    const filterParts: string[] = [];
    if (attributes.color) filterParts.push(`Color: ${attributes.color}`);
    if (attributes.size) filterParts.push(`Size: ${attributes.size}`);
    if (constraints.max_price) filterParts.push(`Price under ${constraints.currency || '₹'}${constraints.max_price}`);

    if (filterParts.length > 0) {
      subgoals.push({
        id: `sg_${++index}`,
        index: index - 1,
        title: `Filter catalog (${filterParts.join(", ")})`,
        description: `Apply facet filters for ${filterParts.join(" and ")} to isolate matching items`,
        status: "PENDING",
        verification_criteria: `Facet filters active or visible products satisfy ${filterParts.join(", ")}`,
        target_action: "filter"
      });
    }

    // 3. Open matching product
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Open matching ${entity || "product"} details`,
      description: `Select and open product card for matching ${entity || "product"} to view details`,
      status: "PENDING",
      verification_criteria: `Product detail modal or product page is active for ${entity}`,
      target_action: "click_product"
    });

    // 4. Select options & add to cart
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Add ${entity || "item"} to cart${attributes.size ? ` (Size ${attributes.size})` : ""}`,
      description: `Select size ${attributes.size || ""} if needed and click "Add to Cart" or "Add to Bag"`,
      status: "PENDING",
      verification_criteria: `Item added confirmation, cart count incremented, or cart drawer opened`,
      target_action: "add_to_cart"
    });

    // 5. Verify cart
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Verify cart contents & order summary`,
      description: `Inspect cart or order bag to confirm ${entity || "product"} is present with chosen options`,
      status: "PENDING",
      verification_criteria: `Cart view shows ${entity}${attributes.size ? ` (Size ${attributes.size})` : ""}`,
      target_action: "verify_cart"
    });
  } else if (intentType === "FIND" || intentType === "SEARCH") {
    // 1. Search
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Search for "${semanticSearchQuery || entity}"`,
      description: `Locate search input and submit query "${semanticSearchQuery || entity}"`,
      status: "IN_PROGRESS",
      verification_criteria: `Search input submitted or results page displayed`,
      target_action: "search"
    });

    // 2. Visibly verify matching result (Terminates immediately when visibly verified!)
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Visibly verify matching result for "${entity}"`,
      description: `Confirm relevant result or heading containing "${entity}" is visibly present in catalog/search`,
      status: "PENDING",
      verification_criteria: `Relevant search result or heading contains "${entity}" visibly on page`,
      target_action: "visibly_verify"
    });
  } else if (intentType === "OPEN" || intentType === "VIEW") {
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Search for "${semanticSearchQuery || entity}"`,
      description: `Submit search query "${semanticSearchQuery || entity}"`,
      status: "IN_PROGRESS",
      verification_criteria: `Search results loaded`,
      target_action: "search"
    });

    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Locate matching "${entity}" in search results`,
      description: `Find candidate element matching "${entity}" in results list`,
      status: "PENDING",
      verification_criteria: `Candidate element matching "${entity}" located`,
      target_action: "click_product"
    });

    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Open and verify ${entity} detail/media view`,
      description: `Click candidate and confirm detail/media view is open and active`,
      status: "PENDING",
      verification_criteria: `Detail page, watch page, or media player active for "${entity}"`,
      target_action: "open"
    });
  } else if (intentType === "NAVIGATE") {
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Locate navigation for "${entity}"`,
      description: `Locate navigation menu link, tab, or search for "${entity}"`,
      status: "IN_PROGRESS",
      verification_criteria: `Navigation link or menu item located`,
      target_action: "navigate"
    });

    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Navigate to and verify "${entity}" view`,
      description: `Navigate to target section and verify target view for "${entity}" is active`,
      status: "PENDING",
      verification_criteria: `URL or page title contains "${entity}"`,
      target_action: "open"
    });
  } else {
    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Locate interface element for "${entity}"`,
      description: `Navigate towards "${entity}"`,
      status: "IN_PROGRESS",
      verification_criteria: `Interactive target located`,
      target_action: "search"
    });

    subgoals.push({
      id: `sg_${++index}`,
      index: index - 1,
      title: `Verify target state for "${entity}"`,
      description: `Confirm success criteria satisfied for "${entity}"`,
      status: "PENDING",
      verification_criteria: `Target state reached`,
      target_action: "verify"
    });
  }

  return subgoals;
}

// Conversational filler phrases that should NEVER be part of website search queries
export const CONVERSATIONAL_FILLERS = [
  "try to find",
  "try to look for",
  "try to search",
  "try finding",
  "try searching",
  "try find",
  "try to get",
  "try get",
  "try",
  "find where i can",
  "find how to",
  "find the",
  "find a",
  "find an",
  "find",
  "look for a",
  "look for an",
  "look for the",
  "look for",
  "looking for",
  "search for a",
  "search for an",
  "search for the",
  "search for",
  "i want to find",
  "i want to buy",
  "i want to see",
  "i want a",
  "i want",
  "please help me find",
  "please show me",
  "please find",
  "please search",
  "please",
  "can you find",
  "can you show",
  "can you search",
  "can you",
  "help me find",
  "help me get",
  "help me",
  "show me where to",
  "show me the",
  "show me a",
  "show me",
  "locate the",
  "locate a",
  "locate",
  "navigate to the",
  "navigate to",
  "go to the",
  "go to",
  "where can i find",
  "where to find",
  "where is the",
  "where is",
  "how to find",
  "check if there is",
  "check if",
  "see if there is",
  "see if",
  "get me a",
  "get me",
  "get a",
  "buy a",
  "buy",
  "purchase a",
  "purchase",
  "open the",
  "open a",
  "open",
  "play the",
  "play a",
  "play",
  "watch the",
  "watch a",
  "watch"
];

/**
 * Deterministic Semantic Parser
 * Used as a zero-dependency fallback and unit-testable baseline.
 */
export function parseGoalDeterministically(
  rawGoal: string,
  entryUrl: string,
  maxSteps: number = 10,
  maxPaths: number = 3
): StructuredGoal {
  const goalTrimmed = rawGoal.trim();
  const lower = goalTrimmed.toLowerCase();

  // 1. Detect Intent Type & Completion Level
  let intentType: GoalIntentType = "FIND";
  let completionLevel: CompletionLevel = "SEARCH_RESULTS_FOUND";
  let intent: GoalIntent = "information_retrieval";

  if (/\b(checkout|buy|purchase|add to cart|add.+to.+cart|order)\b/i.test(lower) ||
      /\bto\s+(the\s+)?cart\b/i.test(lower) ||
      /\bto\s+(the\s+)?bag\b/i.test(lower)) {
    intentType = "PURCHASE";
    completionLevel = "PURCHASE_READY";
    intent = "product_search_and_checkout";
  } else if (/\b(open|launch)\b/i.test(lower)) {
    intentType = "OPEN";
    completionLevel = "TARGET_OPENED";
    intent = "information_retrieval";
  } else if (/\b(play|watch|listen to)\b/i.test(lower)) {
    intentType = "VIEW";
    completionLevel = "TARGET_OPENED";
    intent = "information_retrieval";
  } else if (/\b(view|see|inspect|read)\b/i.test(lower)) {
    intentType = "VIEW";
    completionLevel = "TARGET_OPENED";
    intent = "information_retrieval";
  } else if (/\b(book|reserve)\b/i.test(lower)) {
    intentType = "BOOK";
    completionLevel = "FORM_COMPLETED";
    intent = "account_action";
  } else if (/\b(fill|submit|register|sign up|complete form)\b/i.test(lower)) {
    intentType = "COMPLETE_FORM";
    completionLevel = "FORM_COMPLETED";
    intent = "account_action";
  } else if (/\b(docs|documentation|guide|manual|reference|api)\b/i.test(lower)) {
    intentType = "NAVIGATE";
    completionLevel = "NAVIGATION_REACHED";
    intent = "documentation_discovery";
  } else if (/\b(contact\s+page|contact\s+us|\bcontact\b|about\s+us|careers?|privacy|terms|faq|help\s+center|help\s+page|support\s+page)\b/i.test(lower)) {
    intentType = "NAVIGATE";
    completionLevel = "NAVIGATION_REACHED";
    intent = "page_discovery";
  } else if (/\b(download|install|installer|setup|release|version)\b/i.test(lower)) {
    intentType = "NAVIGATE";
    completionLevel = "NAVIGATION_REACHED";
    intent = "download_discovery";
  } else if (/\b(go to|navigate to|visit)\b/i.test(lower)) {
    intentType = "NAVIGATE";
    completionLevel = "NAVIGATION_REACHED";
    intent = "page_discovery";
  } else if (/\b(search|lookup|query)\b/i.test(lower)) {
    intentType = "SEARCH";
    completionLevel = "SEARCH_RESULTS_FOUND";
    intent = "information_retrieval";
  } else if (/\b(find|locate|discover|where is)\b/i.test(lower)) {
    intentType = "FIND";
    completionLevel = "SEARCH_RESULTS_FOUND";
    intent = "information_retrieval";
  }

  // 2. Extract Color
  let color: string | undefined;
  const colorMatch = lower.match(/\b(yellow|blue|red|green|black|white|pink|purple|orange|grey|gray|brown|navy|beige|teal|maroon|gold|silver)\b/i);
  if (colorMatch) {
    color = colorMatch[1].toLowerCase();
  }

  // 3. Extract Size
  let size: string | undefined;
  const sizeMatch = lower.match(/\b(?:size|in\s+size|size\s*:)\s*([a-z0-9]+)\b/i) ||
                    lower.match(/\b(?:size)\s+([xs|s|m|l|xl|xxl]+)\b/i);
  if (sizeMatch && sizeMatch[1].toLowerCase() !== "and" && sizeMatch[1].toLowerCase() !== "under") {
    size = sizeMatch[1].toUpperCase();
  } else {
    if (/\bsize\b/i.test(lower)) {
      const standalone = lower.match(/\b(xxl|xl|xs|[smlx])\b/i);
      if (standalone) size = standalone[1].toUpperCase();
    }
  }

  // 4. Extract Price Constraints
  let maxPrice: number | undefined;
  let currency: string | undefined;
  const priceMatch = lower.match(/(?:under|below|less\s+than|<=?|max(?:imum)?\s*(?:price)?)\s*([₹$€£]|inr|rs\.?|usd)?\s*([0-9,]+)/i);
  if (priceMatch) {
    currency = priceMatch[1] ? priceMatch[1].trim() : (lower.includes("₹") || lower.includes("rs") || lower.includes("inr") ? "₹" : "$");
    const num = parseInt(priceMatch[2].replace(/,/g, ""), 10);
    if (!isNaN(num)) maxPrice = num;
  }

  // 5. Extract Checkout Constraints
  let checkoutType: "guest" | "authenticated" | "any" = "any";
  if (/\b(guest\s+checkout|as\s+(?:a\s+)?guest|without\s+login|without\s+account)\b/i.test(lower)) {
    checkoutType = "guest";
  } else if (/\b(login|sign\s*in|account)\b/i.test(lower)) {
    checkoutType = "authenticated";
  }

  // 6. Extract Entity & Category
  let entity = "";
  // Strip conversational fillers from start
  let stripped = lower;
  for (const filler of CONVERSATIONAL_FILLERS) {
    if (stripped.startsWith(filler + " ")) {
      stripped = stripped.slice(filler.length).trim();
    }
  }

  // Remove trailing constraint clauses to get core entity (e.g. "in size M under ₹3000")
  const baseEntity = stripped
    // Remove everything after constraint phrases
    .replace(/\s*,?\s*(select|choose|pick|apply|keep|set)\s+size.*$/i, "")
    .replace(/\s*,?\s*(open|click|view|check)\s+the\s+(matching|product).*$/i, "")
    .replace(/\s*,?\s*and\s+(add|put)\s+(it\s+)?(to|in)\s+(the\s+)?(cart|bag|basket).*$/i, "")
    .replace(/\s+(?:under|below|less than|for|at)\s+[0-9₹$€£,\s\w]+$/i, "")
    .replace(/\s+(?:in\s+size|size)\s+[a-z0-9]+\b/i, "")
    .replace(/\s+and\s+reach\s+checkout.*$/i, "")
    .replace(/\s+and\s+add\s+to\s+cart.*$/i, "")
    // Remove remaining comma-separated clauses
    .replace(/,.*$/i, "")
    .trim();

  entity = baseEntity || goalTrimmed;

  let category = entity;
  if (/\b(dress|dresses)\b/i.test(lower)) {
    category = "dress";
  } else if (/\b(running\s+shoe|running\s+shoes)\b/i.test(lower)) {
    category = "running shoe";
  } else if (/\b(shoe|shoes|sneaker|sneakers|footwear)\b/i.test(lower)) {
    category = "shoes";
  }

  // 7. Derive Clean Semantic Search Query
  let semanticSearchQuery = entity;
  if (color && !entity.toLowerCase().includes(color)) {
    semanticSearchQuery = `${color} ${entity}`;
  }
  // Remove non-alphanumeric
  semanticSearchQuery = semanticSearchQuery.replace(/[^a-zA-Z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();

  // 8. Formulate Required Actions and Verification Conditions
  const requiredActions: string[] = [];
  const verificationConditions: string[] = [];

  if (intentType === "FIND" || intentType === "SEARCH") {
    requiredActions.push("search");
    verificationConditions.push(`relevant ${entity} result is visibly present`);
  } else if (intentType === "OPEN" || intentType === "VIEW") {
    requiredActions.push("search");
    requiredActions.push("open_result");
    verificationConditions.push(`${entity} page or media view is open`);
  } else if (intentType === "PURCHASE") {
    requiredActions.push("search");
    if (color || size || maxPrice) requiredActions.push("filter/apply_constraints");
    requiredActions.push("select_product");
    requiredActions.push("add_to_cart_or_purchase");
    verificationConditions.push(`Item matching ${entity}${size ? ` size ${size}` : ""}${color ? ` in ${color}` : ""} added to cart or checkout stage reached`);
  } else if (intentType === "NAVIGATE") {
    requiredActions.push(`navigate_to_${entity.replace(/\s+/g, '_')}`);
    verificationConditions.push(`${entity} page is open and active`);
  } else {
    requiredActions.push("search_or_navigate");
    verificationConditions.push(`Target view for ${entity} reached`);
  }

  const attributes: Record<string, any> = {
    ...(color ? { color } : {}),
    ...(size ? { size } : {})
  };

  const constraints: Record<string, any> = {
    ...(maxPrice ? { max_price: maxPrice, currency } : {}),
    checkout_type: checkoutType,
    safe_interaction_only: true
  };

  const subgoals = generateDeterministicSubgoals(
    intentType,
    entity,
    semanticSearchQuery,
    attributes,
    constraints
  );

  const goalPlan: GoalPlan = {
    intent_type: intentType,
    entity,
    semantic_search_query: semanticSearchQuery,
    attributes,
    constraints,
    subgoals,
    current_subgoal_index: 0,
    required_actions: requiredActions,
    completion_level: completionLevel,
    verification_conditions: verificationConditions
  };

  const targetKeywords: string[] = Array.from(new Set([
    ...semanticSearchQuery.toLowerCase().split(/\s+/),
    ...(color ? [color] : []),
    ...(size ? [size.toLowerCase()] : []),
    ...(category ? category.toLowerCase().split(/\s+/) : [])
  ])).filter(k => k.length > 1);

  return {
    raw_goal: goalTrimmed,
    entry_url: entryUrl,
    intent,
    category,
    attributes: {
      color,
      size,
      keywords: targetKeywords
    },
    constraints,
    required_actions: requiredActions,
    success_conditions: verificationConditions,
    semantic_search_query: semanticSearchQuery,
    alternative_queries: size ? [`${semanticSearchQuery} size ${size}`] : [semanticSearchQuery],
    current_subgoal: subgoals[0]?.title || requiredActions[0] || `Search for ${semanticSearchQuery}`,
    max_steps: maxSteps,
    max_paths: maxPaths,
    exploration_enabled: true,
    target_keywords: targetKeywords,
    goal_plan: goalPlan,
    completion_level: completionLevel,
    verification_conditions: verificationConditions
  };
}

/**
 * Full Goal Parser with Gemini 3.8 Flash (Tier 1) and Deterministic Fallback (Tier 2).
 */
export async function parseGoal(
  rawGoal: string,
  entryUrl: string,
  maxSteps: number = 10,
  maxPaths: number = 3
): Promise<StructuredGoal> {
  const fallback = parseGoalDeterministically(rawGoal, entryUrl, maxSteps, maxPaths);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fallback;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });
    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";

    const prompt = `User Testing Goal: "${rawGoal}"
Target Website URL: "${entryUrl}"

Parse this goal into structured task requirements and a GoalPlan.
CRITICAL INSTRUCTION FOR SEARCH QUERY & INTENT:
1. Identify intent_type: SEARCH | FIND | VIEW | OPEN | PURCHASE | BOOK | COMPLETE_FORM | NAVIGATE | OTHER
   - "find Naatu Naatu song" -> intent_type: "FIND", completion_level: "SEARCH_RESULTS_FOUND", required_actions: ["search"], verification_conditions: ["relevant Naatu Naatu result is visibly present"]
   - "open Naatu Naatu song" -> intent_type: "OPEN", completion_level: "TARGET_OPENED", required_actions: ["search", "open_result"], verification_conditions: ["Naatu Naatu video page is open"]
   - "purchase a yellow dress in size M under ₹3000" -> intent_type: "PURCHASE", completion_level: "PURCHASE_READY", attributes: {color: "yellow", size: "M"}, constraints: {max_price: 3000}, required_actions: ["search", "filter/apply_constraints", "select_product", "add_to_cart_or_purchase"]
2. Do NOT use conversational filler in semantic_search_query (e.g. "try", "find", "look for", "I want", "please", "open", "buy").
3. The semantic_search_query must contain ONLY the core product/entity and essential attributes (e.g. "Naatu Naatu song" or "yellow dress" or "running shoe").`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: `You are SPECTRA's Semantic Goal Parser engine.
Convert natural language testing goals into structured objectives and a GoalPlan without conversational filler.
Return strict JSON adhering to the schema.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent_type: {
              type: Type.STRING,
              enum: ["SEARCH", "FIND", "VIEW", "OPEN", "PURCHASE", "BOOK", "COMPLETE_FORM", "NAVIGATE", "OTHER"]
            },
            entity: { type: Type.STRING, description: "Core target entity or subject, e.g. Naatu Naatu song, yellow dress" },
            category: { type: Type.STRING, description: "Core product or entity category, e.g. dress, running shoe, documentation" },
            completion_level: {
              type: Type.STRING,
              enum: [
                "SEARCH_RESULTS_FOUND",
                "TARGET_OPENED",
                "CONSTRAINTS_SATISFIED",
                "CART_ITEM_ADDED",
                "PURCHASE_READY",
                "PURCHASE_COMPLETED",
                "NAVIGATION_REACHED",
                "FORM_COMPLETED",
                "UNKNOWN"
              ]
            },
            attributes: {
              type: Type.OBJECT,
              properties: {
                color: { type: Type.STRING },
                size: { type: Type.STRING },
                brand: { type: Type.STRING }
              }
            },
            constraints: {
              type: Type.OBJECT,
              properties: {
                max_price: { type: Type.NUMBER },
                currency: { type: Type.STRING },
                checkout_type: { type: Type.STRING, description: "guest, authenticated, or any" }
              }
            },
            required_actions: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            subgoals: {
              type: Type.ARRAY,
              description: "Ordered sequence of semantic subgoals to execute sequentially",
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  verification_criteria: { type: Type.STRING },
                  target_action: { type: Type.STRING }
                },
                required: ["title", "description", "verification_criteria", "target_action"]
              }
            },
            verification_conditions: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            semantic_search_query: {
              type: Type.STRING,
              description: "Clean website search query WITHOUT conversational filler. E.g. 'Naatu Naatu song' or 'yellow dress'"
            },
            alternative_queries: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["intent_type", "entity", "completion_level", "verification_conditions", "semantic_search_query"]
        }
      }
    });

    const parsed = JSON.parse(response.text?.trim() || "{}");

    // Clean any accidental leading conversational words that might still slip through
    let cleanQuery = parsed.semantic_search_query || fallback.semantic_search_query;
    for (const filler of CONVERSATIONAL_FILLERS) {
      const reg = new RegExp(`^${filler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+`, "i");
      cleanQuery = cleanQuery.replace(reg, "");
    }
    cleanQuery = cleanQuery.trim();

    const intentType: GoalIntentType = (parsed.intent_type as GoalIntentType) || fallback.goal_plan?.intent_type || "FIND";
    const completionLevel: CompletionLevel = (parsed.completion_level as CompletionLevel) || fallback.completion_level || "SEARCH_RESULTS_FOUND";
    const entity = parsed.entity || fallback.goal_plan?.entity || fallback.category;
    const verificationConditions = Array.isArray(parsed.verification_conditions) && parsed.verification_conditions.length > 0
      ? parsed.verification_conditions
      : fallback.verification_conditions || [`Satisfy criteria for ${entity}`];
    const requiredActions = Array.isArray(parsed.required_actions) && parsed.required_actions.length > 0
      ? parsed.required_actions
      : fallback.required_actions;

    const attributes = {
      color: parsed.attributes?.color || fallback.attributes.color,
      size: parsed.attributes?.size || fallback.attributes.size,
      brand: parsed.attributes?.brand || fallback.attributes.brand
    };

    const constraints = {
      max_price: parsed.constraints?.max_price ?? fallback.constraints.max_price,
      currency: parsed.constraints?.currency || fallback.constraints.currency,
      checkout_type: (parsed.constraints?.checkout_type as any) || fallback.constraints.checkout_type,
      safe_interaction_only: true
    };

    let subgoals: Subgoal[] = [];
    if (Array.isArray(parsed.subgoals) && parsed.subgoals.length > 0) {
      subgoals = parsed.subgoals.map((sg: any, idx: number) => ({
        id: sg.id || `sg_${idx + 1}`,
        index: idx,
        title: sg.title,
        description: sg.description || sg.title,
        status: idx === 0 ? "IN_PROGRESS" : "PENDING",
        verification_criteria: sg.verification_criteria || "",
        target_action: sg.target_action || "action"
      }));
    } else {
      subgoals = generateDeterministicSubgoals(
        intentType,
        entity,
        cleanQuery || fallback.semantic_search_query,
        attributes,
        constraints
      );
    }

    const goalPlan: GoalPlan = {
      intent_type: intentType,
      entity,
      semantic_search_query: cleanQuery || fallback.semantic_search_query,
      attributes,
      constraints,
      subgoals,
      current_subgoal_index: 0,
      required_actions: requiredActions,
      completion_level: completionLevel,
      verification_conditions: verificationConditions
    };

    return {
      raw_goal: rawGoal.trim(),
      entry_url: entryUrl,
      intent: fallback.intent,
      category: parsed.category || fallback.category,
      attributes: goalPlan.attributes,
      constraints: goalPlan.constraints,
      required_actions: requiredActions,
      success_conditions: verificationConditions,
      semantic_search_query: cleanQuery || fallback.semantic_search_query,
      alternative_queries: Array.isArray(parsed.alternative_queries) && parsed.alternative_queries.length > 0
        ? parsed.alternative_queries
        : fallback.alternative_queries,
      current_subgoal: subgoals[0]?.title || (requiredActions && requiredActions[0]) || fallback.current_subgoal,
      max_steps: maxSteps,
      max_paths: maxPaths,
      exploration_enabled: true,
      target_keywords: fallback.target_keywords,
      goal_plan: goalPlan,
      completion_level: completionLevel,
      verification_conditions: verificationConditions
    };
  } catch (err) {
    console.warn("Gemini goal parser returned error, falling back to deterministic parser:", err);
    return fallback;
  }
}
