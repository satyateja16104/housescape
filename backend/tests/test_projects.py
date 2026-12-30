"""Projects and versions, through the API and the test project of Supabase."""
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import projects
from app.login import user_id
from app.main import app
from starter_design import STARTER

SAVED = {"design": STARTER, "budget": 800000, "city": "Pune", "label": "First"}


@pytest.fixture
def users(test_database, monkeypatch):
    """Two users. ask(user, method, path, body) sends a request as one of them."""
    monkeypatch.setenv("DATABASE_URL", test_database)
    ids = [str(uuid4()), str(uuid4())]
    with psycopg.connect(test_database, autocommit=True) as db:
        db.execute("insert into auth.users (id) values (%s), (%s)", ids)
        yield ids
        db.execute("delete from auth.users where id = any(%s::uuid[])", [ids])  # and all they saved


@pytest.fixture
def ask(monkeypatch):
    def send(user, method, path, body=None):
        monkeypatch.setitem(app.dependency_overrides, user_id, lambda: user)
        return TestClient(app).request(method, f"/api{path}", json=body)
    return send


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
    assert new == {"design": cheaper, "budget": 500000, "city": "Pune"}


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
], ids=["name", "label", "budget", "finishes", "item"])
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
