"""The design loop, with a scripted AI."""
import pytest
from pydantic import ValidationError

from app import ai_provider, design_agent
from app.catalogue import ITEMS, flat_price, inr
from app.flat import FURNISHED

PAINT = flat_price([], "Pune")


def proposal(must=(), avoid=(), rooms=None, **items):
    """An answer with these items, given as room="type level, type level". must and avoid are for the living room."""
    return design_agent._answer_format([r for r in FURNISHED if rooms is None or r.id in rooms])(
        needs={"style": "warm", "not_available": []},
        **{
            r.id: {
                "must_have": must if r.id == "living" else [], "avoid": avoid if r.id == "living" else [],
                "items": [dict(zip(("type", "level"), i.split()), color="#nope") for i in items.get(r.id, "").split(", ") if i],
                "wall": "#f2ebdf", "floor": "oak", "summary": f"About the {r.id}.",
            }
            for r in FURNISHED
        },
    )


def scripted(*answers):
    calls = []

    def generate(system, prompt, schema):
        calls.append((prompt, [name for name in schema.model_fields if name != "needs"]))
        answer = answers[len(calls) - 1]
        if isinstance(answer, Exception):
            raise answer
        return answer

    return generate, calls


def test_designs_every_room_in_one_request():
    generate, calls = scripted(proposal(["sofa"], living="sofa basic", bedroom1="doubleBed basic", bedroom2="singleBed basic"))
    r = design_agent.design("a sofa", PAINT + 100000, "Pune", generate)
    assert r["ok"] and r["attempts"] == len(calls) == 1
    assert [(i["id"], i["room"]) for i in r["design"]["items"]] == [
        ("living-sofa-1", "living"), ("bedroom1-doubleBed-1", "bedroom1"), ("bedroom2-singleBed-1", "bedroom2"),
    ]
    assert r["design"]["items"][0]["color"] == ITEMS["sofa"]["colors"][0]  # an unknown colour is replaced
    assert r["design"]["finishes"].keys() == r["summaries"].keys() == {room.id for room in FURNISHED}


def test_suggests_better_levels_for_larger_budgets():
    assert [design_agent._suggested_level(b, "Pune") for b in (300000, 800000, 1800000)] == ["basic", "comfort", "premium"]


def test_only_allows_items_that_suit_the_room():
    with pytest.raises(ValidationError):
        proposal(kitchen="sofa basic")


def test_the_budget_is_shared_and_sends_every_room_back():
    generate, calls = scripted(
        proposal(["sofa"], living="sofa basic", kitchen="kitchenCounter comfort"),
        proposal(["sofa"], living="sofa basic", kitchen="kitchenCounter basic"),
    )
    r = design_agent.design("a sofa", PAINT + 100000, "Pune", generate)
    prompt, rooms = calls[1]
    assert "₹40,000 over the budget" in prompt and rooms == [room.id for room in FURNISHED]
    assert r["ok"] and r["attempts"] == 2


def test_sends_back_only_the_rooms_that_failed_and_keeps_the_first_must_haves():
    generate, calls = scripted(
        proposal(["sofa"], living="armchair basic", bedroom1="doubleBed basic"),
        proposal(["armchair"], rooms=["living"], living="armchair basic"),  # tries to change what was asked for
        proposal(rooms=["living"], living="sofa basic"),
    )
    r = design_agent.design("a sofa", PAINT + 100000, "Pune", generate)
    for prompt, rooms in calls[1:]:
        assert "Living room: Missing must-have: 3-seat sofa" in prompt and rooms == ["living"]
        assert f"{inr(82000)} is available" in prompt  # what the bed leaves
    assert r["ok"] and r["attempts"] == 3
    assert [i["type"] for i in r["design"]["items"]] == ["sofa", "doubleBed"]


def test_reports_each_step():
    generate, _ = scripted(proposal(["sofa"], living="armchair basic"), proposal(rooms=["living"], living="sofa basic"))
    steps = []
    design_agent.design("a sofa", PAINT + 100000, "Pune", generate, steps.append)
    assert steps == ["choosing", "placing", "checking", "fixing", "placing", "checking"]


def test_sends_unwanted_items_back():
    generate, calls = scripted(
        proposal(["sofa"], ["rug"], living="sofa basic, rug basic"),
        proposal(["sofa"], rooms=["living"], living="sofa basic"),
    )
    r = design_agent.design("a sofa, no rug", PAINT + 100000, "Pune", generate)
    assert "Not wanted: Rug" in calls[1][0]
    assert r["ok"] and r["attempts"] == 2


def test_says_which_room_had_no_space():
    generate, calls = scripted(*[proposal(rooms=rooms, kitchen="kitchenCounter basic, kitchenCounter basic, kitchenCounter basic")
                                 for rooms in (None, ["kitchen"], ["kitchen"])])
    r = design_agent.design("a kitchen", 10**7, "Pune", generate)
    assert r["ok"] and "Kitchen counter with cabinets (kitchen)" in r["left_out"]
    assert calls[1][1] == ["kitchen"]


def test_stops_after_three_tries_with_the_best_one():
    generate, calls = scripted(*[proposal(["sofa"], living="sofa premium")] * 4)
    r = design_agent.design("a sofa", PAINT + 50000, "Pune", generate)
    assert len(calls) == 3 and not r["ok"] and r["problems"]


def test_says_when_the_budget_is_impossible_without_more_tries():
    generate, calls = scripted(proposal(["sofa"], living="sofa basic"))
    r = design_agent.design("a sofa", PAINT + 20000, "Pune", generate)
    assert len(calls) == 1 and not r["ok"] and f"at least {inr(PAINT + 30000)}" in r["note"]


def test_ai_failure_midway_keeps_the_best_design():
    generate, _ = scripted(proposal(["sofa"], living="sofa premium"), ai_provider.AIError("Busy", 429))
    r = design_agent.design("a sofa", PAINT + 50000, "Pune", generate)
    assert r["design"]["items"] and "Busy" in r["note"]
