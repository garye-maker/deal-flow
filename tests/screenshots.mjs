// Regenerates the README screenshots in docs/. Run from the repository root:
//   node tests/screenshots.mjs
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import path from "node:path";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require(execFileSync("npm", ["root", "-g"]).toString().trim() + "/playwright"); }
const { chromium, devices } = playwright;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DOCS = path.join(ROOT, "docs");
const PORT = 9765 + Math.floor(Math.random() * 1000);
const APP = `http://127.0.0.1:${PORT}/`;
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "-d", DOCS], { stdio: "ignore" });
for (let i = 0; i < 50; i++) { try { const r = await fetch(APP); await r.text(); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const browser = await chromium.launch();
async function shot(opts, fn) {
  const ctx = await browser.newContext({ reducedMotion: "reduce", ...opts });
  const page = await ctx.newPage();
  await page.goto(APP);
  await page.evaluate(() => document.fonts.ready);
  await fn(page);
  await ctx.close();
}

// Hero: the sample deal as a first-time visitor sees it.
await shot({ viewport: { width: 1280, height: 870 }, deviceScaleFactor: 2 }, async (p) => {
  await p.screenshot({ path: path.join(DOCS, "deal-map-hero.png") });
});
// Full page of the sample.
await shot({ viewport: { width: 1280, height: 900 } }, async (p) => {
  await p.screenshot({ path: path.join(DOCS, "deal-map-full.png"), fullPage: true });
});
// Edit mode on a copy of the sample: the board and the stakeholder form.
await shot({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }, async (p) => {
  await p.click("#copySampleBtn");
  await p.click('#people button:has-text("Marcus Oyelaran")');
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  const top = await p.locator(".grid").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await p.evaluate((y) => window.scrollTo(0, y - 20), top);
  await p.screenshot({ path: path.join(DOCS, "deal-map-editing.png") });
});
// A brand-new deal: the example committee and plan a rep starts from.
await shot({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }, async (p) => {
  await p.click("#startBtn");
  await p.click("#startExamples");
  await p.fill(".account-input input", "Brightwater Logistics");
  await p.fill("#dealNameInput", "Fleet telematics pilot");
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  const top = await p.locator(".grid").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await p.evaluate((y) => window.scrollTo(0, y - 20), top);
  await p.screenshot({ path: path.join(DOCS, "deal-map-new-deal.png") });
});
// Phone.
await shot({ ...devices["iPhone 13"] }, async (p) => {
  await p.screenshot({ path: path.join(DOCS, "deal-map-mobile.png") });
});

await browser.close();
server.kill();
console.log("wrote docs/deal-map-hero.png, deal-map-full.png, deal-map-editing.png, deal-map-new-deal.png, deal-map-mobile.png");
