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
| `asOf` | no | `YYYY-MM-DD`. Puts the "Today" marker on the path to close. |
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

## plan

```json
{ "date": "2026-12-12", "step": "Business case review with CFO", "owner": "Marcus", "status": "at_risk" }
```

`status` is `done`, `next`, `planned` or `at_risk`. Keep `step` under about 36 characters so it fits on two lines.

## criticalEvent

```json
{ "date": "2027-04-06", "label": "Q2 audit fieldwork starts" }
```
