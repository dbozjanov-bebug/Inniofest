import { expect, test } from "@playwright/test";
import { register, uniqueEmail } from "./helpers";

test("old addresses redirect to the new /app routes", async ({ page }) => {
  for (const [from, to] of [["/check", "/app/scanner"], ["/check/link", "/app/scanner/link"], ["/dashboard", "/app"],
    ["/academy", "/app/academy"], ["/radar", "/app/radar"], ["/leaderboard", "/app/challenges"], ["/settings/privacy", "/app/settings"]]) {
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to.replace(/\//g, "\\/")}$`));
  }
});

test("scanner validates empty input and oversized or wrong files on the client", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Paste the text of the message" })).toBeVisible();

  await page.goto("/app/scanner/screenshot");
  await page.locator("input[type=file]").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("alert").filter({ hasText: /PNG, JPEG or WebP/ })).toBeVisible();

  await page.goto("/app/scanner/link");
  await page.getByLabel("Link to check").fill("not a link");
  await page.locator("main form button[type=submit]").click();
  await expect(page.getByRole("alert").filter({ hasText: "Enter a web address" })).toBeVisible();
});

// One registration covers onboarding, challenges, history and the admin-access check: the API allows 5 sign-ups per IP per hour.
test("a new account: onboarding, overview, challenges, then history, no admin access", async ({ page, request }) => {
  await register(page, uniqueEmail("journey"));
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("link", { name: /Later/ }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/app/challenges");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Achievements" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open simulator" })).toBeVisible();

  await page.goto("/app/settings");
  await page.getByRole("switch", { name: /Keep a history of my checks/ }).click();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Settings saved" })).toBeVisible();

  await page.goto("/app/scanner");
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByLabel(/Save to my history/).check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#verdict-title")).toHaveText("Dangerous");

  await page.goto("/app/history");
  await expect(page.getByText(/Dala Bank/).first()).toBeVisible();
  await page.getByLabel("Search history").fill("no-such-words-here");
  await expect(page.getByText("Nothing matches this search.")).toBeVisible();
  await page.getByLabel("Search history").fill("");
  await page.getByRole("button", { name: "Delete all history" }).click();
  await page.getByRole("button", { name: "Yes, delete all" }).click();
  await expect(page.getByText("No saved checks yet")).toBeVisible();

  // A regular account can't use the admin area (checked here to avoid a sixth sign-up from the same IP).
  await page.goto("/admin");
  await expect(page.getByText("You don’t have access to the admin area.")).toBeVisible();
  expect((await page.request.get("/api/v1/admin/overview")).status()).toBe(403);
  expect([401, 403]).toContain((await request.get("/api/v1/admin/overview")).status());
});

test("a radar record opens with its public sources @mobile", async ({ page }) => {
  await page.goto("/app/radar");
  await page.getByRole("link", { name: /Details and sources/ }).first().click();
  await expect(page).toHaveURL(/\/app\/radar\/KZ-/);
  await expect(page.getByRole("heading", { name: "Public sources" })).toBeVisible();
  const src = page.locator('main a[target="_blank"]').first();
  await expect(src).toHaveAttribute("href", /^https:\/\//);
  await expect(src).toHaveAttribute("rel", /noopener/);
});
