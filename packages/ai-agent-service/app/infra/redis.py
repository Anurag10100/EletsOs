"""Redis connectivity helpers for health checks."""

import redis


def check_redis(redis_url: str) -> bool:
    """Return True when Redis responds to PING."""
    client = redis.from_url(redis_url)
    try:
        return bool(client.ping())
    except Exception:
        return False
    finally:
        client.close()
