from fastapi.testclient import TestClient

from app import ai_provider, design_agent
from app.main import app


def test_endpoint(monkeypatch):
    client = TestClient(app)
    body = {"brief": "a sofa", "budget": 100000, "city": "Pune"}
    assert client.post("/api/design", json={**body, "brief": ""}).status_code == 422
    monkeypatch.setattr(design_agent, "design", lambda *a: (_ for _ in ()).throw(ai_provider.AIError("Limit reached", 429)))
    r = client.post("/api/design", json=body)
    assert (r.status_code, r.json()["detail"]) == (429, "Limit reached")
