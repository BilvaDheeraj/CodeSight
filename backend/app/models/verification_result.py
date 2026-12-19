"""Verification trail for each candidate finding."""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import JSON, Boolean, Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.review_finding import ReviewFinding


class VerificationResult(Base):
    __tablename__ = "verification_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    review_finding_id: Mapped[int] = mapped_column(
        ForeignKey("review_findings.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    passed_deterministic: Mapped[bool] = mapped_column(Boolean, nullable=False)
    deterministic_checks: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    escalated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    llm_verified: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    llm_reasoning: Mapped[str | None] = mapped_column(Text, nullable=True)
    final_verdict: Mapped[str] = mapped_column(String(32), nullable=False)
    adjusted_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    finding: Mapped["ReviewFinding"] = relationship(back_populates="verification")
