"""PostgreSQL read pool for operational context and pgvector lookups."""

from collections.abc import Generator
from contextlib import contextmanager

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


def create_postgres_pool(database_url: str) -> ConnectionPool:
    """Create a bounded connection pool for read queries."""
    return ConnectionPool(
        conninfo=database_url,
        min_size=1,
        max_size=5,
        kwargs={"row_factory": dict_row},
        open=True,
    )


def check_postgres(pool: ConnectionPool) -> bool:
    """Return True when the database accepts a simple query."""
    try:
        with pool.connection() as conn:
            conn.execute("SELECT 1")
        return True
    except Exception:
        return False


@contextmanager
def borrow_connection(pool: ConnectionPool) -> Generator[Connection, None, None]:
    """Yield a pooled connection for read queries."""
    with pool.connection() as conn:
        yield conn


def close_postgres_pool(pool: ConnectionPool) -> None:
    """Close all pooled connections."""
    pool.close()
