"""The connections to the database. The tables are made by migrate.py."""
import os
from functools import cache

from fastapi import HTTPException
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


@cache
def _pool(address: str) -> ConnectionPool:
    return ConnectionPool(
        address, min_size=1, max_size=5, timeout=10, open=True,
        check=ConnectionPool.check_connection,  # a free database drops idle connections
        kwargs={"autocommit": True, "row_factory": dict_row},
    )


def connection():
    """Use as `with connection() as db`. Each statement counts by itself."""
    address = os.getenv("DATABASE_URL")
    if not address:
        raise HTTPException(503, "Saving is not set up yet: add DATABASE_URL to backend/.env.")
    return _pool(address).connection()
