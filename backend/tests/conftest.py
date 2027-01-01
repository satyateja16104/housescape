import os
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import ai_provider  # noqa: F401  loads backend/.env
from app.login import user_id
from app.main import app
from fixed_prices import use_fixed_prices
from migrate import migrate

use_fixed_prices()  # before the tests are read: some work out a cost at once


@pytest.fixture(scope="session")
def test_database() -> str:
    """The address of the test project of Supabase, with all tables."""
    address = os.getenv("TEST_DATABASE_URL")
    if not address:
        pytest.skip("TEST_DATABASE_URL is not set")
    assert address != os.getenv("DATABASE_URL"), "The tests must not use the real database"
    migrate(address)
    assert migrate(address) == []  # a second run changes nothing
    return address


@pytest.fixture
def db(test_database):
    """Everything is rolled back."""
    with psycopg.connect(test_database) as db:
        yield db
        db.rollback()


@pytest.fixture
def users(test_database, monkeypatch):
    """Two users of the API, which uses the test database."""
    monkeypatch.setenv("DATABASE_URL", test_database)
    ids = [str(uuid4()), str(uuid4())]
    with psycopg.connect(test_database, autocommit=True) as db:
        db.execute("insert into auth.users (id) values (%s), (%s)", ids)
        yield ids
        db.execute("delete from auth.users where id = any(%s::uuid[])", [ids])  # and all they saved


@pytest.fixture
def ask(monkeypatch):
    """ask(user, method, path, body) sends a request as this user."""
    def send(user, method, path, body=None):
        monkeypatch.setitem(app.dependency_overrides, user_id, lambda: user)
        return TestClient(app).request(method, f"/api{path}", json=body)
    return send
