import pytest

from app.catalogue import ITEMS
from app.flat import SAMPLE, with_plan
from second_flat import SECOND


def test_curtains_hang_at_the_window():
    """The same numbers as frontend/src/housescape.test.ts."""
    size, rooms = ITEMS["curtains"]["size"], SAMPLE.rooms
    assert rooms["living"].window_spot(size) == pytest.approx({"x": 1.9, "z": 0.08, "rot": 0})
    assert rooms["bedroom1"].window_spot(size) == pytest.approx({"x": 0.08, "z": 1.8, "rot": 90})
    assert rooms["dining"].window_spot(size) == pytest.approx({"x": 3.92, "z": 1.3, "rot": 270})
    assert rooms["kitchen"].window_spot(size) is None


def test_only_some_rooms_get_furniture():
    assert [r.id for r in SAMPLE.furnished] == ["living", "dining", "kitchen", "bedroom1", "bedroom2"]
    assert [r.id for r in SECOND.furnished] == ["livingDining", "kitchen", "bedroom1", "bedroom2"]


def test_a_living_and_dining_room_takes_the_items_of_both():
    room = SECOND.rooms["livingDining"]
    assert room.suits(ITEMS["sofa"]) and room.suits(ITEMS["diningSet"]) and not room.suits(ITEMS["doubleBed"])
    assert not SECOND.rooms["passage"].suits(ITEMS["lamp"])


def test_old_designs_belong_to_the_sample_flat():
    assert with_plan({"items": []}) == {"items": [], "rooms": SAMPLE.plan}
    assert with_plan({"rooms": SECOND.plan})["rooms"] is SECOND.plan
