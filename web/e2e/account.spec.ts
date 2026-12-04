import { expect, test } from "@playwright/test";
import { PASSWORD, register, uniqueEmail } from "./helpers";

test("register, learn, export data and delete the account @mobile", async ({ page }) => {
  const email = uniqueEmail("acct");
  await register(page, email);

  await page.goto("/academy");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/academy/lessons/phishing-1");
  await expect(page.getByText("You will learn to")).toBeVisible();
  await expect(page.getByText(/Fictional example/)).toBeVisible();

  await page.goto("/settings/privacy");
  const history = page.getByRole("switch", { name: /Keep a history of my checks/ });
  await expect(history).toHaveAttribute("aria-checked", "false"); // off by default
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("qorgan-my-data.json");
  const data = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8")));
  expect(JSON.stringify(data)).toContain(email);

  await page.getByLabel("DELETE", { exact: true }).fill("DELETE");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);

  // The account is gone: signing in fails with a generic message.
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
  await expect(page.locator("[role=alert]").filter({ hasText: /./ }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("a regular user cannot use the admin area", async ({ page, request }) => {
  await register(page, uniqueEmail("rbac"));
  await page.goto("/admin");
  await expect(page.getByText("You don’t have access to the admin area.")).toBeVisible();
  const res = await page.request.get("/api/v1/admin/overview");
  expect(res.status()).toBe(403);
  const anon = await request.get("/api/v1/admin/overview");
  expect([401, 403]).toContain(anon.status());
});
