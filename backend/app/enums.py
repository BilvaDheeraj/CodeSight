"""Canonical enums shared across models, pipeline, memory, and API schemas."""
from __future__ import annotations

from enum import Enum


class IndexingStatus(str, Enum):
    NOT_STARTED = "not_started"
    INDEXING = "indexing"
    INDEXED = "indexed"
    FAILED = "failed"


class ReviewStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class MemoryMode(str, Enum):
    HINDSIGHT = "hindsight"
    STATELESS = "stateless"


class FindingSeverity(str, Enum):
    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class FindingCategory(str, Enum):
    BUSINESS_LOGIC = "business_logic"
    SECURITY = "security"
    CROSS_FILE = "cross_file"
    MAINTAINABILITY = "maintainability"


class VerificationVerdict(str, Enum):
    VERIFIED = "verified"
    REJECTED = "rejected"
    UNCERTAIN = "uncertain"
    VERIFICATION_FAILED = "verification_failed"


class FeedbackVerdict(str, Enum):
    HELPFUL = "helpful"
    NOT_HELPFUL = "not_helpful"
    FALSE_POSITIVE = "false_positive"


class MemoryType(str, Enum):
    WORLD_FACT = "world_fact"
    EXPERIENCE = "experience"
    CONVENTION = "convention"
    SUPPRESSION = "suppression"


SEVERITY_ORDER: dict[str, int] = {
    FindingSeverity.CRITICAL.value: 0,
    FindingSeverity.HIGH.value: 1,
    FindingSeverity.MEDIUM.value: 2,
    FindingSeverity.LOW.value: 3,
    FindingSeverity.INFO.value: 4,
}
