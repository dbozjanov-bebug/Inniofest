import { expect, test } from "@playwright/test";
import { expectNoSafeClaim } from "./helpers";

test("anonymous message check explains a scam with evidence @mobile", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#verdict-title")).toHaveText("Dangerous");
  await expect(page.getByText("not a probability")).toBeVisible();
  // Evidence is highlighted in the original text and explained.
  await expect(page.locator(".mark-evidence").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Warning signs/ })).toBeVisible();
  // Links are shown defanged, never clickable.
  await expect(page.getByText("hxxp://dala-bank-secure[.]top")).toBeVisible();
  await expect(page.locator('a[href*="dala-bank-secure"]')).toHaveCount(0);
  // Official contacts carry their public source.
  await expect(page.getByText(/^Source:/).first()).toBeVisible();
  await expectNoSafeClaim(page);
});

test("an ordinary message gets a careful verdict, not a safety promise", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("textbox").first().fill("Mum, I'll be late tonight, back around 8. Can you buy bread?");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#verdict-title")).toBeVisible();
  await expect(page.locator("#verdict-title")).not.toHaveText(/dangerous/i);
  await expectNoSafeClaim(page);
});

test("link check reads the real owner of a look-alike address", async ({ page }) => {
  await page.goto("/app/scanner/link");
  await page.getByLabel("Link to check").fill("https://kaspl.kz-bonus.site/login");
  await page.locator("main form button[type=submit]").click();
  await expect(page.locator("#verdict-title")).toHaveText(/Dangerous|Suspicious/);
  await expect(page.getByText("kz-bonus.site").first()).toBeVisible();
});

test("a screenshot is read by OCR and checked like a message @mobile", async ({ page, browser }) => {
  // Render a real image of a scam SMS in the browser itself, then upload it through the UI.
  const painter = await browser.newPage({ viewport: { width: 900, height: 200 } });
  await painter.setContent(`<body style="margin:0;background:#fff">
    <p style="font:34px DejaVu Sans, Arial, sans-serif;color:#000;margin:24px">
      Служба безопасности банка.<br>Сообщите код из СМС срочно.</p></body>`);
  const png = await painter.screenshot();
  await painter.close();

  await page.goto("/app/scanner/screenshot");
  await page.locator("input[type=file]").setInputFiles({ name: "sms.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Check screenshot" }).click();
  await expect(page.locator("#verdict-title")).toHaveText(/Dangerous|Suspicious/, { timeout: 20_000 });
  await expect(page.getByText(/безопасности/).first()).toBeVisible();   // the recognised text is shown back
  await expectNoSafeClaim(page);
});
