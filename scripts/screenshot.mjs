import { chromium } from "playwright-core";

const url = process.env.URL ?? "http://localhost:3000/";
const browser = await chromium.launch({ channel: "chrome" });
const results = [];

for (const [width, name] of [
  [375, "375"],
  [1440, "1440"],
]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(250);
  const demo = await page.getByText("Kyoto").first().isVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
  results.push({ width, demoRowVisible: demo, horizontalOverflow: overflow, height });
  await page.close();
}

console.log(JSON.stringify(results));
await browser.close();
