"""Run the 5 test briefs against the real AI: python run_test_briefs.py
Uses 5 to 15 requests of the free quota, more if the AI service is busy. The expected must-haves are
written by hand in test_briefs.json, so an AI that misreads a brief fails here."""
import json
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.ai_provider import AIError
from app.catalogue import inr, total_price
from app.design_agent import design
from app.design_checks import check_design
from app.flat import LIVING

BRIEFS = Path(__file__).with_name("test_briefs.json")


def run_brief(b: dict) -> tuple[bool, str]:
    """Whether the brief passed, and a report to print."""
    start = time.time()
    try:
        r = design(b["brief"], b["budget"], b["city"])
    except AIError as e:
        return False, f"FAIL {b['name']}: {e} ({time.time() - start:.0f} s)"
    items = r["design"]["items"]
    if b["possible"]:
        wrong = check_design(LIVING, items, b["must"], b["budget"], b["city"], b.get("avoid", []))
    else:  # passes when the app says that it cannot be done
        wrong = [] if not r["ok"] and r["note"] else ["Did not say that the budget is too small"]
    counts = Counter((i["type"], i["level"]) for i in items)
    lines = [
        f"{'FAIL' if wrong else 'PASS'} {b['name']}: {inr(total_price(LIVING, items, b['city']))} of {inr(b['budget'])}, "
        f"{r['attempts']} tries, {time.time() - start:.0f} s",
        ", ".join(f"{n} {type_} ({level})" for (type_, level), n in counts.items()),
        r["summary"],
        *(f"! {line}" for line in [*wrong, r["note"]] if line),
    ]
    return not wrong, "\n     ".join(lines)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    briefs = json.loads(BRIEFS.read_text(encoding="utf-8"))
    with ThreadPoolExecutor(len(briefs)) as pool:
        results = list(pool.map(run_brief, briefs))
    for _, report in results:
        print(report)
    passed = sum(ok for ok, _ in results)
    print(f"{passed} of {len(results)} passed")
    return int(passed < len(results))


if __name__ == "__main__":
    sys.exit(main())
