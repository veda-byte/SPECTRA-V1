/**
 * SPECTRA - Real Playwright Browser Controller
 * Provides real headless Chromium navigation, screenshot capture, DOM candidate extraction,
 * deterministic accessibility checks, and action execution.
 */
import { chromium, Browser, BrowserContext, Page } from "playwright";

export interface DOMElementCandidate {
  id: string;
  tag: string;
  role?: string;
  text: string;
  accessibleName?: string;
  selector: string;
  bbox: { x: number; y: number; width: number; height: number };
  interactive: boolean;
  inputType?: string;
  state?: string;
  isContentEditable?: boolean;
  widgetType?: string;
  value?: string;
  options?: string[];
}

export interface DeterministicFinding {
  id: string;
  category: "DETERMINISTIC";
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
  title: string;
  description: string;
  recommendation: string;
  dom_selector?: string;
  wcag_rule?: string;
  confidence: number;
}

function stripAnsi(input: string): string {
  return input.replace(/\u001b\[[0-9;]*m/g, "");
}

export class RealBrowserController {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  public page: Page | null = null;
  private isInitialized = false;
  private http2Disabled = false;

  async init(options?: { disableHttp2?: boolean }): Promise<void> {
    if (options?.disableHttp2 && !this.http2Disabled) {
      await this.close();
      this.http2Disabled = true;
    }
    if (this.isInitialized && this.page) return;
    try {
      const args = [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--no-first-run",
        "--no-zygote",
      ];
      if (this.http2Disabled) {
        args.push("--disable-http2");
      }

      const headless = process.env.SPECTRA_HEADLESS !== "false";

      this.browser = await chromium.launch({
        headless,
        executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
        args,
      });

      this.context = await this.browser.newContext({
        viewport: { width: 1280, height: 800 },
        locale: "en-US",
      });
      this.page = await this.context.newPage();
      this.isInitialized = true;
    } catch (err: any) {
      throw new Error(`Failed to launch browser engine: ${stripAnsi(err.message || String(err))}`);
    }
  }

  async navigate(url: string): Promise<{ title: string; currentUrl: string }> {
    await this.init();
    if (!this.page) throw new Error("Browser page not initialized");

    let targetUrl = url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = `https://${targetUrl}`;
    }

    const attemptGoto = async () => {
      await this.page!.goto(targetUrl, {
        waitUntil: "domcontentloaded",
        timeout: 25000,
      });
      // Allow dynamic frameworks (React/Next/SPA) a moment to render
      await this.page!.waitForTimeout(1200);
      const title = await this.page!.title();
      const currentUrl = this.page!.url();
      return { title: title || targetUrl, currentUrl };
    };

    try {
      return await attemptGoto();
    } catch (err: any) {
      const msg = stripAnsi(err.message || String(err));
      const isHttp2Issue =
        !this.http2Disabled &&
        /ERR_HTTP2_PROTOCOL_ERROR|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_SPDY_PROTOCOL_ERROR/i.test(msg);

      if (isHttp2Issue) {
        try {
          await this.init({ disableHttp2: true });
          return await attemptGoto();
        } catch (retryErr: any) {
          const retryMsg = stripAnsi(retryErr.message || String(retryErr));
          if (/Timeout .* exceeded/i.test(retryMsg)) {
            throw new Error(
              `Timed out loading ${url}. This site may be blocking automated headless browsers or taking too long to respond. Try testing a site you own, a public non-gated site (like Wikipedia, Hacker News, or example.com), or the bundled ApexAthletics Demo.`
            );
          }
          throw new Error(`Unable to navigate to ${url} (after HTTP/1.1 retry): ${retryMsg}`);
        }
      }

      if (/Timeout .* exceeded/i.test(msg)) {
        throw new Error(
          `Timed out loading ${url}. This site may be blocking automated headless browsers or taking too long to respond. Try testing a site you own, a public non-gated site (like Wikipedia, Hacker News, or example.com), or the bundled ApexAthletics Demo.`
        );
      }

      throw new Error(`Unable to navigate to ${url}: ${msg}`);
    }
  }

  async captureScreenshot(): Promise<string> {
    if (!this.page) return "";
    try {
      const buffer = await this.page.screenshot({
        type: "jpeg",
        quality: 75,
        fullPage: false,
      });
      return `data:image/jpeg;base64,${buffer.toString("base64")}`;
    } catch (e) {
      return "";
    }
  }

  async getVisibleText(): Promise<string> {
    if (!this.page) return "";
    try {
      return await this.page.evaluate(() => {
        return (document.body.innerText || "").slice(0, 4000);
      });
    } catch (e) {
      return "";
    }
  }

  async getInteractionEvidence(): Promise<{ url: string; visible_text: string; active_value: string; active_role: string }> {
    if (!this.page) return { url: "", visible_text: "", active_value: "", active_role: "" };
    try {
      return await this.page.evaluate(() => {
        const active = document.activeElement as HTMLInputElement | HTMLElement | null;
        return {
          url: window.location.href,
          visible_text: (document.body.innerText || "").slice(0, 4000),
          active_value: active && "value" in active ? String((active as HTMLInputElement).value || "") : (active?.textContent || "").slice(0, 2000),
          active_role: active?.getAttribute("role") || active?.tagName.toLowerCase() || ""
        };
      });
    } catch {
      return { url: this.page.url(), visible_text: "", active_value: "", active_role: "" };
    }
  }

  async getPageSummary(): Promise<{ headings: string[]; searchResults: string[]; pageTextSnippet: string }> {
    if (!this.page) return { headings: [], searchResults: [], pageTextSnippet: "" };
    try {
      return await this.page.evaluate(() => {
        const headings = Array.from(document.querySelectorAll("h1, h2, h3"))
          .map(h => (h.textContent || "").trim())
          .filter(t => t.length > 0)
          .slice(0, 10);

        const searchResults = Array.from(
          document.querySelectorAll("ytd-video-renderer #video-title, #video-title, .search-result, .product-card, [data-testid*='result'], [role='article'], .item-title")
        )
          .map(el => (el.textContent || el.getAttribute("title") || "").trim())
          .filter(t => t.length > 0)
          .slice(0, 10);

        const pageTextSnippet = (document.body.innerText || "").slice(0, 2000);

        return { headings, searchResults, pageTextSnippet };
      });
    } catch {
      return { headings: [], searchResults: [], pageTextSnippet: "" };
    }
  }

  async extractInteractiveElements(): Promise<DOMElementCandidate[]> {
    if (!this.page) return [];
    try {
      const elements = await this.page.evaluate(() => {
        const results: any[] = [];
        const seen = new Set<string>();

        const candidates = document.querySelectorAll(
          'a, button, input, select, textarea, [contenteditable="true"], [role="button"], [role="link"], [role="searchbox"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="radio"], [role="combobox"], [role="slider"], [role="option"], [tabindex="0"], .monaco-editor, .CodeMirror, .ace_editor, h1, h2'
        );

        let counter = 0;
        for (let i = 0; i < candidates.length && counter < 60; i++) {
          const el = candidates[i] as HTMLElement;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;

          // Check if visible
          const style = window.getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;

          const text = (el.innerText || el.textContent || (el as HTMLInputElement).value || "").trim().slice(0, 60);
          const ariaLabel = el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("title") || "";
          const role = el.getAttribute("role") || el.tagName.toLowerCase();
          const input = el as HTMLInputElement;
          const isContentEditable = el.isContentEditable || el.getAttribute("contenteditable") === "true";
          const widgetType = el.matches(".monaco-editor, .CodeMirror, .ace_editor") ? "code_editor" :
            el.matches("[role='tab']") ? "tab" : el.matches("[role='combobox'], select") ? "dropdown" :
            el.matches("[role='slider'], input[type='range']") ? "slider" :
            el.matches("[role='checkbox'], [role='radio'], input[type='checkbox'], input[type='radio']") ? "toggle" :
            isContentEditable ? "contenteditable" : undefined;

          // Construct a distinct CSS selector
          let selector = el.tagName.toLowerCase();
          if (el.id) {
            selector += `#${el.id}`;
          } else if (el.className && typeof el.className === "string") {
            const classes = el.className.split(/\s+/).filter(c => c && !c.includes(":") && !c.includes("/")).slice(0, 2);
            if (classes.length > 0) selector += `.${classes.join(".")}`;
          }

          const signature = `${el.tagName}:${text}:${ariaLabel}`;
          if (seen.has(signature)) continue;
          seen.add(signature);
          counter++;

          results.push({
            id: `elem_${counter}`,
            tag: el.tagName.toLowerCase(),
            role: role,
            text: text,
            accessibleName: ariaLabel || text,
            selector: selector,
            bbox: {
              x: Math.round(rect.x),
              y: Math.round(rect.y),
              width: Math.round(rect.width),
              height: Math.round(rect.height)
            },
            interactive: ["a", "button", "input", "select", "textarea"].includes(el.tagName.toLowerCase()) || isContentEditable || Boolean(el.getAttribute("role")),
            inputType: input.type,
            state: input.checked !== undefined ? (input.checked ? "checked" : "unchecked") : (el.getAttribute("aria-selected") || el.getAttribute("aria-checked") || el.getAttribute("aria-pressed") || undefined),
            isContentEditable,
            widgetType,
            value: input.value || el.textContent?.trim().slice(0, 120),
            options: el.tagName.toLowerCase() === "select" ? Array.from((el as HTMLSelectElement).options).map(option => option.text).slice(0, 20) : undefined
          });
        }
        return results;
      });

      return elements;
    } catch (err) {
      return [];
    }
  }

  async runDeterministicAccessibilityAudit(): Promise<DeterministicFinding[]> {
    if (!this.page) return [];
    try {
      const findings = await this.page.evaluate(() => {
        const issues: any[] = [];
        let issueId = 1;

        // 1. Buttons without accessible name
        const buttons = document.querySelectorAll("button, [role='button']");
        buttons.forEach((btn) => {
          const text = (btn.textContent || "").trim();
          const aria = btn.getAttribute("aria-label") || btn.getAttribute("aria-labelledby") || btn.getAttribute("title");
          if (!text && !aria) {
            issues.push({
              id: `DET-A11Y-${issueId++}`,
              category: "DETERMINISTIC",
              severity: "HIGH",
              title: "WCAG 2.1 SC 4.1.2: Interactive button missing accessible name",
              description: `Button element renders without inner text, aria-label, or title attribute.`,
              recommendation: `Provide a descriptive aria-label or visible text inside the button.`,
              dom_selector: btn.tagName.toLowerCase() + (btn.className ? `.${btn.className.split(' ')[0]}` : ""),
              wcag_rule: "WCAG 4.1.2 Name, Role, Value",
              confidence: 1.0,
            });
          }
        });

        // 2. Images missing alt attribute
        const images = document.querySelectorAll("img");
        images.forEach((img) => {
          if (!img.hasAttribute("alt")) {
            issues.push({
              id: `DET-A11Y-${issueId++}`,
              category: "DETERMINISTIC",
              severity: "MEDIUM",
              title: "WCAG 2.1 SC 1.1.1: Image missing alt attribute",
              description: `Image element <img src="${(img.src || "").slice(0, 40)}..."> lacks an alt attribute.`,
              recommendation: `Add alt="descriptive text" or alt="" if the image is purely decorative.`,
              dom_selector: "img",
              wcag_rule: "WCAG 1.1.1 Non-text Content",
              confidence: 1.0,
            });
          }
        });

        // 3. Inputs missing accessible label
        const inputs = document.querySelectorAll("input:not([type='hidden']):not([type='submit'])");
        inputs.forEach((input) => {
          const id = input.id;
          const hasLabel = id ? document.querySelector(`label[for='${id}']`) : null;
          const aria = input.getAttribute("aria-label") || input.getAttribute("aria-labelledby") || input.getAttribute("placeholder");
          if (!hasLabel && !aria) {
            issues.push({
              id: `DET-A11Y-${issueId++}`,
              category: "DETERMINISTIC",
              severity: "HIGH",
              title: "WCAG 2.1 SC 1.3.1: Form input missing associated label",
              description: `Input field lacks an associated <label for="..."> and has no aria-label.`,
              recommendation: `Associate a <label> element or apply aria-label to this input.`,
              dom_selector: `input${id ? '#' + id : ''}`,
              wcag_rule: "WCAG 1.3.1 Info and Relationships",
              confidence: 1.0,
            });
          }
        });

        // 4. Links without text
        const links = document.querySelectorAll("a[href]");
        links.forEach((link) => {
          const text = (link.textContent || "").trim();
          const aria = link.getAttribute("aria-label");
          const img = link.querySelector("img[alt]");
          if (!text && !aria && !img) {
            issues.push({
              id: `DET-A11Y-${issueId++}`,
              category: "DETERMINISTIC",
              severity: "MEDIUM",
              title: "WCAG 2.1 SC 2.4.4: Link purpose missing or empty text",
              description: `Anchor element links to "${(link.getAttribute('href') || '').slice(0, 30)}" with no accessible text.`,
              recommendation: `Ensure link contains descriptive text or an aria-label attribute.`,
              dom_selector: "a",
              wcag_rule: "WCAG 2.4.4 Link Purpose",
              confidence: 0.95,
            });
          }
        });

        return issues.slice(0, 5); // top 5 findings per step
      });

      return findings;
    } catch (e) {
      return [];
    }
  }

  async executeAction(action: {
    type: string;
    target?: string;
    selector?: string;
    text?: string;
    delta_y?: number;
    cursor_pos?: { x: number; y: number };
    option?: string;
    key?: string;
    value?: number | string;
  }): Promise<{ success: boolean; error?: string }> {
    if (!this.page) return { success: false, error: "Browser not active" };

    try {
      if (action.type === "click" || action.type === "activate_tab" || action.type === "toggle") {
        let clicked = false;

        // 1. Try coordinate click if valid
        if (action.cursor_pos && action.cursor_pos.x > 0 && action.cursor_pos.y > 0) {
          try {
            await this.page.mouse.click(action.cursor_pos.x, action.cursor_pos.y);
            clicked = true;
          } catch {
            // fallback
          }
        }

        // 2. Try CSS selector
        if (!clicked && action.selector) {
          try {
            const el = this.page.locator(action.selector).first();
            if (await el.isVisible({ timeout: 1500 }).catch(() => false)) {
              await el.click({ timeout: 2500 });
              clicked = true;
            }
          } catch {
            // fallback
          }
        }

        // 3. Try clean text & role-based locators
        if (!clicked && action.target) {
          const rawTarget = action.target;
          // Strip noisy descriptors like "Button: 'Add to Cart'" -> "Add to Cart"
          const cleanTarget = rawTarget
            .replace(/^(Button|Link|Filter|Card|Input|Element):\s*/i, "")
            .replace(/^\s*['"]|['"]\s*$/g, "")
            .trim();
              const quotedTarget = cleanTarget.match(/^(?:['"])?([^'"]+?)(?:['"]|\s+for\b)/i);
          const semanticTarget = quotedTarget?.[1]?.trim() || cleanTarget;

          const candidates = [
            () => this.page!.getByRole("button", { name: semanticTarget }).first().click({ timeout: 2000 }),
            () => this.page!.getByRole("link", { name: semanticTarget }).first().click({ timeout: 2000 }),
            () => this.page!.getByText(semanticTarget, { exact: false }).first().click({ timeout: 2000 }),
            () => this.page!.locator(`text="${semanticTarget}"`).first().click({ timeout: 2000 }),
            () => this.page!.locator(`[aria-label*="${semanticTarget}" i]`).first().click({ timeout: 2000 })
          ];

          for (const tryClick of candidates) {
            try {
              await tryClick();
              clicked = true;
              break;
            } catch {
              continue;
            }
          }
        }

        if (!clicked) {
          return { success: false, error: `Could not locate clickable element for: ${action.selector || action.target}` };
        }
      } else if ((action.type === "type" || action.type === "search") && action.text) {
        let typed = false;
        if (action.selector) {
          try {
            const input = this.page.locator(action.selector).first();
            await input.fill(action.text, { timeout: 3000 });
            await this.page.keyboard.press("Enter");
            typed = true;
          } catch {
            // fallback
          }
        }
        if (!typed) {
          const input = this.page.locator("input[type='search'], input[type='text'], input:not([type='hidden'])").first();
          await input.fill(action.text, { timeout: 3000 });
          await this.page.keyboard.press("Enter");
        }

        // Also attempt to click adjacent search/submit button if Enter alone did not navigate
        try {
          const submitBtn = this.page.locator("button[type='submit'], #search-submit, #search-submit-btn, button:has-text('Search')").first();
          if (await submitBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
            await submitBtn.click({ timeout: 1500 });
          }
        } catch {
          // ignore
        }
      } else if (action.type === "select_option") {
        const select = action.selector ? this.page.locator(action.selector).first() : this.page.locator("select").first();
        if (await select.isVisible({ timeout: 2000 }).catch(() => false)) {
          await select.selectOption({ label: action.option || action.text || String(action.value || "") });
        } else {
          throw new Error("Could not locate a visible dropdown/select control");
        }
      } else if (action.type === "set_value") {
        const target = action.selector ? this.page.locator(action.selector).first() : this.page.locator("input, textarea, [role='slider']").first();
        await target.fill(String(action.value ?? action.text ?? ""));
      } else if (action.type === "choose_date") {
        const target = action.selector ? this.page.locator(action.selector).first() : this.page.locator("input[type='date'], [role='gridcell'], [aria-label*='date' i]").first();
        if (await target.getAttribute("type") === "date") await target.fill(String(action.value ?? action.text ?? ""));
        else await target.click();
      } else if (action.type === "focus_editor" || action.type === "insert_code") {
        const editor = action.selector ? this.page.locator(action.selector).first() : this.page.locator(".monaco-editor, .CodeMirror, .ace_editor, [contenteditable='true'], textarea").first();
        await editor.click({ timeout: 3000 });
        if (action.type === "insert_code") {
          await this.page.keyboard.press("ControlOrMeta+A");
          await this.page.keyboard.insertText(action.text || "");
        }
      } else if (action.type === "press_key") {
        await this.page.keyboard.press(action.key || action.text || "Enter");
      } else if (action.type === "scroll") {
        const delta = action.delta_y || 400;
        await this.page.mouse.wheel(0, delta);
      } else if (action.type === "back") {
        await this.page.goBack({ timeout: 5000 }).catch(() => {});
      } else if (action.type === "wait") {
        await this.page.waitForTimeout(1500);
      } else if (action.type === "verify") {
        return { success: true };
      }

      // Wait a moment for dynamic page response
      await this.page.waitForTimeout(1000);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async close(): Promise<void> {
    try {
      if (this.context) await this.context.close().catch(() => {});
      if (this.browser) await this.browser.close().catch(() => {});
    } catch (e) {
      // ignore
    } finally {
      this.page = null;
      this.context = null;
      this.browser = null;
      this.isInitialized = false;
    }
  }
}
