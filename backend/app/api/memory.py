"""Hindsight Memory Studio APIs: banks, retain, recall, reflect, and audit events."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.enums import MemoryType
from app.memory import memory_engine
from app.models import MemoryBank, MemoryEvent, MemoryItem
from app.schemas import (
    MemoryBankOut,
    MemoryEventOut,
    MemoryItemOut,
    MemoryQueryRequest,
    MemoryRecallResponse,
    MemoryReflectResponse,
    MemoryRetainRequest,
    RecalledMemoryOut,
)

router = APIRouter(prefix="/api/v1/memory", tags=["memory"])

_VALID_MEMORY_TYPES = {m.value for m in MemoryType}


@router.get("/banks", response_model=list[MemoryBankOut])
def list_memory_banks(db: Session = Depends(get_db)) -> list[MemoryBank]:
    return list(db.scalars(select(MemoryBank).order_by(MemoryBank.created_at.desc())))


@router.get("/items", response_model=list[MemoryItemOut])
def list_memory_items(
    bank_id: str | None = None,
    memory_type: str | None = None,
    db: Session = Depends(get_db),
) -> list[MemoryItem]:
    stmt = select(MemoryItem).order_by(MemoryItem.created_at.desc())
    if bank_id:
        stmt = stmt.where(MemoryItem.bank_id == bank_id)
    if memory_type:
        stmt = stmt.where(MemoryItem.memory_type == memory_type)
    return list(db.scalars(stmt.limit(200)))


@router.post("/retain", response_model=MemoryItemOut, status_code=201)
def retain_memory(
    payload: MemoryRetainRequest, db: Session = Depends(get_db)
) -> MemoryItem:
    if payload.memory_type not in _VALID_MEMORY_TYPES:
        raise HTTPException(
            status_code=422,
            detail=f"memory_type must be one of {sorted(_VALID_MEMORY_TYPES)}",
        )
    item = memory_engine.retain(
        db,
        bank_id=payload.bank_id,
        title=payload.title,
        content=payload.content,
        memory_type=payload.memory_type,
        source_type="manual_convention",
        file_pattern=payload.file_pattern,
        symbol_name=payload.symbol_name,
        tags=payload.tags,
        confidence=payload.confidence,
    )
    db.commit()
    db.refresh(item)
    return item


@router.post("/recall", response_model=MemoryRecallResponse)
def recall_memory(
    payload: MemoryQueryRequest, db: Session = Depends(get_db)
) -> MemoryRecallResponse:
    res = memory_engine.recall(
        db,
        bank_id=payload.bank_id,
        query=payload.query,
        changed_files=payload.changed_files,
        symbols=payload.symbols,
        top_k=payload.top_k,
    )
    db.commit()
    return MemoryRecallResponse(
        bank_id=res.bank_id,
        provider=res.provider,
        latency_ms=res.latency_ms,
        memories=[
            RecalledMemoryOut(
                id=m.id,
                bank_id=m.bank_id,
                memory_type=m.memory_type,
                title=m.title,
                content=m.content,
                file_pattern=m.file_pattern,
                symbol_name=m.symbol_name,
                tags=m.tags,
                confidence=m.confidence,
                score=m.score,
                match_reasons=list(m.match_reasons),
                source_pr_number=m.source_pr_number,
            )
            for m in res.memories
        ],
    )


@router.post("/reflect", response_model=MemoryReflectResponse)
def reflect_memory(
    payload: MemoryQueryRequest, db: Session = Depends(get_db)
) -> MemoryReflectResponse:
    res = memory_engine.reflect(
        db,
        bank_id=payload.bank_id,
        query=payload.query,
        changed_files=payload.changed_files,
        symbols=payload.symbols,
    )
    db.commit()
    return MemoryReflectResponse(
        bank_id=res.bank_id,
        provider=res.provider,
        latency_ms=res.latency_ms,
        summary=res.summary,
        conventions=res.conventions,
        suppression_rules=res.suppression_rules,
    )


@router.delete("/items/{item_id}", status_code=204)
def delete_memory_item(item_id: int, db: Session = Depends(get_db)) -> None:
    item = db.get(MemoryItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Memory item not found")
    db.delete(item)
    db.commit()


@router.get("/events", response_model=list[MemoryEventOut])
def list_memory_events(
    bank_id: str | None = None, limit: int = 40, db: Session = Depends(get_db)
) -> list[MemoryEvent]:
    stmt = select(MemoryEvent).order_by(MemoryEvent.created_at.desc())
    if bank_id:
        stmt = stmt.where(MemoryEvent.bank_id == bank_id)
    return list(db.scalars(stmt.limit(min(100, max(1, limit)))))
