import { chromium } from "playwright-core";

const url = process.env.URL ?? "https://easy-travel-app-rouge.vercel.app/";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 375, height: 900 } });
const page = await context.newPage();
const res = await page.goto(url, { waitUntil: "networkidle" });
const title = await page.title();
const heading = await page.locator("h1").innerText();
const plan = (await page.locator(".plan-title").count())
  ? await page.locator(".plan-title").innerText()
  : "(none)";
const loginWall = await page
  .getByText(/log in to vercel|authentication required|sign in to vercel/i)
  .count();
const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth > window.innerWidth,
);
await page.screenshot({ path: "shots/live-375.png", fullPage: true });
console.log(
  JSON.stringify(
    { status: res?.status(), title, heading, plan, loginWall, overflow, url: page.url() },
    null,
    1,
  ),
);
await browser.close();
