import json

import pytest

from app.design_checks import check_budget, check_room, layout_issues, walkway_issues
from app.flat import SAMPLE
from app.shared_files import SHARED

CASES = json.loads((SHARED / "layout-cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_rules_match_the_frontend(case):
    room = SAMPLE.rooms[case["room"]]
    items = [{"id": t, "type": t, "x": x, "z": z, "rot": rot} for t, x, z, rot in case["items"]]
    assert layout_issues(room, items) == case["issues"]
    assert walkway_issues(room, items) == (case["unreachable"], case["blocked"])


def test_budget_and_must_haves():
    problems = check_room(SAMPLE.rooms["living"], [], ["sofa", "armchair", "armchair"])
    assert "Missing must-have: 3-seat sofa" in problems
    assert "Missing must-have: Armchair x2" in problems
    assert "over the budget" in check_budget(SAMPLE, [], 100, "Pune")[0]  # the paint alone costs more
    assert check_budget(SAMPLE, [], 10**6, "Pune") == []
