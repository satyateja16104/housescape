"""Run the 20 test briefs against the real AI: python run_test_briefs.py
With --alone, the AI also chooses the positions, in one try and without any help from code, to compare.
Names of briefs after that only run those, for example: python run_test_briefs.py "tight budget"
Uses 40 to 80 requests of the free quota, or 20 with --alone. What each brief should give is written by hand in
test_briefs.json, so an AI that misreads a brief fails here. The backup AI is not used: this measures one model."""
import json
import logging
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from pathlib import Path
from statistics import median

from app import ai_provider
from app.catalogue import flat_price, inr
from app.design_agent import design
from app.design_checks import check_budget, check_room, missing_items
from app.flat import SAMPLE, Home
from tests.ai_alone import design_alone
from tests.plan_drawing import load

BRIEFS = Path(__file__).with_name("test_briefs.json")
AT_ONCE = 4  # more would slow down the solver, which has a time limit, and go over the requests per minute
USD_PER_MILLION = (0.30, 2.50)  # tokens in and out of gemini-3.5-flash-lite, ai.google.dev/gemini-api/docs/pricing, 2 January 2027


class PatientAI:
    """Waits when the AI service is busy, and keeps count. Waiting says nothing about the design, so it is not in the time."""

    def __init__(self):
        self.requests, self.waited = 0, 0.0

    def __call__(self, *question):
        for wait in (15, 30, 60, None):
            start = time.time()
            try:
                self.requests += 1
                return ai_provider.generate(*question, use_backup=False)
            except ai_provider.AIError as e:
                if wait is None or not e.use_fallback or "today" in str(e):
                    raise
                time.sleep(wait)
                self.waited += time.time() - start


class TokenCount(logging.Handler):
    """Adds up the tokens that ai_provider logs."""

    used = (0, 0)

    def emit(self, record):
        if record.msg.startswith("Tokens"):
            self.used = tuple(a + b for a, b in zip(self.used, record.args))


def home_of_brief(b: dict) -> Home:
    return Home(load(b["plan"])["rooms"]) if "plan" in b else SAMPLE


def broken_rules(home: Home, b: dict, items: list[dict]) -> list[str]:
    wrong = check_budget(home, items, b["budget"], b["city"])
    for room in home.furnished:
        here = [i for i in items if i["room"] == room.id]
        problems = check_room(room, here, b["must"].get(room.id, []), b.get("avoid", {}).get(room.id, []))
        wrong += [f"{room.name}: {text}" for text in problems or ([] if here else ["Empty"])]
    return wrong


def other_wishes(home: Home, b: dict, r: dict) -> list[str]:
    """What the brief asked for besides items, and whether the app was right to be content."""
    items, wrong = r["design"]["items"], []
    if flat_price(home, items, b["city"]) <= b.get("moreThan", 0):  # a large budget should show
        wrong.append(f"Costs no more than {inr(b['moreThan'])}")
    wrong += [f"The {i['type']} is {i['level']}" for i in items if i["level"] != b.get("levels", {}).get(i["type"], i["level"])]
    if b.get("unavailable") and not r["needs"]["not_available"]:
        wrong.append("Did not say what the catalogue does not have")
    if not r["ok"]:
        wrong.append("Said that it cannot be done")
    return wrong


def run_brief(b: dict, alone: bool) -> tuple[bool, str, dict | None]:
    """Whether the brief passed, a report to print, and the numbers for the summary."""
    home, ask, start = home_of_brief(b), PatientAI(), time.time()
    try:
        r = (design_alone if alone else design)(home, b["brief"], b["budget"], b["city"], generate=ask)
    except ai_provider.AIError as e:
        return False, f"NO ANSWER {b['name']}: {e}", None
    seconds, items = time.time() - start - ask.waited, r["design"]["items"]
    rules = broken_rules(home, b, items)
    if "says" not in b:
        wrong = rules + other_wishes(home, b, r)
    else:  # passes when it is said that it cannot be done, and why; the AI alone only says yes or no
        said = not r["ok"] and (alone or any(b["says"] in text for text in r["problems"]))
        wrong = [] if said else [f"Did not say: {b['says']}"]
    must = sum(len(types) for types in b["must"].values())
    missing = sum(missing_items([i for i in items if i["room"] == id_], types).total() for id_, types in b["must"].items())
    numbers = {"possible": "says" not in b, "rules": not rules, "budget": not check_budget(home, items, b["budget"], b["city"]), "must": must, "have": must - missing, "seconds": seconds, "requests": ask.requests}
    lines = [
        f"{'FAIL' if wrong else 'PASS'} {b['name']} ({b['group']}): {inr(flat_price(home, items, b['city']))} of {inr(b['budget'])}, "
        f"{r['attempts']} tries, {seconds:.0f} s",
    ]
    for room in home.furnished:
        counts = Counter((i["type"], i["level"]) for i in items if i["room"] == room.id)
        lines.append(f"{room.name}: {', '.join(f'{n} {type_} ({level})' for (type_, level), n in counts.items())}")
        lines.append(f"  {r['summaries'][room.id]}")
    lines += [f"! {line}" for line in [*wrong, r["note"], *(f"The app said: {p}" for p in r["problems"]), *(f"No room for {name}" for name in r["left_out"])] if line]
    return not wrong, "\n     ".join(lines), numbers


def summary(all_numbers: list[dict], tokens: tuple[int, int]) -> str:
    possible = [n for n in all_numbers if n["possible"]]
    if not possible:
        return ""
    cost = sum(t * usd for t, usd in zip(tokens, USD_PER_MILLION)) / 1_000_000 / len(all_numbers)
    return (
        f"Possible briefs: {sum(n['rules'] for n in possible)} of {len(possible)} designs follow every rule, "
        f"{sum(n['budget'] for n in possible)} are within the budget, "
        f"{sum(n['have'] for n in possible)} of {sum(n['must'] for n in possible)} must-haves are there\n"
        f"A design: {median(n['seconds'] for n in all_numbers):.0f} s typical, {max(n['seconds'] for n in all_numbers):.0f} s longest, "
        f"{tokens[0] / len(all_numbers):.0f} tokens in and {tokens[1] / len(all_numbers):.0f} out, {cost:.4f} USD on the paid plan\n"
        f"{sum(n['requests'] for n in all_numbers)} requests"
    )


def run_all(run, cases: list) -> list[tuple]:
    """Run the cases, print the reports and how many passed. The first two values of each result are: passed, report."""
    sys.stdout.reconfigure(encoding="utf-8")
    with ThreadPoolExecutor(AT_ONCE) as pool:
        results = list(pool.map(run, cases))
    for _, report, *_ in results:
        print(report)
    print(f"{sum(r[0] for r in results)} of {len(results)} passed")
    return results


def exit_code(results: list[tuple]) -> int:
    return int(not all(r[0] for r in results))


if __name__ == "__main__":
    alone, names = "--alone" in sys.argv, [a for a in sys.argv[1:] if not a.startswith("--")]
    briefs = [b for b in json.loads(BRIEFS.read_text(encoding="utf-8")) if not names or b["name"] in names]
    counter = TokenCount()
    ai_provider.log.setLevel(logging.INFO)
    ai_provider.log.addHandler(counter)
    results = run_all(partial(run_brief, alone=alone), briefs)
    print(summary([numbers for *_, numbers in results if numbers], counter.used))
    sys.exit(exit_code(results))
