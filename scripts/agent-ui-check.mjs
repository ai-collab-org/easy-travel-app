import { chromium } from "playwright-core";
const b=await chromium.launch({channel:"chrome"});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto("http://localhost:3001/?plan=e85be8d6-3ec3-440f-92f5-cd02cb0c1a66",{waitUntil:"networkidle"});
const out={
 trace: await p.locator(".agent-trace").count(),
 traceText: await p.locator(".agent-trace summary").innerText().catch(()=>null),
 aiBadge: await p.locator(".hotel-badge-value",{hasText:"AI recommendation"}).count(),
 partial: await p.locator(".agent-partial-banner").count(),
};
await p.locator(".agent-trace summary").click();
out.traceLines=await p.locator(".agent-trace li").count();
console.log(JSON.stringify(out));
await b.close();
