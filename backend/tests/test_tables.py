"""The tables, in the test project of Supabase. Everything is rolled back."""
import os
from uuid import uuid4

import psycopg
import pytest
from psycopg.types.json import Jsonb

from app import ai_provider  # noqa: F401  loads backend/.env
from migrate import migrate

ADDRESS = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not ADDRESS, reason="TEST_DATABASE_URL is not set")


@pytest.fixture(scope="module", autouse=True)
def tables():
    assert ADDRESS != os.getenv("DATABASE_URL"), "The tests must not use the real database"
    migrate(ADDRESS)
    assert migrate(ADDRESS) == []  # a second run changes nothing


@pytest.fixture
def db():
    with psycopg.connect(ADDRESS) as db:
        yield db
        db.rollback()


def add_project(db):
    user = uuid4()
    db.execute("insert into auth.users (id) values (%s)", [user])
    [project] = db.execute("insert into projects (user_id, name) values (%s, 'Home') returning id", [user]).fetchone()
    db.execute(
        "insert into versions (project_id, design, budget, city, label) values (%s, %s, 800000, 'Pune', 'First')",
        [project, Jsonb({"items": []})],
    )
    db.execute("insert into jobs (user_id, project_id, kind, request) values (%s, %s, 'brief', '{}')", [user, project])
    return user


def test_deleting_a_user_deletes_everything_of_theirs(db):
    user = add_project(db)
    db.execute("delete from auth.users where id = %s", [user])
    for table in ("projects", "versions", "jobs"):
        assert db.execute(f"select count(*) from {table}").fetchone() == (0,)


@pytest.mark.parametrize("role", ["anon", "authenticated"])
@pytest.mark.parametrize("table", ["projects", "versions", "jobs", "migrations"])
def test_the_browser_keys_cannot_read_the_tables(db, role, table):
    add_project(db)
    db.execute(f"set local role {role}")
    try:
        assert db.execute(f"select count(*) from {table}").fetchone() == (0,)  # row level security
    except psycopg.errors.InsufficientPrivilege:
        pass  # not even allowed to ask
