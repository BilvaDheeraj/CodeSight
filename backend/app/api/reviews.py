"""On-demand review triggering, comparison (Stateless vs Hindsight), & listing."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.enums import SEVERITY_ORDER, MemoryMode, ReviewStatus
from app.github.client import GitHubClient, GitHubError
from app.models import MemoryEvent, PullRequest, Repository, Review, ReviewFinding
from app.schemas import (
    MemoryEventOut,
    ReviewCompareRequest,
    ReviewCompareResponse,
    ReviewDetailOut,
    ReviewFindingOut,
    ReviewHistoryOut,
    ReviewListItemOut,
    RetrievedChunkOut,
    ReviewStatusOut,
    ReviewTriggerRequest,
    ReviewTriggerResponse,
)

router = APIRouter(prefix="/api/v1/reviews", tags=["reviews"])


def _surface_reason(finding: ReviewFinding) -> str | None:
    if finding.surfaced:
        return None
    if finding.suppressed_by_memory:
        return (
            f"Suppressed by Hindsight memory: {finding.memory_citation}"
            if finding.memory_citation
            else "Suppressed by learned team convention."
        )
    v = finding.verification
    if v is None:
        return "Finding was not surfaced."
    if v.final_verdict == "verification_failed":
        return v.failure_reason or "Verification failed before surfacing."
    if v.final_verdict == "rejected":
        return v.failure_reason or v.llm_reasoning or "Rejected during verification."
    if (
        v.final_verdict == "verified"
        and v.adjusted_confidence is not None
        and v.adjusted_confidence < settings.confidence_threshold
    ):
        return (
            f"Confidence {v.adjusted_confidence:.2f} is below threshold "
            f"{settings.confidence_threshold:.2f}."
        )
    return "Did not meet surfacing criteria."


@router.get("", response_model=list[ReviewListItemOut])
def list_reviews(
    repository_id: int | None = None,
    status: str | None = None,
    memory_mode: str | None = None,
    limit: int = 50,
    db: Session = Depends(get_db),
) -> list[ReviewListItemOut]:
    stmt = (
        select(Review, PullRequest, Repository)
        .join(PullRequest, Review.pull_request_id == PullRequest.id)
        .join(Repository, PullRequest.repository_id == Repository.id)
        .order_by(Review.created_at.desc())
    )
    if repository_id is not None:
        stmt = stmt.where(Repository.id == repository_id)
    if status:
        stmt = stmt.where(Review.status == status)
    if memory_mode:
        stmt = stmt.where(Review.memory_mode == memory_mode)
    rows = db.execute(stmt.limit(min(200, max(1, limit)))).all()
    return [
        ReviewListItemOut(
            id=rev.id,
            pull_request_id=pr.id,
            pr_number=pr.number,
            pr_title=pr.title,
            repository_id=repo.id,
            repository_full_name=repo.full_name,
            head_sha=rev.head_sha,
            status=rev.status,
            stage=rev.stage,
            memory_mode=rev.memory_mode,
            llm_provider=rev.llm_provider,
            finding_count=rev.finding_count,
            suppressed_by_memory_count=rev.suppressed_by_memory_count,
            memory_hits_used=rev.memory_hits_used,
            started_at=rev.started_at,
            completed_at=rev.completed_at,
            created_at=rev.created_at,
        )
        for rev, pr, repo in rows
    ]


@router.post("/trigger", response_model=ReviewTriggerResponse, status_code=202)
def trigger_review(
    payload: ReviewTriggerRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
) -> ReviewTriggerResponse:
    repo = db.get(Repository, payload.repository_id)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")

    if payload.memory_mode not in (MemoryMode.HINDSIGHT.value, MemoryMode.STATELESS.value):
        raise HTTPException(status_code=422, detail="memory_mode must be hindsight or stateless")

    if repo.is_demo:
        pr = db.scalar(
            select(PullRequest).where(
                PullRequest.repository_id == repo.id,
                PullRequest.number == payload.pr_number,
            )
        )
        if pr is None:
            raise HTTPException(status_code=404, detail="Demo PR not found")
    else:
        try:
            with GitHubClient() as gh:
                pr_json = gh.get_pull_request(repo.owner, repo.name, payload.pr_number)
        except GitHubError as exc:
            status = 404 if exc.status_code == 404 else 502
            raise HTTPException(status_code=status, detail=exc.message) from exc

        head = pr_json.get("head") or {}
        base = pr_json.get("base") or {}
        user = pr_json.get("user") or {}
        head_sha = head.get("sha") or ""
        if not head_sha:
            raise HTTPException(status_code=502, detail="PR has no head sha")

        pr = db.scalar(
            select(PullRequest).where(
                PullRequest.repository_id == repo.id,
                PullRequest.number == payload.pr_number,
            )
        )
        if pr is None:
            pr = PullRequest(repository_id=repo.id, number=payload.pr_number)
            db.add(pr)
        pr.title = pr_json.get("title") or ""
        pr.description = pr_json.get("body")
        pr.author = user.get("login")
        pr.state = pr_json.get("state") or "open"
        pr.html_url = pr_json.get("html_url") or f"{repo.url}/pull/{payload.pr_number}"
        pr.head_sha = head_sha
        pr.base_sha = base.get("sha")
        pr.base_ref = base.get("ref")
        pr.github_updated_at = (
            datetime.fromisoformat(pr_json["updated_at"].replace("Z", "+00:00"))
            if pr_json.get("updated_at")
            else None
        )
        pr.additions = pr_json.get("additions", 0) or 0
        pr.deletions = pr_json.get("deletions", 0) or 0
        pr.changed_files = pr_json.get("changed_files", 0) or 0
        db.flush()

    active_review = db.scalar(
        select(Review)
        .where(
            Review.pull_request_id == pr.id,
            Review.status.in_((ReviewStatus.QUEUED.value, ReviewStatus.RUNNING.value)),
        )
        .order_by(Review.created_at.desc())
    )
    if active_review is not None:
        raise HTTPException(
            status_code=409,
            detail=f"PR already has review {active_review.id} in progress.",
        )

    if (
        pr.last_reviewed_sha == pr.head_sha
        and not payload.force
        and payload.memory_mode == MemoryMode.HINDSIGHT.value
    ):
        raise HTTPException(
            status_code=409,
            detail=(
                f"PR #{payload.pr_number} head {pr.head_sha[:7]} was already reviewed. "
                "Pass force=true to re-review."
            ),
        )

    review = Review(
        pull_request_id=pr.id,
        head_sha=pr.head_sha,
        status=ReviewStatus.QUEUED.value,
        stage="queued",
        memory_mode=payload.memory_mode,
        llm_provider=payload.llm_provider,
    )
    db.add(review)
    db.commit()
    db.refresh(review)

    from app.pipeline import run_review_pipeline

    background.add_task(run_review_pipeline, review.id)

    return ReviewTriggerResponse(
        review_id=review.id,
        status=review.status,
        memory_mode=review.memory_mode,
        message=f"Review queued for PR #{payload.pr_number} ({payload.memory_mode})",
    )


@router.post("/compare", response_model=ReviewCompareResponse, status_code=202)
def compare_stateless_vs_hindsight(
    payload: ReviewCompareRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
) -> ReviewCompareResponse:
    """Trigger paired Stateless vs Hindsight runs on the same PR commit for before/after ablation."""
    repo = db.get(Repository, payload.repository_id)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")
    pr = db.scalar(
        select(PullRequest).where(
            PullRequest.repository_id == repo.id,
            PullRequest.number == payload.pr_number,
        )
    )
    if pr is None:
        raise HTTPException(status_code=404, detail="Pull request not found")

    r_stateless = Review(
        pull_request_id=pr.id,
        head_sha=pr.head_sha,
        status=ReviewStatus.QUEUED.value,
        stage="queued",
        memory_mode=MemoryMode.STATELESS.value,
    )
    r_hindsight = Review(
        pull_request_id=pr.id,
        head_sha=pr.head_sha,
        status=ReviewStatus.QUEUED.value,
        stage="queued",
        memory_mode=MemoryMode.HINDSIGHT.value,
    )
    db.add_all([r_stateless, r_hindsight])
    db.commit()
    db.refresh(r_stateless)
    db.refresh(r_hindsight)

    from app.pipeline import run_review_pipeline

    background.add_task(run_review_pipeline, r_stateless.id)
    background.add_task(run_review_pipeline, r_hindsight.id)

    return ReviewCompareResponse(
        hindsight_review_id=r_hindsight.id,
        stateless_review_id=r_stateless.id,
        message=f"Paired before/after ablation queued for PR #{pr.number}",
    )


@router.get("/{review_id}/status", response_model=ReviewStatusOut)
def review_status(review_id: int, db: Session = Depends(get_db)) -> Review:
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    return review


@router.get("/{review_id}", response_model=ReviewDetailOut)
def review_detail(review_id: int, db: Session = Depends(get_db)) -> ReviewDetailOut:
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")

    pr = review.pull_request
    repo = pr.repository

    findings = list(review.findings)
    findings.sort(
        key=lambda f: (
            not f.surfaced,
            SEVERITY_ORDER.get(f.severity, 99),
            -(f.adjusted_confidence if f.adjusted_confidence is not None else (f.confidence or 0.0)),
        )
    )

    events = list(
        db.scalars(
            select(MemoryEvent)
            .where(MemoryEvent.review_id == review.id)
            .order_by(MemoryEvent.created_at.asc())
        )
    )

    history = [
        ReviewHistoryOut.model_validate(prev)
        for prev in pr.reviews
        if prev.id != review.id
    ]

    return ReviewDetailOut(
        id=review.id,
        pull_request_id=review.pull_request_id,
        repository_id=repo.id,
        repository_full_name=repo.full_name,
        pr_number=pr.number,
        pr_title=pr.title,
        pr_html_url=pr.html_url,
        status=review.status,
        stage=review.stage,
        memory_mode=review.memory_mode,
        llm_provider=review.llm_provider,
        head_sha=review.head_sha,
        summary=review.summary,
        memory_reflection=review.memory_reflection,
        error=review.error,
        finding_count=review.finding_count,
        suppressed_by_memory_count=review.suppressed_by_memory_count,
        memory_hits_used=review.memory_hits_used,
        started_at=review.started_at,
        completed_at=review.completed_at,
        fetching_diff_latency=review.fetching_diff_latency,
        static_analysis_latency=review.static_analysis_latency,
        retrieval_latency=review.retrieval_latency,
        memory_recall_latency=review.memory_recall_latency,
        llm_review_latency=review.llm_review_latency,
        verification_latency=review.verification_latency,
        persistence_latency=review.persistence_latency,
        created_at=review.created_at,
        findings=[
            ReviewFindingOut.model_validate(
                {
                    **ReviewFindingOut.model_validate(f).model_dump(),
                    "surface_reason": _surface_reason(f),
                }
            )
            for f in findings
        ],
        changed_files=review.changed_files,
        retrieved_chunks=(
            [RetrievedChunkOut.model_validate(c) for c in review.retrieved_chunks]
            if review.retrieved_chunks
            else None
        ),
        memory_events=[MemoryEventOut.model_validate(e) for e in events],
        history=history,
    )
