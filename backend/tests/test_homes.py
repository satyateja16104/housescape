"""Homes and the designs that belong to them, through the API and the test project of Supabase."""
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import homes
from app.main import app
from app.plan_checks import plan_problems
from second_flat import EMPTY_SECOND, SECOND
from starter_design import STARTER

HOME = {"name": " Our flat ", "rooms": SECOND.plan}


def version(design):
    return {"design": design, "budget": 800000, "city": "Pune", "label": "First"}


@pytest.fixture
def home(users, ask):
    """The id of a home of the first user."""
    r = ask(users[0], "POST", "/homes", HOME)
    assert r.status_code == 201
    return r.json()["id"]


def save(ask, user, design, name="Design"):
    return ask(user, "POST", "/projects", {**version(design), "name": name})


def test_each_home_has_its_own_designs(users, ask, home):
    me, _ = users
    assert ask(me, "GET", "/homes").json() == [{"id": home, "name": "Our flat", "rooms": SECOND.plan}]
    assert save(ask, me, EMPTY_SECOND, "Mine").status_code == save(ask, me, STARTER, "Sample").status_code == 201
    assert {p["name"]: p["home_id"] for p in ask(me, "GET", "/projects").json()} == {"Mine": home, "Sample": None}


def test_a_design_reopens_and_shares_with_the_plan_of_its_home(users, ask, home):
    me, _ = users
    project = save(ask, me, EMPTY_SECOND).json()["id"]
    [listed] = ask(me, "GET", "/projects").json()
    assert ask(me, "GET", f"/versions/{listed['versions'][0]['id']}").json()["design"] == EMPTY_SECOND
    code = ask(me, "PUT", f"/projects/{project}/share").json()["share_code"]
    assert TestClient(app).get(f"/api/shared/{code}").json()["design"] == EMPTY_SECOND


def test_a_project_stays_with_its_home(users, ask, home):
    me, _ = users
    mine, sample = save(ask, me, EMPTY_SECOND).json()["id"], save(ask, me, STARTER).json()["id"]
    assert ask(me, "POST", f"/projects/{mine}/versions", version(EMPTY_SECOND)).status_code == 201
    assert ask(me, "POST", f"/projects/{sample}/versions", version(STARTER)).status_code == 201
    assert ask(me, "POST", f"/projects/{mine}/versions", version(STARTER)).status_code == 409
    assert ask(me, "POST", f"/projects/{sample}/versions", version(EMPTY_SECOND)).status_code == 409


def test_deleting_a_home_deletes_its_designs_only(users, ask, home):
    me, _ = users
    save(ask, me, EMPTY_SECOND, "Mine")
    save(ask, me, STARTER, "Sample")
    assert ask(me, "DELETE", f"/homes/{home}").status_code == 204
    assert ask(me, "GET", "/homes").json() == []
    assert [p["name"] for p in ask(me, "GET", "/projects").json()] == ["Sample"]
    assert ask(me, "DELETE", f"/homes/{home}").status_code == 404
    assert save(ask, me, EMPTY_SECOND).status_code == 409  # the design may still be open in another tab


def test_nobody_reaches_the_home_of_another_user(users, ask, home):
    me, other = users
    assert ask(other, "GET", "/homes").json() == []
    assert ask(other, "DELETE", f"/homes/{home}").status_code == 404
    assert save(ask, other, EMPTY_SECOND).status_code == 409
    assert ask(other, "POST", "/homes", HOME).status_code == 201  # neighbours have the same plan
    assert len(ask(me, "GET", "/homes").json()) == 1


def test_limits(users, ask, home, monkeypatch):
    me, _ = users
    assert "as Our flat" in ask(me, "POST", "/homes", HOME).json()["detail"]
    monkeypatch.setattr(homes, "MAX_HOMES", 1)
    assert ask(me, "POST", "/homes", {"name": "Two", "rooms": STARTER["rooms"]}).status_code == 409


@pytest.mark.parametrize("wrong", [{"name": " "}, {"rooms": []}, {"rooms": SECOND.plan[1:]}], ids=["name", "no rooms", "broken plan"])
def test_refuses_what_cannot_be_used(ask, wrong):
    assert ask("anyone", "POST", "/homes", {**HOME, **wrong}).status_code == 422


def test_needs_a_plan(ask):
    assert ask("anyone", "POST", "/homes", {"name": "Home"}).status_code == 422


def test_checks_a_plan_while_it_is_corrected(ask):
    """It puts the openings in order and adds their heights, and the result can be saved."""
    plan = [{**r, "openings": [{**o, "sill": 0, "head": 0} for o in reversed(r["openings"])]} for r in SECOND.plan]
    checked = ask("anyone", "POST", "/homes/check", {"rooms": plan}).json()
    assert checked["problems"] == [] and plan_problems(checked["rooms"]) == []
    kitchen = next(r for r in checked["rooms"] if r["id"] == "kitchen")
    assert kitchen["openings"][0]["leadsTo"] == "passage" and kitchen["openings"][-1]["sill"] == 1.05
    narrow = [{**r, "w": 0.51} if r["id"] == "balcony1" else r for r in plan]  # an answer that names the room, not an error
    assert "Balcony: narrower than 0.6 m" in ask("anyone", "POST", "/homes/check", {"rooms": narrow}).json()["problems"]
    assert ask("anyone", "POST", "/homes", {"name": "Home", "rooms": narrow}).status_code == 422
    without_kitchen = [r for r in plan if r["id"] != "kitchen"]
    assert "Passage: a door leads to a room that it cannot lead to" in ask("anyone", "POST", "/homes/check", {"rooms": without_kitchen}).json()["problems"]


@pytest.mark.parametrize("method, path", [("GET", "/homes"), ("POST", "/homes"), ("POST", "/homes/check"), ("DELETE", f"/homes/{uuid4()}")])
def test_needs_a_login(monkeypatch, method, path):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    assert TestClient(app).request(method, f"/api{path}", json=HOME).status_code == 401
