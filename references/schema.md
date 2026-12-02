# Deal file schema

One JSON object per deal. `examples/harborline-deal.json` is a complete, fictional example.

```json
{
  "methodology": "MEDDPICC",
  "asOf": "2026-11-30",
  "deal": { ... },
  "signals": { ... },
  "stakeholders": [ ... ],
  "plan": [ ... ],
  "criticalEvent": { ... }
}
```

| Field | Required | Notes |
|---|---|---|
| `methodology` | no | The view the page opens in: `MEDDPICC` (default), `MEDDIC`, `BANT`, `SPICED` or `Challenger`. Readers can switch on the page, and `#method=BANT` at the end of the URL opens a specific view. |
| `asOf` | no | `YYYY-MM-DD`. Puts the "Today" marker on the path to close of a rendered map. The web app always uses the real date and sets `asOf` to it when it saves or exports a deal. |
| `deal` | yes | See below. |
| `signals` | no | Evidence keyed by signal name. Any signal left out shows as missing. |
| `stakeholders` | no | The buying committee. |
| `plan` | no | The mutual action plan. |
| `criticalEvent` | no | The date the customer is working back from. Drawn as the end of the route. |

## deal

| Field | Required | Example |
|---|---|---|
| `name` | yes | `"AP automation rollout"` |
| `account` | no | `"Harborline Freight Co."` |
| `amount` | no | `142000` (a number, no symbols) |
| `currency` | no | `"USD"` (ISO code; default USD) |
| `stage` | no | `"Evaluation"` |
| `closeDate` | no | `"2027-01-23"` |
| `owner` | no | `"Alex Rivera"` |
| `product` | no | `"Relay AP Automation"` |

## signals

Each signal is `{ "status": "confirmed" | "partial" | "missing", "evidence": "...", "next": "..." }`.

| Signal | What it captures |
|---|---|
| `metrics` | The measurable outcome the buyer will sign off on |
| `economic_buyer` | Who can approve the spend, and whether the seller has met them |
| `decision_criteria` | What vendors will be scored on |
| `decision_process` | Who approves, in what order, by when |
| `paper_process` | Legal, security and procurement steps and their lead times |
| `pain` | The problem costing the buyer money or risk today |
| `champion` | Who sells internally when the seller isn't in the room |
| `competition` | Every alternative, including doing nothing |
| `budget` | Whether money is set aside, and how much |
| `timeline` | When they need it working, and why |
| `situation` | Their current setup and the facts around it |
| `impact` | What the problem costs, in numbers |
| `critical_event` | The date after which waiting costs them something |
| `insight` | The idea the seller taught that reframed the problem (Challenger "teach") |
| `tailor` | Whether the message is shaped for each stakeholder |
| `take_control` | Whether there is a mutual plan the buyer owns too |

## stakeholders

```json
{ "id": "marcus", "name": "Marcus Oyelaran", "title": "Controller", "role": "Champion",
  "sentiment": "supporter", "influence": 4, "engagement": 3, "reportsTo": "dana",
  "notes": "Owns the audit remediation plan.", "covers": ["champion"] }
```

- `role`: `Economic Buyer`, `Champion`, `Technical Buyer`, `Procurement`, `Influencer`, `Blocker`, `Coach` or `User`.
- `sentiment`: `supporter`, `neutral`, `detractor` or `unknown`.
- `influence`: 1–5, where 5 sits closest to the center of the map.
- `engagement`: 0–3. 0 draws a dashed line, meaning no contact yet.
- `reportsTo` (optional): another stakeholder's `id`. Drawn as a dotted curve.
- `covers` (optional): the signals this person speaks to. When someone selects the person, these rows light up on the board. If you leave it out, the role decides.
- `example` (optional): `true` marks a made-up starter person, not someone from the deal. See [Example entries](#example-entries).

## plan

```json
{ "date": "2026-12-12", "step": "Business case review with CFO", "owner": "Marcus", "status": "at_risk" }
```

`status` is `done`, `next`, `planned` or `at_risk`. Keep `step` under about 36 characters so it fits on two lines. `example` (optional) works as it does for stakeholders.

## criticalEvent

```json
{ "date": "2027-04-06", "label": "Q2 audit fieldwork starts" }
```

`example` (optional) works as it does for stakeholders.

## Example entries

A new deal in the web app starts with example people (Jane Doe, Mary Sue, Gary Stew, John Roe, Sam Poe), an example plan dated from today, and an example critical event, so the map has shape before the rep has typed anything. Each carries `"example": true`:

```json
{ "id": "jane-doe", "name": "Jane Doe", "title": "CFO", "role": "Economic Buyer", "sentiment": "unknown",
  "influence": 5, "engagement": 0, "example": true }
```

- The flag is optional and only ever `true` or `false`. Leaving it out means the entry is real.
- The web app removes the flag as soon as the rep edits that entry: renaming a person, or changing any field of a plan step or the critical event. Its banner counts what is left and has a **Remove all examples** button, and export offers to leave examples out.
- Rendered maps show example people in grey italics with "example" under their name, and say how many examples remain.
- Claude never writes `example`. Everything Claude puts in a deal file comes from the user's material.

## Checks

`scripts/render.py` and the web app (`validate()` in `templates/deal-map.html`) run the same checks with the same messages. A file with any of these problems is refused:

- The file is one JSON object, and `deal.name` is filled in.
- `methodology`, if given, is one of the five names above.
- `asOf`, `deal.closeDate`, every `plan[].date` and `criticalEvent.date` are real dates written `YYYY-MM-DD`.
- `deal.amount`, if given, is a plain number.
- Every known signal's `status` is `confirmed`, `partial` or `missing`.
- Every stakeholder has an `id` and a `name`, and ids are unique. `sentiment` is one of the four values, `influence` is a number from 1 to 5, and `engagement` is a number from 0 to 3.
- Every plan step has a `step`, and `status` is one of the four values.
- `criticalEvent`, if given, has a `label`.
- Every `example`, if given, is `true` or `false`.

These only produce notes: example entries still in the deal (counted), unknown signals (ignored), signals left out (shown as missing), an unknown `role` (no badge), unknown `covers` entries, and a `reportsTo` that matches no stakeholder.

Fields Deal Flow doesn't know are kept as they are. The web app saves, exports and imports them unchanged.
