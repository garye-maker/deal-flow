#!/usr/bin/env python3
"""Render a Deal Flow deal map.

Usage:
    python3 scripts/render.py deal.json -o deal-map.html

Reads a deal file (see references/schema.md), checks it, and writes one
self-contained HTML page built from templates/deal-map.html. Standard library only.
"""
import argparse
import datetime as dt
import html
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "templates" / "deal-map.html"

SIGNALS = {
    "metrics", "economic_buyer", "decision_criteria", "decision_process", "paper_process",
    "pain", "champion", "competition", "budget", "timeline", "situation", "impact",
    "critical_event", "insight", "tailor", "take_control",
}
STATUSES = {"confirmed", "partial", "missing"}
SENTIMENTS = {"supporter", "neutral", "detractor", "unknown"}
PLAN_STATUSES = {"done", "next", "planned", "at_risk"}
METHODS = {"MEDDPICC", "MEDDIC", "BANT", "SPICED", "Challenger"}


def check_date(value, where, problems):
    try:
        dt.date.fromisoformat(str(value))
    except ValueError:
        problems.append(f"{where}: '{value}' is not a YYYY-MM-DD date")


def validate(data):
    problems, warnings = [], []
    deal = data.get("deal") or {}
    if not deal.get("name"):
        problems.append("deal.name is required")
    if data.get("methodology") and data["methodology"] not in METHODS:
        problems.append(f"methodology must be one of {sorted(METHODS)}")
    if data.get("asOf"):
        check_date(data["asOf"], "asOf", problems)
    if deal.get("closeDate"):
        check_date(deal["closeDate"], "deal.closeDate", problems)

    signals = data.get("signals") or {}
    for key, value in signals.items():
        if key not in SIGNALS:
            warnings.append(f"signals.{key} is not a known signal and will be ignored")
            continue
        if (value or {}).get("status") not in STATUSES:
            problems.append(f"signals.{key}.status must be confirmed, partial or missing")
    missing = sorted(SIGNALS - set(signals))
    if missing:
        warnings.append("no entry for " + ", ".join(missing) + " (shown as missing)")

    ids = set()
    for i, person in enumerate(data.get("stakeholders") or []):
        where = f"stakeholders[{i}]"
        if not person.get("id") or not person.get("name"):
            problems.append(f"{where} needs an id and a name")
        if person.get("id") in ids:
            problems.append(f"{where}: duplicate id '{person.get('id')}'")
        ids.add(person.get("id"))
        if person.get("sentiment", "unknown") not in SENTIMENTS:
            problems.append(f"{where}.sentiment must be one of {sorted(SENTIMENTS)}")
    for person in data.get("stakeholders") or []:
        boss = person.get("reportsTo")
        if boss and boss not in ids:
            warnings.append(f"{person.get('name')}: reportsTo '{boss}' is not a stakeholder id")

    for i, step in enumerate(data.get("plan") or []):
        check_date(step.get("date"), f"plan[{i}].date", problems)
        if step.get("status", "planned") not in PLAN_STATUSES:
            problems.append(f"plan[{i}].status must be one of {sorted(PLAN_STATUSES)}")
    ce = data.get("criticalEvent")
    if ce:
        check_date(ce.get("date"), "criticalEvent.date", problems)
    return problems, warnings


def main():
    parser = argparse.ArgumentParser(description="Render a Deal Flow deal map.")
    parser.add_argument("deal", help="path to the deal JSON file")
    parser.add_argument("-o", "--out", help="output HTML path (default: <deal>-map.html)")
    args = parser.parse_args()

    src = pathlib.Path(args.deal)
    data = json.loads(src.read_text(encoding="utf-8"))
    problems, warnings = validate(data)
    for w in warnings:
        print("note:", w, file=sys.stderr)
    if problems:
        for p in problems:
            print("error:", p, file=sys.stderr)
        sys.exit(1)

    payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    page = TEMPLATE.read_text(encoding="utf-8")
    title = " ".join(x for x in [data["deal"].get("account"), data["deal"]["name"]] if x)
    page = page.replace("<title>Deal map</title>", f"<title>{html.escape(title)}</title>", 1)
    page = page.replace("__DEAL_DATA__", payload, 1)

    out = pathlib.Path(args.out) if args.out else src.with_name(src.stem + "-map.html")
    out.write_text(page, encoding="utf-8")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
