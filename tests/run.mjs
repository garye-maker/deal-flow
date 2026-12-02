// End-to-end checks for the Deal Flow web app and the render.py path.
// Run from the repository root:  node tests/run.mjs
// Needs Node 18+, Python 3 and Playwright with Chromium (require('playwright') must resolve).
// Screenshots and the print PDF are written to tests/out/ (ignored by git).
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require(execFileSync("npm", ["root", "-g"]).toString().trim() + "/playwright"); }
const { chromium } = playwright;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "tests", "out");
fs.mkdirSync(OUT, { recursive: true });
const PORT = 8765 + Math.floor(Math.random() * 1000);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const APP = `${ORIGIN}/`;

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log("  ok  " + name); }
  catch (e) { failed++; console.log("  FAIL " + name + "\n       " + String(e && e.stack || e).split("\n").slice(0, 6).join("\n       ")); }
}

// ---------- helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
const problems = [];      // console errors, page errors, outside requests across every page
function watch(page, label) {
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`${label} console ${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`${label} page error: ${e.message}`));
  page.on("request", (r) => {
    const u = r.url();
    if (!(u.startsWith(ORIGIN) || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("file:"))) problems.push(`${label} outside request: ${u}`);
  });
  return page;
}
async function menu(page, act) {
  await page.click("#menuBtn");
  await page.click(`#menuList button[data-act="${act}"]`);
}
// "Start your own deal" and "+ New deal" ask how to fill the deal in; tests take the default.
async function startDeal(page, button = "#startBtn") {
  await page.click(button);
  await page.click("#startExamples");
}
async function dealsInStorage(page) {
  return page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("dealflow:v1:deal:")).length);
}

// ---------- server ----------
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "-d", path.join(ROOT, "docs")], { stdio: "ignore" });
for (let i = 0; i < 50; i++) { try { const r = await fetch(APP); await r.text(); break; } catch { await sleep(100); } }

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
const page = watch(await ctx.newPage(), "app");

console.log("Deal Flow tests");

await test("docs/index.html matches render.py --site output", async () => {
  const tmp = path.join(OUT, "site-check.html");
  execFileSync("python3", ["scripts/render.py", "examples/harborline-deal.json", "--site", "-o", tmp], { cwd: ROOT, stdio: "pipe" });
  assert.equal(fs.readFileSync(tmp, "utf8"), fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8"),
    "docs/index.html is stale: run python3 scripts/render.py examples/harborline-deal.json --site -o docs/index.html");
});

await test("render.py renders the example deal and the map works offline", async () => {
  const out = path.join(OUT, "harborline-deal-map.html");
  const res = execFileSync("python3", ["scripts/render.py", "examples/harborline-deal.json", "-o", out], { cwd: ROOT, stdio: "pipe" }).toString();
  assert.match(res, /wrote/);
  const html = fs.readFileSync(out, "utf8");
  assert.ok(!html.includes("__DEAL_DATA__"));
  assert.ok(!/url\("fonts\//.test(html), "fonts should be embedded");
  assert.ok(html.includes('content="map"'));
  const committed = fs.readFileSync(path.join(ROOT, "examples/harborline-deal-map.html"), "utf8");
  assert.equal(html, committed, "examples/harborline-deal-map.html is stale: re-run render.py");
  const p = watch(await ctx.newPage(), "map");
  await p.goto("file://" + out);
  assert.equal(await p.textContent("#dealName"), "AP automation rollout");
  assert.equal(await p.textContent("#dialText"), "63");
  assert.ok(await p.isVisible("#mapBanner"));
  assert.ok(await p.isHidden("#appbar"));
  const href = await p.getAttribute("#editCopyLink", "href");
  assert.ok(href.startsWith("https://garye-maker.github.io/deal-flow/#import="), href);
  assert.ok(await p.evaluate(() => document.fonts.check('800 16px "Overpass"')));
  await p.close();
});

await test("render.py rejects a broken deal file with plain-language errors", async () => {
  const bad = path.join(OUT, "bad.json");
  fs.writeFileSync(bad, JSON.stringify({ deal: { name: "X", amount: "$5,000" }, signals: { pain: { status: "yes" } } }));
  let err = "";
  try { execFileSync("python3", ["scripts/render.py", bad, "-o", path.join(OUT, "bad.html")], { cwd: ROOT, stdio: "pipe" }); }
  catch (e) { err = e.stderr.toString(); }
  assert.match(err, /error: The amount \(deal\.amount\) must be a plain number/);
  assert.match(err, /error: The status of signal "pain"/);
});

await test("first visit shows the labeled sample with a Start button", async () => {
  await page.goto(APP);
  assert.ok(await page.isVisible("#sampleBanner"));
  assert.match(await page.textContent("#sampleBanner"), /SAMPLE.*fictional/s);
  assert.ok(await page.isVisible("#startBtn"));
  assert.equal(await page.textContent("#editBtn"), "Edit a copy");
  assert.equal(await page.textContent("#dealName"), "AP automation rollout");
  assert.equal(await page.inputValue("#picker"), "__sample__");
  assert.match(await page.textContent(".privacy"), /Your deals stay on this device\./);
  assert.match(await page.textContent("footer"), /Methodology names belong to their respective owners\. Deal Flow is not affiliated with them\./);
  await page.click("#menuBtn");
  assert.ok(await page.isDisabled('#menuList [data-act="rename"]'));
  assert.ok(await page.isDisabled('#menuList [data-act="delete"]'));
  await page.keyboard.press("Escape");
  assert.equal(await dealsInStorage(page), 0);
  await page.screenshot({ path: path.join(OUT, "desktop-sample.png"), fullPage: true });
});

await test("switching between all five methodologies re-scores the deal", async () => {
  const expected = { MEDDPICC: 8, MEDDIC: 6, BANT: 4, SPICED: 5, Challenger: 4 };
  const scores = {};
  for (const m of Object.keys(expected)) {
    await page.click(`#methodButtons button[data-method="${m}"]`);
    assert.equal(await page.getAttribute(`#methodButtons button[data-method="${m}"]`, "aria-pressed"), "true");
    assert.equal(await page.textContent("#boardTitle"), m);
    assert.equal(await page.locator("#board li").count(), expected[m]);
    assert.match(page.url(), new RegExp(`#method=${m}$`));
    assert.match(await page.textContent("#forecastLabel"), new RegExp(m));
    scores[m] = Number(await page.textContent("#dialText"));
  }
  assert.equal(scores.MEDDPICC, 63);
  assert.ok(new Set(Object.values(scores)).size > 1, "scores should differ by methodology");
  await page.click('#methodButtons button[data-method="MEDDPICC"]');
});

await test("a new deal starts with example people and steps; owner fields offer a dropdown", async () => {
  await startDeal(page);
  const rows = page.locator("#planEditor .plan-row");
  const ownerOf = (i) => rows.nth(i).locator('input[list="ownerList"]');
  assert.equal(await page.locator("#orbit .node").count(), 5);
  const orbitText = await page.textContent("#orbit");
  for (const n of ["Jane Doe", "Mary Sue", "Gary Stew", "John Roe", "Sam Poe"]) assert.ok(orbitText.includes(n), n + " on the map");
  assert.equal(await rows.count(), 6);
  assert.equal(await rows.nth(0).locator('input[type="date"]').inputValue(), today(), "starter plan is dated from today");
  assert.ok(await page.isVisible("#exampleBanner"));
  assert.match(await page.textContent("#exampleText"), /5 example people and 7 example steps/);
  assert.match(await page.textContent("#routeSvg"), /Go-live deadline/);
  // The rep types their name as deal owner: their starter steps take it, and every Owner field offers it.
  const ownerIn = page.locator('[data-key="dealOwner"]');
  await ownerIn.fill("Riley Rep"); await ownerIn.press("Tab");
  assert.equal(await ownerOf(0).inputValue(), "Riley Rep");
  assert.equal(await ownerOf(1).inputValue(), "Riley Rep");
  const names = await page.$$eval("#ownerList option", (o) => o.map((x) => x.value));
  for (const n of ["Riley Rep", "Mary Sue", "Jane Doe", "Gary Stew"]) assert.ok(names.includes(n), n + " missing from owner dropdown: " + names);
  assert.equal(await ownerOf(2).getAttribute("list"), "ownerList");
  // Renaming an example person makes them real, and the steps they own follow the new name.
  await page.click('#people button:has-text("Mary Sue")');
  assert.match(await page.textContent("#person"), /Example person/);
  await page.fill("#personName", "Priya Patel");
  assert.equal(await ownerOf(3).inputValue(), "Priya Patel");
  assert.doesNotMatch(await page.textContent("#person"), /Example person/);
  assert.match(await page.textContent("#exampleText"), /4 example people/);
  assert.ok((await page.$$eval("#ownerList option", (o) => o.map((x) => x.value))).includes("Priya Patel"));
  // The saved file marks what is still an example, and both validators note it.
  await page.waitForFunction(() => document.getElementById("saveStatus").textContent === "Saved on this device");
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem("dealflow:v1:deal:" + localStorage.getItem("dealflow:v1:current"))).data);
  assert.equal(data.stakeholders.find((p) => p.name === "Priya Patel").example, undefined);
  assert.equal(data.stakeholders.find((p) => p.name === "Jane Doe").example, true);
  assert.equal(data.plan[3].example, true, "a step whose owner followed a rename is still an example step");
  const v = await page.evaluate((d) => window.DealFlow.validate(d), data);
  assert.deepEqual(v.problems, []);
  assert.ok(v.warnings.some((w) => /still has 11 example entries/.test(w)), v.warnings.join(" | "));
  // Export asks before including examples, and can leave them out.
  await menu(page, "export");
  assert.match(await page.textContent("#dlg"), /still has examples/);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#exportNoExamples")]);
  const out = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  assert.deepEqual(out.stakeholders.map((p) => p.name), ["Priya Patel"]);
  assert.equal(out.stakeholders[0].reportsTo, undefined, "reports-to an example person is dropped with them");
  assert.ok(!JSON.stringify(out).includes('"example"'));
  assert.equal(out.deal.owner, "Riley Rep");
  // The AI prompt tells the AI what examples are.
  await menu(page, "prompt");
  assert.match(await page.inputValue("#promptText"), /"example": true.*made-up starters/s);
  await page.keyboard.press("Escape");
  // A new step defaults to the deal owner.
  await page.click("#addStep");
  assert.equal(await ownerOf(6).inputValue(), "Riley Rep");
  // The next new deal remembers who the rep is.
  await startDeal(page, "#newBtn");
  assert.equal(await page.locator('[data-key="dealOwner"]').inputValue(), "Riley Rep");
  assert.equal(await ownerOf(0).inputValue(), "Riley Rep");
  // Remove all examples clears the starters in one step.
  await page.click("#removeExamplesBtn");
  await page.click("#dlgActions .btn-danger");
  assert.ok(await page.isHidden("#exampleBanner"));
  assert.equal(await page.locator("#orbit .node").count(), 0);
  assert.equal(await rows.count(), 0);
  // Clean up both deals so the next tests start from the sample.
  for (let i = 0; i < 2; i++) { await menu(page, "delete"); await page.click("#dlgActions .btn-danger"); }
  assert.equal(await dealsInStorage(page), 0);
});

await test("a new deal offers examples by default, or AI fill that keeps examples where notes are silent", async () => {
  await page.click("#startBtn");
  // The deal already exists, examples included, before the rep picks anything.
  assert.match(await page.textContent("#dlgTitle"), /new deal is ready/);
  assert.equal(await page.evaluate(() => document.activeElement.id), "startExamples", "examples is the default");
  assert.equal(await page.locator("#orbit .node").count(), 5);
  // Escape also means "start from examples": nothing is lost.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === "dealNameInput");
  assert.equal(await page.locator("#orbit .node").count(), 5);
  await menu(page, "delete"); await page.click("#dlgActions .btn-danger");
  // The AI path: the prompt carries the example deal; an answer with people but no plan keeps the example plan.
  await page.click("#startBtn");
  await page.click("#startAI");
  assert.equal(await page.isChecked("#includeDeal"), true);
  assert.match(await page.inputValue("#promptText"), /CURRENT DEAL FILE[\s\S]*Jane Doe/);
  await page.click('#dlgActions button:has-text("Paste AI result")');
  await page.fill("#pasteText", JSON.stringify({
    deal: { name: "Dock scheduling", account: "Osprey Test Freight" },
    signals: { pain: { status: "partial", evidence: "Ops lead says trucks wait two hours." } },
    stakeholders: [{ id: "lee", name: "Lee Example", title: "Ops Lead", role: "Champion", sentiment: "supporter", influence: 4, engagement: 2 }]
  }));
  await page.click("#pasteCheck");
  await page.waitForSelector(".result-good");
  assert.match(await page.textContent("#keptNote"), /no plan steps or critical event, so the examples stay/);
  assert.ok(await page.isHidden("#pasteNew"), "filling the new deal doesn't make a second one");
  assert.equal(await page.textContent("#pasteReplace"), "Fill this deal");
  const before = await dealsInStorage(page);
  await page.click("#pasteReplace");
  assert.equal(await dealsInStorage(page), before, "filled in place, no extra deal");
  assert.equal(await page.textContent("#dealName"), "Dock scheduling");
  const orbit = await page.textContent("#orbit");
  assert.ok(orbit.includes("Lee Example") && !orbit.includes("Jane Doe"), "the AI's people replace the example people");
  assert.match(await page.textContent("#exampleText"), /7 example steps/, "the example plan and critical event stay");
  assert.match(await page.textContent("#routeSvg"), /Discovery call[\s\S]*Go-live deadline/);
  // An answer with nobody in it never leaves the map empty, even as a new deal.
  await menu(page, "paste");
  await page.fill("#pasteText", JSON.stringify({ deal: { name: "Bare answer" } }));
  await page.click("#pasteCheck");
  await page.waitForSelector(".result-good");
  assert.match(await page.textContent("#keptNote"), /no people, plan steps or critical event/);
  await page.click("#pasteNew");
  assert.equal(await page.textContent("#dealName"), "Bare answer");
  assert.equal(await page.locator("#orbit .node").count(), 5);
  for (let i = 0; i < 2; i++) { await menu(page, "delete"); await page.click("#dlgActions .btn-danger"); }
  assert.equal(await dealsInStorage(page), 0);
});

let dealId;
await test("create a deal, edit every part of it, reload: it persisted", async () => {
  await startDeal(page);
  assert.equal(await page.getAttribute("#editBtn", "aria-pressed"), "true");
  assert.ok(await page.isHidden("#sampleBanner"));
  // Start from a clean slate: this test builds the committee and plan itself.
  await page.click("#removeExamplesBtn");
  await page.click("#dlgActions .btn-danger");
  await page.fill("#dealNameInput", "Fleet telematics pilot");
  await page.fill('.account-input input', "Brightwater Test Logistics");
  await page.fill('.edit-facts input[type="number"]', "56000");
  await page.fill('.edit-facts input[type="date"]', "2027-03-15");
  await page.locator(".edit-facts .field").filter({ hasText: "Stage" }).locator("input").fill("Discovery");
  // signals: cycle status and write evidence / next step
  const pain = page.locator('#board li[data-sig="pain"]');
  await pain.locator(".status-btn").click();          // missing -> confirmed
  assert.equal(await pain.locator(".status-btn").getAttribute("data-status"), "confirmed");
  await pain.locator("textarea").first().fill("Ops lead said idle time costs them two trucks a week.");
  const eb = page.locator('#board li[data-sig="economic_buyer"]');
  await eb.locator(".status-btn").click();
  await eb.locator(".status-btn").click();            // -> partial
  assert.equal(await eb.locator(".status-btn").getAttribute("data-status"), "partial");
  await eb.locator("textarea").nth(1).fill("Ask the ops lead to introduce the VP Finance by Friday.");
  // score reacts immediately
  assert.equal(await page.textContent("#dialText"), "19");
  // all 16 signals
  await page.check("#showAll");
  assert.equal(await page.locator("#board li").count(), 16);
  const insight = page.locator('#board li[data-sig="insight"]');
  await insight.locator(".status-btn").click();
  await page.uncheck("#showAll");
  // stakeholders: add two, edit, set reports-to, remove one
  await page.click("#addPerson");
  await page.fill("#personName", "Jordan Example");
  const form = page.locator("#person");
  await form.locator('[data-key="title"]').fill("VP Finance");
  await form.locator('[data-key="role"]').selectOption("Economic Buyer");
  await form.locator('[data-key="sentiment"]').selectOption("neutral");
  await form.locator('[data-key="influence"]').selectOption("5");
  await form.locator('[data-key="engagement"]').selectOption("1");
  await form.locator('[data-key="notes"]').fill("Signs anything over $50K.");
  await page.click("#addPerson");
  await page.fill("#personName", "Sam Sample");
  await form.locator('[data-key="role"]').selectOption("Champion");
  await form.locator(".field").filter({ hasText: "Reports to" }).locator("select").selectOption("person-1");
  assert.equal(await page.locator("#orbit .node").count(), 2);
  await page.click("#addPerson");
  await page.fill("#personName", "Temp Person");
  assert.equal(await page.locator("#orbit .node").count(), 3);
  await form.getByText("Remove from committee").click();
  await page.click("#dlgActions .btn-danger");
  assert.equal(await page.locator("#orbit .node").count(), 2);
  // plan steps
  await page.click("#addStep");
  let rows = page.locator("#planEditor .plan-row");
  await rows.nth(0).locator('input[type="date"]').fill("2026-11-20");
  await rows.nth(0).locator(".f-step input").fill("Discovery call");
  await rows.nth(0).locator("select").selectOption("done");
  await page.click("#addStep");
  await rows.nth(1).locator('input[type="date"]').fill("2027-01-10");
  await rows.nth(1).locator(".f-step input").fill("Pilot kickoff");
  await rows.nth(1).locator("select").selectOption("at_risk");
  await page.click("#addStep");
  await rows.nth(2).locator(".f-step input").fill("Throwaway");
  await rows.nth(2).getByText("Remove").click();
  assert.equal(await rows.count(), 2);
  await page.locator("#planEditor .ce-row input[type=date]").fill("2027-04-01");
  await page.locator("#planEditor .ce-row .f-label input").fill("New fleet contract starts");
  assert.ok((await page.textContent("#routeSvg")).includes("Pilot kickoff"));
  assert.ok((await page.textContent("#routeSvg")).includes("Today,"));
  await page.screenshot({ path: path.join(OUT, "desktop-editing.png"), fullPage: true });
  await page.click("#editBtn"); // Done
  assert.equal(await page.textContent("#dealName"), "Fleet telematics pilot");

  await page.reload();
  assert.equal(await page.textContent("#dealName"), "Fleet telematics pilot");
  assert.equal(await page.textContent("#account"), "Brightwater Test Logistics");
  assert.match(await page.textContent("#facts"), /\$56,000.*Discovery.*Mar 15, 2027/s);
  assert.equal(await page.textContent("#dialText"), "19");
  assert.match(await page.textContent('#board li[data-sig="pain"]'), /Confirmed.*two trucks a week/s);
  assert.match(await page.textContent('#board li[data-sig="economic_buyer"]'), /Partly there.*VP Finance by Friday/s);
  assert.equal(await page.locator("#orbit .node").count(), 2);
  assert.equal(await page.locator("#orbit path").count(), 1, "reports-to line");
  assert.ok((await page.textContent("#routeSvg")).includes("New fleet contract"));
  const stored = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("dealflow:v1:deal:"));
    return JSON.parse(localStorage.getItem(k));
  });
  dealId = stored.id;
  assert.equal(stored.data.asOf, today(), "asOf follows the real date");
  assert.equal(stored.data.signals.insight.status, "confirmed");
  assert.equal(stored.data.stakeholders[1].reportsTo, "person-1");
  assert.equal(stored.data.stakeholders[0].influence, 5);
  assert.equal(stored.data.plan[1].status, "at_risk");
  assert.equal(await page.evaluate(() => localStorage.getItem("dealflow:v1:current")), dealId);
  const v = await page.evaluate((d) => window.DealFlow.validate(d), stored.data);
  assert.deepEqual(v.problems, []);
});

await test("Today marker uses the real current date", async () => {
  const label = await page.locator("#routeSvg text", { hasText: "Today," }).textContent();
  const expected = "Today, " + new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  assert.equal(label, expected);
});

await test("the sample can't be overwritten; Edit a copy makes a new deal", async () => {
  await page.selectOption("#picker", "__sample__");
  assert.ok(await page.isVisible("#sampleBanner"));
  assert.equal(await page.locator("#mastLeft input").count(), 0);
  await page.click("#editBtn"); // "Edit a copy"
  assert.equal(await dealsInStorage(page), 2);
  await page.fill("#dealNameInput", "Changed copy");
  await page.click("#editBtn");
  await page.selectOption("#picker", "__sample__");
  assert.equal(await page.textContent("#dealName"), "AP automation rollout");
  assert.equal(await page.textContent("#dialText"), "63");
});

await test("rename and delete (with confirmation) from the deal menu", async () => {
  const copyId = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("dealflow:v1:deal:")).map((k) => JSON.parse(localStorage.getItem(k))).find((r) => r.data.deal.name === "Changed copy").id);
  await page.selectOption("#picker", copyId);
  await menu(page, "rename");
  await page.fill("#dlgBody input", "Renamed copy");
  await page.click("#dlgActions .btn-solid");
  assert.equal(await page.textContent("#dealName"), "Renamed copy");
  assert.match(await page.textContent("#picker"), /Renamed copy/);
  await menu(page, "delete");
  assert.match(await page.textContent("#dlg"), /can't be undone/);
  await page.click("#dlgActions button:not(.btn-danger)"); // Cancel
  assert.equal(await dealsInStorage(page), 2);
  await menu(page, "delete");
  await page.click("#dlgActions .btn-danger");
  assert.equal(await dealsInStorage(page), 1);
  assert.doesNotMatch(await page.textContent("#picker"), /Renamed copy/);
});

let exported;
await test("export a deal file and import it back", async () => {
  await page.selectOption("#picker", dealId);
  const [dl] = await Promise.all([page.waitForEvent("download"), menu(page, "export")]);
  assert.equal(dl.suggestedFilename(), "brightwater-test-logistics-fleet-telematics-pilot-deal.json");
  const file = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(file);
  exported = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(exported.deal.name, "Fleet telematics pilot");
  assert.deepEqual(Object.keys(exported).sort(), ["asOf", "deal", "methodology", "plan", "signals", "stakeholders", "criticalEvent"].sort());
  // the exported file is valid for the Claude skill too
  execFileSync("python3", ["scripts/render.py", file, "-o", path.join(OUT, "exported-map.html")], { cwd: ROOT, stdio: "pipe" });
  await page.setInputFiles("#fileInput", file);
  await page.waitForSelector("#confirmImport");
  assert.match(await page.textContent("#dlg"), /Fleet telematics pilot/);
  await page.click("#confirmImport");
  assert.equal(await dealsInStorage(page), 2);
  const imported = await page.evaluate(() => {
    const id = localStorage.getItem("dealflow:v1:current");
    return JSON.parse(localStorage.getItem("dealflow:v1:deal:" + id)).data;
  });
  assert.deepEqual(imported, exported);
  // a broken file is refused with a specific message, and nothing is added
  const bad = path.join(OUT, "broken-deal.json");
  fs.writeFileSync(bad, JSON.stringify({ deal: { name: "X" }, plan: [{ date: "next week", step: "Kickoff" }] }));
  await page.setInputFiles("#fileInput", bad);
  await page.waitForSelector(".result-bad");
  assert.match(await page.textContent(".result-bad"), /Plan step 1's date \(plan\[0\]\.date\) must be a date written as YYYY-MM-DD/);
  await page.keyboard.press("Escape");
  assert.equal(await dealsInStorage(page), 2);
  // the Claude skill's example file imports too
  await page.setInputFiles("#fileInput", path.join(ROOT, "examples/harborline-deal.json"));
  await page.click("#confirmImport");
  assert.equal(await dealsInStorage(page), 3);
  assert.equal(await page.textContent("#dialText"), "63");
});

await test("Copy AI prompt copies the schema and the evidence rules", async () => {
  await menu(page, "prompt");
  await page.click("#copyPrompt");
  await page.waitForFunction(() => document.querySelector(".copied").textContent.length > 0);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  for (const s of ["Never invent anything", "\"confirmed\": the buyer said or showed it", "\"partial\": one person said it", "\"missing\": no evidence",
    "Reply with JSON only", "economic_buyer", "take_control", "criticalEvent", "stakeholders", `Today is ${today()}`, "CURRENT DEAL FILE"]) {
    assert.ok(clip.includes(s), "prompt is missing: " + s);
  }
  await page.uncheck("#includeDeal");
  assert.ok(!(await page.inputValue("#promptText")).includes("CURRENT DEAL FILE"));
  // the rules quoted from SKILL.md are still the rules in SKILL.md
  const skill = fs.readFileSync(path.join(ROOT, "SKILL.md"), "utf8");
  for (const s of ["Never invent anything.", "the buyer said or showed it, and it is in writing or backed by a second person", "one person said it, or the seller is inferring it"]) assert.ok(skill.includes(s), "SKILL.md changed: " + s);
  await page.keyboard.press("Escape");
});

const VALID_AI = "Here is the deal file:\n\n```json\n" + JSON.stringify({
  methodology: "BANT", asOf: "2026-12-01",
  deal: { name: "Warehouse scanners", account: "Kestrel Test Supply", amount: 88000, currency: "USD" },
  signals: { budget: { status: "confirmed", evidence: "CFO approved $90K in writing on Nov 28." }, pain: { status: "partial", evidence: "Ops says mis-picks are up.", next: "Get the mis-pick rate from the ops lead." }, mystery: { status: "confirmed" } },
  stakeholders: [{ id: "pat", name: "Pat Example", role: "Sponsor", sentiment: "supporter", influence: 4, engagement: 2 }],
  plan: [{ date: "2026-12-15", step: "Site walk", status: "next" }]
}, null, 2) + "\n```\n\nLet me know if you need changes.";

await test("paste a valid AI result wrapped in code fences", async () => {
  const before = await dealsInStorage(page);
  await menu(page, "paste");
  await page.fill("#pasteText", VALID_AI);
  await page.click("#pasteCheck");
  await page.waitForSelector(".result-good");
  assert.match(await page.textContent(".result-good"), /Kestrel Test Supply – Warehouse scanners: 2 of 16 signals with evidence, 1 stakeholders, 1 plan steps/);
  assert.match(await page.textContent("#dlg"), /isn't one Deal Flow knows|role badge/);
  assert.ok(await page.isVisible("#pasteReplace"));
  await page.click("#pasteNew");
  assert.equal(await dealsInStorage(page), before + 1);
  assert.equal(await page.textContent("#dealName"), "Warehouse scanners");
  assert.equal(await page.getAttribute('#methodButtons [data-method="BANT"]', "aria-pressed"), "true");
});

await test("paste invalid AI results: each gets a specific, plain-language error", async () => {
  const before = await dealsInStorage(page);
  const cases = [
    ["", /nothing to read yet/],
    ["Sorry, I can't help with that.", /no JSON object/],
    ['```json\n{"deal": {"name": "X"}, "signals": {"pain": {"status": "partial",}}\n```', /isn't valid JSON.*near line 1/s],
    ['{"deal": {"name": "X"',  /no JSON object|isn't valid JSON/],
    ['[{"deal": {"name": "X"}}]', /This is a list/],
    [JSON.stringify({ deal: { name: "X", amount: "$88,000", closeDate: "March 3" }, signals: { pain: { status: "yes" } }, stakeholders: [{ id: "a", name: "A", influence: 9 }, { id: "a", name: "B", sentiment: "happy" }], plan: [{ date: "2027-02-30", step: "" }], criticalEvent: { date: "2027-04-01" } }),
      null],
  ];
  await menu(page, "paste");
  for (const [text, re] of cases) {
    await page.fill("#pasteText", text);
    await page.click("#pasteCheck");
    await page.waitForSelector(".result-bad");
    const msg = await page.textContent(".result-bad");
    if (re) assert.match(msg, re);
    else {
      for (const m of [
        "The amount (deal.amount) must be a plain number like 142000, with no currency symbol or commas. Got \"$88,000\".",
        "The close date (deal.closeDate) must be a date written as YYYY-MM-DD, like 2027-01-23. Got \"March 3\".",
        "The status of signal \"pain\" (signals.pain.status) must be confirmed, partial or missing. Got \"yes\".",
        "Stakeholder \"A\"'s influence (stakeholders[0].influence) must be a number from 1 to 5. Got 9.",
        "Stakeholder 2 (stakeholders[1]) has the id \"a\", which another stakeholder already uses. Each id must be unique.",
        "Stakeholder \"B\"'s sentiment (stakeholders[1].sentiment) must be supporter, neutral, detractor or unknown. Got \"happy\".",
        "Plan step 1's date (plan[0].date) must be a date written as YYYY-MM-DD, like 2027-01-23. Got \"2027-02-30\".",
        "Plan step 1 (plan[0].step) needs a short description.",
        "The critical event (criticalEvent.label) needs a label.",
      ]) assert.ok(msg.includes(m), "missing message: " + m + "\n got: " + msg);
    }
    assert.ok(await page.isHidden("#pasteNew"));
  }
  await page.keyboard.press("Escape");
  assert.equal(await dealsInStorage(page), before);
});

await test("JavaScript and render.py validate identically", async () => {
  const fixtures = [
    JSON.parse(fs.readFileSync(path.join(ROOT, "examples/harborline-deal.json"), "utf8")),
    exported,
    [], "text", null, {}, { deal: "x" }, { deal: { name: "  " } }, { deal: { name: "A", amount: true } },
    { deal: { name: "A", amount: 1e3, closeDate: "0999-01-01" }, asOf: "2026-1-1", methodology: "SPIN" },
    { deal: { name: "A" }, signals: [] }, { deal: { name: "A" }, signals: { pain: "confirmed", foo: {}, metrics: { status: null } } },
    { deal: { name: "A" }, stakeholders: {} }, { deal: { name: "A" }, stakeholders: [5, { id: 3, name: "N" }, { id: "x", name: "Ünïcödé “quotes”", role: "Boss", covers: ["pain", "nope"], reportsTo: "ghost", influence: "high", engagement: -1 }] },
    { deal: { name: "A" }, stakeholders: [{ id: "x", name: "X", covers: "pain", sentiment: ["a"] }] },
    { deal: { name: "A" }, plan: "soon" }, { deal: { name: "A" }, plan: [null, { date: "2027-13-01", step: 4, status: "Done" }, { date: "2027-02-28", step: "ok" }] },
    { deal: { name: "A" }, criticalEvent: "April" }, { deal: { name: "A" }, criticalEvent: { label: "x".repeat(80) } },
    { deal: { name: "A", amount: 12.5 }, asOf: "", methodology: "" },
    { deal: { name: "A" }, stakeholders: [{ id: "x", name: "X", example: "yes" }, { id: "y", name: "Y", example: true }], plan: [{ date: "2027-01-01", step: "s", example: true }, { date: "2027-01-01", step: "t", example: 1 }], criticalEvent: { date: "2027-01-01", label: "L", example: false } },
    { deal: { name: "A" }, criticalEvent: { date: "2027-01-01", label: "L", example: true } },
  ];
  const file = path.join(OUT, "fixtures.json");
  fs.writeFileSync(file, JSON.stringify(fixtures));
  const py = JSON.parse(execFileSync("python3", ["-c",
    "import json,sys; sys.path.insert(0,'scripts'); import render; print(json.dumps([list(render.validate(d)) for d in json.load(open(sys.argv[1]))]))", file], { cwd: ROOT }).toString());
  const js = await page.evaluate((fx) => fx.map((d) => { const r = window.DealFlow.validate(d); return [r.problems, r.warnings]; }), fixtures);
  assert.equal(js.length, py.length);
  js.forEach((r, i) => assert.deepEqual(r, py[i], `fixture ${i} differs`));
  assert.deepEqual(js[0][0], [], "example deal has no problems");
});

await test("Edit a copy from a downloaded / rendered map imports into the app", async () => {
  // Download this deal from the app...
  await page.selectOption("#picker", dealId);
  const [dl] = await Promise.all([page.waitForEvent("download"), menu(page, "download")]);
  assert.equal(dl.suggestedFilename(), "brightwater-test-logistics-fleet-telematics-pilot-deal-map.html");
  const file = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(file);
  const html = fs.readFileSync(file, "utf8");
  assert.ok(!/url\("fonts\//.test(html), "fonts are embedded in the download");
  assert.ok(html.includes('<meta name="dealflow-mode" content="map">'));
  // ...open it from disk: read-only, self-contained...
  const p = watch(await ctx.newPage(), "download");
  await p.goto("file://" + file);
  assert.equal(await p.textContent("#dealName"), "Fleet telematics pilot");
  assert.ok(await p.isVisible("#mapBanner"));
  assert.equal(await p.locator("input:visible, textarea:visible, select:visible").count(), 0, "read-only: no edit fields");
  assert.ok(await p.evaluate(() => document.fonts.check('900 16px "Overpass"')));
  const href = await p.getAttribute("#editCopyLink", "href");
  await p.close();
  // ...and follow Edit a copy (pointed at the local server instead of GitHub Pages).
  const before = await dealsInStorage(page);
  const local = href.replace("https://garye-maker.github.io/deal-flow/", APP);
  await page.goto(local);
  await page.waitForSelector("#confirmImport");
  assert.ok(!page.url().includes("import="), "deal data is cleared from the address bar");
  await page.click("#confirmImport");
  assert.equal(await dealsInStorage(page), before + 1);
  assert.equal(await page.textContent("#dealName"), "Fleet telematics pilot");
});

await test("print output fits Letter paper and hides the app controls", async () => {
  await page.click('#methodButtons [data-method="MEDDPICC"]');
  await page.emulateMedia({ media: "print" });
  assert.ok(await page.isHidden("#appbar"));
  assert.ok(await page.isHidden('#methodButtons [data-method="BANT"]'));
  await page.screenshot({ path: path.join(OUT, "print-preview.png"), fullPage: true });
  await page.emulateMedia({ media: null });
  // Edit mode prints as the map, not the form. (page.pdf() doesn't fire beforeprint, so fire it as the browser would.)
  await page.click("#editBtn");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  assert.equal(await page.locator("#mastLeft input").count(), 0, "print shows the map");
  const pdf = path.join(OUT, "deal-print.pdf");
  await page.pdf({ path: pdf, format: "Letter", printBackground: true, preferCSSPageSize: true });
  const text = fs.readFileSync(pdf).toString("latin1");
  const pages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.ok(pages >= 1 && pages <= 2, "expected 1-2 Letter pages, got " + pages);
  assert.ok(/\/MediaBox\s*\[\s*0 0 612 792\s*\]/.test(text), "Letter media box");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.equal(await page.getAttribute("#editBtn", "aria-pressed"), "true", "editing resumes after printing");
  await page.click("#editBtn");
  // sample prints too
  await page.selectOption("#picker", "__sample__");
  await page.pdf({ path: path.join(OUT, "sample-print.pdf"), format: "Letter", printBackground: true, preferCSSPageSize: true });
});

await test("blocked storage is explained plainly on the page", async () => {
  const c = await browser.newContext();
  await c.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
  });
  const p = watch(await c.newPage(), "blocked");
  await p.goto(APP);
  assert.ok(await p.isVisible("#storageNotice"));
  assert.match(await p.textContent("#storageNotice"), /blocking storage.*export it to a file/s);
  await startDeal(p);
  await p.fill("#dealNameInput", "Still works in memory");
  assert.equal(await p.locator("#picker option").first().textContent(), "Still works in memory");
  await c.close();
});

await test("keyboard: menu and committee are reachable, focus is visible", async () => {
  await page.selectOption("#picker", "__sample__");
  await page.focus("#menuBtn");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), "export");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), "import");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement.id), "menuBtn");
  await page.focus('#orbit .node[data-id="dana"]');
  await page.keyboard.press("Enter");
  assert.match(await page.textContent("#person"), /Dana Whitfield/);
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement.querySelector(".node-ring")).strokeWidth);
  assert.equal(outline, "7px");
});

await test("reduced motion: the route doesn't animate", async () => {
  const c = await browser.newContext({ reducedMotion: "reduce" });
  const p = watch(await c.newPage(), "reduced");
  await p.goto(APP);
  const anim = await p.evaluate(() => getComputedStyle(document.querySelector(".traveled")).animationName);
  assert.equal(anim, "none");
  await c.close();
});

await test("mobile layout: no sideways page scroll, screenshots", async () => {
  const c = await browser.newContext({ ...playwright.devices["iPhone 13"] });
  const p = watch(await c.newPage(), "mobile");
  await p.goto(APP);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, "page scrolls sideways by " + overflow + "px");
  // The brand shortens to "DF" so the brand and all three buttons share one row, even on the sample.
  assert.equal(await p.locator(".brand-short").isVisible(), true);
  assert.equal(await p.getAttribute(".brand-short", "aria-hidden"), "true");
  assert.equal(await p.textContent(".brand-full"), "Deal Flow");
  const rowTops = await p.evaluate(() => ["#newBtn", "#editBtn", "#menuBtn", ".brand"].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top + document.querySelector(q).getBoundingClientRect().height / 2)));
  assert.ok(Math.max(...rowTops) - Math.min(...rowTops) <= 4, "app bar buttons should share one row: " + rowTops);
  await p.click("#menuBtn");
  const menuBox = await p.locator("#menuList").boundingBox();
  assert.ok(menuBox.x >= 0 && menuBox.x + menuBox.width <= p.viewportSize().width, "Deal menu fits on screen");
  await p.keyboard.press("Escape");
  await p.screenshot({ path: path.join(OUT, "mobile-sample.png"), fullPage: true });
  await startDeal(p);
  await p.fill("#dealNameInput", "Mobile test deal");
  await p.click("#addStep");
  await p.click("#addPerson");
  const overflow2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow2 <= 0, "edit mode scrolls sideways by " + overflow2 + "px");
  await p.screenshot({ path: path.join(OUT, "mobile-editing.png"), fullPage: true });
  await c.close();
});

await test("no console errors and no requests to other sites, on any page", async () => {
  assert.deepEqual(problems, []);
});

await browser.close();
server.kill();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
