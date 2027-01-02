"""View-only links, through the API and the test project of Supabase."""
from collections import deque

import pytest
from fastapi.testclient import TestClient

from app import sharing
from app.main import app
from starter_design import STARTER

SAVED = {"design": STARTER, "budget": 800000, "city": "Pune", "label": "Our secret budget"}


def open_link(code):
    """As a stranger, without a login."""
    return TestClient(app).get(f"/api/shared/{code}")


@pytest.fixture
def shared(users, ask):
    """A project of the first user, and the code of its link."""
    project = ask(users[0], "POST", "/projects", {**SAVED, "name": "Our flat"}).json()["id"]
    return project, ask(users[0], "PUT", f"/projects/{project}/share").json()["share_code"]


def test_a_stranger_sees_the_latest_version_and_nothing_private(users, ask, shared):
    me, _ = users
    project, code = shared
    r = open_link(code)
    assert r.json().keys() == {"name", "design", "city", "saved_at"}
    assert r.json()["design"] == STARTER and r.headers["cache-control"] == "no-store"
    assert "800000" not in r.text and "secret" not in r.text and me not in r.text and project not in r.text
    cheaper = {**STARTER, "items": STARTER["items"][:5]}
    ask(me, "POST", f"/projects/{project}/versions", {**SAVED, "design": cheaper})
    assert open_link(code).json()["design"] == cheaper


def test_turning_a_link_off_ends_it_for_good(users, ask, shared):
    me, _ = users
    project, code = shared
    assert len(code) >= 22
    assert ask(me, "PUT", f"/projects/{project}/share").json()["share_code"] == code  # the same while it is on
    assert ask(me, "GET", "/projects").json()[0]["share_code"] == code
    assert ask(me, "DELETE", f"/projects/{project}/share").status_code == 204
    assert open_link(code).status_code == 404
    assert ask(me, "GET", "/projects").json()[0]["share_code"] is None
    new = ask(me, "PUT", f"/projects/{project}/share").json()["share_code"]
    assert new != code and open_link(new).status_code == 200 and open_link(code).status_code == 404


def test_only_the_owner_turns_links_on_and_off(users, ask, shared):
    _, other = users
    project, code = shared
    assert ask(other, "PUT", f"/projects/{project}/share").status_code == 404
    assert ask(other, "DELETE", f"/projects/{project}/share").status_code == 404
    assert open_link(code).status_code == 200


def test_a_deleted_project_has_no_link(users, ask, shared):
    project, code = shared
    ask(users[0], "DELETE", f"/projects/{project}")
    assert open_link(code).status_code == 404


@pytest.mark.parametrize("code", ["null", "None", "%00", "a" * 500, "' or true --"])
def test_wrong_codes(test_database, monkeypatch, shared, code):
    assert open_link(code).status_code == 404


def test_links_cannot_be_opened_without_end(monkeypatch, shared):
    _, code = shared
    monkeypatch.setattr(sharing, "_opened", deque(maxlen=2))
    assert [open_link(c).status_code for c in (code, "a" * 22, code)] == [200, 404, 429]  # guesses count too
    sharing._opened[0] -= 60
    assert open_link(code).status_code == 200


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_needs_a_login(monkeypatch, method):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    assert TestClient(app).request(method, "/api/projects/00000000-0000-4000-8000-000000000001/share").status_code == 401
