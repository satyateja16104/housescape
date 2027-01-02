"""The test briefs are fair: what should be possible is, and what should not be is not. Without the AI."""
import json

import pytest

from app.catalogue import ITEMS, flat_price, item_price
from app.design_agent import _place_or_shrink
from app.design_checks import missing_items
from run_test_briefs import BRIEFS, home_of_brief

ALL = json.loads(BRIEFS.read_text(encoding="utf-8"))


def _placed(home, must: dict, levels: dict) -> tuple[list[dict], int]:
    """The must-haves at the lowest level allowed, and how many have no room."""
    items, missing = [], 0
    for room in home.furnished:
        wanted = [{"id": f"{room.id}-{n}", "room": room.id, "type": t, "level": levels.get(t, "basic")} for n, t in enumerate(must.get(room.id, []))]
        placed, _ = _place_or_shrink(room, wanted, must.get(room.id, []))
        items += placed
        missing += missing_items(placed, must.get(room.id, [])).total()
    return items, missing


def test_there_are_20():
    assert len({b["name"] for b in ALL}) == len(ALL) == 20


@pytest.mark.parametrize("b", ALL, ids=lambda b: b["name"])
def test_what_should_be_possible_is_and_nothing_else(b):
    home = home_of_brief(b)
    assert b["must"].keys() <= {r.id for r in home.furnished}
    for id_, types in [*b["must"].items(), *b.get("avoid", {}).items()]:
        assert all(home.rooms[id_].suits(ITEMS[t]) for t in types)
    items, missing = _placed(home, b["must"], b.get("levels", {}))
    # Rooms that the brief does not mention need something too: a single bed is enough.
    cost = flat_price(home, items, b["city"])
    fits = cost + (0 if b["must"].keys() >= {r.id for r in home.furnished} else item_price("singleBed", "basic", b["city"])) <= b["budget"]
    if b.get("says") == "over the budget":
        assert cost > b["budget"]
    elif b.get("says") == "Missing must-have":
        assert missing
    else:
        assert fits and not missing
