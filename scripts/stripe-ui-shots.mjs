import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const booked = "3b48dcf1-2ec8-4f89-94e0-f2a1978c0156";
const other = "4ff0b9cd-a539-4fdf-8017-206fa7cc58bc";
for (const [w, h, tag] of [[1440, 1000, "1440"], [375, 812, "375"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(`http://localhost:3001/?plan=${booked}#hotels`, { waitUntil: "networkidle" });
  const panel = await p.locator(".hotel-booking").first().innerText().catch(() => "NO PANEL");
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await p.screenshot({ path: `shots/stripe-booked-${tag}.png`, fullPage: true });
  console.log(tag, "panel:", panel.replace(/\n/g, " | "), "overflow:", overflow);
  await p.close();
}
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto(`http://localhost:3001/?plan=${other}#hotels`, { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Book this hotel" }).first().click();
await p.screenshot({ path: "shots/stripe-dialog-1440.png", fullPage: true });
console.log("dialog visible:", await p.locator("dialog.booking-dialog").isVisible());
await b.close();
