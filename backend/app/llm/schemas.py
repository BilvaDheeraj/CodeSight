"""Pydantic schemas for structured LLM review and verification outputs."""
from __future__ import annotations

from pydantic import BaseModel, Field


class LLMFinding(BaseModel):
    file: str = Field(description="Repo-relative path of the changed file")
    start_line: int = Field(description="1-indexed start line on the PR head commit")
    end_line: int = Field(description="1-indexed end line on the PR head commit")
    severity: str = Field(description="info | low | medium | high | critical")
    category: str = Field(
        description="business_logic | security | cross_file | maintainability"
    )
    title: str = Field(description="Short reviewer-style headline")
    changed_identifier: str = Field(
        description="Exact function, class, variable, or constant changed by this PR"
    )
    changed_code: str = Field(
        description="Exact short code text from the PR-added lines"
    )
    what_changed: str = Field(
        description="What this PR changed, referring only to changed_code and changed_identifier"
    )
    why_it_matters: str = Field(
        description="Concrete consequence grounded in repository evidence or Hindsight memory"
    )
    description: str = Field(
        description="Reviewer's comment, phrased as an open question where apt"
    )
    evidence: str = Field(
        description="Concrete pointer: diff line, retrieved rule/test, symbol, or memory item"
    )
    suggested_fix: str | None = Field(default=None)
    confidence: float = Field(description="0.0-1.0 confidence this is a real issue")
    memory_citation: str | None = Field(
        default=None,
        description="Optional title/ID of a recalled Hindsight memory that surfaced or shaped this finding",
    )


class LLMReviewOutput(BaseModel):
    summary: str = Field(description="1-3 sentence overall take for the reviewer")
    findings: list[LLMFinding] = Field(default_factory=list)


class VerificationDecision(BaseModel):
    is_real: bool = Field(description="True if the issue genuinely holds and is not suppressed by team conventions")
    suppressed_by_memory: bool = Field(
        default=False,
        description="True if a recalled Hindsight suppression/convention memory explains why this is intentional",
    )
    memory_citation: str | None = Field(default=None)
    reasoning: str = Field(description="Brief justification citing context or Hindsight memory")
    adjusted_confidence: float = Field(description="0.0-1.0 confidence after verification")
