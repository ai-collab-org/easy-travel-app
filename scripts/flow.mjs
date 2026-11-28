import { chromium } from "playwright-core";

const url = process.env.URL ?? "http://localhost:3000/";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 375, height: 900 } });

await page.goto(url, { waitUntil: "networkidle" });
await page.fill("#place", "Braga");
await page.waitForSelector(".combo-option", { timeout: 15000 });
const picked = (await page.locator(".combo-option").first().innerText())
  .split("\n")[0]
  .trim();
await page.locator(".combo-option").first().click();

await page.fill("#start", "2026-12-21");
await page.fill("#end", "2026-12-23");
await page.fill("#preference", "food");
await page.click('button[type="submit"]');

await page.waitForSelector(".form-notice, .form-error", { timeout: 45000 });
const notice = await page.locator(".form-notice").count()
  ? await page.locator(".form-notice").innerText()
  : "";
const error = await page.locator(".form-error").count()
  ? await page.locator(".form-error").innerText()
  : "";

let updatedWithoutReload = true;
try {
  await page.waitForFunction(
    () => (document.querySelector(".plan-title")?.textContent ?? "").includes("Braga"),
    null,
    { timeout: 15000 },
  );
} catch {
  updatedWithoutReload = false;
}
const planTitle = await page.locator(".plan-title").innerText();
const days = await page.locator(".day").count();

await page.reload({ waitUntil: "networkidle" });
const afterReload = await page.locator(".plan-title").innerText();

console.log(
  JSON.stringify({
    picked,
    notice,
    error,
    updatedWithoutReload,
    planTitle,
    days,
    afterReload,
  }),
);
await browser.close();
