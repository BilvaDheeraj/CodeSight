"""Review run model tracking 7-stage pipeline execution and Hindsight memory usage."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.enums import MemoryMode, ReviewStatus
from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.changed_file import ChangedFile
    from app.models.pull_request import PullRequest
    from app.models.review_finding import ReviewFinding
    from app.models.review_retrieved_chunk import ReviewRetrievedChunk
    from app.models.static_analysis_finding import StaticAnalysisFinding


class Review(Base, TimestampMixin):
    __tablename__ = "reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    pull_request_id: Mapped[int] = mapped_column(
        ForeignKey("pull_requests.id", ondelete="CASCADE"), index=True, nullable=False
    )

    head_sha: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default=ReviewStatus.QUEUED.value, nullable=False, index=True
    )
    stage: Mapped[str | None] = mapped_column(String(128), nullable=True)
    memory_mode: Mapped[str] = mapped_column(
        String(32), default=MemoryMode.HINDSIGHT.value, nullable=False
    )
    llm_provider: Mapped[str] = mapped_column(String(32), default="gemini", nullable=False)

    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)

    finding_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    suppressed_by_memory_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    memory_hits_used: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    memory_reflection: Mapped[str | None] = mapped_column(Text, nullable=True)

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    fetching_diff_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    static_analysis_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    retrieval_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    memory_recall_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    llm_review_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    verification_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    persistence_latency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    pull_request: Mapped["PullRequest"] = relationship(back_populates="reviews")
    changed_files: Mapped[list["ChangedFile"]] = relationship(
        back_populates="review", cascade="all, delete-orphan"
    )
    findings: Mapped[list["ReviewFinding"]] = relationship(
        back_populates="review", cascade="all, delete-orphan"
    )
    retrieved_chunks: Mapped[list["ReviewRetrievedChunk"]] = relationship(
        back_populates="review",
        cascade="all, delete-orphan",
        order_by="ReviewRetrievedChunk.rank",
    )
    static_findings: Mapped[list["StaticAnalysisFinding"]] = relationship(
        back_populates="review", cascade="all, delete-orphan"
    )
