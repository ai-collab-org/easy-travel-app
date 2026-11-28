import { chromium } from "playwright-core";

const url = process.env.URL ?? "http://localhost:3000/";
const place = process.env.PLACE ?? "Lisbon";
const start = process.env.START ?? "2026-12-01";
const end = process.env.END ?? "2026-12-05";
const pref = process.env.PREF ?? "food and walking, a slow pace";
const out = process.env.OUT ?? "shots/real-375.png";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 375, height: 900 } });

await page.goto(url, { waitUntil: "networkidle" });
await page.fill("#place", place);
await page.waitForSelector(".combo-option", { timeout: 15000 });
await page.locator(".combo-option").first().click();
await page.fill("#start", start);
await page.fill("#end", end);
await page.fill("#preference", pref);

const started = Date.now();
await page.click('button[type="submit"]');
await page.waitForSelector(".form-notice, .form-error", { timeout: 150000 });
const seconds = Math.round((Date.now() - started) / 1000);

const notice = (await page.locator(".form-notice").count())
  ? await page.locator(".form-notice").innerText()
  : "";
const error = (await page.locator(".form-error").count())
  ? await page.locator(".form-error").innerText()
  : "";

const planTitle = (await page.locator(".plan-title").count())
  ? await page.locator(".plan-title").innerText()
  : "";
const source = (await page.locator(".plan .eyebrow").count())
  ? await page.locator(".plan .eyebrow").innerText()
  : "";
const days = await page.locator(".day").count();
const weather = await page.locator(".weather").count();
const missing = await page.locator(".weather-missing").count();
const cost = (await page.locator(".cost").count())
  ? await page.locator(".cost").first().innerText()
  : "";

await page.screenshot({ path: out, fullPage: true });
await page.reload({ waitUntil: "networkidle" });
const afterReload = await page.locator(".plan-title").innerText();

console.log(
  JSON.stringify(
    {
      seconds,
      notice,
      error,
      planTitle,
      source,
      days,
      weather,
      missing,
      cost,
      afterReload,
    },
    null,
    1,
  ),
);
await browser.close();
