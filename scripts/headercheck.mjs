import { chromium } from "playwright-core";
const b=await chromium.launch({channel:"chrome"});
const p=await b.newPage({viewport:{width:1280,height:200}});
await p.goto("http://localhost:3001",{waitUntil:"networkidle"});
await p.waitForTimeout(1000);
console.log(await p.locator(".brand-lockup").evaluate(e=>({html:e.innerHTML,box:e.getBoundingClientRect().width, bg:getComputedStyle(e).backgroundColor})));
console.log(await p.locator("img.brand-logo").evaluate(e=>({display:getComputedStyle(e).display,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,src:e.src})));
await p.locator(".site-header").screenshot({path:"shots/header.png"});
await b.close();
