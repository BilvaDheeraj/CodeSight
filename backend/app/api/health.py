"""Health & system configuration readiness endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.llm.client import active_provider_name

router = APIRouter(prefix="/api/v1/health", tags=["health"])


@router.get("")
def health_check(db: Session = Depends(get_db)) -> dict:
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    return {
        "status": "ok" if db_ok else "degraded",
        "service": "codesight-api",
        "database": {
            "connected": db_ok,
            "dialect": db.bind.dialect.name if db.bind else "unknown",
            "supabase_configured": settings.is_supabase,
        },
        "github": {
            "read_only": True,
            "token_configured": bool(settings.github_token),
            "api_base": settings.github_api_base,
        },
        "hindsight": {
            "enabled": settings.hindsight_enabled,
            "base_url": settings.hindsight_base_url,
            "cloud_api_key_configured": bool(settings.hindsight_api_key),
            "fallback_engine": "supabase_pgvector_tempr",
        },
        "llm": {
            "active_provider": active_provider_name(),
            "configured_provider": settings.llm_provider,
            "gemini_configured": bool(settings.gemini_api_key),
            "groq_configured": bool(settings.groq_api_key),
            "confidence_threshold": settings.confidence_threshold,
            "retrieval_top_k": settings.retrieval_top_k,
        },
    }
