import { chromium } from "playwright-core";
import { writeFileSync, mkdirSync } from "node:fs";

const base = process.env.URL ?? "http://localhost:3001";
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

const out = { steps: [] };
const step = (name, data = {}) => {
  out.steps.push({ name, ...data });
  console.log(name, JSON.stringify(data));
};

try {
  await page.goto(base, { waitUntil: "networkidle" });

  await page.fill("#place", "Paris");
  await page.waitForSelector(".combo-option", { timeout: 20000 });
  await page.locator(".combo-option").first().click();
  await page.fill("#start", "2027-01-15");
  await page.fill("#end", "2027-01-17");
  await page.selectOption("#adults", "2");
  await page.selectOption("#children", "1");
  await page.selectOption('select[aria-label="Age of child 1"]', "8");
  await page.selectOption("#rooms", "2");
  await page.locator(".check", { hasText: "Food & drink" }).first().click();
  await page.locator(".check", { hasText: "Museums & art" }).first().click();
  await page.locator(".segment", { hasText: "Balanced" }).first().click();
  step("form-filled", { summary: await page.locator(".occupancy").innerText() });

  await page.click('button[type="submit"]');
  await page.waitForSelector(".form-notice, .form-error", { timeout: 180000 });
  const formError = await page.locator(".form-error").count();
  if (formError) {
    step("plan-failed", { error: await page.locator(".form-error").innerText() });
    throw new Error("Plan generation failed");
  }
  await page.waitForFunction(
    () => document.querySelector(".plan-title")?.textContent?.includes("Paris"),
    undefined,
    { timeout: 60000 },
  );
  step("plan-created", {
    title: await page.locator(".plan-title").innerText(),
    days: await page.locator(".day").count(),
  });

  await page.waitForSelector(".hotel-card, .hotels .form-error", {
    timeout: 120000,
  });
  await page.waitForTimeout(2500);
  await page.waitForSelector(".hotel-card", { timeout: 30000 });
  const hotelError = await page.locator(".hotels .form-error").count();
  if (hotelError) {
    step("hotels-failed", {
      error: await page.locator(".hotels .form-error").innerText(),
    });
    throw new Error("Hotel search failed");
  }
  const cards = await page.locator(".hotel-card").count();
  const firstImage = await page
    .locator(".hotel-card img.hotel-photo")
    .first()
    .evaluate((img) => ({ src: img.src, loaded: img.complete && img.naturalWidth > 0 }))
    .catch(() => null);
  step("hotels-listed", {
    count: cards,
    first: await page.locator(".hotel-card .hotel-name").first().innerText(),
    price: await page
      .locator(".hotel-card .hotel-price")
      .first()
      .innerText(),
    firstImage,
  });

  await page.locator(".hotel-card").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "shots/v2-hotels-1440.png", fullPage: true });

  // Gallery + viewer
  await page
    .locator(".hotel-card .btn", { hasText: "View photos" })
    .first()
    .click();
  await page.waitForSelector("dialog[open] .photo-thumb", { timeout: 60000 });
  const photoCount = await page.locator("dialog[open] .photo-thumb").count();
  await page.screenshot({ path: "shots/v2-gallery-1440.png" });
  await page.locator("dialog[open] .photo-thumb").first().click();
  await page.waitForSelector("dialog[open] .photo-view", { timeout: 10000 });
  step("gallery-opened", {
    thumbs: photoCount,
    counter: await page.locator("dialog[open] .photo-count").innerText(),
  });
  await page.screenshot({ path: "shots/v2-photo-viewer-1440.png" });
  await page.locator("dialog[open] .photo-close").click(); // back to grid
  await page.locator("dialog[open] .photo-close").click(); // close
  await page.waitForSelector("dialog[open]", { state: "detached", timeout: 10000 });

  // Select and verify
  await page
    .locator(".hotel-card .btn", { hasText: "Select & verify price" })
    .first()
    .click();
  await page.waitForSelector(".hotel-selected, .hotels .form-error", {
    timeout: 120000,
  });
  const verifyError = await page.locator(".hotels .form-error").count();
  if (verifyError) {
    step("prebook-failed", {
      error: await page.locator(".hotels .form-error").innerText(),
    });
    throw new Error("Prebook failed");
  }
  await page.waitForSelector(".hotel-selected", { timeout: 30000 });
  step("prebook-verified", {
    hotel: await page.locator(".hotel-selected .hotel-name").innerText(),
    price: await page.locator(".hotel-selected .hotel-price").innerText(),
    badge: await page.locator(".hotel-badge").innerText(),
    sandbox: await page.locator(".hotel-sandbox").count(),
  });
  await page.screenshot({ path: "shots/v2-verified-1440.png", fullPage: true });

  const xlsxHref = await page
    .locator('a[href*="exports/xlsx"]')
    .first()
    .getAttribute("href");
  const pdfHref = await page
    .locator('a[href*="exports/pdf"]')
    .first()
    .getAttribute("href");
  const xlsx = await page.context().request.get(base + xlsxHref);
  const pdf = await page.context().request.get(base + pdfHref);
  const xlsxBytes = await xlsx.body();
  const pdfBytes = await pdf.body();
  writeFileSync("shots/plan-v2.xlsx", xlsxBytes);
  writeFileSync("shots/plan-v2.pdf", pdfBytes);
  step("downloads", {
    xlsxStatus: xlsx.status(),
    xlsxType: xlsx.headers()["content-type"],
    xlsxBytes: xlsxBytes.length,
    xlsxMagic: xlsxBytes.slice(0, 2).toString("hex"),
    pdfStatus: pdf.status(),
    pdfType: pdf.headers()["content-type"],
    pdfBytes: pdfBytes.length,
    pdfMagic: pdfBytes.slice(0, 5).toString("ascii"),
    hrefs: { xlsxHref, pdfHref },
  });

  // Phone layout
  await page.setViewportSize({ width: 375, height: 900 });
  await page.reload({ waitUntil: "networkidle" });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  const buttonHeights = await page
    .locator("button, a.btn")
    .evaluateAll((els) =>
      els
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .map((el) => Math.round(el.getBoundingClientRect().height)),
    );
  step("phone", {
    overflow,
    minButtonHeight: Math.min(...buttonHeights),
    buttons: buttonHeights.length,
  });
  await page.screenshot({ path: "shots/v2-phone-375.png", fullPage: true });

  console.log("RESULT " + JSON.stringify(out));
} catch (err) {
  await page.screenshot({ path: "shots/v2-failure.png", fullPage: true });
  console.error("FLOW FAILED", err.message);
  console.log("RESULT " + JSON.stringify(out));
  process.exitCode = 1;
} finally {
  await browser.close();
}
