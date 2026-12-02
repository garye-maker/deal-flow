---
name: deal-flow
description: Turns a sales deal's notes, call transcripts or CRM fields into an interactive deal map showing qualification gaps, the buying committee, the path to close and a suggested forecast call. MEDDPICC by default, with MEDDIC, BANT, SPICED and Challenger one click away. Use when someone asks to map, qualify, inspect, review or forecast a deal or opportunity.
---

# Deal Flow

Deal Flow turns what a seller knows about one opportunity into a single interactive HTML page:

- **Path to close:** the mutual action plan drawn as a route from first meeting to the customer's critical event, with today's position and at-risk steps marked.
- **Qualification board:** every element of the chosen methodology, marked confirmed, partly there or missing, with the evidence and the next move.
- **Buying committee:** who is involved, how much influence they have, where they stand and how engaged they are.
- **Forecast call and next three moves**, both recalculated when the reader switches methodology.

All five methodologies read the same set of evidence (the *signals*), so one deal file renders under any of them.

## Workflow

1. **Collect the facts.** Read everything the user gave you: notes, emails, call transcripts, a CRM export. Read it all before you write anything.
2. **Ask only what changes the call.** If the user is present and the material doesn't say, ask at most three questions, and only about things that move the forecast: who the economic buyer is and whether the seller has met them, what the paper process is, and what date the customer is working back from. Otherwise leave the signal `missing`. A visible gap is useful output.
3. **Write the deal file.** Follow `references/schema.md`. Fill every signal you have evidence for, so every methodology renders fully. Set `methodology` to the one the user's team uses (MEDDPICC if they don't say), and set `asOf` to today's date.
4. **Render it.** Run `python3 scripts/render.py deal.json -o <account>-deal-map.html`. The script validates the file and prints any problems; fix them and run it again. If you can't run code, copy `templates/deal-map.html` and replace the text `__DEAL_DATA__` with the deal JSON.
5. **Deliver it.** Give the user the HTML file and a three-line readout: the score and suggested forecast under their methodology, the biggest gap, and the first next move.
6. **Point them to the web app for edits.** The rendered map is read-only. To change a status, add a stakeholder or update the plan themselves, the user can open the map and choose **Edit a copy**, or import the deal `.json` file in the web app at https://garye-maker.github.io/deal-flow/ (Deal → Import deal file). Deals they edit there stay in their browser, and **Export deal file** gives back a `.json` you can render again. If they'd rather not share notes with you, the web app's **Copy AI prompt** gives them a prompt with these same rules to use in another AI tool their company approves.

## Rules for the evidence

- **Never invent anything.** No made-up people, titles, numbers, dates or quotes. If the material doesn't say it, the signal is `missing` and its evidence is an empty string.
- **Statuses:**
  - `confirmed`: the buyer said or showed it, and it is in writing or backed by a second person.
  - `partial`: one person said it, or the seller is inferring it.
  - `missing`: no evidence.
- **Evidence** is one or two sentences about what the buyer said or did, naming who said it and when if known. Write it in plain words, not CRM shorthand.
- **next** is one concrete action with an owner and, ideally, a date. Leave it out for confirmed signals.
- **Stakeholders** come only from the material. Influence (1–5) is how much their opinion moves the decision; engagement (0–3) is how much contact the seller has had. Use `unknown` sentiment when nobody knows where a person stands.
- **Never set `"example": true`.** That flag marks the web app's made-up starter entries (Jane Doe, Mary Sue and the starter plan). If a file you're updating has entries marked as examples, replace them with real people and steps from the material, or drop them.
- **Plan steps** are dated, in the customer's language where possible, with a status of `done`, `next`, `planned` or `at_risk`. Mark a step `at_risk` when it isn't booked or depends on a missing signal.

## Methodologies

`references/methodologies.md` lists which signal feeds each element of MEDDPICC, MEDDIC, BANT, SPICED and Challenger, and how the score and forecast are calculated. Read it when the user asks why a score or forecast came out the way it did, or wants to add a methodology.

## Privacy

The page is self-contained: the deal data and the Overpass font sit inside the file, and it makes no network requests. The web app stores deals only in the user's browser. Treat a map of a real deal like the CRM record it came from. Don't publish one, and use the fictional example in `examples/` for demos.
