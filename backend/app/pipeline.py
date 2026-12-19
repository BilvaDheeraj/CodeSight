"""On-demand 7-stage CodeSight review pipeline with Hindsight memory loop."""
from __future__ import annotations

import logging
import os
import re
import tempfile
import time
from dataclasses import dataclass
from datetime import datetime, timezone

from app.analysis.diff_parser import FileDiff, parse_file_patch
from app.analysis.semgrep import SemgrepFinding, run_semgrep
from app.analysis.tree_sitter import (
    Symbol,
    called_names_in_symbol,
    detect_language,
    enclosing_symbols,
    parse_symbols,
)
from app.config import settings
from app.database import session_scope
from app.enums import MemoryMode, MemoryType, ReviewStatus, VerificationVerdict
from app.github.client import GitHubClient
from app.github.pull_requests import get_pull_request_detail
from app.llm.client import LLMConfigError, active_provider_name
from app.llm.reviewer import ChangedFileContext, ReviewContext, run_llm_review
from app.llm.schemas import LLMFinding
from app.memory import RecalledMemory, ReflectResult, memory_engine
from app.models import (
    ChangedFile,
    PullRequest,
    Repository,
    Review,
    ReviewFinding,
    ReviewRetrievedChunk,
    StaticAnalysisFinding,
    VerificationResult,
)
from app.rag.retriever import RetrievedChunk, retrieve_context
from app.verification.confidence import should_surface
from app.verification.evidence import resolve_finding_lines
from app.verification.verifier import VerificationOutcome, verify_finding

logger = logging.getLogger(__name__)

_MAX_QUERY_CHARS = 2000
_MAX_QUERIES = 6


@dataclass
class _Job:
    review_id: int
    repository_id: int
    pull_request_id: int
    owner: str
    name: str
    number: int
    head_sha: str
    repo_url: str
    hindsight_bank_id: str
    is_demo: bool
    pr_title: str
    pr_description: str | None
    memory_mode: str
    llm_provider: str


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _github_line_anchor(start: int, end: int) -> str:
    return f"#L{start}" if start == end else f"#L{start}-L{end}"


def _load_job(review_id: int) -> _Job | None:
    with session_scope() as db:
        review = db.get(Review, review_id)
        if review is None:
            return None
        pr = db.get(PullRequest, review.pull_request_id)
        repo = db.get(Repository, pr.repository_id)
        return _Job(
            review_id=review.id,
            repository_id=repo.id,
            pull_request_id=pr.id,
            owner=repo.owner,
            name=repo.name,
            number=pr.number,
            head_sha=review.head_sha,
            repo_url=repo.url,
            hindsight_bank_id=repo.hindsight_bank_id,
            is_demo=repo.is_demo,
            pr_title=pr.title,
            pr_description=pr.description,
            memory_mode=review.memory_mode,
            llm_provider=review.llm_provider,
        )


def _set_stage(review_id: int, stage: str, *, running: bool = False) -> None:
    with session_scope() as db:
        review = db.get(Review, review_id)
        if review is None:
            return
        review.stage = stage
        if running and review.status != ReviewStatus.RUNNING.value:
            review.status = ReviewStatus.RUNNING.value
            review.started_at = _utcnow()


def _mark_failed(review_id: int, error: str) -> None:
    with session_scope() as db:
        review = db.get(Review, review_id)
        if review is None:
            return
        review.status = ReviewStatus.FAILED.value
        review.stage = "failed"
        review.error = error[:2000]
        review.completed_at = _utcnow()


def _record_latency(review_id: int, field: str, started: float) -> None:
    with session_scope() as db:
        review = db.get(Review, review_id)
        if review is not None:
            setattr(review, field, max(0.0, time.perf_counter() - started))


def run_review_pipeline(review_id: int) -> None:
    job = _load_job(review_id)
    if job is None:
        return

    if job.is_demo:
        from app.demo_seeder import run_demo_review_simulation

        run_demo_review_simulation(review_id)
        return

    try:
        # 1. Fetching Diff + Head Sources
        _set_stage(review_id, "fetching diff", running=True)
        stage_started = time.perf_counter()
        with GitHubClient() as gh:
            detail = get_pull_request_detail(gh, job.owner, job.name, job.number)
            head_sources: dict[str, str] = {}
            for f in detail.files:
                if f.status != "removed":
                    src = gh.get_file_content(job.owner, job.name, f.filename, job.head_sha)
                    if src is not None:
                        head_sources[f.filename] = src

        file_diffs: dict[str, FileDiff] = {}
        changed_contexts: list[ChangedFileContext] = []
        changed_rows: list[dict] = []
        all_enclosing_symbols: list[str] = []

        for f in detail.files:
            fd = parse_file_patch(f.filename, f.patch, f.status)
            file_diffs[f.filename] = fd
            lang = detect_language(f.filename)
            src = head_sources.get(f.filename)
            symbols: list[str] = []
            if src is not None and lang is not None and fd.added_ranges:
                symbols = [
                    s.qualified_name
                    for s in enclosing_symbols(src, fd.added_ranges, language=lang)
                ]
                all_enclosing_symbols.extend(symbols)

            changed_contexts.append(
                ChangedFileContext(
                    filename=f.filename,
                    status=f.status,
                    patch=f.patch,
                    source=src,
                    enclosing_symbols=symbols,
                )
            )
            changed_rows.append(
                {
                    "filename": f.filename,
                    "previous_filename": f.previous_filename,
                    "status": f.status,
                    "language": lang,
                    "additions": f.additions,
                    "deletions": f.deletions,
                    "patch": f.patch,
                    "added_line_ranges": [list(r) for r in fd.added_ranges],
                }
            )
        _record_latency(review_id, "fetching_diff_latency", stage_started)

        # 2. Static Analysis (Semgrep corroboration)
        _set_stage(review_id, "static analysis")
        stage_started = time.perf_counter()
        semgrep = _run_semgrep_on_sources(head_sources)
        _record_latency(review_id, "static_analysis_latency", stage_started)

        # 3. Retrieving Code Context (commit-pinned hybrid RAG)
        _set_stage(review_id, "retrieving context")
        stage_started = time.perf_counter()
        _ensure_indexed(job)
        patches = {c.filename: c.patch for c in changed_contexts}
        retrieved = _retrieve(
            job.repository_id, head_sources, file_diffs, patches, commit_sha=job.head_sha
        )
        retrieved = [c for c in retrieved if c.commit_sha == job.head_sha]
        _record_latency(review_id, "retrieval_latency", stage_started)

        # 4. Recalling Hindsight Memory (unless stateless comparison mode)
        _set_stage(review_id, "recalling memory")
        stage_started = time.perf_counter()
        recalled_memories: list[RecalledMemory] = []
        reflection: ReflectResult | None = None
        if job.memory_mode == MemoryMode.HINDSIGHT.value:
            with session_scope() as db:
                mem_query = (
                    f"{job.pr_title}\n{job.pr_description or ''}\n"
                    f"Files: {', '.join(file_diffs.keys())}\n"
                    f"Symbols: {', '.join(all_enclosing_symbols[:15])}"
                )
                recall_res = memory_engine.recall(
                    db,
                    bank_id=job.hindsight_bank_id,
                    query=mem_query,
                    changed_files=list(file_diffs.keys()),
                    symbols=all_enclosing_symbols,
                    review_id=review_id,
                )
                recalled_memories = recall_res.memories
                reflection = memory_engine.reflect(
                    db,
                    bank_id=job.hindsight_bank_id,
                    query=(
                        f"What team conventions, invariants, and false-positive suppressions "
                        f"apply to PR #{job.number}: {job.pr_title}?"
                    ),
                    changed_files=list(file_diffs.keys()),
                    symbols=all_enclosing_symbols,
                    review_id=review_id,
                )
        _record_latency(review_id, "memory_recall_latency", stage_started)

        # 5. Main LLM Review Call
        _set_stage(review_id, "llm review")
        stage_started = time.perf_counter()
        provider = job.llm_provider or active_provider_name()
        context = ReviewContext(
            pr_title=job.pr_title,
            pr_description=job.pr_description,
            changed_files=changed_contexts,
            retrieved=retrieved,
            semgrep=semgrep,
            memories=recalled_memories,
            reflection=reflection,
        )
        review_output = run_llm_review(context, provider=provider)
        _record_latency(review_id, "llm_review_latency", stage_started)

        # 6. Verification (Deterministic -> Hindsight Memory Suppression -> Skeptic LLM)
        _set_stage(review_id, "verifying")
        stage_started = time.perf_counter()
        outcomes: list[tuple[LLMFinding, VerificationOutcome]] = []
        for finding in review_output.findings:
            resolved = resolve_finding_lines(
                finding, file_diffs=file_diffs, head_sources=head_sources
            )
            outcomes.append(
                (
                    resolved,
                    verify_finding(
                        resolved,
                        file_diffs=file_diffs,
                        head_sources=head_sources,
                        retrieved=retrieved,
                        semgrep=semgrep,
                        memories=recalled_memories,
                        patches=patches,
                        provider=provider,
                    ),
                )
            )
        _record_latency(review_id, "verification_latency", stage_started)

        # 7. Consolidate Memory & Persist Results
        _set_stage(review_id, "consolidating memory")
        stage_started = time.perf_counter()
        _persist_results(
            job=job,
            summary=review_output.summary,
            changed_rows=changed_rows,
            retrieved=retrieved,
            semgrep=semgrep,
            outcomes=outcomes,
            recalled_memories=recalled_memories,
            reflection=reflection,
            persistence_started=stage_started,
        )
    except LLMConfigError as exc:
        _mark_failed(review_id, f"LLM not configured: {exc}")
    except Exception as exc:
        logger.exception("pipeline failed for review %s", review_id)
        _mark_failed(review_id, str(exc))


def _run_semgrep_on_sources(head_sources: dict[str, str]) -> list[SemgrepFinding]:
    scannable = {p: s for p, s in head_sources.items() if detect_language(p) is not None}
    if not scannable:
        return []
    with tempfile.TemporaryDirectory(prefix="codesight_semgrep_") as tmp:
        rel_paths: list[str] = []
        for path, source in scannable.items():
            dest = os.path.join(tmp, path)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "w", encoding="utf-8") as fh:
                fh.write(source)
            rel_paths.append(path)
        return run_semgrep(rel_paths, cwd=tmp)


def _added_lines_from_patch(patch: str | None) -> str:
    if not patch:
        return ""
    return "\n".join(
        line[1:]
        for line in patch.splitlines()
        if line.startswith("+") and not line.startswith("+++")
    )


def _build_queries(
    head_sources: dict[str, str],
    file_diffs: dict[str, FileDiff],
    patches: dict[str, str | None],
) -> list[str]:
    queries: list[str] = []
    for path, fd in file_diffs.items():
        src = head_sources.get(path)
        lang = detect_language(path)
        if src and lang and fd.added_ranges:
            for sym in enclosing_symbols(src, fd.added_ranges, language=lang):
                body = "\n".join(src.splitlines()[sym.start_line - 1 : sym.end_line])
                queries.append(body[:_MAX_QUERY_CHARS])
        else:
            queries.append(_added_lines_from_patch(patches.get(path))[:_MAX_QUERY_CHARS])
    return [q for q in queries if q.strip()][:_MAX_QUERIES]


def _symbol_text(source: str, symbol: Symbol) -> str:
    return "\n".join(source.splitlines()[symbol.start_line - 1 : symbol.end_line])


def _retrieve(
    repository_id: int,
    head_sources: dict[str, str],
    file_diffs: dict[str, FileDiff],
    patches: dict[str, str | None],
    *,
    commit_sha: str,
) -> list[RetrievedChunk]:
    queries = _build_queries(head_sources, file_diffs, patches)
    if not queries:
        return []
    exclude = set(file_diffs.keys())
    structural_symbols: list[str] = []
    structural_callees: list[str] = []
    state_tokens: set[str] = set()

    for path, fd in file_diffs.items():
        lang = detect_language(path)
        src = head_sources.get(path)
        if not lang or not src:
            continue
        for sym in enclosing_symbols(src, fd.added_ranges, language=lang):
            structural_symbols.append(sym.qualified_name)
            structural_callees.extend(called_names_in_symbol(src, sym, language=lang))
            state_tokens.update(
                tok
                for tok in re.findall(r"[A-Za-z_][A-Za-z0-9_]*", _symbol_text(src, sym))
                if len(tok) > 2
            )

    try:
        with session_scope() as db:
            return retrieve_context(
                db,
                repository_id,
                queries,
                k=settings.retrieval_top_k,
                exclude_files=exclude,
                commit_sha=commit_sha,
                structural_symbols=structural_symbols,
                structural_callees=structural_callees,
                structural_state_links=list(state_tokens),
                changed_identifiers=list(state_tokens),
                related_files=set(file_diffs),
            )
    except Exception:
        logger.exception("retrieval failed for repo %s", repository_id)
        return []


def _ensure_indexed(job: _Job) -> None:
    with session_scope() as db:
        repo = db.get(Repository, job.repository_id)
        if repo is not None and repo.last_indexed_sha == job.head_sha:
            return
    from app.indexing import run_indexing

    run_indexing(job.repository_id, target_sha=job.head_sha)


def _persist_results(
    *,
    job: _Job,
    summary: str,
    changed_rows: list[dict],
    retrieved: list[RetrievedChunk],
    semgrep: list[SemgrepFinding],
    outcomes: list[tuple[LLMFinding, VerificationOutcome]],
    recalled_memories: list[RecalledMemory],
    reflection: ReflectResult | None,
    persistence_started: float,
) -> None:
    surfaced_count = 0
    suppressed_count = 0
    with session_scope() as db:
        review = db.get(Review, job.review_id)
        if review is None:
            return

        for row in changed_rows:
            db.add(ChangedFile(review_id=review.id, **row))

        for rank, chunk in enumerate(retrieved, start=1):
            db.add(
                ReviewRetrievedChunk(
                    review_id=review.id,
                    rank=rank,
                    file_path=chunk.file_path,
                    symbol_name=chunk.symbol_name,
                    chunk_type=chunk.chunk_type,
                    start_line=chunk.start_line,
                    end_line=chunk.end_line,
                    content=chunk.content,
                    is_test=chunk.is_test,
                    is_validation=chunk.is_validation,
                    distance=chunk.distance,
                    commit_sha=job.head_sha,
                    retrieval_reasons=list(chunk.retrieval_reasons),
                )
            )

        for s in semgrep:
            db.add(
                StaticAnalysisFinding(
                    review_id=review.id,
                    tool="semgrep",
                    rule_id=s.rule_id,
                    file_path=s.path,
                    start_line=s.start_line,
                    end_line=s.end_line,
                    severity=s.severity,
                    message=s.message,
                    raw=s.raw,
                )
            )

        surfaced_titles: list[str] = []
        for finding, outcome in outcomes:
            surfaced = should_surface(outcome.final_verdict, outcome.adjusted_confidence)
            surfaced_count += int(surfaced)
            suppressed_count += int(outcome.suppressed_by_memory)
            if surfaced:
                surfaced_titles.append(finding.title)
            github_url = (
                f"{job.repo_url}/blob/{job.head_sha}/{finding.file}"
                f"{_github_line_anchor(finding.start_line, finding.end_line)}"
            )
            rf = ReviewFinding(
                review_id=review.id,
                file=finding.file,
                start_line=finding.start_line,
                end_line=finding.end_line,
                severity=finding.severity,
                category=finding.category,
                title=finding.title,
                description=finding.description,
                changed_identifier=finding.changed_identifier,
                changed_code=finding.changed_code,
                what_changed=finding.what_changed,
                why_it_matters=finding.why_it_matters,
                evidence=finding.evidence,
                suggested_fix=finding.suggested_fix,
                confidence=(
                    finding.confidence
                    if outcome.final_verdict != VerificationVerdict.VERIFICATION_FAILED.value
                    else None
                ),
                verdict=outcome.final_verdict,
                adjusted_confidence=outcome.adjusted_confidence,
                surfaced=surfaced,
                suppressed_by_memory=outcome.suppressed_by_memory,
                memory_citation=outcome.memory_citation,
                github_url=github_url,
            )
            db.add(rf)
            db.flush()
            db.add(
                VerificationResult(
                    review_finding_id=rf.id,
                    passed_deterministic=outcome.passed_deterministic,
                    deterministic_checks=outcome.deterministic_checks,
                    escalated=outcome.escalated,
                    llm_verified=outcome.llm_verified,
                    llm_reasoning=outcome.llm_reasoning,
                    final_verdict=outcome.final_verdict,
                    adjusted_confidence=outcome.adjusted_confidence,
                    failure_reason=outcome.failure_reason,
                )
            )

        if job.memory_mode == MemoryMode.HINDSIGHT.value:
            memory_engine.retain(
                db,
                bank_id=job.hindsight_bank_id,
                title=f"PR #{job.number}: {job.pr_title}",
                content=(
                    f"Reviewed commit {job.head_sha[:7]} with {surfaced_count} surfaced "
                    f"findings and {suppressed_count} memory-suppressed alerts. "
                    f"Summary: {summary}"
                ),
                memory_type=MemoryType.EXPERIENCE.value,
                context=f"pr-{job.number}",
                source_type="review",
                source_pr_number=job.number,
                file_pattern=changed_rows[0]["filename"] if changed_rows else None,
                tags=["pr_review", *(surfaced_titles[:2])],
                review_id=review.id,
            )

        review.summary = summary
        review.finding_count = surfaced_count
        review.suppressed_by_memory_count = suppressed_count
        review.memory_hits_used = len(recalled_memories)
        review.memory_reflection = reflection.summary if reflection else None
        review.status = ReviewStatus.DONE.value
        review.stage = "done"
        review.completed_at = _utcnow()
        review.persistence_latency = max(0.0, time.perf_counter() - persistence_started)

        pr = db.get(PullRequest, job.pull_request_id)
        if pr is not None and job.memory_mode == MemoryMode.HINDSIGHT.value:
            pr.last_reviewed_sha = job.head_sha
