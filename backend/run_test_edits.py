"""Run the 5 chat requests against the real AI, on the starter flat: python run_test_edits.py
Uses 5 to 15 requests of the free quota, more if the AI service is busy. What each request should change is
written by hand below, so an AI that misreads a request fails here."""
import sys
import time

from app.ai_provider import AIError
from app.catalogue import flat_price, inr
from app.design_checks import check_room
from app.edit_agent import edit
from app.flat import SAMPLE
from run_test_briefs import exit_code, run_all
from tests.starter_design import STARTER

CITY = "Hyderabad"
COST = flat_price(SAMPLE, STARTER["items"], CITY)
BEFORE = {i["id"]: i for i in STARTER["items"]}


class Outcome:
    """What an edit did to the starter flat."""

    def __init__(self, answer: dict):
        self.ok, self.cannot, self.finishes = answer["ok"], answer["cannot"], answer["design"]["finishes"]
        self.items = answer["design"]["items"]
        after = {i["id"]: i for i in self.items}
        self.cost = flat_price(SAMPLE, self.items, CITY)
        self.gone = [(i["room"], i["type"]) for id_, i in BEFORE.items() if after.get(id_, {}).get("type") != i["type"]]
        self.new = [(i["room"], i["type"]) for i in self.items if BEFORE.get(i["id"], {}).get("type") != i["type"]]
        self.levels = [(i["room"], i["type"], i["level"]) for i in self.items if i["id"] in BEFORE and i["level"] != BEFORE[i["id"]]["level"]]
        self.disturbed = [  # no request asks for this
            i["type"] for i in self.items
            if (old := BEFORE.get(i["id"])) and old["type"] == i["type"] and any(old[k] != i[k] for k in ("x", "z", "rot", "color"))
        ]


CASES = [
    ("cheaper, keep the sofa", "Make it 1 lakh cheaper, but keep the sofa.", 800000, {
        "saves 1 to 2 lakh": lambda o: 100000 <= COST - o.cost <= 200000,
        "keeps the sofa": lambda o: BEFORE["starter-0"] in o.items,
    }),
    ("swap", "Swap the bookshelf in the living room for a shoe cabinet.", 800000, {
        "swaps only that": lambda o: (o.gone, o.new, o.levels) == ([("living", "bookshelf")], [("living", "shoeCabinet")], []),
    }),
    ("level and wall", "Make the sofa premium and paint the living room walls green.", 1000000, {
        "changes only the sofa": lambda o: (o.gone, o.new, o.levels) == ([], [], [("living", "sofa", "premium")]),
        "paints only the living room": lambda o: o.finishes == {**STARTER["finishes"], "living": {**STARTER["finishes"]["living"], "wall": "#c9cfbd"}},
    }),
    ("over the budget", "Upgrade everything in the flat to premium.", 900000, {
        "stays in the budget": lambda o: o.cost <= 900000,
        "offers some upgrades": lambda o: o.cost > COST,
        "says that it is not everything": lambda o: bool(o.cannot) or not o.ok,
    }),
    ("not possible", "Add a swimming pool and move the sofa to the window.", 800000, {
        "changes nothing": lambda o: (o.items, o.finishes) == (STARTER["items"], STARTER["finishes"]),
        "says why": lambda o: bool(o.cannot),
    }),
]


def run_edit(case: tuple) -> tuple[bool, str]:
    """Whether the request passed, and a report to print."""
    name, request, budget, checks = case
    start = time.time()
    try:
        r = edit(SAMPLE, request, STARTER["items"], STARTER["finishes"], "living", budget, CITY)
    except AIError as e:
        return False, f"FAIL {name}: {e} ({time.time() - start:.0f} s)"
    o = Outcome(r)
    wrong = [text for text, passes in checks.items() if not passes(o)]
    wrong += [f"moved or recoloured the {t}" for t in o.disturbed]
    wrong += [f"{room.name}: {text}" for room in SAMPLE.furnished for text in check_room(room, [i for i in o.items if i["room"] == room.id], [])]
    return not wrong, "\n     ".join([
        f"{'FAIL' if wrong else 'PASS'} {name}: {inr(COST)} to {inr(o.cost)}, {r['attempts']} tries, {time.time() - start:.0f} s",
        r["reply"],
        f"gone {o.gone}, new {o.new}, levels {o.levels}",
        *(f"cannot: {text}" for text in r["cannot"]),
        *(f"problem: {text}" for text in r["problems"]),
        *(f"! {line}" for line in [*wrong, r["note"]] if line),
    ])


if __name__ == "__main__":
    sys.exit(exit_code(run_all(run_edit, CASES)))
