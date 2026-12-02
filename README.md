# Deal Flow

A Claude skill that turns one sales deal into an interactive map: where the deal is qualified, who is in the buying committee, what stands between today and signature, and what forecast call the evidence supports.

Use it two ways:

- **In the browser, on your own deals.** [Open the web app](https://garye-maker.github.io/deal-flow/), start a deal, and edit it right on the map. Deals are saved only in your browser.
- **With Claude.** Give Claude your call notes, emails or a CRM export. You get back a single HTML page you can open in any browser, share in a deal review, or keep next to the opportunity.

![Deal map for a fictional AP automation deal: score 63, suggested forecast Best case, and the path to close from discovery to the customer's audit deadline](docs/deal-map-hero.png)

**[Open the web app](https://garye-maker.github.io/deal-flow/)**. It opens on a fictional sample deal; switch methodologies at the top of the page, or choose **Start your own deal**.

## What's on the map

- **Path to close.** The mutual action plan drawn as a route, from first meeting to the date the customer is working back from. Completed steps are filled in, today is marked, and steps that aren't booked show in red.
- **Qualification board.** Every element of the methodology, marked green (confirmed by the buyer), amber (partly there) or red (missing), with the evidence behind it and the next move for each gap.
- **Buying committee.** Each stakeholder's influence, where they stand and how engaged they are. Select a person to read their notes and highlight the elements they speak to.
- **Forecast call and next three moves.** A suggested Commit, Best case or Pipeline call, with the reasons, and the three actions that close the biggest gaps.

## One deal, five methodologies

Teams sell with different playbooks, so the map isn't tied to one. MEDDPICC is the default, and MEDDIC, BANT, SPICED and Challenger are one click away. Every methodology reads the same evidence, so switching re-scores the deal instantly without re-entering anything.

| Methodology | What it checks |
|---|---|
| MEDDPICC | Metrics, economic buyer, decision criteria, decision process, paper process, identified pain, champion, competition |
| MEDDIC | The same, without paper process and competition |
| BANT | Budget, authority, need, timeline |
| SPICED | Situation, pain, impact, critical event, decision |
| Challenger | Teach, tailor, take control, and a mobilizer inside the account |

`references/methodologies.md` covers how the score and the forecast call are calculated.

## Use it on your own deals

The web app is one static page on GitHub Pages: plain HTML, CSS and JavaScript, with no server, no sign-in and no analytics.

**How it works**

- Choose **Start your own deal** (or **New deal**). The deal opens in edit mode with example people (Jane Doe, Mary Sue, Gary Stew, John Roe, Sam Poe) already on the committee map and an example plan dated from today, with owners filled in. Rename an example person and they become real; plan steps they own follow the new name. Then pick how to make it yours: **Start from examples** (the default) and type over them, or **Fill from my notes with AI**, which opens the AI prompt below with the example deal included. A banner counts the examples left and has **Remove all examples**, and export offers to leave them out, so a made-up name never reaches a forecast by accident.
![A new deal: example people Jane Doe, Mary Sue, Gary Stew, John Roe and Sam Poe on the committee map, marked as examples, ready to rename](docs/deal-map-new-deal.png)

- Every **Owner** field is a dropdown of the people in the deal plus you. Type your name as the deal owner once and it's remembered on this device: new deals start with you as owner, and new plan steps default to you.
- Choose **Edit** on any deal. The map turns into a form in place: the deal facts become fields, each signal's status badge cycles between confirmed, partly there and missing when you click it, and you can write the evidence and next step under it. Plan steps and the critical event are edited under the path to close, and stakeholders under the buying committee. The score, forecast, route and committee map redraw as you type. Choose **Done** to go back to the clean map.
- "Today" on the path to close is always the real date.
- The deal picker switches between your deals. The **Deal** menu renames, exports, imports, downloads, prints and deletes (deleting asks first).
- **Export deal file** saves the deal as `.json` in exactly the format in `references/schema.md`, so the same file works with the Claude skill. **Import deal file** brings one back in, including files Claude wrote. An import is always added as a new deal and never overwrites one.
- **Download this deal** saves one self-contained `.html` file with the deal and the font inside it, for sharing in a deal review. It opens read-only, with an **Edit a copy** button that loads it back into the app.
- **Print or save as PDF** lays the map out on Letter paper (usually two pages).
- The Harborline sample can't be changed. **Edit a copy** makes your own copy of it to practice on.

![Editing a deal: status badges, evidence and next-step fields on the qualification board, and the stakeholder form under the buying committee](docs/deal-map-editing.png)

**Privacy**

- Your deals stay on this device. They are stored in your browser's local storage under keys that start with `dealflow:v1:`, and nothing is uploaded. Clearing your browser's site data deletes them, so export deals you want to keep.
- The page makes no requests to other sites. The Overpass font is served from this repository (see `docs/fonts/OFL.txt`), and a Content Security Policy blocks every other outside connection.
- If your browser blocks storage (some private modes do), the page says so. You can still work on a deal, but export it before you close the tab.
- **Edit a copy** on a downloaded or Claude-rendered map puts the deal after the `#` in the app's address. Browsers never send that part of an address to the server, and the app clears it as soon as it reads it.

**Fill in a deal with AI, without a server**

1. Choose **Deal → Copy AI prompt**. It copies a prompt with the deal file format and the evidence rules Claude follows: never invent anything, what each status means, and reply with JSON only. Tick the box to include the current deal so the AI updates it instead of starting over.
2. Paste the prompt into whichever AI tool your company approves, and add your call notes, emails or CRM fields at the end.
3. Copy the AI's whole answer and choose **Deal → Paste AI result**. Code fences and a sentence before or after the JSON are fine.
4. The app checks the answer with the same rules as `scripts/render.py` and lists anything to fix in plain words, such as "The close date (deal.closeDate) must be a date written as YYYY-MM-DD". When it passes, save it as a new deal or replace the current one. If the answer has no people, plan steps or critical event, those sections keep their examples, so the map is never empty.

Deal Flow never sees your notes. Only the AI tool you choose does.

![The sample deal on a phone](docs/deal-map-mobile.png)

## Use it with Claude

### Install

**Claude Code**

```bash
git clone https://github.com/garye-maker/deal-flow ~/.claude/skills/deal-flow
```

**Claude apps:** zip the `deal-flow` folder and upload it as a skill in Claude's settings.

### Ask Claude

Ask Claude something like:

> Map this deal. Here are my notes from the last three calls and the opportunity fields from Salesforce.

> We run SPICED. Qualify the Harborline deal and tell me what to fix before Friday's forecast call.

Claude extracts the evidence, asks up to three questions about things that would change the forecast, writes the deal file, and renders the page. Anything it can't find stays marked as missing, because a visible gap is more useful than a guess.

To render a deal file yourself:

```bash
python3 scripts/render.py examples/harborline-deal.json -o harborline-deal-map.html
```

The script uses only the Python standard library and checks the file before writing the page. The page it writes is read-only, has the font built in, and makes no network requests. Its **Edit a copy** button opens the deal in the web app.

## Repository layout

```
SKILL.md                     instructions Claude follows
templates/deal-map.html      the page: web app and read-only map (HTML, CSS, JavaScript, no dependencies)
scripts/render.py            validates a deal file and builds the page
references/schema.md         the deal file format
references/methodologies.md  element-to-evidence mapping, scoring, forecast rules
examples/                    a fictional deal and its rendered map
docs/                        the web app served by GitHub Pages, its fonts, and screenshots
tests/                       browser tests (Playwright) and the screenshot script
```

## Development

`templates/deal-map.html` is the only source for the page. After changing it, rebuild the site and the example, then run the tests:

```bash
python3 scripts/render.py examples/harborline-deal.json --site -o docs/index.html
```

```bash
python3 scripts/render.py examples/harborline-deal.json -o examples/harborline-deal-map.html
```

```bash
node tests/run.mjs
```

The tests need Node 18+, Python 3 and Playwright with Chromium. They fail if `docs/index.html` is out of date, or if the JavaScript and Python checks disagree. `node tests/screenshots.mjs` regenerates the screenshots in `docs/`.

## Privacy

The web app keeps deals in your browser and sends nothing anywhere (see [Use it on your own deals](#use-it-on-your-own-deals)). A rendered or downloaded map is a single file with the deal data and the font inside it, and it makes no network requests. Treat a map of a real deal like the CRM record it came from, and use the fictional example for demos.

Methodology names belong to their respective owners. Deal Flow is not affiliated with them.

## License

MIT. Built by Gary España.
