"""Hindsight memory banks, retained memory items, and live operation audit log."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.config import settings
from app.enums import MemoryType
from app.models.base import Base, EmbeddingVector, TimestampMixin

if TYPE_CHECKING:
    from app.models.repository import Repository


class MemoryBank(Base, TimestampMixin):
    __tablename__ = "memory_banks"

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_id: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    repository_id: Mapped[int | None] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    mission: Mapped[str] = mapped_column(Text, nullable=False)
    skepticism: Mapped[float] = mapped_column(Float, default=0.75, nullable=False)
    literalism: Mapped[float] = mapped_column(Float, default=0.80, nullable=False)
    empathy: Mapped[float] = mapped_column(Float, default=0.60, nullable=False)
    mental_model_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_reflected_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    repository: Mapped["Repository | None"] = relationship(back_populates="memory_bank")
    items: Mapped[list["MemoryItem"]] = relationship(
        back_populates="bank", cascade="all, delete-orphan", order_by="desc(MemoryItem.created_at)"
    )


class MemoryItem(Base, TimestampMixin):
    __tablename__ = "memory_items"
    __table_args__ = (Index("ix_memory_items_bank_type", "bank_id", "memory_type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_id: Mapped[str] = mapped_column(
        ForeignKey("memory_banks.bank_id", ondelete="CASCADE"), index=True, nullable=False
    )
    memory_type: Mapped[str] = mapped_column(
        String(32), default=MemoryType.EXPERIENCE.value, nullable=False
    )
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    context: Mapped[str | None] = mapped_column(String(255), nullable=True)
    source_type: Mapped[str] = mapped_column(String(64), default="feedback", nullable=False)
    source_pr_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    file_pattern: Mapped[str | None] = mapped_column(String(512), nullable=True)
    symbol_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    entities: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.85, nullable=False)
    recall_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_recalled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    embedding: Mapped[list[float] | None] = mapped_column(
        EmbeddingVector(settings.embedding_dim), nullable=True
    )
    hindsight_external_id: Mapped[str | None] = mapped_column(String(255), nullable=True)

    bank: Mapped["MemoryBank"] = relationship(back_populates="items")


class MemoryEvent(Base):
    __tablename__ = "memory_events"
    __table_args__ = (Index("ix_memory_events_bank_created", "bank_id", "created_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    review_id: Mapped[int | None] = mapped_column(
        ForeignKey("reviews.id", ondelete="SET NULL"), nullable=True
    )
    operation: Mapped[str] = mapped_column(String(32), nullable=False)
    provider: Mapped[str] = mapped_column(String(32), default="local_pgvector", nullable=False)
    query_or_payload: Mapped[str] = mapped_column(Text, nullable=False)
    result_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    hits_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    latency_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
