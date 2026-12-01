# Deal Flow

A Claude skill that turns one sales deal into an interactive map: where the deal is qualified, who is in the buying committee, what stands between today and signature, and what forecast call the evidence supports.

Give Claude your call notes, emails or a CRM export. You get back a single HTML page you can open in any browser, share in a deal review, or keep next to the opportunity.

![Deal map for a fictional AP automation deal: score 63, suggested forecast Best case, and the path to close from discovery to the customer's audit deadline](docs/deal-map-hero.png)

**[Open the live demo](https://garye-maker.github.io/deal-flow/)** (a fictional deal; switch methodologies at the top of the page).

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

## Install

**Claude Code**

```bash
git clone https://github.com/garye-maker/deal-flow ~/.claude/skills/deal-flow
```

**Claude apps:** zip the `deal-flow` folder and upload it as a skill in Claude's settings.

## Use

Ask Claude something like:

> Map this deal. Here are my notes from the last three calls and the opportunity fields from Salesforce.

> We run SPICED. Qualify the Harborline deal and tell me what to fix before Friday's forecast call.

Claude extracts the evidence, asks up to three questions about things that would change the forecast, writes the deal file, and renders the page. Anything it can't find stays marked as missing, because a visible gap is more useful than a guess.

To render a deal file yourself:

```bash
python3 scripts/render.py examples/harborline-deal.json -o harborline-deal-map.html
```

The script uses only the Python standard library and checks the file before writing the page.

## Repository layout

```
SKILL.md                     instructions Claude follows
templates/deal-map.html      the interactive page (HTML, CSS, JavaScript, no dependencies)
scripts/render.py            validates a deal file and builds the page
references/schema.md         the deal file format
references/methodologies.md  element-to-evidence mapping, scoring, forecast rules
examples/                    a fictional deal and its rendered map
docs/                        demo page and screenshots
```

## Privacy

The page is a single file with the deal data inside it. The only thing it loads is the Overpass web font. Treat a map of a real deal like the CRM record it came from, and use the fictional example for demos.

## License

MIT. Built by Gary España.
