"""Pydantic request/response schemas for CodeSight Enterprise API."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ----------------------------- Repositories ------------------------------
class RepositoryCreate(BaseModel):
    url: str = Field(..., description="GitHub repo URL or 'owner/repo' shorthand")
    language: str = Field(default="python")


class RepositoryOut(ORMModel):
    id: int
    owner: str
    name: str
    full_name: str
    url: str
    default_branch: str | None
    language: str
    indexing_status: str
    indexed_at: datetime | None
    last_indexed_sha: str | None
    indexing_error: str | None
    hindsight_bank_id: str
    is_demo: bool
    created_at: datetime


class CodeChunkOut(ORMModel):
    id: int
    file_path: str
    symbol_name: str | None
    chunk_type: str
    start_line: int
    end_line: int
    is_test: bool
    commit_sha: str | None
    content: str


# ------------------------------ Pull Requests ----------------------------
class PullRequestOut(BaseModel):
    id: int
    number: int
    title: str
    description: str | None = None
    author: str | None
    state: str
    html_url: str
    head_sha: str
    base_sha: str | None
    updated_at: str | None
    additions: int
    deletions: int
    changed_files: int
    last_reviewed_sha: str | None = None
    up_to_date: bool = False
    latest_review_id: int | None = None
    latest_review_status: str | None = None


# --------------------------------- Reviews -------------------------------
class ReviewTriggerRequest(BaseModel):
    repository_id: int
    pr_number: int
    force: bool = False
    memory_mode: str = Field(default="hindsight", description="hindsight | stateless")
    llm_provider: str = Field(default="gemini", description="gemini | groq")


class ReviewTriggerResponse(BaseModel):
    review_id: int
    status: str
    memory_mode: str
    message: str


class ReviewCompareRequest(BaseModel):
    repository_id: int
    pr_number: int


class ReviewCompareResponse(BaseModel):
    hindsight_review_id: int
    stateless_review_id: int
    message: str


class ReviewListItemOut(BaseModel):
    id: int
    pull_request_id: int
    pr_number: int
    pr_title: str
    repository_id: int
    repository_full_name: str
    head_sha: str
    status: str
    stage: str | None
    memory_mode: str
    llm_provider: str
    finding_count: int
    suppressed_by_memory_count: int
    memory_hits_used: int
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime


class ReviewHistoryOut(ORMModel):
    id: int
    head_sha: str
    status: str
    memory_mode: str
    finding_count: int
    suppressed_by_memory_count: int
    created_at: datetime
    completed_at: datetime | None


class VerificationOut(ORMModel):
    passed_deterministic: bool
    deterministic_checks: dict | None
    escalated: bool
    llm_verified: bool | None
    llm_reasoning: str | None
    final_verdict: str
    adjusted_confidence: float | None
    failure_reason: str | None


class FeedbackOut(ORMModel):
    id: int
    review_finding_id: int
    verdict: str
    comment: str | None
    rule_extracted: str | None
    reviewer: str | None
    retained_in_hindsight: bool
    created_at: datetime


class ReviewFindingOut(ORMModel):
    id: int
    file: str
    start_line: int
    end_line: int
    severity: str
    category: str
    title: str
    description: str
    changed_identifier: str | None
    changed_code: str | None
    what_changed: str | None
    why_it_matters: str | None
    evidence: str | None
    suggested_fix: str | None
    confidence: float | None
    verdict: str
    adjusted_confidence: float | None
    surfaced: bool
    suppressed_by_memory: bool
    memory_citation: str | None
    github_url: str | None
    surface_reason: str | None = None
    verification: VerificationOut | None = None
    feedback: list[FeedbackOut] = []


class ChangedFileOut(ORMModel):
    filename: str
    status: str
    language: str | None
    additions: int
    deletions: int
    patch: str | None = None


class RetrievedChunkOut(ORMModel):
    rank: int
    file_path: str
    symbol_name: str | None
    chunk_type: str
    start_line: int
    end_line: int
    content: str
    is_test: bool
    is_validation: bool
    distance: float
    commit_sha: str | None
    retrieval_reasons: list[str]


class ReviewStatusOut(ORMModel):
    id: int
    status: str
    stage: str | None
    memory_mode: str
    head_sha: str
    finding_count: int
    suppressed_by_memory_count: int
    memory_hits_used: int
    started_at: datetime | None
    completed_at: datetime | None
    fetching_diff_latency: float
    static_analysis_latency: float
    retrieval_latency: float
    memory_recall_latency: float
    llm_review_latency: float
    verification_latency: float
    persistence_latency: float
    error: str | None


class MemoryEventOut(ORMModel):
    id: int
    bank_id: str
    review_id: int | None
    operation: str
    provider: str
    query_or_payload: str
    result_summary: str | None
    hits_count: int
    latency_ms: float
    created_at: datetime


class ReviewDetailOut(ORMModel):
    id: int
    pull_request_id: int
    repository_id: int
    repository_full_name: str
    pr_number: int
    pr_title: str
    pr_html_url: str
    status: str
    stage: str | None
    memory_mode: str
    llm_provider: str
    head_sha: str
    summary: str | None
    memory_reflection: str | None
    error: str | None
    finding_count: int
    suppressed_by_memory_count: int
    memory_hits_used: int
    started_at: datetime | None
    completed_at: datetime | None
    fetching_diff_latency: float
    static_analysis_latency: float
    retrieval_latency: float
    memory_recall_latency: float
    llm_review_latency: float
    verification_latency: float
    persistence_latency: float
    created_at: datetime
    findings: list[ReviewFindingOut] = []
    changed_files: list[ChangedFileOut] = []
    retrieved_chunks: list[RetrievedChunkOut] | None = None
    memory_events: list[MemoryEventOut] = []
    history: list[ReviewHistoryOut] = []


# -------------------------------- Feedback -------------------------------
class FeedbackCreate(BaseModel):
    verdict: str = Field(..., description="helpful | not_helpful | false_positive")
    comment: str | None = None
    rule_extracted: str | None = Field(
        default=None,
        description="Optional team convention or suppression rule to retain in Hindsight",
    )
    reviewer: str | None = None


# ----------------------------- Hindsight Memory --------------------------
class MemoryBankOut(ORMModel):
    id: int
    bank_id: str
    repository_id: int | None
    name: str
    mission: str
    skepticism: float
    literalism: float
    empathy: float
    mental_model_summary: str | None
    last_reflected_at: datetime | None
    created_at: datetime


class MemoryItemOut(ORMModel):
    id: int
    bank_id: str
    memory_type: str
    title: str
    content: str
    context: str | None
    source_type: str
    source_pr_number: int | None
    file_pattern: str | None
    symbol_name: str | None
    tags: list[str]
    confidence: float
    recall_count: int
    last_recalled_at: datetime | None
    created_at: datetime


class MemoryRetainRequest(BaseModel):
    bank_id: str
    memory_type: str = Field(default="convention")
    title: str
    content: str
    file_pattern: str | None = None
    symbol_name: str | None = None
    tags: list[str] = Field(default_factory=list)
    confidence: float = 0.95


class MemoryQueryRequest(BaseModel):
    bank_id: str
    query: str
    changed_files: list[str] = Field(default_factory=list)
    symbols: list[str] = Field(default_factory=list)
    top_k: int = 6


class RecalledMemoryOut(BaseModel):
    id: int
    bank_id: str
    memory_type: str
    title: str
    content: str
    file_pattern: str | None
    symbol_name: str | None
    tags: list[str]
    confidence: float
    score: float
    match_reasons: list[str]
    source_pr_number: int | None


class MemoryRecallResponse(BaseModel):
    bank_id: str
    provider: str
    latency_ms: float
    memories: list[RecalledMemoryOut]


class MemoryReflectResponse(BaseModel):
    bank_id: str
    provider: str
    latency_ms: float
    summary: str
    conventions: list[str]
    suppression_rules: list[str]
