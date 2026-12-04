import { expect, test } from "@playwright/test";

test("simulator inbox deals a round of fictional messages", async ({ page }) => {
  await page.goto("/simulator/inbox");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/fictional|invented/i).first()).toBeVisible();
});

test("scam radar only shows source-backed records", async ({ page }) => {
  await page.goto("/radar");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const records = page.locator("article");
  const n = await records.count();
  for (let i = 0; i < n; i++) {
    await expect(records.nth(i).locator("a[href^='https://']").first()).toBeVisible();
  }
});
