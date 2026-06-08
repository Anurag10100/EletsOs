"""FastAPI application for synchronous intelligence queries and job submission."""

from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import Settings, get_settings
from app.infra.postgres import check_postgres, close_postgres_pool, create_postgres_pool
from app.infra.redis import check_redis
from app.llm.client import LlmClient
from app.routes.agent import router as agent_router
from app.routes.health import router as health_router


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    pool = create_postgres_pool(settings.database_read_url)
    llm_client = LlmClient(settings)

    app.state.postgres_pool = pool
    app.state.llm_client = llm_client
    app.state.check_postgres = lambda: check_postgres(pool)
    app.state.check_redis = lambda: check_redis(settings.redis_url)

    yield

    llm_client.close()
    close_postgres_pool(pool)


def create_app(
    *,
    settings: Settings | None = None,
    check_postgres_fn: Callable[[], bool] | None = None,
    check_redis_fn: Callable[[], bool] | None = None,
    llm_client: LlmClient | None = None,
) -> FastAPI:
    """Build the FastAPI application. Optional overrides support tests."""
    resolved_settings = settings or get_settings()
    use_lifespan = check_postgres_fn is None and check_redis_fn is None and llm_client is None

    app = FastAPI(
        title="EletsOS AI Agent Service",
        version="0.1.0",
        lifespan=lifespan if use_lifespan else None,
    )
    app.state.settings = resolved_settings

    if use_lifespan:
        pass
    else:
        app.state.postgres_pool = None
        app.state.llm_client = llm_client or LlmClient(resolved_settings)
        app.state.check_postgres = check_postgres_fn or (lambda: True)
        app.state.check_redis = check_redis_fn or (lambda: True)

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "INTERNAL_ERROR", "message": str(exc)}},
        )

    app.include_router(health_router)
    app.include_router(agent_router)

    return app


app = create_app()
