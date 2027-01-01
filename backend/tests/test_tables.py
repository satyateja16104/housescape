"""The tables, in the test project of Supabase."""
from uuid import uuid4

import psycopg
import pytest
from psycopg.types.json import Jsonb


def add_project(db):
    user = uuid4()
    db.execute("insert into auth.users (id) values (%s)", [user])
    [project] = db.execute("insert into projects (user_id, name) values (%s, 'Home') returning id", [user]).fetchone()
    db.execute(
        "insert into versions (project_id, design, budget, city, label) values (%s, %s, 800000, 'Pune', 'First')",
        [project, Jsonb({"items": []})],
    )
    db.execute("insert into homes (user_id, name, rooms) values (%s, 'Home', '[]')", [user])
    db.execute("insert into jobs (user_id, project_id, kind, request) values (%s, %s, 'brief', '{}')", [user, project])
    return user, project


def test_deleting_a_user_deletes_everything_of_theirs(db):
    user, project = add_project(db)
    db.execute("delete from auth.users where id = %s", [user])
    for table, column, id_ in (("homes", "user_id", user), ("projects", "user_id", user), ("versions", "project_id", project), ("jobs", "user_id", user)):
        assert db.execute(f"select count(*) from {table} where {column} = %s", [id_]).fetchone() == (0,)


@pytest.mark.parametrize("role", ["anon", "authenticated"])
@pytest.mark.parametrize("table", ["homes", "projects", "versions", "jobs", "migrations"])
def test_the_browser_keys_cannot_read_the_tables(db, role, table):
    add_project(db)
    db.execute(f"set local role {role}")
    try:
        assert db.execute(f"select count(*) from {table}").fetchone() == (0,)  # row level security
    except psycopg.errors.InsufficientPrivilege:
        pass  # not even allowed to ask
