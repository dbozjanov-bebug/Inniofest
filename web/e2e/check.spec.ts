import { expect, test } from "@playwright/test";
import { expectNoSafeClaim } from "./helpers";

test("anonymous message check explains a scam with evidence @mobile", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.locator("#verdict-title")).toHaveText("Dangerous");
  await expect(page.getByText("not a probability")).toBeVisible();
  // Evidence is highlighted in the original text and explained.
  await expect(page.locator(".mark-evidence").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why" })).toBeVisible();
  // Links are shown defanged, never clickable.
  await expect(page.getByText("hxxp://dala-bank-secure[.]top")).toBeVisible();
  await expect(page.locator('a[href*="dala-bank-secure"]')).toHaveCount(0);
  // Official contacts carry their public source.
  await expect(page.getByText(/^Source:/).first()).toBeVisible();
  await expectNoSafeClaim(page);
});

test("an ordinary message gets a careful verdict, not a safety promise", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("textbox").first().fill("Mum, I'll be late tonight, back around 8. Can you buy bread?");
  await page.getByRole("button", { name: "Check message" }).click();
  await expect(page.locator("#verdict-title")).toBeVisible();
  await expect(page.locator("#verdict-title")).not.toHaveText(/dangerous/i);
  await expectNoSafeClaim(page);
});

test("link check reads the real owner of a look-alike address", async ({ page }) => {
  await page.goto("/check/link");
  await page.getByRole("textbox").first().fill("https://kaspl.kz-bonus.site/login");
  await page.getByRole("button", { name: /check/i }).last().click();
  await expect(page.locator("#verdict-title")).toHaveText(/Dangerous|Suspicious/);
  await expect(page.getByText("kz-bonus.site").first()).toBeVisible();
});
