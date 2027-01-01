"""Run the test briefs against the real AI: python run_test_briefs.py
Uses 5 to 15 requests of the free quota, more if the AI service is busy. The expected must-haves are
written by hand in test_briefs.json, so an AI that misreads a brief fails here."""
import json
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.ai_provider import AIError
from app.catalogue import flat_price, inr
from app.design_agent import design
from app.design_checks import check_budget, check_room
from app.flat import SAMPLE, Home
from tests.second_flat import SECOND

BRIEFS = Path(__file__).with_name("test_briefs.json")


def broken_rules(home: Home, b: dict, items: list[dict]) -> list[str]:
    wrong = check_budget(home, items, b["budget"], b["city"])
    for room in home.furnished:
        here = [i for i in items if i["room"] == room.id]
        problems = check_room(room, here, b["must"].get(room.id, []), b.get("avoid", []))
        wrong += [f"{room.name}: {text}" for text in problems or ([] if here else ["Empty"])]
    if flat_price(home, items, b["city"]) <= b.get("moreThan", 0):  # a large budget should show
        wrong.append(f"Costs no more than {inr(b['moreThan'])}")
    return wrong


def run_brief(b: dict) -> tuple[bool, str]:
    """Whether the brief passed, and a report to print."""
    start, home = time.time(), SECOND if b.get("secondFlat") else SAMPLE
    try:
        r = design(home, b["brief"], b["budget"], b["city"])
    except AIError as e:
        return False, f"FAIL {b['name']}: {e} ({time.time() - start:.0f} s)"
    items = r["design"]["items"]
    if b["possible"]:
        wrong = broken_rules(home, b, items)
    else:  # passes when the app says that it cannot be done
        wrong = [] if not r["ok"] and r["note"] else ["Did not say that the budget is too small"]
    lines = [
        f"{'FAIL' if wrong else 'PASS'} {b['name']}: {inr(flat_price(home, items, b['city']))} of {inr(b['budget'])}, "
        f"{r['attempts']} tries, {time.time() - start:.0f} s",
    ]
    for room in home.furnished:
        counts = Counter((i["type"], i["level"]) for i in items if i["room"] == room.id)
        lines.append(f"{room.name}: {', '.join(f'{n} {type_} ({level})' for (type_, level), n in counts.items())}")
        lines.append(f"  {r['summaries'][room.id]}")
    lines += [f"! {line}" for line in [*wrong, r["note"], *(f"No room for {name}" for name in r["left_out"])] if line]
    return not wrong, "\n     ".join(lines)


def run_all(run, cases: list) -> int:
    """Run the cases at the same time and print the reports. Returns the exit code."""
    sys.stdout.reconfigure(encoding="utf-8")
    with ThreadPoolExecutor(len(cases)) as pool:
        results = list(pool.map(run, cases))
    for _, report in results:
        print(report)
    passed = sum(ok for ok, _ in results)
    print(f"{passed} of {len(results)} passed")
    return int(passed < len(results))


if __name__ == "__main__":
    sys.exit(run_all(run_brief, json.loads(BRIEFS.read_text(encoding="utf-8"))))
