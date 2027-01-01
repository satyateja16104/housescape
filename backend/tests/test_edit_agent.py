"""Chat edits, with a scripted AI."""
import pytest

from app import ai_provider, edit_agent
from app.catalogue import flat_price, inr
from app.design_checks import check_room
from app.flat import FURNISHED
from starter_design import STARTER
from test_design_agent import scripted

ITEMS = STARTER["items"]
COST = flat_price(ITEMS, "Pune")


def answer(**fields):
    empty = {"keep": [], "goal": "named items only", "save": 0, "cannot": [], "remove": [], "change": [], "add": [], "steps": [], "finishes": [], "reply": "Done."}
    return edit_agent._answer_format(list(edit_agent._names(ITEMS)))(**{**empty, **fields})


def to(item, level, type_=None, color="#nope"):
    return {"item": item, "type": type_ or item.split("-")[1], "level": level, "color": color}


def run(*answers, budget=10**7, items=ITEMS):
    generate, calls = scripted(*answers)
    r = edit_agent.edit("a request", items, STARTER["finishes"], "living", budget, "Pune", generate)
    return r, [prompt for prompt, _ in calls]


def by_id(r):
    return {i["id"]: i for i in r["design"]["items"]}


def test_changes_only_what_was_asked():
    r, calls = run(answer(
        change=[to("living-sofa-1", "premium")], remove=["living-plant-1"],
        finishes=[{"room": "living", "wall": "#c9cfbd", "floor": "oak"}],
    ))
    before, after = {i["id"]: i for i in ITEMS}, by_id(r)
    assert r["ok"] and len(calls) == 1
    assert after["starter-0"] == {**before["starter-0"], "level": "premium"}  # an unknown colour changes nothing
    assert before.keys() - after.keys() == {"starter-7"}
    assert all(after[id_] == before[id_] for id_ in after if id_ != "starter-0")
    assert r["design"]["finishes"] == {**STARTER["finishes"], "living": {"wall": "#c9cfbd", "floor": "oak"}}


@pytest.mark.parametrize("fields", [
    {"add": [{"room": "living", "type": "shoeCabinet", "level": "basic", "color": "#a9744a"}]},
    {"change": [to("living-bookshelf-1", "basic", "shoeCabinet")]},
    {"change": [to("bedroom2-singleBed-1", "basic", "doubleBed")], "remove": ["bedroom2-desk-1"]},
    {"change": [to("living-armchair-1", "basic", "sideTable")]},
    {"add": [{"room": "dining", "type": "lamp", "level": "basic", "color": "#f3e6cd"}]},
], ids=["add", "swap", "swap the bed", "smaller", "dining"])
def test_places_new_items_and_leaves_the_rest_where_it_is(fields):
    r, calls = run(answer(**fields))
    assert r["ok"] and len(calls) == 1
    changed = {edit_agent._names(ITEMS)[c["item"]]["id"] for c in fields.get("change", [])}
    after = by_id(r)
    assert all(after[i["id"]] == i for i in ITEMS if i["id"] in after and i["id"] not in changed)
    for room in FURNISHED:
        assert check_room(room, [i for i in after.values() if i["room"] == room.id], []) == []


def test_cheaper_but_keep_the_sofa():
    r, calls = run(
        answer(keep=["living-sofa-1"], save=100000, change=[to("living-sofa-1", "basic"), to("kitchen-kitchenCounter-1", "basic")]),
        answer(change=[to("kitchen-kitchenCounter-1", "basic"), to("bedroom1-doubleBed-1", "basic")]),  # drops the wishes
        answer(change=[to("kitchen-kitchenCounter-1", "basic"), to("kitchen-kitchenStorage-1", "basic"), to("bedroom1-doubleBed-1", "basic")]),
    )
    assert "Changes the 3-seat sofa" in calls[1]
    assert f"should cost at most {inr(COST - 100000)}" in calls[2] and "sofa, which" not in calls[2]
    assert r["ok"] and r["attempts"] == 3
    assert flat_price(r["design"]["items"], "Pune") == COST - 105000


def steps(*pairs):
    return [{"item": item, "to": level} for item, level in pairs]


def test_saves_with_as_many_steps_as_needed():
    r, calls = run(answer(keep=["living-sofa-1"], save=100000, steps=steps(
        ("living-sofa-1", "basic"), ("kitchen-kitchenCounter-1", "basic"), ("dining-diningSet-1", "premium"),
        ("bedroom1-wardrobe-1", "basic"), ("kitchen-kitchenStorage-1", "basic"), ("living-plant-1", "remove"),
    )))
    after = by_id(r)
    assert r["ok"] and len(calls) == 1
    assert after["starter-0"] == ITEMS[0]  # kept
    assert flat_price(r["design"]["items"], "Pune") == COST - 50000 - 35000 - 35000  # the plant could stay


def test_upgrades_what_fits_the_budget_and_counts_the_rest():
    r, calls = run(answer(goal="upgrade many", steps=steps(
        ("living-sofa-1", "premium"), ("kitchen-kitchenCounter-1", "premium"), ("living-armchair-1", "premium"),
    )), budget=COST + 80000)
    assert r["ok"] and len(calls) == 1
    assert flat_price(r["design"]["items"], "Pune") == COST + 55000 + 20000
    assert r["cannot"] == [f"Upgrades that do not fit the budget of {inr(COST + 80000)}: 1."] and r["reply"] != "Done."


def test_ignores_steps_that_nobody_asked_for():
    r, _ = run(answer(change=[to("living-sofa-1", "premium")], steps=steps(("living-armchair-1", "premium"))))
    assert r["ok"] and flat_price(r["design"]["items"], "Pune") == COST + 55000


def test_offers_the_nearest_edit_when_it_cannot_save_enough():
    small, large = (answer(save=500000, change=[to(f"living-{t}-1", "basic")]) for t in ("plant", "sofa"))
    r, _ = run(small, large, small)
    assert not r["ok"] and by_id(r)["starter-0"]["level"] == "basic"


def test_reports_each_step():
    generate, _ = scripted(answer(change=[to("living-sofa-1", "premium")]), answer())
    seen = []
    edit_agent.edit("a request", ITEMS, STARTER["finishes"], "living", COST, "Pune", generate, seen.append)
    assert seen == ["choosing", "placing", "checking", "fixing", "placing", "checking"]


def test_an_edit_may_not_go_over_the_budget():
    r, calls = run(answer(change=[to("living-sofa-1", "premium")]), answer(change=[to("living-armchair-1", "premium")]), budget=COST + 20000)
    assert "₹35,000 over the budget" in calls[1]
    assert r["ok"]


def test_a_flat_with_problems_can_still_be_edited():
    items = [{**i, "x": 3.4, "z": 3.1} if i["type"] == "plant" and i["room"] == "living" else i for i in ITEMS]  # at the main door
    r, _ = run(answer(change=[to("living-sofa-1", "basic")]), budget=1000, items=items)
    assert r["ok"]


def test_says_when_something_does_not_fit_or_suit():
    beds = answer(add=[{"room": "bedroom1", "type": "doubleBed", "level": "basic", "color": "#8a9a8b"}])
    sofa = answer(add=[{"room": "kitchen", "type": "sofa", "level": "basic", "color": "#8a9a8b"}])
    r, calls = run(beds, sofa, answer(cannot=["There is no room for a second bed."]))
    assert "Main bedroom: no room for double bed" in calls[1]
    assert "Kitchen: 3-seat sofa does not suit this room" in calls[2]
    assert r["ok"] and r["cannot"] and r["design"] == STARTER


def test_works_on_an_empty_flat():
    generate, _ = scripted(edit_agent._answer_format([])(
        keep=[], goal="named items only", save=0, cannot=[], remove=[], change=[], steps=[], finishes=[], reply="",
        add=[{"room": "living", "type": "sofa", "level": "basic", "color": "#8a9a8b"}],
    ))
    r = edit_agent.edit("a sofa", [], STARTER["finishes"], "living", 10**6, "Pune", generate)
    assert r["ok"] and len(r["design"]["items"]) == 1


def test_ai_failure_midway_keeps_the_best_edit():
    r, _ = run(answer(save=500000, change=[to("living-sofa-1", "basic")]), ai_provider.AIError("Busy", 429))
    assert not r["ok"] and "Busy" in r["note"]
