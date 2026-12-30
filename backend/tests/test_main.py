import pytest
from fastapi.testclient import TestClient

from app import ai_provider, design_agent, edit_agent
from app.login import user_id
from app.main import app
from starter_design import STARTER


@pytest.fixture(autouse=True)
def logged_in(monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, user_id, lambda: "user-1")


def test_endpoint(monkeypatch):
    client = TestClient(app)
    body = {"brief": "a sofa", "budget": 100000, "city": "Pune"}
    assert client.post("/api/design", json={**body, "brief": ""}).status_code == 422
    monkeypatch.setattr(design_agent, "design", lambda *a: (_ for _ in ()).throw(ai_provider.AIError("Limit reached", 429)))
    r = client.post("/api/design", json=body)
    assert (r.status_code, r.json()["detail"]) == (429, "Limit reached")


def test_edit_endpoint(monkeypatch):
    client = TestClient(app)
    body = {**STARTER, "request": "a cheaper sofa", "room": "living", "budget": 800000, "city": "Pune"}
    monkeypatch.setattr(edit_agent, "edit", lambda request, items, finishes, *_: {"items": items, "finishes": finishes})
    assert client.post("/api/edit", json=body).json() == STARTER
    for wrong in ({"room": "garage"}, {"items": [{**STARTER["items"][0], "type": "piano"}]}, {"request": ""}):
        assert client.post("/api/edit", json={**body, **wrong}).status_code == 422
