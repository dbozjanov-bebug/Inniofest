import { expect, test } from "@playwright/test";
import { register, uniqueEmail } from "./helpers";

test("starting check builds a personal path, awards XP once and persists", async ({ page }) => {
  await register(page, uniqueEmail("dx"));
  await page.goto("/app/academy/diagnostic");
  await expect(page.getByRole("heading", { name: "Starting check" })).toBeVisible();

  // Answer every question (first option each time) through the real UI.
  for (let i = 0; i < 40; i++) {
    await page.locator("input[type=radio]").first().check();
    const finish = page.getByRole("button", { name: "See my results" });
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await expect(page.getByRole("heading", { name: "Your starting point" })).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(8);  // one per competency

  // Persisted server-side: a fresh request sees the XP, the streak and a path.
  const progress = await (await page.request.get("/api/v1/progress")).json();
  expect(progress.level.xp).toBe(30);           // diagnostic XP rule
  expect(progress.streak.current).toBe(1);      // learning counts toward the streak
  const path = await (await page.request.get("/api/v1/academy/path")).json();
  expect(path.recommendations.length).toBeGreaterThan(0);

  // The starting check can't be repeated for more XP.
  await page.reload();
  const again = await page.request.post("/api/v1/academy/diagnostic", {
    data: { answers: {} },
    headers: { "X-CSRF-Token": (await page.context().cookies()).find((c) => c.name === "qorgan_csrf")?.value ?? "" },
  });
  expect(again.status()).toBeGreaterThanOrEqual(400);
  expect((await (await page.request.get("/api/v1/progress")).json()).level.xp).toBe(30);

  // The path is shown on the Academy page.
  await page.goto("/app/academy");
  // The top recommendation is featured (and also listed with all lessons).
  await expect(page.locator(`a[href="/app/academy/lessons/${path.recommendations[0].lesson_key}"]`).first()).toBeVisible();
});
