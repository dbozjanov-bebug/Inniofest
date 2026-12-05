import { expect, test } from "@playwright/test";

test("simulator inbox round can be played, scored and explained", async ({ page }) => {
  await page.goto("/app/simulator/inbox");
  await expect(page.getByText(/fictional|invented/i).first()).toBeVisible();
  const scam = page.getByRole("radio", { name: "Scam" });
  await expect(scam.first()).toBeVisible();  // wait for the round to be dealt
  const n = await scam.count();
  expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) await scam.nth(i).click();  // label everything "Scam"
  await page.getByRole("button", { name: /Check my answers/ }).click();
  const status = page.getByRole("status").filter({ hasText: "Score:" });
  await expect(status).toBeVisible();
  // A mixed inbox means "all scam" cannot be a perfect score.
  await expect(status).not.toContainText("100%");
  await page.getByRole("button", { name: "New round" }).click();
  await expect(page.getByRole("button", { name: /Check my answers \(0\// })).toBeDisabled();
});

test("scam radar only shows source-backed records", async ({ page }) => {
  await page.goto("/app/radar");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const records = page.locator("main ol article");
  await expect(records.first()).toBeVisible();
  const n = await records.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    await expect(records.nth(i).locator("a[href^='https://']").first()).toBeVisible();
  }
});
