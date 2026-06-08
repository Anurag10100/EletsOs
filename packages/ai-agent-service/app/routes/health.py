"""Health endpoints with dependency checks."""

from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request) -> JSONResponse:
    settings = request.app.state.settings

    postgres_ok = request.app.state.check_postgres()
    redis_ok = request.app.state.check_redis()

    checks = {
        "postgres": "ok" if postgres_ok else "error",
        "redis": "ok" if redis_ok else "error",
    }
    all_ok = postgres_ok and redis_ok

    body = {
        "status": "ok" if all_ok else "degraded",
        "service": "ai-agent-service",
        "env": settings.environment,
        "checks": checks,
    }

    return JSONResponse(
        status_code=status.HTTP_200_OK if all_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        content=body,
    )
