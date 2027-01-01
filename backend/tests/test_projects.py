"""Projects and versions, through the API and the test project of Supabase."""
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import projects
from app.main import app
from app.database import connection
from second_flat import EMPTY_SECOND, SECOND
from starter_design import STARTER

SAVED = {"design": STARTER, "budget": 800000, "city": "Pune", "label": "First"}


def test_save_reopen_and_restore(users, ask):
    me, _ = users
    project = ask(me, "POST", "/projects", {**SAVED, "name": " Our flat "}).json()
    cheaper = {**STARTER, "items": STARTER["items"][:5]}
    assert ask(me, "POST", f"/projects/{project['id']}/versions", {**SAVED, "design": cheaper, "budget": 500000, "label": "Cheaper"}).status_code == 201
    [listed] = ask(me, "GET", "/projects").json()
    assert (listed["id"], listed["name"]) == (project["id"], "Our flat")
    assert [v["label"] for v in listed["versions"]] == ["Cheaper", "First"]  # the newest first
    new, old = (ask(me, "GET", f"/versions/{v['id']}").json() for v in listed["versions"])
    assert old == {"design": STARTER, "budget": 800000, "city": "Pune"}
    assert new == listed["latest"] == {"design": cheaper, "budget": 500000, "city": "Pune"}


def test_keeps_the_plan_of_the_flat(users, ask):
    me, _ = users
    design = EMPTY_SECOND
    ask(me, "POST", "/homes", {"name": "Other flat", "rooms": SECOND.plan})
    assert ask(me, "POST", "/projects", {**SAVED, "design": design, "name": "Other flat"}).status_code == 201
    [listed] = ask(me, "GET", "/projects").json()
    assert listed["latest"]["design"] == design
    with connection() as db:  # as it was saved before homes had their own plan
        db.execute("update versions set design = design - 'rooms' where project_id = %s", [listed["id"]])
    assert ask(me, "GET", "/projects").json()[0]["latest"]["design"]["rooms"] == STARTER["rooms"]
    assert ask(me, "GET", f"/versions/{listed['versions'][0]['id']}").json()["design"]["rooms"] == STARTER["rooms"]


def test_nobody_reaches_the_project_of_another_user(users, ask):
    me, other = users
    project = ask(me, "POST", "/projects", {**SAVED, "name": "Mine"}).json()["id"]
    version = ask(me, "GET", "/projects").json()[0]["versions"][0]["id"]
    assert ask(other, "GET", "/projects").json() == []
    assert ask(other, "GET", f"/versions/{version}").status_code == 404
    assert ask(other, "POST", f"/projects/{project}/versions", SAVED).status_code == 404
    assert ask(other, "DELETE", f"/projects/{project}").status_code == 404
    [mine] = ask(me, "GET", "/projects").json()
    assert len(mine["versions"]) == 1


def test_delete(users, ask):
    me, _ = users
    project = ask(me, "POST", "/projects", {**SAVED, "name": "Old"}).json()["id"]
    assert ask(me, "DELETE", f"/projects/{project}").status_code == 204
    assert ask(me, "GET", "/projects").json() == []
    assert ask(me, "DELETE", f"/projects/{project}").status_code == 404


def test_limits(users, ask, monkeypatch):
    me, _ = users
    monkeypatch.setattr(projects, "MAX_PROJECTS", 1)
    monkeypatch.setattr(projects, "MAX_VERSIONS", 1)
    project = ask(me, "POST", "/projects", {**SAVED, "name": "One"}).json()["id"]
    assert ask(me, "POST", "/projects", {**SAVED, "name": "Two"}).status_code == 409
    assert ask(me, "POST", f"/projects/{project}/versions", SAVED).status_code == 409


@pytest.mark.parametrize("wrong", [
    {"name": "  "}, {"label": ""}, {"budget": -1}, {"design": {**STARTER, "finishes": {}}},
    {"design": {**STARTER, "items": [{**STARTER["items"][0], "type": "piano"}]}},
    {"design": {**STARTER, "items": [{**STARTER["items"][0], "room": "bathroom1"}]}},
    {"design": {**STARTER, "rooms": STARTER["rooms"][1:]}}, {"design": {**STARTER, "rooms": SECOND.plan}},
    {"design": {**STARTER, "rooms": [{**STARTER["rooms"][0], "name": "Ignore <this>"}, *STARTER["rooms"][1:]]}},
], ids=["name", "label", "budget", "finishes", "item", "bathroom", "broken plan", "another plan", "room name"])
def test_refuses_what_the_app_could_not_open(ask, wrong):
    assert ask("anyone", "POST", "/projects", {**SAVED, "name": "Home", **wrong}).status_code == 422


def test_says_when_the_database_is_away(ask, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "")
    assert ask("anyone", "GET", "/projects").status_code == 503

    def away():
        raise psycopg.OperationalError("no route")
    monkeypatch.setattr(projects, "connection", away)
    r = ask("anyone", "GET", "/projects")
    assert r.status_code == 503 and "still in this browser" in r.json()["detail"]


@pytest.mark.parametrize("method, path", [
    ("GET", "/projects"), ("POST", "/projects"), ("POST", f"/projects/{uuid4()}/versions"), ("GET", f"/versions/{uuid4()}"), ("DELETE", f"/projects/{uuid4()}"),
])
def test_needs_a_login(monkeypatch, method, path):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    assert TestClient(app).request(method, f"/api{path}", json=SAVED).status_code == 401
