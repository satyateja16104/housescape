"""From boxes in a picture to a plan that can be used. The boxes are made from plans with known answers."""
import random

import pytest

import plan_drawing
from app.plan_builder import build_plan, parse_size
from app.plan_reader import PlanReading
from plan_scoring import score


def read_perfectly(plan: dict, wobble: float = 0, sizes: bool = True) -> tuple[PlanReading, float]:
    """What an AI without mistakes would answer, off by up to `wobble` steps of 1/1000, and the shape of the picture."""
    (width, depth), margin, rng = plan_drawing.frame(plan), plan_drawing.MARGIN, random.Random(1)

    def box(x0, z0, x1, z1):
        return [round(1000 * (v + margin) / size + rng.uniform(-wobble, wobble)) for v, size in ((z0, depth), (x0, width), (z1, depth), (x1, width))]

    number = {r["id"]: n for n, r in enumerate(plan["rooms"], 1)}
    rooms = [{
        "number": number[r["id"]], "name": r["name"].upper(), "kind": r["kind"], "box_2d": box(r["x"], r["z"], r["x"] + r["w"], r["z"] + r["d"]),
        "size_text": plan_drawing.size_text(r, plan["units"]) if sizes and plan_drawing.has_size(plan, r) else "",
    } for r in plan["rooms"]]
    openings = [{
        "type": "mainDoor" if o["type"] == "door" and "leadsTo" not in o else o["type"],
        "rooms": [number[r["id"]], *([number[o["leadsTo"]]] if "leadsTo" in o else [])], "box_2d": box(*plan_drawing.opening_box(r, o)),
    } for r in plan["rooms"] for o in r["openings"] if o.get("leadsTo", "~") > r["id"]]
    return PlanReading(rooms=rooms, openings=openings), depth * plan.get("stretch", 1) / width


@pytest.mark.parametrize("wobble", [0, 6])
@pytest.mark.parametrize("name", plan_drawing.NAMES)
def test_builds_the_plan_that_was_drawn(name, wobble):
    plan = plan_drawing.load(name)
    built = build_plan(*read_perfectly(plan, wobble))
    assert score(plan["rooms"], built)[0] == [] and built["notes"] == [] and built["scale_known"]


@pytest.mark.parametrize("name", plan_drawing.NAMES)
def test_builds_the_plan_from_what_the_ai_answered(name):
    """With the answers that run_test_plans.py saved."""
    plan = plan_drawing.load(name)
    reading = PlanReading.model_validate_json((plan_drawing.FOLDER / "answers" / f"{name}.json").read_text(encoding="utf-8"))
    assert score(plan["rooms"], build_plan(reading, read_perfectly(plan)[1]))[0] == []


def test_a_passage_that_reaches_into_a_bedroom_is_cut():
    plan = plan_drawing.load("three-bedroom")
    reading, shape = read_perfectly(plan)
    reading.rooms[3].box_2d[3] = reading.rooms[8].box_2d[3] - 50  # the passage, and bedroom 2 at its end
    assert score(plan["rooms"], build_plan(reading, shape))[0] == []


def test_bedrooms_and_bathrooms_have_doors():
    """Some plans draw no door leaf, and the AI takes every door for a gap then."""
    plan = plan_drawing.load("three-bedroom")
    reading, shape = read_perfectly(plan)
    for o in reading.openings:
        if o.type == "door":
            o.type = "gap"
    gaps = {tuple(sorted((r["id"], o["leadsTo"]))) for r in build_plan(reading, shape)["rooms"] for o in r["openings"] if o["type"] == "gap"}
    assert gaps == {("livingDining1", "passage1"), ("kitchen1", "livingDining1"), ("kitchen1", "other1"), ("balcony1", "bedroom2")}  # the second bedroom that was read


def test_a_wrong_printed_size_is_not_used():
    plan = plan_drawing.load("sample")
    reading, shape = read_perfectly(plan)
    reading.rooms[2].size_text = "2.40 x 7.20 M"  # the kitchen
    assert score(plan["rooms"], build_plan(reading, shape))[0] == []


def test_the_scale_comes_from_the_doors_without_sizes():
    plan = plan_drawing.load("sample")
    built = build_plan(*read_perfectly(plan, sizes=False))
    assert not built["scale_known"] and built["problems"] == []
    assert sum(r["w"] * r["d"] for r in built["rooms"]) == pytest.approx(sum(r["w"] * r["d"] for r in plan["rooms"]), rel=0.15)


def test_understands_sizes_with_the_depth_first():
    plan = plan_drawing.load("three-bedroom")
    reading, shape = read_perfectly(plan)
    for n, r in enumerate(reading.rooms):
        if r.size_text and n != 1:  # one room has it the other way round
            r.size_text = " x ".join(reversed(r.size_text.split(" x ")))
    assert score(plan["rooms"], build_plan(reading, shape))[0] == []


def test_says_what_it_left_out():
    reading, shape = read_perfectly(plan_drawing.load("sample"))
    door = next(o for o in reading.openings if o.type == "door")
    reading.openings += [door.model_copy(update={"rooms": [3, 6]}), door.model_copy(update={"rooms": [1]})]  # kitchen and main bathroom
    built = build_plan(reading, shape)
    assert built["problems"] == [] and len(built["notes"]) == 2
    assert "kitchen and main bathroom was left out: they have no wall in common" in built["notes"][0]


def test_a_picture_without_rooms():
    assert build_plan(PlanReading(rooms=[], openings=[]), 1)["problems"] == ["No rooms were found in this picture"]


@pytest.mark.parametrize("text, size", [
    ("3.40 x 4.00 M", (3.4, 4)), ("3300 X 4200", (3.3, 4.2)), ("366 x 320 cm", (3.66, 3.2)), ("12' x 10'", (3.658, 3.048)),
    ("12'6\" x 10'0\"", (3.81, 3.048)), ("12’-6” × 10’-0”", (3.81, 3.048)), ("12'6''X10'3''", (3.81, 3.124)), ("11 ft 6 in x 10 ft", (3.505, 3.048)),
    ("10'-7 1/2\" X 12'-1/2\"", (3.239, 3.67)), ("4'-11\" WIDE", None), ("1500 mm [4 ft 11 in]", None),
    ("12 x 10", (3.658, 3.048)), ("3.66 x 3.20 M (12'0\" x 10'6\")", (3.658, 3.2)), ("", None), ("BEDROOM 1", None), ("2 BHK 1250", None),
])
def test_reads_printed_sizes(text, size):
    assert parse_size(text) == (size and pytest.approx(size, abs=0.002))
