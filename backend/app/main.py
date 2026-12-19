"""CodeSight FastAPI application factory, DB bootstrap, and demo workspace seeding."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api import analytics, findings, health, memory, repositories, reviews
from app.config import settings
from app.database import engine, session_scope
from app.demo_seeder import ensure_demo_workspace
from app.models import Base

logging.basicConfig(level=settings.log_level.upper())


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.is_postgres:
        with engine.begin() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.create_all(bind=engine)
    if settings.demo_seed_on_startup:
        with session_scope() as db:
            ensure_demo_workspace(db)
    yield


app = FastAPI(
    title="CodeSight — Enterprise Memory-Driven PR Reviewer",
    version="1.0.0",
    description=(
        "Read-only GitHub PR reviewer powered by Hindsight agent memory, "
        "commit-pinned hybrid RAG, and deterministic-first verification. "
        "Never writes back to GitHub."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(repositories.router)
app.include_router(reviews.router)
app.include_router(findings.router)
app.include_router(memory.router)
app.include_router(analytics.router)


@app.get("/", tags=["meta"])
def root() -> dict:
    return {
        "service": "codesight-enterprise",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/api/v1/health",
    }
