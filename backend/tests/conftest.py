import os

import psycopg
import pytest

from app import ai_provider  # noqa: F401  loads backend/.env
from migrate import migrate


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
