import pytest

from app.catalogue import ITEMS
from app.design_checks import check_design, corners, layout_issues
from app.flat import LIVING, ROOMS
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
    placed, no_room = place(LIVING, want(*types), types)
    assert no_room == []
    assert check_design(LIVING, placed, types, 10**8, "Pune") == []
    spot = {i["type"]: i for i in placed}
    if {"sofa", "tvUnit"} <= spot.keys():  # they face each other
        assert (spot["sofa"]["rot"] - spot["tvUnit"]["rot"]) % 360 == 180
    for i in placed:
        assert 0 <= i["x"] <= LIVING.w and 0 <= i["z"] <= LIVING.d


def test_leaves_out_what_does_not_fit_and_keeps_must_haves():
    placed, no_room = place(LIVING, want("bookshelf", "sofa", "sofa", "sofa", "tvUnit"), ["sofa", "tvUnit"])
    assert no_room
    assert {"sofa", "tvUnit"} <= {i["type"] for i in placed}
    assert layout_issues(LIVING, placed) == {}


@pytest.mark.parametrize("room_id, types", [
    ("dining", ["bookshelf", "sideTable", "plant", "curtains"]),
    ("bedroom1", ["armchair", "sideTable", "bookshelf", "lamp", "rug", "curtains"]),
    ("bedroom2", ["armchair", "bookshelf", "bookshelf", "lamp", "rug", "curtains"]),
    ("kitchen", ["plant"]),
])
def test_places_furniture_in_the_other_rooms(room_id, types):
    room = ROOMS[room_id]
    placed, no_room = place(room, want(*types), types)
    assert no_room == []
    assert check_design(room, placed, types, 10**8, "Pune") == []


def test_leaves_out_items_larger_than_the_room():
    placed, no_room = place(ROOMS["bathroom2"], want("curtains", "sofa", "plant"), [])
    assert {"curtains", "sofa"} <= {i["type"] for i in no_room}
    assert layout_issues(ROOMS["bathroom2"], placed) == {}


@pytest.mark.parametrize("room", ROOMS.values(), ids=lambda r: r.id)
def test_keeps_the_rug_inside_every_room(room):
    [rug], _ = place(room, want("rug"), [])
    c = corners(rug)
    assert c.min() >= -1e-9 and c[:, 0].max() <= room.w + 1e-9 and c[:, 1].max() <= room.d + 1e-9
