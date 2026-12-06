import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto("http://localhost:3001/?plan=" + process.argv[2], { waitUntil: "networkidle" });
const out = {
  brand: await p.locator(".brand").innerText(),
  headerBg: await p.locator(".site-header").evaluate((e) => getComputedStyle(e).backgroundColor),
  layout: await p.locator(".plan-layout").evaluate((e) => getComputedStyle(e).gridTemplateColumns),
  hotelCard: await p.locator(".hotel-card").first().evaluate((e) => getComputedStyle(e).gridTemplateColumns).catch(() => null),
  downloadHref: await p.locator(".plan-downloads a").first().getAttribute("href"),
};
await p.screenshot({ path: "shots/travio-1440.png", fullPage: true });
await p.setViewportSize({ width: 375, height: 900 });
await p.reload({ waitUntil: "networkidle" });
out.overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
out.minButton = await p.locator("button, a.btn").evaluateAll((els) => Math.min(...els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect().height)));
await p.screenshot({ path: "shots/travio-375.png", fullPage: true });
console.log(JSON.stringify(out));
await b.close();
