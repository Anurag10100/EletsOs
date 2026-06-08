from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health_returns_ok_when_dependencies_up() -> None:
    app = create_app(
        settings=Settings(environment="test"),
        check_postgres_fn=lambda: True,
        check_redis_fn=lambda: True,
    )
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "ai-agent-service"
    assert body["checks"] == {"postgres": "ok", "redis": "ok"}


def test_health_returns_degraded_when_postgres_down() -> None:
    app = create_app(
        settings=Settings(environment="test"),
        check_postgres_fn=lambda: False,
        check_redis_fn=lambda: True,
    )
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
