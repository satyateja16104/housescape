"""What a page with another address than the API needs."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import allow_pages, app

PAGE = "https://housescape.example"


def test_says_that_it_is_awake_without_a_login():
    assert TestClient(app).get("/api/health").json() == {"ok": True}


@pytest.mark.parametrize("pages, origin, allowed", [
    (f"http://localhost:5173, {PAGE}/", PAGE, True),
    (PAGE, "https://housescape.example.evil.com", False),
    ("", PAGE, False),
])
def test_only_our_own_pages_may_ask(pages, origin, allowed):
    other = FastAPI()
    allow_pages(other, pages)
    other.get("/api/projects")(lambda: [])
    browser = TestClient(other, headers={"Origin": origin})
    first = browser.options("/api/projects", headers={"Access-Control-Request-Method": "DELETE", "Access-Control-Request-Headers": "authorization,content-type"})
    assert (first.headers.get("access-control-allow-origin") == origin and first.status_code == 200) == allowed
    assert (browser.get("/api/projects").headers.get("access-control-allow-origin") == origin) == allowed
