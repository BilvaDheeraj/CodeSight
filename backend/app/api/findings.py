"""Per-finding endpoints + automatic Hindsight memory retention from developer feedback."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.enums import FeedbackVerdict, MemoryType
from app.memory import memory_engine
from app.models import DeveloperFeedback, ReviewFinding
from app.schemas import FeedbackCreate, FeedbackOut, ReviewFindingOut

router = APIRouter(prefix="/api/v1/findings", tags=["findings"])

_VALID_VERDICTS = {v.value for v in FeedbackVerdict}


@router.get("/{finding_id}", response_model=ReviewFindingOut)
def get_finding(finding_id: int, db: Session = Depends(get_db)) -> ReviewFinding:
    finding = db.get(ReviewFinding, finding_id)
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    return finding


@router.post("/{finding_id}/feedback", response_model=FeedbackOut, status_code=201)
def submit_feedback(
    finding_id: int, payload: FeedbackCreate, db: Session = Depends(get_db)
) -> DeveloperFeedback:
    finding = db.get(ReviewFinding, finding_id)
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    if payload.verdict not in _VALID_VERDICTS:
        raise HTTPException(
            status_code=422,
            detail=f"verdict must be one of {sorted(_VALID_VERDICTS)}",
        )

    pr = finding.review.pull_request
    repo = pr.repository

    # Retain developer feedback directly into the repository's Hindsight Memory Bank!
    if payload.verdict == FeedbackVerdict.FALSE_POSITIVE.value:
        mem_type = MemoryType.SUPPRESSION.value
        title = payload.rule_extracted or f"Suppress false positive: {finding.title}"
        content = (
            payload.comment
            or f"Developers marked '{finding.title}' in {finding.file} ({finding.changed_identifier}) as a false positive / intentional pattern. Do not re-flag."
        )
    elif payload.verdict == FeedbackVerdict.HELPFUL.value:
        mem_type = MemoryType.CONVENTION.value
        title = payload.rule_extracted or f"Validated pattern: {finding.title}"
        content = (
            payload.comment
            or f"Developers confirmed '{finding.title}' ({finding.why_it_matters or finding.description}) is a real domain invariant."
        )
    else:
        mem_type = MemoryType.EXPERIENCE.value
        title = payload.rule_extracted or f"Low-value noise: {finding.title}"
        content = payload.comment or f"Marked not_helpful on {finding.file}."

    tags = [
        finding.category,
        finding.severity,
        payload.verdict,
        *(
            [finding.changed_identifier]
            if finding.changed_identifier
            else []
        ),
    ]
    memory_engine.retain(
        db,
        bank_id=repo.hindsight_bank_id,
        title=title,
        content=content,
        memory_type=mem_type,
        context=f"feedback-pr-{pr.number}",
        source_type="feedback",
        source_pr_number=pr.number,
        file_pattern=finding.file,
        symbol_name=finding.changed_identifier,
        tags=tags,
        confidence=0.95 if payload.verdict != FeedbackVerdict.NOT_HELPFUL.value else 0.75,
        review_id=finding.review_id,
    )

    fb = DeveloperFeedback(
        review_finding_id=finding_id,
        verdict=payload.verdict,
        comment=payload.comment,
        rule_extracted=title,
        reviewer=payload.reviewer,
        retained_in_hindsight=True,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return fb
