# Methodologies, scoring and the forecast call

Every methodology reads the same signals, so a deal written once renders under all five. The table shows which signal feeds each element.

| Methodology | Elements, with the signal behind each |
|---|---|
| MEDDPICC (default) | Metrics `metrics`, Economic buyer `economic_buyer`, Decision criteria `decision_criteria`, Decision process `decision_process`, Paper process `paper_process`, Identified pain `pain`, Champion `champion`, Competition `competition` |
| MEDDIC | Metrics, Economic buyer, Decision criteria, Decision process, Identified pain, Champion (same signals as above) |
| BANT | Budget `budget`, Authority `economic_buyer`, Need `pain`, Timeline `timeline` |
| SPICED | Situation `situation`, Pain `pain`, Impact `impact`, Critical event `critical_event`, Decision `decision_process` |
| Challenger | Teach `insight`, Tailor `tailor`, Take control `take_control`, Mobilizer `champion` |

## Score

Each element counts 1 if its signal is confirmed, 0.5 if partial and 0 if missing. The score is the average across the methodology's elements, from 0 to 100. Every element has the same weight, so the score reads as "how much of this methodology the deal has covered."

## Suggested forecast

| Call | Rule |
|---|---|
| Commit | Score of 80 or more, economic buyer confirmed, and paper process not missing |
| Best case | Score of 55 or more, but at least one Commit condition not met |
| Pipeline | Score below 55 |

The economic buyer and paper process conditions apply in every view, including BANT and Challenger, because deals that slip at the end most often slip there. The page lists which conditions are holding a deal back.

## Next three moves

The page lists the methodology's missing elements first and then its partial ones, each in the methodology's own order. It uses the signal's `next` action when there is one, and otherwise the element's default prompt.

## Adding a methodology

Add an entry to `METHODS` in `templates/deal-map.html` with a short `blurb` and a list of elements (`k` badge letters, `name`, `sig`, and a default `ask`). Add its name to `ORDER` so it gets a button, and to `METHODS` in `scripts/render.py` so the file can open in it. Use existing signals where you can. A new signal also needs a row in `references/schema.md`, an entry in `SIGNALS` in both `templates/deal-map.html` and `scripts/render.py`, and the methodology name added to the "methodology must be one of" message in both files. Then rebuild `docs/index.html` and run `node tests/run.mjs`, which fails if the two sets of checks disagree.
