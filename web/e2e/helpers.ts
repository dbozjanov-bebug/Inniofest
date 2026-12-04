import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Granite-Lantern-Valley-77";

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

export async function register(page: Page, email: string, name = "E2E Tester") {
  await page.goto("/register");
  await page.getByLabel("Name shown in the app").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Adult").check();
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.locator("form button[type=submit]").click();
  await expect(page).not.toHaveURL(/\/register/);
}

/** The product never promises that something is safe. Disclaimers such as
 * "This does not prove the message is safe" are fine, so negated sentences are ignored. */
export async function expectNoSafeClaim(page: Page) {
  const sentences = (await page.locator("main").innerText()).toLowerCase().split(/(?<=[.!?\n])\s+/);
  const claims = sentences.filter((s) => /\bit'?s safe\b|\bis safe\b|\bsafe message\b|\bverified safe\b/.test(s)
    && !/\b(not|n't|never|no)\b/.test(s));
  expect(claims).toEqual([]);
}
