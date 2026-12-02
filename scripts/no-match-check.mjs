import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto(`http://localhost:3001/?plan=${process.argv[2]}`, { waitUntil: "networkidle" });
await p.waitForSelector(".hotel-card", { timeout: 120000 });
await p.waitForTimeout(1500);
const out = {
  note: await p.locator(".budget-note span").innerText(),
  cards: await p.locator(".hotel-card").count(),
  badgeValues: await p.locator(".hotel-badge-value").count(),
  outsideBadges: await p.locator(".hotel-card .hotel-badge-muted").count(),
  title: await p.locator(".hotel-list-title").innerText(),
  budgetMeta: await p.locator(".plan-meta", { hasText: "Nightly budget" }).innerText(),
};
await p.screenshot({ path: "shots/phase-g-no-match-1280.png", fullPage: false });
console.log(JSON.stringify(out));
await b.close();
