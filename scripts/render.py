#!/usr/bin/env python3
"""Render a Deal Flow deal map.

Usage:
    python3 scripts/render.py deal.json -o deal-map.html
    python3 scripts/render.py examples/harborline-deal.json --site -o docs/index.html

Reads a deal file (see references/schema.md), checks it, and writes one
self-contained HTML page built from templates/deal-map.html. Standard library only.

By default the page is a read-only deal map with the Overpass font embedded, so it
makes no network requests; its "Edit a copy" button opens the deal in the web app.
With --site the page is the web app itself (docs/index.html), with the deal as its
built-in sample and the fonts loaded from docs/fonts/.

The checks here and validate() in templates/deal-map.html follow the same rules and
print the same messages; tests/run.mjs fails if they drift apart.
"""
import argparse
import base64
import datetime as dt
import html
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "templates" / "deal-map.html"
FONTS = ROOT / "docs" / "fonts"
APP_URL = "https://garye-maker.github.io/deal-flow/"

# Same order as SIGNALS in the template; sorted where a message lists them.
SIGNALS = [
    "metrics", "economic_buyer", "decision_criteria", "decision_process", "paper_process",
    "pain", "champion", "competition", "budget", "timeline", "situation", "impact",
    "critical_event", "insight", "tailor", "take_control",
]
STATUSES = ["confirmed", "partial", "missing"]
SENTIMENTS = ["supporter", "neutral", "detractor", "unknown"]
PLAN_STATUSES = ["done", "next", "planned", "at_risk"]
METHODS = ["MEDDPICC", "MEDDIC", "BANT", "SPICED", "Challenger"]
ROLES = ["Economic Buyer", "Champion", "Technical Buyer", "Procurement", "Influencer",
         "Blocker", "Coach", "User"]
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def is_obj(v):
    return isinstance(v, dict)


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def present(v):
    return v is not None and v != ""


def one_of(v, allowed):
    return isinstance(v, str) and v in allowed


def non_empty(v):
    return isinstance(v, str) and v.strip() != ""


def got(v):
    if v is None:
        return "nothing"
    s = json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    return s[:37] + "..." if len(s) > 40 else s


def is_date(v):
    if not isinstance(v, str) or not DATE_RE.match(v) or int(v[:4]) < 1000:
        return False
    try:
        dt.date.fromisoformat(v)
        return True
    except ValueError:
        return False


def check_date(value, label, problems):
    if not is_date(value):
        problems.append(f"{label} must be a date written as YYYY-MM-DD, like 2027-01-23. Got {got(value)}.")


def validate(data):
    """Return (problems, warnings). Problems stop rendering; warnings are printed as notes."""
    problems, warnings = [], []
    if not is_obj(data):
        problems.append('The deal file must be one JSON object (it should start with "{").')
        return problems, warnings

    deal = data.get("deal")
    if deal is not None and not is_obj(deal):
        problems.append("deal must be an object holding the deal's facts, like its name and amount.")
    elif not is_obj(deal) or not non_empty(deal.get("name")):
        problems.append("The deal needs a name: fill in deal.name.")
    deal = deal if is_obj(deal) else {}
    if present(data.get("methodology")) and not one_of(data["methodology"], METHODS):
        problems.append("methodology must be one of MEDDPICC, MEDDIC, BANT, SPICED or Challenger. "
                        f"Got {got(data['methodology'])}.")
    if present(data.get("asOf")):
        check_date(data["asOf"], "The as-of date (asOf)", problems)
    if present(deal.get("closeDate")):
        check_date(deal["closeDate"], "The close date (deal.closeDate)", problems)
    if present(deal.get("amount")) and not is_num(deal["amount"]):
        problems.append("The amount (deal.amount) must be a plain number like 142000, with no currency "
                        f"symbol or commas. Got {got(deal['amount'])}.")

    signals = data.get("signals")
    if signals is not None and not is_obj(signals):
        problems.append('signals must be an object with one entry per signal, like "pain": {"status": "partial", ...}.')
        signals = {}
    signals = signals or {}
    for key, value in signals.items():
        if key not in SIGNALS:
            warnings.append(f"Signal \"{key}\" isn't one Deal Flow knows, so it will be ignored.")
            continue
        status = value.get("status") if is_obj(value) else value
        if not one_of(status, STATUSES):
            problems.append(f'The status of signal "{key}" (signals.{key}.status) must be confirmed, '
                            f"partial or missing. Got {got(status)}.")
    missing = [k for k in sorted(SIGNALS) if k not in signals]
    if missing:
        warnings.append("No entry for " + ", ".join(missing) + " (shown as missing).")

    people = data.get("stakeholders")
    if people is not None and not isinstance(people, list):
        problems.append("stakeholders must be a list of people.")
        people = []
    ids, who_by_index = [], []
    examples = [0]

    def example_flag(v, label):
        if present(v) and not isinstance(v, bool):
            problems.append(f"{label} must be true or false. Got {got(v)}.")
        if v is True:
            examples[0] += 1

    for i, p in enumerate(people or []):
        n, where = i + 1, f"stakeholders[{i}]"
        if not is_obj(p):
            problems.append(f"Stakeholder {n} ({where}) must be an object with an id and a name.")
            who_by_index.append(None)
            continue
        who = f'Stakeholder "{p["name"]}"' if non_empty(p.get("name")) else f"Stakeholder {n}"
        who_by_index.append(who)
        pid = p.get("id")
        if not non_empty(pid) or not non_empty(p.get("name")):
            problems.append(f"Stakeholder {n} ({where}) needs both an id and a name.")
        if non_empty(pid) and pid in ids:
            problems.append(f'Stakeholder {n} ({where}) has the id "{pid}", which another stakeholder '
                            "already uses. Each id must be unique.")
        if non_empty(pid):
            ids.append(pid)
        if present(p.get("sentiment")) and not one_of(p["sentiment"], SENTIMENTS):
            problems.append(f"{who}'s sentiment ({where}.sentiment) must be supporter, neutral, detractor "
                            f"or unknown. Got {got(p['sentiment'])}.")
        inf = p.get("influence")
        if present(inf) and not (is_num(inf) and 1 <= inf <= 5):
            problems.append(f"{who}'s influence ({where}.influence) must be a number from 1 to 5. Got {got(inf)}.")
        eng = p.get("engagement")
        if present(eng) and not (is_num(eng) and 0 <= eng <= 3):
            problems.append(f"{who}'s engagement ({where}.engagement) must be a number from 0 to 3. Got {got(eng)}.")
        example_flag(p.get("example"), f"{who}'s example flag ({where}.example)")
        if present(p.get("role")) and not one_of(p["role"], ROLES):
            warnings.append(f"{who}'s role {got(p['role'])} isn't one of " + ", ".join(ROLES[:-1])
                            + " or User, so the map won't show a role badge.")
        covers = p.get("covers")
        if present(covers):
            if not isinstance(covers, list):
                warnings.append(f"{who}'s covers should be a list of signal names.")
            else:
                for c in covers:
                    if not one_of(c, SIGNALS):
                        warnings.append(f"{who} covers {got(c)}, which isn't a known signal.")
    for i, p in enumerate(people or []):
        if not is_obj(p):
            continue
        boss = p.get("reportsTo")
        if present(boss) and boss not in ids:
            warnings.append(f"{who_by_index[i]} reports to {got(boss)}, but no stakeholder has that id.")

    plan = data.get("plan")
    if plan is not None and not isinstance(plan, list):
        problems.append("plan must be a list of steps.")
        plan = []
    for i, step in enumerate(plan or []):
        n, where = i + 1, f"plan[{i}]"
        if not is_obj(step):
            problems.append(f"Plan step {n} ({where}) must be an object with a date, a step and a status.")
            continue
        check_date(step.get("date"), f"Plan step {n}'s date ({where}.date)", problems)
        if not non_empty(step.get("step")):
            problems.append(f"Plan step {n} ({where}.step) needs a short description.")
        if present(step.get("status")) and not one_of(step["status"], PLAN_STATUSES):
            problems.append(f"Plan step {n}'s status ({where}.status) must be done, next, planned or at_risk. "
                            f"Got {got(step['status'])}.")
        example_flag(step.get("example"), f"Plan step {n}'s example flag ({where}.example)")

    ce = data.get("criticalEvent")
    if ce is not None:
        if not is_obj(ce):
            problems.append("criticalEvent must be an object with a date and a label.")
        else:
            check_date(ce.get("date"), "The critical event's date (criticalEvent.date)", problems)
            if not non_empty(ce.get("label")):
                problems.append("The critical event (criticalEvent.label) needs a label.")
            example_flag(ce.get("example"), "The critical event's example flag (criticalEvent.example)")
    if examples[0]:
        n = examples[0]
        warnings.append(f"This deal still has {n} " + ("example entry" if n == 1 else "example entries")
                        + ' (marked "example": true). Replace them with real people and steps from the deal, or remove them.')
    return problems, warnings


def embed_fonts(page):
    """Swap url("fonts/x.woff2") for data: URIs so the page needs nothing else."""
    def repl(match):
        path = FONTS / pathlib.Path(match.group(1)).name
        if not path.exists():
            return match.group(0)
        data = base64.b64encode(path.read_bytes()).decode("ascii")
        return f'url("data:font/woff2;base64,{data}")'
    return re.sub(r'url\("fonts/([^"]+)"\)', repl, page)


def build(data, site=False, app_url=APP_URL):
    page = TEMPLATE.read_text(encoding="utf-8")
    deal = data.get("deal") or {}
    title = " ".join(str(x) for x in [deal.get("account"), deal.get("name")] if x) or "Deal map"
    # Escape every "<" so nothing in the deal can close the <script> tag early.
    payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    page = page.replace("<title>Deal map</title>", f"<title>{html.escape(title)}</title>", 1)
    page = page.replace("__DEAL_DATA__", payload, 1)
    page = page.replace('<meta name="dealflow-app" content="https://garye-maker.github.io/deal-flow/">',
                        f'<meta name="dealflow-app" content="{html.escape(app_url)}">', 1)
    if site:
        page = page.replace('<meta name="dealflow-mode" content="map">', '<meta name="dealflow-mode" content="app">', 1)
        page = page.replace(f"<title>{html.escape(title)}</title>", "<title>Deal Flow</title>", 1)
    else:
        page = embed_fonts(page)
    return page


def main():
    parser = argparse.ArgumentParser(description="Render a Deal Flow deal map.")
    parser.add_argument("deal", help="path to the deal JSON file")
    parser.add_argument("-o", "--out", help="output HTML path (default: <deal>-map.html)")
    parser.add_argument("--site", action="store_true",
                        help="build the web app (docs/index.html) with this deal as its sample")
    parser.add_argument("--app-url", default=APP_URL, help="where 'Edit a copy' opens the web app")
    args = parser.parse_args()

    if not TEMPLATE.exists():
        sys.exit(f"error: template not found at {TEMPLATE}")
    src = pathlib.Path(args.deal)
    try:
        data = json.loads(src.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"error: {src} isn't valid JSON (line {e.lineno}, column {e.colno}: {e.msg})")
    problems, warnings = validate(data)
    for w in warnings:
        print("note:", w, file=sys.stderr)
    if problems:
        for p in problems:
            print("error:", p, file=sys.stderr)
        sys.exit(1)

    out = pathlib.Path(args.out) if args.out else src.with_name(src.stem + "-map.html")
    out.write_text(build(data, site=args.site, app_url=args.app_url), encoding="utf-8")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
