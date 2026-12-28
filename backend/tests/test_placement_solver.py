import pytest

from app.catalogue import ITEMS, ROOM
from app.design_checks import check_design, layout_issues
from app.placement_solver import place
from wanted_items import want


@pytest.mark.parametrize("types", [
    ["sofa", "tvUnit", "coffeeTable", "plant"],
    ["sofa", "tvUnit", "curtains"],
    ["armchair", "armchair", "bookshelf", "lamp", "rug"],
    ["sofa", "armchair", "coffeeTable", "tvUnit", "rug", "curtains", "lamp"],
    ["sofa", "tvUnit", "bookshelf", "armchair"],
    ["sofa", "armchair", "coffeeTable", "sideTable", "tvUnit", "bookshelf", "rug", "lamp", "plant", "curtains"],
    *[[t] for t in ITEMS],
], ids=lambda t: "+".join(t))
def test_places_everything_within_the_rules(types):
    placed, no_room = place(want(*types), types)
    assert no_room == []
    assert check_design(placed, types, 10**8, "Pune") == []
    spot = {i["type"]: i for i in placed}
    if {"sofa", "tvUnit"} <= spot.keys():  # they face each other
        assert (spot["sofa"]["rot"] - spot["tvUnit"]["rot"]) % 360 == 180
    for i in placed:
        assert 0 <= i["x"] <= ROOM["w"] and 0 <= i["z"] <= ROOM["d"]


def test_leaves_out_what_does_not_fit_and_keeps_must_haves():
    placed, no_room = place(want("bookshelf", "sofa", "sofa", "sofa", "tvUnit"), ["sofa", "tvUnit"])
    assert no_room
    assert {"sofa", "tvUnit"} <= {i["type"] for i in placed}
    assert layout_issues(placed) == {}
