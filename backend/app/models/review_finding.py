"""Review finding with deterministic+skeptic verification and Hindsight memory attribution."""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.enums import VerificationVerdict
from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.developer_feedback import DeveloperFeedback
    from app.models.review import Review
    from app.models.verification_result import VerificationResult


class ReviewFinding(Base, TimestampMixin):
    __tablename__ = "review_findings"

    id: Mapped[int] = mapped_column(primary_key=True)
    review_id: Mapped[int] = mapped_column(
        ForeignKey("reviews.id", ondelete="CASCADE"), index=True, nullable=False
    )

    file: Mapped[str] = mapped_column(String(1024), nullable=False)
    start_line: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[int] = mapped_column(Integer, nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    changed_identifier: Mapped[str | None] = mapped_column(String(512), nullable=True)
    changed_code: Mapped[str | None] = mapped_column(Text, nullable=True)
    what_changed: Mapped[str | None] = mapped_column(Text, nullable=True)
    why_it_matters: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence: Mapped[str | None] = mapped_column(Text, nullable=True)
    suggested_fix: Mapped[str | None] = mapped_column(Text, nullable=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)

    verdict: Mapped[str] = mapped_column(
        String(32), default=VerificationVerdict.UNCERTAIN.value, nullable=False
    )
    adjusted_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    surfaced: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    suppressed_by_memory: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    memory_citation: Mapped[str | None] = mapped_column(Text, nullable=True)
    github_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)

    review: Mapped["Review"] = relationship(back_populates="findings")
    verification: Mapped["VerificationResult | None"] = relationship(
        back_populates="finding", cascade="all, delete-orphan", uselist=False
    )
    feedback: Mapped[list["DeveloperFeedback"]] = relationship(
        back_populates="finding", cascade="all, delete-orphan", order_by="desc(DeveloperFeedback.created_at)"
    )
