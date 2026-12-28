import json

import pytest

from app.design_checks import check_design, layout_issues, walkway_issues
from app.flat import LIVING, ROOMS
from app.shared_files import SHARED

CASES = json.loads((SHARED / "layout-cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_rules_match_the_frontend(case):
    room = ROOMS[case["room"]]
    items = [{"id": t, "type": t, "x": x, "z": z, "rot": rot} for t, x, z, rot in case["items"]]
    assert layout_issues(room, items) == case["issues"]
    assert walkway_issues(room, items) == (case["unreachable"], case["blocked"])


def test_budget_and_must_haves():
    problems = check_design(LIVING, [], ["sofa", "armchair", "armchair"], 100, "Pune")
    assert "Missing must-have: 3-seat sofa" in problems
    assert "Missing must-have: Armchair x2" in problems
    assert any("over the budget" in p for p in problems)
