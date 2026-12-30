"""Bring the database up to date: python migrate.py, or python migrate.py --test for the test project.
Runs the files in migrations/ that this database has not had yet, in order of their names."""
import os
import sys
from pathlib import Path

import psycopg
from dotenv import load_dotenv

FOLDER = Path(__file__).with_name("migrations")


def migrate(address: str) -> list[str]:
    """Returns the names of the files that were run. If one fails, none of them count."""
    with psycopg.connect(address) as db:
        db.execute("create table if not exists migrations (name text primary key, run_at timestamptz not null default now())")
        db.execute("alter table migrations enable row level security")
        db.execute("lock table migrations")  # one at a time
        done = {name for (name,) in db.execute("select name from migrations")}
        new = [f for f in sorted(FOLDER.glob("*.sql")) if f.name not in done]
        for file in new:
            db.execute(file.read_text(encoding="utf-8"))
            db.execute("insert into migrations (name) values (%s)", [file.name])
        return [f.name for f in new]


if __name__ == "__main__":
    load_dotenv(Path(__file__).with_name(".env"))
    name = "TEST_DATABASE_URL" if "--test" in sys.argv else "DATABASE_URL"
    if not os.getenv(name):
        sys.exit(f"Add {name} to backend/.env first. See SUPABASE_SETUP.md.")
    print("Ran:", ", ".join(migrate(os.environ[name])) or "nothing, it is up to date")
