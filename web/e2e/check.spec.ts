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

test("after a scam verdict the report tells what to do if you already replied @mobile", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#verdict-title")).toHaveText("Dangerous");
  await expect(page.getByRole("heading", { name: "Already replied to a scammer?" })).toBeVisible();
  await page.getByRole("button", { name: "I told someone a code or a password" }).click();
  await expect(page.getByText("Right now").first()).toBeVisible();
  // Numbers come from official, source-cited contacts and are callable.
  await expect(page.locator('#inc-steps a[href="tel:102"]')).toBeVisible();
  await expect(page.locator('#inc-steps a[href="tel:1414"]')).toBeVisible();
  await expect(page.locator('#inc-steps a[target="_blank"][href^="https://"]').first()).toBeVisible();
});

test("the help page opens a situation from the address", async ({ page }) => {
  await page.goto("/app/help?s=paid");
  await expect(page.getByRole("heading", { level: 1, name: "If you already replied to a scammer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I sent money or paid" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Do not send anything else/)).toBeVisible();
});

test("the scanner suggests the right mode instead of guessing", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("textbox").first().fill("kaspl.kz-bonus.site/login");
  await page.getByRole("button", { name: "Check as a link" }).click();
  await expect(page).toHaveURL(/\/app\/scanner\/link$/);
  await expect(page.getByLabel("Link to check")).toHaveValue("kaspl.kz-bonus.site/login");
});

test("sharing the conclusion copies it without the original message", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/app/scanner");
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#verdict-title")).toHaveText("Dangerous");
  await page.getByRole("button", { name: "Share the conclusion" }).click();
  await expect(page.getByRole("status").filter({ hasText: "original message is not included" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Dangerous");
  expect(copied).not.toContain("148");          // the amount from the message
  expect(copied).not.toContain("dala-bank");    // the link from the message
});

test("the report places a scam on the four steps of a scheme @mobile", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const track = page.locator('section[aria-labelledby="an-title"]');
  await expect(track.getByRole("heading", { name: "The four steps of a scheme" })).toBeVisible();
  // The example asks for an SMS code: it has reached the last step, and that step lists what was found.
  await expect(track.locator('li[data-stage="extraction"]')).toHaveAttribute("data-reached", "true");
  await expect(track.locator('li[data-stage="extraction"] li').first()).toBeVisible();
  await expect(track.getByText("This is the last step")).toBeVisible();
});

test("an ordinary message shows no scheme steps", async ({ page }) => {
  await page.goto("/app/scanner");
  await page.getByRole("textbox").first().fill("Mum, I'll be late tonight, back around 8. Can you buy bread?");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#verdict-title")).toBeVisible();
  await expect(page.locator("#an-title")).toHaveCount(0);
});

test("call mode updates its advice from the answers, without any request @mobile", async ({ page }) => {
  const calls: string[] = [];
  await page.goto("/app/call");
  await page.waitForLoadState("networkidle");
  // Production builds prefetch the pages behind newly visible links (GET ?_rsc=…, no payload); anything else
  // would mean the answers left the browser.
  page.on("request", (r) => {
    if (r.resourceType() !== "fetch" && r.resourceType() !== "xhr") return;
    if (r.method() === "GET" && new URL(r.url()).searchParams.has("_rsc")) return;
    calls.push(`${r.method()} ${r.url()}`);
  });
  const q = (id: string) => page.locator(`li[data-q="${id}"]`);
  const verdict = page.locator("#cv-title + div");
  await expect(verdict).toContainText("Mark what is happening");

  await q("authority").getByRole("button", { name: "Yes", exact: true }).click();
  await expect(q("authority").getByRole("button", { name: "Yes", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(verdict).toContainText("call back yourself");

  await q("code").getByRole("button", { name: "Yes", exact: true }).click();
  await expect(verdict).toContainText("Hang up now");
  await expect(q("code")).toContainText("Hang up now.");
  await expect(page.locator('aside li[data-stage="extraction"]')).toHaveAttribute("data-reached", "true");
  await expect(page.getByRole("link", { name: "What to do now" })).toHaveAttribute("href", "/app/help");

  // Pressing an answer again clears it; "No" everywhere is not a safety promise.
  await page.getByRole("button", { name: "Start again" }).click();
  await q("authority").getByRole("button", { name: "No", exact: true }).click();
  await expect(verdict).toContainText("No signs of a scheme so far");
  expect(calls).toEqual([]);
});

test("call companion for an unknown number: one question at a time, number check, summary @mobile", async ({ page }) => {
  await page.goto("/app/call?unknown=1");
  await expect(page.getByText("A call from a number that is not in your contacts")).toBeVisible();
  const quick = page.getByTestId("call-quick");
  await expect(quick).toContainText("Question 1 of 8");
  await quick.getByRole("button", { name: "Yes", exact: true }).click();   // poses as an organisation
  await expect(quick).toContainText("Question 2 of 8");
  for (let i = 0; i < 4; i++) await quick.getByRole("button", { name: "No", exact: true }).click();
  await quick.getByRole("button", { name: "Yes", exact: true }).click();   // asks for a code
  await expect(page.getByTestId("call-stop")).toContainText("Hang up");
  await expect(page.locator("#cv-title + div")).toContainText("Hang up now");

  // A number that matches an official one is still not proof: the page says to dial it yourself.
  await page.getByLabel("The number that is calling").fill("102");
  await expect(page.locator("#num-out")).toContainText("can be faked");
  await page.getByLabel("The number that is calling").fill("+44 20 7946 0000");
  await expect(page.locator("#num-out")).toContainText("not a Kazakhstan number");

  await page.getByRole("button", { name: "The call has ended" }).click();
  const end = page.getByTestId("call-end");
  await expect(end).toContainText("reached the last step");
  await expect(end.getByRole("link", { name: "What to do now" })).toHaveAttribute("href", "/app/help");
  await end.getByRole("button", { name: "New call" }).click();
  await expect(page.locator("#cv-title + div")).toContainText("Mark what is happening");
});
