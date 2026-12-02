import { chromium } from "playwright-core";
const base = process.env.URL ?? "http://localhost:3001";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
try {
  await p.goto(base, { waitUntil: "networkidle" });
  await p.fill("#place", "Paris");
  await p.waitForSelector(".combo-option", { timeout: 20000 });
  await p.locator(".combo-option").first().click();
  await p.fill("#start", "2027-02-10");
  await p.fill("#end", "2027-02-11");
  await p.selectOption("#adults", "2");
  await p.selectOption("#rooms", "1");
  await p.selectOption("#currency", "INR");
  await p.click('button[type="submit"]');
  await p.waitForSelector(".form-notice, .form-error", { timeout: 180000 });
  if (await p.locator(".form-error").count()) throw new Error(await p.locator(".form-error").innerText());
  await p.waitForFunction(() => document.querySelector(".plan-title")?.textContent?.includes("Paris"), undefined, { timeout: 60000 });
  await p.waitForSelector(".hotel-card", { timeout: 120000 });
  await p.waitForTimeout(2000);
  const firstPrice = await p.locator(".hotel-card .hotel-price").first().innerText();
  const currencyText = await p.locator(".hotel-card .hotel-price span").first().innerText();
  await p.screenshot({ path: "shots/currency-inr-1280.png", fullPage: false });
  await p.locator(".hotel-card .btn", { hasText: "Select & verify price" }).first().click();
  await p.waitForSelector(".hotel-selected, .hotels .form-error", { timeout: 120000 });
  if (await p.locator(".hotels .form-error").count()) throw new Error(await p.locator(".hotels .form-error").innerText());
  await p.waitForSelector(".hotel-selected");
  const verifiedPrice = await p.locator(".hotel-selected .hotel-price").innerText();
  const href = await p.locator('a[href*="format=xlsx"]').first().getAttribute("href");
  const id = href.match(/export\/([^?]+)/)[1];
  const boxes = await p.locator(".plan-downloads a").evaluateAll((els) => els.map((el) => ({ text: el.textContent, cls: el.className, bg: getComputedStyle(el).backgroundColor })));
  console.log(JSON.stringify({ id, firstPrice, currencyText, verifiedPrice, boxes }));
} finally {
  await b.close();
}
