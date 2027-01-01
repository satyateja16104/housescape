from copy import deepcopy

import pytest

from app.flat import SAMPLE
from app.plan_checks import plan_problems
from second_flat import SECOND


@pytest.mark.parametrize("home", [SAMPLE, SECOND], ids=["sample", "second"])
def test_the_flats_can_be_used(home):
    assert plan_problems(home.plan) == []


def _change(room, **values):
    return lambda rooms: rooms[room].update(values)


def _change_opening(room, n, **values):
    return lambda rooms: rooms[room]["openings"][n].update(values)


def _remove(room, n):
    return lambda rooms: rooms[room]["openings"].pop(n)


@pytest.mark.parametrize("change, problem", [
    (_change("kitchen", id="passage"), "Two rooms have the same id"),
    (_change("kitchen", kind="bedroom"), "Kitchen: its id does not match its kind"),
    (_change("kitchen", w=3.5), "Passage and kitchen overlap"),
    (_change("balcony1", w=0.51), "Balcony: narrower than 0.6 m"),
    (_change("balcony1", d=16), "Balcony: longer than 15 m"),
    (_change("bathroom1", z=5.2), "Passage: the door to the bathroom does not line up"),
    (_change_opening("bedroom2", 0, **{"from": 1.3, "to": 2.2}), "Passage: the door to the second bedroom does not line up"),
    (_change_opening("bedroom2", 1, to=5), "Second bedroom: a window does not fit on its wall"),
    (_change_opening("bathroom1", 1, side="N"), "Bathroom: a window overlaps another opening in the same wall"),
    (_change_opening("bedroom2", 1, sill=2.5), "Second bedroom: a window has the wrong height"),
    (_change_opening("kitchen", 2, leadsTo="passage"), "Kitchen: a window leads to a room that it cannot lead to"),
    (_change_opening("kitchen", 1, leadsTo="garage"), "Kitchen: a door leads to a room that it cannot lead to"),
    (_remove("livingDining", 0), "There must be one main door"),
    (lambda rooms: rooms["bedroom2"]["openings"].append({"side": "E", "from": 1, "to": 1.9, "sill": 0, "head": 2.1, "type": "door"}), "There is more than one main door"),
    (lambda rooms: (rooms["passage"]["openings"].pop(4), rooms["bedroom2"]["openings"].pop(0)), "Second bedroom: cannot be reached from the main door"),
    (lambda rooms: rooms["kitchen"]["openings"].reverse(), "Kitchen: the way in from the main door is not listed first"),
    (lambda rooms: [r.update(x=r["x"] + 1) for r in rooms.values()], "The plan does not start at its top-left corner"),
])
def test_says_what_is_wrong(change, problem):
    rooms = {r["id"]: r for r in deepcopy(SECOND.plan)}
    change(rooms)
    assert problem in plan_problems(list(rooms.values()))
