import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/app", "/app/scanner", "/app/scanner/link", "/app/scanner/screenshot", "/app/scanner/qr", "/app/academy",
  "/app/simulator", "/app/challenges", "/app/radar", "/app/radar/KZ-2026-0001", "/app/help", "/app/call", "/login", "/register", "/forgot-password", "/onboarding", "/privacy-notice"];

for (const path of PAGES) {
  test(`no serious accessibility violations on ${path} @mobile`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });

  test(`no horizontal overflow on ${path} @mobile`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("keyboard users can reach the checker and see focus", async ({ page }) => {
  await page.goto("/app/scanner");
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement?.tagName === "TEXTAREA")) break;
  }
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("TEXTAREA");
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).not.toBe("none");
});
