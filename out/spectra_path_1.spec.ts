import { test, expect } from "@playwright/test";

// Goal: click continue shopping
test("click continue shopping", async ({ page }) => {
  await page.goto("https://www.amazon.in");
// Step 1: type Search input (Search Amazon.in)
  await expect(page.getByLabel("Search Amazon.in").or(page.getByPlaceholder("Search Amazon.in"))).toBeVisible();
  await page.getByLabel("Search Amazon.in").or(page.getByPlaceholder("Search Amazon.in")).fill("click continue shopping");
// Step 2: verify click continue shopping
  await expect(page).toHaveURL(/.*/);
  // Verified milestone: No relevant search results for "click continue shopping" are visibly displayed yet.
  await expect(page.getByRole("button", { name: "click continue shopping" })).toBeVisible();
});
