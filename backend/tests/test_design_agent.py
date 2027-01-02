"""The design loop, with a scripted AI."""
import pytest
from pydantic import ValidationError

from app import ai_provider, design_agent
from app.catalogue import ITEMS, flat_price, inr
from app.flat import SAMPLE
from app.plan_checks import plan_problems
from second_flat import SECOND

PAINT = flat_price(SAMPLE, [], "Pune")
SOFA = {"living": ["sofa"]}


def proposal(rooms=None, home=SAMPLE, **items):
    """An answer with these items, given as room="type level, type level"."""
    return design_agent._answer_format([r for r in home.furnished if rooms is None or r.id in rooms])(
        needs={"style": "warm", "not_available": []},
        **{
            r.id: {
                "items": [dict(zip(("type", "level"), i.split()), color="#nope") for i in items.get(r.id, "").split(", ") if i],
                "wall": "#f2ebdf", "floor": "oak", "summary": f"About the {r.id}.",
            }
            for r in home.furnished
        },
    )


def scripted(*answers, must=None, avoid=None):
    """The AI, and a list of what it was asked. must and avoid are the wishes it reads, by room."""
    calls = []

    def generate(system, prompt, schema):
        if schema.__name__ == "Wishes":
            return schema(**{id_: {"must_have": (must or {}).get(id_, []), "avoid": (avoid or {}).get(id_, [])} for id_ in schema.model_fields})
        calls.append((prompt, [name for name in schema.model_fields if name != "needs"]))
        answer = answers[len(calls) - 1]
        if isinstance(answer, Exception):
            raise answer
        return answer

    return generate, calls


def test_designs_every_room_in_one_request():
    generate, calls = scripted(proposal(living="sofa basic", bedroom1="doubleBed basic", bedroom2="singleBed basic"), must=SOFA)
    r = design_agent.design(SAMPLE, "a sofa", PAINT + 100000, "Pune", generate)
    assert r["ok"] and r["attempts"] == len(calls) == 1
    assert [(i["id"], i["room"]) for i in r["design"]["items"]] == [
        ("living-sofa-1", "living"), ("bedroom1-doubleBed-1", "bedroom1"), ("bedroom2-singleBed-1", "bedroom2"),
    ]
    assert r["design"]["items"][0]["color"] == ITEMS["sofa"]["colors"][0]  # an unknown colour is replaced
    assert r["design"]["finishes"].keys() == r["summaries"].keys() == {room.id for room in SAMPLE.furnished}


def test_suggests_better_levels_for_larger_budgets():
    assert [design_agent._suggested_level(SAMPLE, b, "Pune") for b in (300000, 800000, 1800000)] == ["basic", "comfort", "premium"]


def test_only_allows_items_that_suit_the_room():
    with pytest.raises(ValidationError):
        proposal(kitchen="sofa basic")


def test_the_budget_is_shared_and_sends_every_room_back():
    generate, calls = scripted(
        proposal(living="sofa basic", kitchen="kitchenCounter comfort"), proposal(living="sofa basic", kitchen="kitchenCounter basic"), must=SOFA,
    )
    r = design_agent.design(SAMPLE, "a sofa", PAINT + 100000, "Pune", generate)
    prompt, rooms = calls[1]
    assert "₹40,000 over the budget" in prompt and rooms == [room.id for room in SAMPLE.furnished]
    assert r["ok"] and r["attempts"] == 2


def test_sends_back_only_the_rooms_that_failed():
    generate, calls = scripted(
        proposal(living="armchair basic", bedroom1="doubleBed basic"),
        proposal(rooms=["living"], living="armchair basic"),
        proposal(rooms=["living"], living="sofa basic"), must=SOFA,
    )
    r = design_agent.design(SAMPLE, "a sofa", PAINT + 100000, "Pune", generate)
    for prompt, rooms in calls[1:]:
        assert "Living room: Missing must-have: 3-seat sofa" in prompt and rooms == ["living"]
        assert f"{inr(82000)} is available" in prompt  # what the bed leaves
    assert r["ok"] and r["attempts"] == 3
    assert [i["type"] for i in r["design"]["items"]] == ["sofa", "doubleBed"]


def test_reads_the_wishes_without_the_budget_and_holds_the_design_to_them():
    prompts = []
    generate, _ = scripted(*[proposal(rooms=rooms, living="sofa basic") for rooms in (None, ["kitchen"], ["kitchen"])], must={"kitchen": ["kitchenStorage"]})

    def listen(system, prompt, schema):
        prompts.append(prompt)
        return generate(system, prompt, schema)
    r = design_agent.design(SAMPLE, "a sofa and a storage wall", PAINT + 40000, "Pune", listen)
    assert "a storage wall" in prompts[0] and "₹" not in prompts[0] and "price" not in prompts[0]
    assert '"kitchen": ["kitchenStorage"]' in prompts[1]
    assert not r["ok"] and "Kitchen: Missing must-have: Kitchen storage wall" in r["problems"]  # the user is told


def test_reports_each_step():
    generate, _ = scripted(proposal(living="armchair basic"), proposal(rooms=["living"], living="sofa basic"), must=SOFA)
    steps = []
    design_agent.design(SAMPLE, "a sofa", PAINT + 100000, "Pune", generate, steps.append)
    assert steps == ["choosing", "placing", "checking", "fixing", "placing", "checking"]


def test_sends_unwanted_items_back():
    generate, calls = scripted(
        proposal(living="sofa basic, rug basic"), proposal(rooms=["living"], living="sofa basic"), must=SOFA, avoid={"living": ["rug"]},
    )
    r = design_agent.design(SAMPLE, "a sofa, no rug", PAINT + 100000, "Pune", generate)
    assert "Not wanted: Rug" in calls[1][0]
    assert r["ok"] and r["attempts"] == 2


def test_says_which_room_had_no_space():
    generate, calls = scripted(*[proposal(rooms=rooms, kitchen="kitchenCounter basic, kitchenCounter basic, kitchenCounter basic")
                                 for rooms in (None, ["kitchen"], ["kitchen"])])
    r = design_agent.design(SAMPLE, "a kitchen", 10**7, "Pune", generate)
    assert r["ok"] and "Kitchen counter with cabinets (kitchen)" in r["left_out"]
    assert calls[1][1] == ["kitchen"]


def test_takes_the_smaller_kind_where_an_item_does_not_fit(monkeypatch):
    place = design_agent.place

    def no_room_for_the_large_one(room, wanted, must):
        placed, no_room = place(room, [i for i in wanted if i["type"] != "wardrobe"], must)
        return placed, [*no_room, *(i for i in wanted if i["type"] == "wardrobe")]
    monkeypatch.setattr(design_agent, "place", no_room_for_the_large_one)
    generate, calls = scripted(proposal(bedroom1="doubleBed basic, wardrobe basic"), must={"bedroom1": ["doubleBed", "wardrobe"]})
    r = design_agent.design(SAMPLE, "a bed and a wardrobe", PAINT + 100000, "Pune", generate)
    assert r["ok"] and len(calls) == 1 and r["left_out"] == []
    assert [i["type"] for i in r["design"]["items"]] == ["doubleBed", "smallWardrobe"]


def test_the_large_one_may_come_back_when_it_fits_later(monkeypatch):
    place, tries = design_agent.place, []

    def no_room_at_first(room, wanted, must):
        large = [i for i in wanted if i["type"] == "wardrobe"]
        if large and not tries:
            tries.append(1)
            placed, no_room = place(room, [i for i in wanted if i not in large], must)
            return placed, [*no_room, *large]
        return place(room, wanted, must)
    monkeypatch.setattr(design_agent, "place", no_room_at_first)
    dear, cheap = proposal(bedroom1="doubleBed premium, wardrobe basic"), proposal(bedroom1="doubleBed basic, wardrobe basic")
    generate, calls = scripted(dear, cheap, must={"bedroom1": ["doubleBed", "wardrobe"]})
    r = design_agent.design(SAMPLE, "a bed and a wardrobe", PAINT + 70000, "Pune", generate)
    assert r["ok"] and len(calls) == 2
    assert [i["type"] for i in r["design"]["items"]] == ["doubleBed", "wardrobe"]


def test_stops_after_three_tries_with_the_best_one():
    generate, calls = scripted(*[proposal(living="sofa premium")] * 4, must=SOFA)
    r = design_agent.design(SAMPLE, "a sofa", PAINT + 50000, "Pune", generate)
    assert len(calls) == 3 and not r["ok"] and r["problems"]


def test_says_when_the_budget_is_impossible_without_more_tries():
    generate, calls = scripted(proposal(living="sofa basic"), must=SOFA)
    r = design_agent.design(SAMPLE, "a sofa", PAINT + 20000, "Pune", generate)
    assert len(calls) == 1 and not r["ok"] and f"at least {inr(PAINT + 30000)}" in r["note"]


def test_ai_failure_midway_keeps_the_best_design():
    generate, _ = scripted(proposal(living="sofa premium"), ai_provider.AIError("Busy", 429), must=SOFA)
    r = design_agent.design(SAMPLE, "a sofa", PAINT + 50000, "Pune", generate)
    assert r["design"]["items"] and "Busy" in r["note"]


def test_designs_another_flat():
    generate, calls = scripted(proposal(
        home=SECOND, livingDining="sofa basic, tvUnit basic, coffeeTable basic, diningSet basic", kitchen="kitchenCounter basic",
        bedroom1="doubleBed basic, wardrobe basic", bedroom2="singleBed basic, desk basic",
    ))
    r = design_agent.design(SECOND, "a home", 10**6, "Pune", generate)
    assert r["ok"] and r["left_out"] == []
    assert calls[0][1] == ["livingDining", "kitchen", "bedroom1", "bedroom2"] and "living and dining" in calls[0][0]
    assert plan_problems(r["design"]["rooms"]) == [] and r["design"]["rooms"] == SECOND.plan
