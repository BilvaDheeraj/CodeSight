"""Precision threshold gating."""
from __future__ import annotations

from app.config import settings
from app.enums import VerificationVerdict


def should_surface(
    verdict: str,
    adjusted_confidence: float | None,
    *,
    threshold: float | None = None,
) -> bool:
    if verdict != VerificationVerdict.VERIFIED.value:
        return False
    if adjusted_confidence is None:
        return False
    cutoff = settings.confidence_threshold if threshold is None else threshold
    return adjusted_confidence >= cutoff
