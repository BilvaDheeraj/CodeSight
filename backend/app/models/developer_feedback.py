"""Developer feedback that trains Hindsight memory banks over time."""
from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.review_finding import ReviewFinding


class DeveloperFeedback(Base, TimestampMixin):
    __tablename__ = "developer_feedback"

    id: Mapped[int] = mapped_column(primary_key=True)
    review_finding_id: Mapped[int] = mapped_column(
        ForeignKey("review_findings.id", ondelete="CASCADE"), index=True, nullable=False
    )
    verdict: Mapped[str] = mapped_column(String(32), nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    rule_extracted: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    retained_in_hindsight: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    finding: Mapped["ReviewFinding"] = relationship(back_populates="feedback")
