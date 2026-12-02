import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 375, height: 900 } });
await p.goto("http://localhost:3001/?plan=" + process.argv[2], { waitUntil: "networkidle" });
const out = {
  overflow: await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  budgetMinVisible: await p.locator("#budgetMin").isVisible(),
  budgetMaxVisible: await p.locator("#budgetMax").isVisible(),
  daily: await p.locator(".cost").first().innerText(),
  budgetMinBox: await p.locator("#budgetMin").boundingBox(),
};
await p.screenshot({ path: "shots/phase-g-phone-375.png", fullPage: true });
console.log(JSON.stringify(out));
await b.close();
