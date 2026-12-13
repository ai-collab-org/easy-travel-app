import { chromium } from "playwright-core";

const plan = process.argv[2];
const email = process.argv[3] ?? "probe@example.com";
const log = (...a) => console.error("[check]", ...a);
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const out = {};

async function inAnyFrame(selector, action) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    for (const f of p.frames()) {
      try {
        const loc = f.locator(selector).first();
        if ((await loc.count()) > 0 && (await loc.isVisible())) {
          await action(loc);
          return true;
        }
      } catch {
        // detached frame, keep looking
      }
    }
    await p.waitForTimeout(500);
  }
  return false;
}

try {
  await p.goto(`http://localhost:3001/?plan=${plan}#hotels`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Book this hotel" }).first().click();
  out.dialog = await p.locator("dialog.booking-dialog").isVisible();
  await p.locator("#first-name").fill("Test");
  await p.locator("#last-name").fill("Traveller");
  await p.locator("#booking-email").fill(email);
  await p.locator("#booking-phone").fill("9876543210");
  await p.getByRole("button", { name: "Continue to payment" }).click();
  await p.waitForURL(/checkout\.stripe\.com/, { timeout: 60000 });
  log("on stripe", p.url().slice(0, 50));

  out.email = await inAnyFrame('input[name="email"]', (l) => l.fill(email));
  out.card = await inAnyFrame('input[name="number"]', (l) =>
    l.fill("4242 4242 4242 4242"),
  );
  out.expiry = await inAnyFrame('input[name="expiry"]', (l) => l.fill("12 / 34"));
  out.cvc = await inAnyFrame('input[name="cvc"]', (l) => l.fill("123"));
  out.name = await inAnyFrame('input[name="name"]', (l) => l.fill("Test Traveller"));
  log("filled", out);
  await p.screenshot({ path: "shots/stripe-checkout-filled.png", fullPage: true });

  const payClicked = await inAnyFrame(
    'button[type="submit"]:has-text("Pay")',
    (l) => l.click(),
  );
  out.payClicked = payClicked;
  log("clicked pay", payClicked);
  await p.waitForTimeout(3000);

  await p.waitForURL(/localhost:3001/, { timeout: 90000 });
  out.returnedTo = p.url();
  await p.waitForFunction(
    () => {
      const el = document.querySelector(".hotel-booking");
      const text = el ? el.textContent || "" : "";
      return text.includes("Booked") || !!document.querySelector(".form-error");
    },
    null,
    { timeout: 120000 },
  );
  out.panel = (await p.locator(".hotel-booking").innerText()).replace(/\n/g, " | ");
  out.errors = await p.locator(".form-error").count();
  if (out.errors) out.errorText = await p.locator(".form-error").first().innerText();
  await p.screenshot({ path: "shots/stripe-booking-confirmed.png", fullPage: true });
} catch (err) {
  out.failed = String(err).slice(0, 200);
  out.stuckAt = p.url().slice(0, 120);
  out.body = (await p.locator("body").innerText().catch(() => "")).slice(0, 400);
  await p.screenshot({ path: "shots/stripe-stuck.png", fullPage: true }).catch(() => {});
} finally {
  console.log(JSON.stringify(out, null, 2));
  await b.close();
}
