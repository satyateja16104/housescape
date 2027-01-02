import pytest

from app.catalogue import ITEMS
from app.design_checks import check_room, corners, layout_issues
from app.flat import SAMPLE, Home, Room
from app.placement_solver import place
from plan_drawing import load
from second_flat import SECOND
from wanted_items import want

ROOMS = SAMPLE.rooms
LIVING = ROOMS["living"]


@pytest.mark.parametrize("types", [
    ["sofa", "tvUnit", "coffeeTable", "plant"],
    ["sofa", "tvUnit", "curtains"],
    ["armchair", "armchair", "bookshelf", "lamp", "rug"],
    ["sofa", "armchair", "coffeeTable", "tvUnit", "rug", "curtains", "lamp"],
    ["sofa", "tvUnit", "bookshelf", "armchair"],
    ["sofa", "armchair", "coffeeTable", "sideTable", "tvUnit", "bookshelf", "rug", "lamp", "plant", "curtains"],
    *[[t] for t, item in ITEMS.items() if "living" in item["rooms"]],
], ids=lambda t: "+".join(t))
def test_places_everything_within_the_rules(types):
    placed, no_room = place(LIVING, want(*types), types)
    assert no_room == []
    assert check_room(LIVING, placed, types) == []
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


def test_curtains_nobody_asked_for_make_way_for_a_must_have():
    room = Home(load("one-bedroom")["rooms"]).rooms["living1"]
    wanted = want("sofa", "tvUnit", "rug", "curtains")
    placed, no_room = place(room, wanted, ["sofa", "tvUnit", "rug"])
    assert [i["type"] for i in no_room] == ["curtains"]
    assert check_room(room, placed, ["sofa", "tvUnit", "rug"]) == []
    assert "curtains" in {i["type"] for i in place(room, wanted, ["tvUnit", "curtains"])[0]}  # asked for, so they stay


def test_the_time_limit_is_a_setting(monkeypatch):
    monkeypatch.setenv("SOLVER_SECONDS", "0")
    assert place(LIVING, want("sofa"), ["sofa"])[0] == []  # no time, no furniture


def test_leaves_out_small_items_before_the_main_furniture():
    placed, no_room = place(ROOMS["dining"], want("bookshelf", "bookshelf", "shoeCabinet", "shoeCabinet", "lamp", "plant", "diningSet"), [])
    assert no_room and check_room(ROOMS["dining"], placed, []) == []
    assert "diningSet" in {i["type"] for i in placed}


@pytest.mark.parametrize("room_id, types", [
    ("living", ["sofa", "armchair", "coffeeTable", "tvUnit", "shoeCabinet", "rug", "curtains", "plant"]),
    ("dining", ["diningSet"]),
    ("dining", ["diningSet", "curtains", "plant"]),
    ("kitchen", ["kitchenCounter", "kitchenStorage"]),
    ("bedroom1", ["doubleBed", "bedsideTable", "bedsideTable", "wardrobe", "rug", "curtains"]),
    ("bedroom1", ["doubleBed", "bedsideTable", "wardrobe", "lamp", "curtains", "plant"]),
    ("bedroom2", ["singleBed", "bedsideTable", "wardrobe", "desk", "curtains", "rug"]),
    ("bedroom2", ["doubleBed", "wardrobe", "curtains"]),
], ids=lambda v: v if isinstance(v, str) else "+".join(v))
def test_places_furniture_in_the_other_rooms(room_id, types):
    room = ROOMS[room_id]
    placed, no_room = place(room, want(*types), types)
    assert no_room == []
    assert check_room(room, placed, types) == []
    spot = {i["type"]: i for i in placed}
    if "bedsideTable" in spot:  # beside the head of the bed
        bed = spot.get("doubleBed") or spot["singleBed"]
        assert spot["bedsideTable"]["rot"] == bed["rot"]


def test_a_small_wardrobe_fits_where_the_large_one_does_not():
    """An ordinary bedroom of 10 x 10 feet, with two doors and a window."""
    openings = [("N", 2.17, 3.07, "door", 0), ("E", 1.24, 2.14, "door", 0), ("W", 1.06, 2.24, "window", 0.9)]
    room = Room("bedroom1", "bedroom", "Bedroom", 0, 0, 3.07, 3.05, [
        {"side": side, "from": a, "to": b, "type": type_, "sill": sill, "head": 2.1} for side, a, b, type_, sill in openings
    ], {})
    large, small = ["doubleBed", "wardrobe"], ["doubleBed", "smallWardrobe"]
    assert [i["type"] for i in place(room, want(*large), large)[1]] == ["wardrobe"]
    placed, no_room = place(room, want(*small), small)
    assert no_room == [] and check_room(room, placed, small) == []


def test_leaves_out_items_larger_than_the_room():
    placed, no_room = place(ROOMS["bathroom2"], want("curtains", "sofa", "plant"), [])
    assert {"curtains", "sofa"} <= {i["type"] for i in no_room}
    assert layout_issues(ROOMS["bathroom2"], placed) == {}


@pytest.mark.parametrize("room", ROOMS.values(), ids=lambda r: r.id)
def test_keeps_the_rug_inside_every_room(room):
    [rug], _ = place(room, want("rug"), [])
    c = corners(rug)
    assert c.min() >= -1e-9 and c[:, 0].max() <= room.w + 1e-9 and c[:, 1].max() <= room.d + 1e-9


@pytest.mark.parametrize("type_", ITEMS)
def test_every_item_fits_in_a_room_of_each_kind_it_is_for(type_):
    for kind in ITEMS[type_]["rooms"]:
        assert any(place(r, want(type_), [type_])[1] == [] for r in ROOMS.values() if r.kind == kind)


@pytest.mark.parametrize("room_id, types", [
    ("livingDining", ["sofa", "tvUnit", "coffeeTable", "diningSet"]),
    ("livingDining", ["sofa", "tvUnit", "diningSet", "curtains", "plant"]),
    ("kitchen", ["kitchenCounter", "kitchenStorage"]),
    ("bedroom1", ["doubleBed", "bedsideTable", "wardrobe", "curtains"]),
    ("bedroom2", ["singleBed", "wardrobe", "desk", "rug"]),
], ids=lambda v: v if isinstance(v, str) else "+".join(v))
def test_places_furniture_in_another_flat(room_id, types):
    placed, no_room = place(SECOND.rooms[room_id], want(*types), types)
    assert no_room == [] and check_room(SECOND.rooms[room_id], placed, types) == []
