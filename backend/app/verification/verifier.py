"""Verification orchestration: deterministic-first, memory-suppression, LLM-skeptic."""
from __future__ import annotations

import logging
from dataclasses import dataclass

from app.analysis.diff_parser import FileDiff
from app.analysis.semgrep import SemgrepFinding
from app.config import settings
from app.enums import MemoryType, VerificationVerdict
from app.llm import prompts
from app.llm.client import LLMConfigError, active_provider_name, generate_structured
from app.llm.reviewer import (
    format_memory_section,
    format_retrieved_sections,
    format_semgrep_section,
)
from app.llm.schemas import LLMFinding, VerificationDecision
from app.memory.engine import RecalledMemory
from app.rag.retriever import RetrievedChunk
from app.verification.evidence import resolve_finding_lines, run_deterministic

logger = logging.getLogger(__name__)

SEMANTIC_CATEGORIES = {"business_logic", "security", "cross_file"}
_ESCALATE_BELOW = 0.9


@dataclass
class VerificationOutcome:
    passed_deterministic: bool
    deterministic_checks: dict
    escalated: bool
    llm_verified: bool | None
    llm_reasoning: str | None
    final_verdict: str
    adjusted_confidence: float | None
    suppressed_by_memory: bool = False
    memory_citation: str | None = None
    failure_reason: str | None = None


def _clamp(x: float) -> float:
    return min(1.0, max(0.0, x))


def _excerpt(source: str | None, start: int, end: int, pad: int = 4) -> str:
    if not source:
        return ""
    lines = source.splitlines()
    lo = max(1, start - pad)
    hi = min(len(lines), end + pad)
    return "\n".join(f"{i}: {lines[i - 1]}" for i in range(lo, hi + 1))


def _matches_suppression_memory(
    finding: LLMFinding, memories: list[RecalledMemory]
) -> RecalledMemory | None:
    """Cheap deterministic check against recalled Hindsight suppression rules."""
    ident = (finding.changed_identifier or "").lower()
    code_l = (finding.changed_code or "").lower()
    title_l = (finding.title or "").lower()
    for mem in memories:
        if mem.memory_type != MemoryType.SUPPRESSION.value:
            continue
        file_ok = not mem.file_pattern or (
            mem.file_pattern.lower() in finding.file.lower()
            or finding.file.lower().endswith(mem.file_pattern.lower())
        )
        sym_ok = bool(
            mem.symbol_name
            and (
                mem.symbol_name.lower() in ident
                or mem.symbol_name.lower() in code_l
                or mem.symbol_name.lower() in title_l
            )
        )
        tag_ok = any(
            t.lower() in title_l or t.lower() in code_l or t.lower() in finding.description.lower()
            for t in (mem.tags or [])
            if len(t) > 2
        )
        if file_ok and (sym_ok or tag_ok):
            return mem
    return None


def _semantic_verify(
    finding: LLMFinding,
    *,
    retrieved: list[RetrievedChunk],
    memories: list[RecalledMemory],
    semgrep: list[SemgrepFinding],
    head_sources: dict[str, str],
    patches: dict[str, str | None],
    verify_model: str | None,
    provider: str | None,
) -> VerificationDecision:
    file_semgrep = [
        s for s in semgrep if s.path.endswith(finding.file) or finding.file.endswith(s.path)
    ]
    chosen_provider = provider or active_provider_name()
    default_verify_model = (
        settings.groq_verify_model if chosen_provider == "groq" else settings.gemini_verify_model
    )
    prompt = prompts.build_verification_prompt(
        finding_json=finding.model_dump_json(indent=2),
        diff_excerpt=_excerpt(head_sources.get(finding.file), finding.start_line, finding.end_line),
        complete_file=head_sources.get(finding.file) or "",
        diff=patches.get(finding.file) or "",
        retrieved_sections=format_retrieved_sections(retrieved),
        memory_section=format_memory_section(memories),
        semgrep_section=format_semgrep_section(file_semgrep),
    )
    return generate_structured(
        prompt=prompt,
        system=prompts.VERIFICATION_SYSTEM_PROMPT,
        schema=VerificationDecision,
        model=verify_model or default_verify_model,
        temperature=0.0,
        provider=chosen_provider,
    )


def verify_finding(
    finding: LLMFinding,
    *,
    file_diffs: dict[str, FileDiff],
    head_sources: dict[str, str],
    retrieved: list[RetrievedChunk],
    semgrep: list[SemgrepFinding],
    memories: list[RecalledMemory] | None = None,
    patches: dict[str, str | None] | None = None,
    verify_model: str | None = None,
    provider: str | None = None,
) -> VerificationOutcome:
    recalled = memories or []
    finding = resolve_finding_lines(
        finding, file_diffs=file_diffs, head_sources=head_sources
    )
    det = run_deterministic(
        finding, file_diffs=file_diffs, head_sources=head_sources
    )

    if not det.passed:
        reason = det.checks.get("citation_error")
        return VerificationOutcome(
            passed_deterministic=False,
            deterministic_checks=det.checks,
            escalated=False,
            llm_verified=None,
            llm_reasoning="Failed deterministic checks (not attributable to PR diff).",
            final_verdict=VerificationVerdict.REJECTED.value,
            adjusted_confidence=min(finding.confidence, 0.2),
            failure_reason=str(reason) if reason else None,
        )

    suppressed_mem = _matches_suppression_memory(finding, recalled)
    if suppressed_mem is not None:
        return VerificationOutcome(
            passed_deterministic=True,
            deterministic_checks={**det.checks, "memory_suppression_match": suppressed_mem.title},
            escalated=False,
            llm_verified=None,
            llm_reasoning=(
                f"Suppressed by Hindsight memory ({suppressed_mem.title}): "
                f"{suppressed_mem.content}"
            ),
            final_verdict=VerificationVerdict.REJECTED.value,
            adjusted_confidence=0.15,
            suppressed_by_memory=True,
            memory_citation=suppressed_mem.title,
            failure_reason=f"Suppressed by team memory: {suppressed_mem.title}",
        )

    base_conf = finding.confidence
    needs_semantic = finding.category in SEMANTIC_CATEGORIES and base_conf < _ESCALATE_BELOW
    if not needs_semantic:
        return VerificationOutcome(
            passed_deterministic=True,
            deterministic_checks=det.checks,
            escalated=False,
            llm_verified=None,
            llm_reasoning=None,
            final_verdict=VerificationVerdict.VERIFIED.value,
            adjusted_confidence=base_conf,
            memory_citation=finding.memory_citation,
        )

    try:
        decision = _semantic_verify(
            finding,
            retrieved=retrieved,
            memories=recalled,
            semgrep=semgrep,
            head_sources=head_sources,
            patches=patches or {},
            verify_model=verify_model,
            provider=provider,
        )
    except LLMConfigError:
        raise
    except Exception as exc:
        logger.warning("semantic verification failed for %r: %s", finding.title, exc)
        return VerificationOutcome(
            passed_deterministic=True,
            deterministic_checks=det.checks,
            escalated=True,
            llm_verified=None,
            llm_reasoning=f"Verifier error: {exc}",
            final_verdict=VerificationVerdict.VERIFICATION_FAILED.value,
            adjusted_confidence=None,
            failure_reason=str(exc),
        )

    verdict = (
        VerificationVerdict.VERIFIED.value
        if decision.is_real
        else VerificationVerdict.REJECTED.value
    )
    return VerificationOutcome(
        passed_deterministic=True,
        deterministic_checks=det.checks,
        escalated=True,
        llm_verified=decision.is_real,
        llm_reasoning=decision.reasoning,
        final_verdict=verdict,
        adjusted_confidence=_clamp(decision.adjusted_confidence),
        suppressed_by_memory=decision.suppressed_by_memory,
        memory_citation=decision.memory_citation or finding.memory_citation,
        failure_reason=(
            f"Suppressed by team memory: {decision.memory_citation}"
            if decision.suppressed_by_memory and decision.memory_citation
            else None
        ),
    )
