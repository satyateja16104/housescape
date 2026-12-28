import pytest

from app.catalogue import ITEMS
from app.design_checks import walkway_issues
from app.flat import LIVING, ROOMS

OPPOSITE = {"N": "S", "S": "N", "E": "W", "W": "E"}


def span_in_flat(room, o):
    """Where an opening starts and ends along its wall, measured in the whole flat."""
    offset = room.x if o["side"] in "NS" else room.z
    return round(offset + o["from"], 3), round(offset + o["to"], 3)


@pytest.mark.parametrize("room", ROOMS.values(), ids=lambda r: r.id)
def test_doors_line_up_with_the_next_room(room):
    for o in room.openings:
        if "leadsTo" in o:
            other = ROOMS[o["leadsTo"]]
            back = [p for p in other.openings if p.get("leadsTo") == room.id and p["side"] == OPPOSITE[o["side"]]]
            assert [span_in_flat(other, p) for p in back] == [span_in_flat(room, o)]


def test_rooms_do_not_overlap():
    rooms = list(ROOMS.values())
    for n, a in enumerate(rooms):
        for b in rooms[n + 1:]:
            assert a.x + a.w < b.x or b.x + b.w < a.x or a.z + a.d < b.z or b.z + b.d < a.z


def test_every_room_can_be_reached_from_the_main_door():
    assert LIVING.entries[0].name == "main door"
    seen, todo = set(), [LIVING.id]
    while todo:
        id_ = todo.pop()
        if id_ not in seen:
            seen.add(id_)
            todo += [o["leadsTo"] for o in ROOMS[id_].openings if "leadsTo" in o]
    assert seen == ROOMS.keys()


@pytest.mark.parametrize("room", ROOMS.values(), ids=lambda r: r.id)
def test_empty_rooms_pass_the_walkway_rule(room):
    assert walkway_issues(room, []) == ([], [])


def test_curtains_hang_at_the_window():
    """The same numbers as frontend/src/housescape.test.ts."""
    size = ITEMS["curtains"]["size"]
    assert ROOMS["living"].window_spot(size) == pytest.approx({"x": 1.9, "z": 0.08, "rot": 0})
    assert ROOMS["bedroom1"].window_spot(size) == pytest.approx({"x": 0.08, "z": 1.8, "rot": 90})
    assert ROOMS["dining"].window_spot(size) == pytest.approx({"x": 3.92, "z": 1.3, "rot": 270})
    assert ROOMS["kitchen"].window_spot(size) is None
