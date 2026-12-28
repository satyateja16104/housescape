"""The design loop, with a scripted AI."""
from app import ai_provider, design_agent
from app.catalogue import ITEMS


def proposal(*picks, must=(), avoid=()):
    return design_agent.Proposal(
        needs={"must_have": list(must), "avoid": list(avoid), "style": "warm", "not_available": []},
        items=[{"type": t, "level": lv, "color": "#nope"} for t, lv in picks],
        wall="#f2ebdf", floor="oak", summary="A warm room.",
    )


def scripted(*answers):
    calls = []

    def generate(system, prompt, schema):
        calls.append(prompt)
        answer = answers[len(calls) - 1]
        if isinstance(answer, Exception):
            raise answer
        return answer

    return generate, calls


def test_passes_first_time():
    generate, calls = scripted(proposal(("sofa", "basic"), ("rug", "basic"), must=["sofa"]))
    r = design_agent.design("a sofa", 100000, "Pune", generate)
    assert r["ok"] and r["attempts"] == len(calls) == 1
    assert r["design"]["items"][0]["color"] == ITEMS["sofa"]["colors"][0]  # an unknown colour is replaced


def test_sends_failures_back_and_keeps_the_first_must_haves():
    generate, calls = scripted(
        proposal(("sofa", "premium"), must=["sofa"]),
        proposal(("armchair", "basic"), must=["armchair"]),  # tries to change what was asked for
        proposal(("sofa", "basic")),
    )
    r = design_agent.design("a sofa", 50000, "Pune", generate)
    assert "over the budget" in calls[1]
    assert "Missing must-have: 3-seat sofa" in calls[2]
    assert r["ok"] and r["attempts"] == 3


def test_sends_unwanted_items_back():
    generate, calls = scripted(
        proposal(("sofa", "basic"), ("rug", "basic"), must=["sofa"], avoid=["rug"]),
        proposal(("sofa", "basic"), must=["sofa"]),
    )
    r = design_agent.design("a sofa, no rug", 100000, "Pune", generate)
    assert "Not wanted: Rug" in calls[1]
    assert r["ok"] and r["attempts"] == 2


def test_stops_after_three_tries_with_the_best_one():
    generate, calls = scripted(*[proposal(("sofa", "premium"), must=["sofa"])] * 4)
    r = design_agent.design("a sofa", 50000, "Pune", generate)
    assert len(calls) == 3 and not r["ok"] and r["problems"]


def test_says_when_the_budget_is_impossible_without_more_tries():
    generate, calls = scripted(proposal(("sofa", "basic"), must=["sofa"]))
    r = design_agent.design("a sofa", 20000, "Pune", generate)
    assert len(calls) == 1 and not r["ok"] and "at least" in r["note"]


def test_ai_failure_midway_keeps_the_best_design():
    generate, _ = scripted(proposal(("sofa", "premium"), must=["sofa"]), ai_provider.AIError("Busy", 429))
    r = design_agent.design("a sofa", 50000, "Pune", generate)
    assert r["design"]["items"] and "Busy" in r["note"]
