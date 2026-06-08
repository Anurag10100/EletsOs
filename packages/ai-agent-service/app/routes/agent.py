"""Agent query and background job endpoints."""

from typing import Annotated

from celery.result import AsyncResult
from fastapi import APIRouter, Depends, HTTPException, Request, status
from psycopg_pool import ConnectionPool

from app.dependencies import get_llm_client
from app.llm.client import LlmClient, LlmClientError
from app.memory.rag_query_engine import RAGQueryEngine
from app.schemas.agent import (
    AgentJobStatusResponse,
    AgentJobSubmitRequest,
    AgentJobSubmitResponse,
    AgentQueryRequest,
    AgentQueryResponse,
)
from app.schemas.knowledge_query import KnowledgeQueryRequest, KnowledgeQueryResponse
from app.tasks.intelligence import execute_agent_job
from app.worker import celery_app

router = APIRouter(prefix="/agent", tags=["agent"])


def get_postgres_pool(request: Request) -> ConnectionPool:
    pool = request.app.state.postgres_pool
    if pool is None:
        raise HTTPException(status_code=503, detail="Database pool unavailable")
    return pool


@router.post("/query", response_model=AgentQueryResponse)
def agent_query(
    body: AgentQueryRequest,
    llm: Annotated[LlmClient, Depends(get_llm_client)],
) -> AgentQueryResponse:
    try:
        completion = llm.complete(body.prompt, system=body.system, model=body.model)
    except LlmClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "LLM_ERROR", "message": str(exc)},
        ) from exc

    return AgentQueryResponse(
        answer=completion.content,
        model=completion.model,
        provider=completion.provider,
    )


@router.post("/knowledge-query", response_model=KnowledgeQueryResponse)
def knowledge_query(
    body: KnowledgeQueryRequest,
    llm: Annotated[LlmClient, Depends(get_llm_client)],
    pool: Annotated[ConnectionPool, Depends(get_postgres_pool)],
    request: Request,
) -> KnowledgeQueryResponse:
    engine = RAGQueryEngine(request.app.state.settings, pool, llm)
    try:
        return engine.query(
            query=body.query,
            session_id=body.session_id,
            user_id=body.user_id,
        )
    except LlmClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "LLM_ERROR", "message": str(exc)},
        ) from exc
    finally:
        engine.close()


@router.post("/jobs", response_model=AgentJobSubmitResponse, status_code=status.HTTP_202_ACCEPTED)
def submit_agent_job(body: AgentJobSubmitRequest) -> AgentJobSubmitResponse:
    async_result = execute_agent_job.delay(body.task_type, body.payload)
    return AgentJobSubmitResponse(job_id=async_result.id, status="queued")


@router.get("/jobs/{job_id}", response_model=AgentJobStatusResponse)
def get_agent_job(job_id: str) -> AgentJobStatusResponse:
    result = AsyncResult(job_id, app=celery_app)

    if result.state == "PENDING":
        return AgentJobStatusResponse(job_id=job_id, status="queued")
    if result.state in {"STARTED", "RETRY"}:
        return AgentJobStatusResponse(job_id=job_id, status="running")
    if result.state == "SUCCESS":
        payload = result.result if isinstance(result.result, dict) else {"output": result.result}
        return AgentJobStatusResponse(job_id=job_id, status="completed", result=payload)
    if result.state == "FAILURE":
        return AgentJobStatusResponse(
            job_id=job_id,
            status="failed",
            error=str(result.result),
        )

    return AgentJobStatusResponse(job_id=job_id, status=result.state.lower())
