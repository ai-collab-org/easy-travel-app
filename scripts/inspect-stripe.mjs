import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto(process.argv[2], { waitUntil: "domcontentloaded" });
await p.waitForTimeout(6000);
console.log("host", new URL(p.url()).host);
for (const f of p.frames()) {
  let inputs = [];
  try {
    inputs = await f.$$eval("input, select, button", (els) =>
      els.map((e) => ({
        tag: e.tagName,
        id: e.id,
        name: e.name,
        type: e.type,
        ph: e.placeholder,
        text: e.tagName === "BUTTON" ? e.innerText.trim().slice(0, 20) : "",
        vis: !!(e.offsetWidth || e.offsetHeight),
      })),
    );
  } catch {}
  const text = await f.locator("body").innerText().catch(() => "");
  console.log(
    JSON.stringify({
      name: f.name(),
      url: f.url().slice(0, 70),
      text: text.replace(/\s+/g, " ").slice(0, 80),
      inputs: inputs.filter((i) => i.vis).slice(0, 12),
    }),
  );
}
await b.close();
