"""Persisted RAG chunks retrieved for a given review run."""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import JSON, Boolean, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.review import Review


class ReviewRetrievedChunk(Base):
    __tablename__ = "review_retrieved_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    review_id: Mapped[int] = mapped_column(
        ForeignKey("reviews.id", ondelete="CASCADE"), index=True, nullable=False
    )
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    file_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    symbol_name: Mapped[str | None] = mapped_column(String(512), nullable=True)
    chunk_type: Mapped[str] = mapped_column(String(32), nullable=False)
    start_line: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_test: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_validation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    distance: Mapped[float] = mapped_column(Float, nullable=False)
    commit_sha: Mapped[str | None] = mapped_column(String(64), nullable=True)
    retrieval_reasons: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    review: Mapped["Review"] = relationship(back_populates="retrieved_chunks")
