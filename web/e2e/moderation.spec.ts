import { expect, test, type Browser } from "@playwright/test";
import { register, uniqueEmail } from "./helpers";

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;

async function adminPage(browser: Browser) {
  const admin = await browser.newPage();
  await admin.goto("/login");
  await admin.getByLabel("Email").fill(ADMIN_EMAIL!);
  await admin.getByLabel("Password", { exact: true }).fill(ADMIN_PASSWORD!);
  await admin.locator("form button[type=submit]").click();
  await expect(admin).not.toHaveURL(/\/login/);
  await admin.goto("/admin");
  return admin;
}

test("a user report reaches moderation and an admin verifies it", async ({ browser }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, "set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (the stack's bootstrap admin)");
  // Letters only: digit runs can legitimately be masked as card or phone numbers.
  const marker = `MOD${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8).toUpperCase()}`;

  // 1. A signed-in user checks a message and reports it with consent.
  const user = await browser.newPage();
  await register(user, uniqueEmail("rep"));
  await user.goto("/app/scanner");
  await user.getByRole("textbox").first().fill(
    `Dala Bank security: your card is blocked. Tell us the SMS code now, case ${marker}. Call +7 701 555 0199.`);
  await user.getByRole("button", { name: "Check", exact: true }).click();
  await expect(user.locator("#verdict-title")).toBeVisible();
  await user.getByLabel(/masked copy of this text is stored/).check();
  await user.getByRole("button", { name: "Send report" }).click();
  await expect(user.getByText("Report received. Status: pending review.")).toBeVisible();
  await user.close();

  // 2. The admin finds it in the pending queue, sees only masked text, and verifies it.
  const admin = await adminPage(browser);
  await admin.getByRole("tab", { name: "Reports" }).click();
  // The queue is oldest-first, so the report just sent is the last row.
  const detail = admin.getByRole("region", { name: "Report detail" });
  await admin.getByRole("button", { name: "Review" }).last().click();
  await expect(detail).toContainText(marker);
  await expect(detail).not.toContainText("701 555 0199");   // phone number masked
  await detail.getByRole("button", { name: "verified" }).click();
  await expect(admin.getByText("Marked verified")).toBeVisible();
  await admin.getByRole("button", { name: "verified", exact: true }).first().click();  // switch the queue filter
  await expect(admin.getByRole("table", { name: "reports" })).not.toContainText("Nothing here yet.");
  await admin.close();
});

test("an analyst rejects a dataset sample and it leaves the annotation queue", async ({ browser }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, "set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (the stack's bootstrap admin)");
  const marker = `DS${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8).toUpperCase()}`;
  const admin = await adminPage(browser);
  // Add a sample through the same API the admin tools use (cookie session + CSRF header).
  const status = await admin.evaluate(async (text) => {
    const token = document.cookie.match(/(?:^|;\s*)qorgan_csrf=([^;]+)/)?.[1] ?? "";
    const r = await fetch("/api/v1/admin/dataset", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": decodeURIComponent(token) },
      body: JSON.stringify({ masked_text: `Sample ${text} for rejection`, language: "en", source: "synthetic", provenance_note: "e2e rejection test" }),
    });
    return r.status;
  }, marker);
  expect(status).toBe(201);
  await admin.getByRole("tab", { name: "Dataset" }).click();
  const item = admin.getByRole("listitem").filter({ hasText: marker });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Reject sample" }).click();
  await expect(admin.getByText("Rejected", { exact: true })).toBeVisible();
  await expect(admin.getByRole("listitem").filter({ hasText: marker })).toHaveCount(0);
  await admin.getByRole("button", { name: "rejected", exact: true }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: marker })).toBeVisible();
  await admin.close();
});
