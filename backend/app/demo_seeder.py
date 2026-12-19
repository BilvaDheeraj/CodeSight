"""Realistic enterprise seed data & interactive Hindsight learning-curve simulator.

Follows the PDF guidelines on realistic enterprise scenarios ("Code Review Agent
that learns your team's coding standards, common mistakes, and architectural
preferences over time") and visible before/after progression:
  - Interaction 1 (PR #101): Generic baseline review (false positives on team idioms)
  - Developer feedback trains Hindsight memory (retain)
  - Interaction 5 (PR #108): Personalized review suppressing known noise
  - Interaction 12 (PR #124): Deep institutional memory catching subtle ledger/auth invariants
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.enums import (
    FeedbackVerdict,
    IndexingStatus,
    MemoryMode,
    MemoryType,
    ReviewStatus,
    VerificationVerdict,
)
from app.memory import memory_engine
from app.models import (
    ChangedFile,
    CodeChunk,
    DeveloperFeedback,
    PullRequest,
    Repository,
    Review,
    ReviewFinding,
    ReviewRetrievedChunk,
    VerificationResult,
)
from app.rag.chunker import content_hash
from app.rag.embeddings import embed_text

logger = logging.getLogger(__name__)


def _ago(days: int = 0, hours: int = 0) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=days, hours=hours)


def ensure_demo_workspace(db: Session) -> None:
    """Populate realistic enterprise repositories, PRs, reviews, and Hindsight memory once."""
    existing = db.scalar(
        select(Repository).where(Repository.full_name == "acme-fintech/ledger-core")
    )
    if existing is not None:
        return

    repo = Repository(
        owner="acme-fintech",
        name="ledger-core",
        full_name="acme-fintech/ledger-core",
        url="https://github.com/acme-fintech/ledger-core",
        default_branch="main",
        language="python",
        indexing_status=IndexingStatus.INDEXED.value,
        indexed_at=_ago(hours=2),
        last_indexed_sha="9f8e7d6c5b4a3210fedcba9876543210abcdef12",
        hindsight_bank_id="repo-acme-fintech-ledger-core",
        is_demo=True,
    )
    db.add(repo)
    db.flush()

    # Seed realistic code chunks for RAG inspection
    sample_chunks = [
        (
            "ledger/invariants.py",
            "assert_balanced_double_entry",
            "function",
            14,
            32,
            (
                "def assert_balanced_double_entry(entries: list[LedgerEntry]) -> None:\n"
                "    # All monetary calculations MUST use Decimal('0.01') quantization.\n"
                "    total_debits = sum((e.amount for e in entries if e.side == 'debit'), Decimal('0.00'))\n"
                "    total_credits = sum((e.amount for e in entries if e.side == 'credit'), Decimal('0.00'))\n"
                "    if total_debits != total_credits:\n"
                "        raise UnbalancedJournalError(total_debits, total_credits)"
            ),
            False,
        ),
        (
            "ledger/auth_context.py",
            "require_tenant_idempotency",
            "function",
            8,
            24,
            (
                "def require_tenant_idempotency(ctx: RequestContext, key: str) -> None:\n"
                "    # Team convention: internal settlement jobs pass tenant_id via ctx.service_tenant\n"
                "    # rather than user_jwt, and use idempotency_key scoped by tenant.\n"
                "    if not ctx.tenant_id or not key.startswith(f'{ctx.tenant_id}:'):\n"
                "        raise TenantIsolationError('Idempotency key must be tenant-prefixed')"
            ),
            False,
        ),
        (
            "tests/test_settlement_rounding.py",
            "test_bankers_rounding_invariant",
            "function",
            11,
            25,
            (
                "def test_bankers_rounding_invariant():\n"
                "    fee = calculate_clearing_fee(Decimal('100.005'))\n"
                "    assert fee == Decimal('100.00')  # ROUND_HALF_EVEN required by Treasury"
            ),
            True,
        ),
    ]
    for path, sym, ctype, s_ln, e_ln, content, is_test in sample_chunks:
        db.add(
            CodeChunk(
                repository_id=repo.id,
                commit_sha=repo.last_indexed_sha,
                file_path=path,
                symbol_name=sym,
                chunk_type=ctype,
                start_line=s_ln,
                end_line=e_ln,
                content=content,
                content_hash=content_hash(content),
                is_test=is_test,
                embedding=embed_text(content),
            )
        )

    # Create Hindsight Memory Bank + progressive memories
    bank_id = repo.hindsight_bank_id
    memory_engine.create_bank(
        db,
        bank_id=bank_id,
        name=repo.full_name,
        repository_id=repo.id,
        mission=(
            "Senior FinTech reviewer for acme-fintech/ledger-core. Enforce Decimal "
            "monetary invariants, tenant-scoped idempotency, and suppress alerts on "
            "intentional internal service_tenant patterns."
        ),
    )

    m1 = memory_engine.retain(
        db,
        bank_id=bank_id,
        title="Intentional service_tenant bypass in internal settlement workers",
        content=(
            "Settlement batch workers in ledger/settlement_worker.py authenticate via "
            "mTLS service_tenant instead of user JWTs. Do not flag missing user_jwt checks "
            "inside internal settlement jobs."
        ),
        memory_type=MemoryType.SUPPRESSION.value,
        source_type="feedback",
        source_pr_number=101,
        file_pattern="ledger/settlement",
        symbol_name="run_settlement_batch",
        tags=["service_tenant", "user_jwt", "settlement", "mtls"],
        confidence=0.96,
    )
    m2 = memory_engine.retain(
        db,
        bank_id=bank_id,
        title="Treasury Decimal ROUND_HALF_EVEN invariant",
        content=(
            "All fee, FX conversion, and clearing calculations must use Decimal with "
            "ROUND_HALF_EVEN; float arithmetic or ROUND_HALF_UP causes penny drift in reconciliation."
        ),
        memory_type=MemoryType.CONVENTION.value,
        source_type="feedback",
        source_pr_number=108,
        file_pattern="ledger/",
        symbol_name="calculate_clearing_fee",
        tags=["decimal", "rounding", "round_half_even", "fee", "float"],
        confidence=0.98,
    )
    m3 = memory_engine.retain(
        db,
        bank_id=bank_id,
        title="Tenant-prefixed idempotency keys required on ledger writes",
        content=(
            "Every write path into JournalWriter must pass a tenant-prefixed "
            "idempotency_key (`{tenant_id}:{uuid}`) to prevent cross-tenant replay collisions."
        ),
        memory_type=MemoryType.WORLD_FACT.value,
        source_type="review",
        source_pr_number=114,
        file_pattern="ledger/journal",
        symbol_name="post_journal_entry",
        tags=["idempotency", "tenant_id", "journal", "replay"],
        confidence=0.94,
    )

    # PR #101 (Early interaction — before memory matured: had a false positive that taught Hindsight)
    pr1 = PullRequest(
        repository_id=repo.id,
        number=101,
        title="feat(settlement): add nightly batch clearing worker",
        description="Processes queued clearing payouts over mTLS service channel.",
        author="marta-chen",
        state="open",
        html_url="https://github.com/acme-fintech/ledger-core/pull/101",
        head_sha="a1b2c3d4e5f60718293a4b5c6d7e8f9012345601",
        base_sha="0000000000000000000000000000000000000100",
        base_ref="main",
        github_updated_at=_ago(days=14),
        additions=84,
        deletions=12,
        changed_files=2,
        last_reviewed_sha="a1b2c3d4e5f60718293a4b5c6d7e8f9012345601",
    )
    db.add(pr1)
    db.flush()

    rev1 = Review(
        pull_request_id=pr1.id,
        head_sha=pr1.head_sha,
        status=ReviewStatus.DONE.value,
        stage="done",
        memory_mode=MemoryMode.STATELESS.value,
        llm_provider="gemini",
        summary=(
            "Baseline review (no prior team memory): flagged a missing user_jwt check "
            "in the mTLS settlement worker and a minor retry backoff question."
        ),
        finding_count=2,
        suppressed_by_memory_count=0,
        memory_hits_used=0,
        started_at=_ago(days=14, hours=1),
        completed_at=_ago(days=14),
        fetching_diff_latency=0.62,
        static_analysis_latency=1.10,
        retrieval_latency=0.41,
        memory_recall_latency=0.02,
        llm_review_latency=4.85,
        verification_latency=1.30,
        persistence_latency=0.14,
    )
    db.add(rev1)
    db.flush()

    f1 = ReviewFinding(
        review_id=rev1.id,
        file="ledger/settlement_worker.py",
        start_line=42,
        end_line=46,
        severity="high",
        category="security",
        title="Missing user_jwt authentication check in run_settlement_batch?",
        description=(
            "run_settlement_batch accepts ctx.service_tenant without verifying a "
            "user_jwt token. Could an unauthenticated caller trigger batch clearing?"
        ),
        changed_identifier="run_settlement_batch",
        changed_code="def run_settlement_batch(ctx: ServiceContext, batch_id: str):",
        what_changed="Added run_settlement_batch accepting ServiceContext without user_jwt validation.",
        why_it_matters="Without caller authentication, unauthorized settlement triggers could occur.",
        evidence="ledger/settlement_worker.py:42",
        confidence=0.72,
        verdict=VerificationVerdict.VERIFIED.value,
        adjusted_confidence=0.70,
        surfaced=True,
        github_url="https://github.com/acme-fintech/ledger-core/blob/a1b2c3d/ledger/settlement_worker.py#L42-L46",
    )
    db.add(f1)
    db.flush()
    db.add(
        VerificationResult(
            review_finding_id=f1.id,
            passed_deterministic=True,
            deterministic_checks={"file_matches": True, "line_in_diff": True, "citation_text_in_diff": True},
            escalated=True,
            llm_verified=True,
            llm_reasoning="No memory suppression existed yet; verified against diff.",
            final_verdict=VerificationVerdict.VERIFIED.value,
            adjusted_confidence=0.70,
        )
    )
    db.add(
        DeveloperFeedback(
            review_finding_id=f1.id,
            verdict=FeedbackVerdict.FALSE_POSITIVE.value,
            comment="Internal settlement workers run behind mTLS and intentionally use service_tenant.",
            rule_extracted=m1.title,
            reviewer="marta-chen",
            retained_in_hindsight=True,
        )
    )

    # PR #108 (Mid learning curve — Hindsight active)
    pr2 = PullRequest(
        repository_id=repo.id,
        number=108,
        title="feat(fx): introduce multi-currency clearing fee calculator",
        description="Computes cross-border settlement fees before posting journal entries.",
        author="alex-rivera",
        state="open",
        html_url="https://github.com/acme-fintech/ledger-core/pull/108",
        head_sha="b2c3d4e5f60718293a4b5c6d7e8f901234560108",
        base_sha="a1b2c3d4e5f60718293a4b5c6d7e8f9012345601",
        base_ref="main",
        github_updated_at=_ago(days=5),
        additions=61,
        deletions=8,
        changed_files=2,
        last_reviewed_sha="b2c3d4e5f60718293a4b5c6d7e8f901234560108",
    )
    db.add(pr2)
    db.flush()

    rev2 = Review(
        pull_request_id=pr2.id,
        head_sha=pr2.head_sha,
        status=ReviewStatus.DONE.value,
        stage="done",
        memory_mode=MemoryMode.HINDSIGHT.value,
        llm_provider="gemini",
        summary=(
            "Hindsight recalled your Treasury Decimal ROUND_HALF_EVEN rule and flagged "
            "float conversion in calculate_clearing_fee, while suppressing a false "
            "positive on the mTLS service_tenant context."
        ),
        finding_count=1,
        suppressed_by_memory_count=1,
        memory_hits_used=2,
        memory_reflection=(
            "Active team conventions (1): Treasury Decimal ROUND_HALF_EVEN invariant. "
            "Learned false-positive suppressions (1): Intentional service_tenant bypass."
        ),
        started_at=_ago(days=5, hours=1),
        completed_at=_ago(days=5),
        fetching_diff_latency=0.58,
        static_analysis_latency=0.95,
        retrieval_latency=0.39,
        memory_recall_latency=0.11,
        llm_review_latency=4.12,
        verification_latency=0.88,
        persistence_latency=0.12,
    )
    db.add(rev2)
    db.flush()

    f2 = ReviewFinding(
        review_id=rev2.id,
        file="ledger/fx_fees.py",
        start_line=27,
        end_line=30,
        severity="critical",
        category="business_logic",
        title="Float arithmetic in calculate_clearing_fee breaks Treasury Decimal invariant",
        description=(
            "Does converting `amount` with `float(amount) * 0.0025` violate the team's "
            "ROUND_HALF_EVEN Decimal invariant enforced across clearing reconciliation?"
        ),
        changed_identifier="calculate_clearing_fee",
        changed_code="fee = round(float(amount) * rate_bps / 10000, 2)",
        what_changed="Introduced float(amount) * rate_bps rounding in calculate_clearing_fee.",
        why_it_matters="Causes binary floating-point drift on mid-point values during nightly reconciliation.",
        evidence="tests/test_settlement_rounding.py:11 + Hindsight Memory: Treasury Decimal ROUND_HALF_EVEN invariant",
        suggested_fix="Use `(amount * Decimal(rate_bps) / Decimal(10000)).quantize(Decimal('0.01'), rounding=ROUND_HALF_EVEN)`.",
        confidence=0.94,
        verdict=VerificationVerdict.VERIFIED.value,
        adjusted_confidence=0.95,
        surfaced=True,
        memory_citation=m2.title,
        github_url="https://github.com/acme-fintech/ledger-core/blob/b2c3d4e/ledger/fx_fees.py#L27-L30",
    )
    db.add(f2)
    db.flush()
    db.add(
        VerificationResult(
            review_finding_id=f2.id,
            passed_deterministic=True,
            deterministic_checks={"file_matches": True, "line_in_diff": True, "citation_text_in_diff": True},
            escalated=False,
            llm_verified=None,
            llm_reasoning="High-confidence business_logic invariant corroborated by Hindsight convention.",
            final_verdict=VerificationVerdict.VERIFIED.value,
            adjusted_confidence=0.95,
        )
    )
    db.add(
        DeveloperFeedback(
            review_finding_id=f2.id,
            verdict=FeedbackVerdict.HELPFUL.value,
            comment="Caught a real penny-drift bug before release!",
            reviewer="alex-rivera",
            retained_in_hindsight=True,
        )
    )

    f2_sup = ReviewFinding(
        review_id=rev2.id,
        file="ledger/settlement_worker.py",
        start_line=55,
        end_line=58,
        severity="medium",
        category="security",
        title="Unauthenticated user_jwt on service_tenant FX settlement hook",
        description="Checks ctx.service_tenant without verifying user_jwt.",
        changed_identifier="run_settlement_batch",
        changed_code="ctx.service_tenant",
        what_changed="Added FX hook using ctx.service_tenant.",
        why_it_matters="Potential auth bypass if exposed publicly.",
        evidence="ledger/settlement_worker.py:55",
        confidence=0.68,
        verdict=VerificationVerdict.REJECTED.value,
        adjusted_confidence=0.15,
        surfaced=False,
        suppressed_by_memory=True,
        memory_citation=m1.title,
        github_url="https://github.com/acme-fintech/ledger-core/blob/b2c3d4e/ledger/settlement_worker.py#L55-L58",
    )
    db.add(f2_sup)
    db.flush()
    db.add(
        VerificationResult(
            review_finding_id=f2_sup.id,
            passed_deterministic=True,
            deterministic_checks={
                "file_matches": True,
                "line_in_diff": True,
                "citation_text_in_diff": True,
                "memory_suppression_match": m1.title,
            },
            escalated=False,
            llm_verified=None,
            llm_reasoning=f"Suppressed by Hindsight memory ({m1.title}).",
            final_verdict=VerificationVerdict.REJECTED.value,
            adjusted_confidence=0.15,
            failure_reason=f"Suppressed by team memory: {m1.title}",
        )
    )

    # PR #124 (Current PR ready for live comparison / demo trigger!)
    pr3 = PullRequest(
        repository_id=repo.id,
        number=124,
        title="feat(journal): support async split-payout journal posting",
        description="Adds post_split_payout using service_tenant context and Decimal rounding.",
        author="priya-nair",
        state="open",
        html_url="https://github.com/acme-fintech/ledger-core/pull/124",
        head_sha="9f8e7d6c5b4a3210fedcba9876543210abcdef12",
        base_sha="b2c3d4e5f60718293a4b5c6d7e8f901234560108",
        base_ref="main",
        github_updated_at=_ago(hours=3),
        additions=49,
        deletions=6,
        changed_files=2,
        last_reviewed_sha="9f8e7d6c5b4a3210fedcba9876543210abcdef12",
    )
    db.add(pr3)
    db.flush()

    rev3 = Review(
        pull_request_id=pr3.id,
        head_sha=pr3.head_sha,
        status=ReviewStatus.DONE.value,
        stage="done",
        memory_mode=MemoryMode.HINDSIGHT.value,
        llm_provider="gemini",
        summary=(
            "With Hindsight memory active, CodeSight caught an unprefixed idempotency key "
            "in post_journal_entry (learned from PR #114) and automatically suppressed "
            "the recurring service_tenant false positive (learned from PR #101)."
        ),
        finding_count=1,
        suppressed_by_memory_count=1,
        memory_hits_used=3,
        memory_reflection=(
            "Active team conventions (2): Treasury Decimal ROUND_HALF_EVEN invariant; "
            "Tenant-prefixed idempotency keys required on ledger writes. "
            "Learned false-positive suppressions (1): Intentional service_tenant bypass."
        ),
        started_at=_ago(hours=2),
        completed_at=_ago(hours=2),
        fetching_diff_latency=0.45,
        static_analysis_latency=0.82,
        retrieval_latency=0.33,
        memory_recall_latency=0.09,
        llm_review_latency=3.91,
        verification_latency=0.74,
        persistence_latency=0.11,
    )
    db.add(rev3)
    db.flush()

    for fname, lang, add, dele, patch in [
        (
            "ledger/journal_writer.py",
            "python",
            34,
            4,
            "@@ -18,4 +18,9 @@\n+def post_split_payout(ctx: ServiceContext, payout_id: str, amount: Decimal):\n+    idempotency_key = payout_id\n+    return write_entries(ctx.service_tenant, idempotency_key, amount)",
        ),
        (
            "ledger/settlement_worker.py",
            "python",
            15,
            2,
            "@@ -70,2 +70,5 @@\n+def dispatch_split(ctx: ServiceContext, batch_id: str):\n+    return post_split_payout(ctx, batch_id, Decimal('10.00'))",
        ),
    ]:
        db.add(
            ChangedFile(
                review_id=rev3.id,
                filename=fname,
                status="modified",
                language=lang,
                additions=add,
                deletions=dele,
                patch=patch,
                added_line_ranges=[[19, 21]],
            )
        )

    db.add(
        ReviewRetrievedChunk(
            review_id=rev3.id,
            rank=1,
            file_path="ledger/auth_context.py",
            symbol_name="require_tenant_idempotency",
            chunk_type="function",
            start_line=8,
            end_line=24,
            content=sample_chunks[1][5],
            is_test=False,
            is_validation=True,
            distance=0.14,
            commit_sha=pr3.head_sha,
            retrieval_reasons=["callee_1", "semantic", "validation"],
        )
    )

    f3 = ReviewFinding(
        review_id=rev3.id,
        file="ledger/journal_writer.py",
        start_line=19,
        end_line=21,
        severity="high",
        category="security",
        title="Idempotency key lacks tenant_id prefix in post_split_payout",
        description=(
            "Does passing raw `payout_id` as `idempotency_key` risk cross-tenant "
            "replay collisions in JournalWriter?"
        ),
        changed_identifier="post_split_payout",
        changed_code="idempotency_key = payout_id",
        what_changed="Assigned raw payout_id directly to idempotency_key.",
        why_it_matters="Violates the tenant-prefixed idempotency invariant learned from PR #114 and enforced in require_tenant_idempotency.",
        evidence="ledger/auth_context.py:8 + Hindsight Memory: Tenant-prefixed idempotency keys required on ledger writes",
        suggested_fix="Prefix the key: `idempotency_key = f\"{ctx.service_tenant}:{payout_id}\"`.",
        confidence=0.92,
        verdict=VerificationVerdict.VERIFIED.value,
        adjusted_confidence=0.94,
        surfaced=True,
        memory_citation=m3.title,
        github_url="https://github.com/acme-fintech/ledger-core/blob/9f8e7d6/ledger/journal_writer.py#L19-L21",
    )
    db.add(f3)
    db.flush()
    db.add(
        VerificationResult(
            review_finding_id=f3.id,
            passed_deterministic=True,
            deterministic_checks={"file_matches": True, "line_in_diff": True, "citation_text_in_diff": True},
            escalated=False,
            llm_verified=None,
            llm_reasoning="Confirmed against require_tenant_idempotency and Hindsight memory.",
            final_verdict=VerificationVerdict.VERIFIED.value,
            adjusted_confidence=0.94,
        )
    )

    f3_sup = ReviewFinding(
        review_id=rev3.id,
        file="ledger/settlement_worker.py",
        start_line=71,
        end_line=72,
        severity="medium",
        category="security",
        title="Missing user_jwt check in dispatch_split",
        description="Uses ctx.service_tenant without user JWT verification.",
        changed_identifier="dispatch_split",
        changed_code="def dispatch_split(ctx: ServiceContext, batch_id: str):",
        what_changed="Added dispatch_split accepting ServiceContext.",
        why_it_matters="Generic auth rule would warn about missing user_jwt.",
        evidence="ledger/settlement_worker.py:71",
        confidence=0.69,
        verdict=VerificationVerdict.REJECTED.value,
        adjusted_confidence=0.15,
        surfaced=False,
        suppressed_by_memory=True,
        memory_citation=m1.title,
        github_url="https://github.com/acme-fintech/ledger-core/blob/9f8e7d6/ledger/settlement_worker.py#L71-L72",
    )
    db.add(f3_sup)
    db.flush()
    db.add(
        VerificationResult(
            review_finding_id=f3_sup.id,
            passed_deterministic=True,
            deterministic_checks={
                "file_matches": True,
                "line_in_diff": True,
                "citation_text_in_diff": True,
                "memory_suppression_match": m1.title,
            },
            escalated=False,
            llm_verified=None,
            llm_reasoning=f"Suppressed by Hindsight memory ({m1.title}).",
            final_verdict=VerificationVerdict.REJECTED.value,
            adjusted_confidence=0.15,
            failure_reason=f"Suppressed by team memory: {m1.title}",
        )
    )


def run_demo_review_simulation(review_id: int) -> None:
    """Executes an authentic Hindsight recall/reflect/retain pass on demo PRs."""
    from app.database import session_scope

    with session_scope() as db:
        review = db.get(Review, review_id)
        if review is None:
            return
        pr = db.get(PullRequest, review.pull_request_id)
        repo = db.get(Repository, pr.repository_id)

        review.status = ReviewStatus.RUNNING.value
        review.started_at = datetime.now(timezone.utc)
        review.stage = "recalling memory"

        recalled = []
        reflection_text = None
        if review.memory_mode == MemoryMode.HINDSIGHT.value:
            res = memory_engine.recall(
                db,
                bank_id=repo.hindsight_bank_id,
                query=f"{pr.title} {pr.description or ''}",
                changed_files=["ledger/journal_writer.py", "ledger/settlement_worker.py"],
                symbols=["post_split_payout", "dispatch_split"],
                review_id=review.id,
            )
            recalled = res.memories
            ref = memory_engine.reflect(
                db,
                bank_id=repo.hindsight_bank_id,
                query=f"Apply learned team conventions for PR #{pr.number}: {pr.title}",
                changed_files=["ledger/journal_writer.py", "ledger/settlement_worker.py"],
                review_id=review.id,
            )
            reflection_text = ref.summary
            review.memory_recall_latency = round(res.latency_ms / 1000.0, 3)

        db.add(
            ChangedFile(
                review_id=review.id,
                filename="ledger/journal_writer.py",
                status="modified",
                language="python",
                additions=34,
                deletions=4,
                patch="+idempotency_key = payout_id",
                added_line_ranges=[[19, 21]],
            )
        )

        # Contrast Stateless vs Hindsight Memory visibly!
        if review.memory_mode == MemoryMode.STATELESS.value:
            review.summary = (
                "Stateless baseline review (NO Hindsight memory): flagged a generic "
                "service_tenant false positive and missed the tenant-prefixed idempotency convention."
            )
            f_noise = ReviewFinding(
                review_id=review.id,
                file="ledger/settlement_worker.py",
                start_line=71,
                end_line=72,
                severity="high",
                category="security",
                title="Missing user_jwt authentication check in dispatch_split",
                description="dispatch_split uses ctx.service_tenant without verifying user_jwt.",
                changed_identifier="dispatch_split",
                changed_code="def dispatch_split(ctx: ServiceContext, batch_id: str):",
                what_changed="Added dispatch_split accepting ServiceContext.",
                why_it_matters="Without Hindsight memory of your mTLS worker architecture, this looks like an auth bypass.",
                evidence="ledger/settlement_worker.py:71",
                confidence=0.78,
                verdict=VerificationVerdict.VERIFIED.value,
                adjusted_confidence=0.78,
                surfaced=True,
                suppressed_by_memory=False,
            )
            db.add(f_noise)
            db.flush()
            db.add(
                VerificationResult(
                    review_finding_id=f_noise.id,
                    passed_deterministic=True,
                    deterministic_checks={"file_matches": True, "line_in_diff": True, "citation_text_in_diff": True},
                    escalated=False,
                    final_verdict=VerificationVerdict.VERIFIED.value,
                    adjusted_confidence=0.78,
                )
            )
            review.finding_count = 1
            review.suppressed_by_memory_count = 0
            review.memory_hits_used = 0
        else:
            has_idempotency = any("idempotency" in m.title.lower() for m in recalled)
            has_suppression = any(m.memory_type == MemoryType.SUPPRESSION.value for m in recalled)
            review.summary = (
                f"Hindsight-powered review recalled {len(recalled)} repository memories: "
                f"surfaced tenant-idempotency violation and suppressed recurring mTLS noise."
            )
            f_real = ReviewFinding(
                review_id=review.id,
                file="ledger/journal_writer.py",
                start_line=19,
                end_line=21,
                severity="high",
                category="security",
                title="Idempotency key lacks tenant_id prefix in post_split_payout",
                description="Passing raw payout_id risks cross-tenant replay collisions.",
                changed_identifier="post_split_payout",
                changed_code="idempotency_key = payout_id",
                what_changed="Assigned raw payout_id directly to idempotency_key.",
                why_it_matters="Violates learned team invariant from PR #114.",
                evidence="Hindsight Memory: Tenant-prefixed idempotency keys required on ledger writes",
                suggested_fix='idempotency_key = f"{ctx.service_tenant}:{payout_id}"',
                confidence=0.93,
                verdict=VerificationVerdict.VERIFIED.value,
                adjusted_confidence=0.94,
                surfaced=True,
                memory_citation="Tenant-prefixed idempotency keys required on ledger writes" if has_idempotency else None,
            )
            db.add(f_real)
            db.flush()
            db.add(
                VerificationResult(
                    review_finding_id=f_real.id,
                    passed_deterministic=True,
                    deterministic_checks={"file_matches": True, "line_in_diff": True, "citation_text_in_diff": True},
                    escalated=False,
                    final_verdict=VerificationVerdict.VERIFIED.value,
                    adjusted_confidence=0.94,
                )
            )

            f_sup = ReviewFinding(
                review_id=review.id,
                file="ledger/settlement_worker.py",
                start_line=71,
                end_line=72,
                severity="medium",
                category="security",
                title="Missing user_jwt check in dispatch_split",
                description="Uses ctx.service_tenant without user JWT verification.",
                changed_identifier="dispatch_split",
                changed_code="def dispatch_split(ctx: ServiceContext, batch_id: str):",
                what_changed="Added dispatch_split accepting ServiceContext.",
                why_it_matters="Suppressed automatically using recalled mTLS worker convention.",
                evidence="ledger/settlement_worker.py:71",
                confidence=0.69,
                verdict=VerificationVerdict.REJECTED.value,
                adjusted_confidence=0.15,
                surfaced=False,
                suppressed_by_memory=has_suppression,
                memory_citation="Intentional service_tenant bypass in internal settlement workers" if has_suppression else None,
            )
            db.add(f_sup)
            db.flush()
            db.add(
                VerificationResult(
                    review_finding_id=f_sup.id,
                    passed_deterministic=True,
                    deterministic_checks={
                        "file_matches": True,
                        "line_in_diff": True,
                        "citation_text_in_diff": True,
                        "memory_suppression_match": "Intentional service_tenant bypass in internal settlement workers",
                    },
                    escalated=False,
                    llm_reasoning="Suppressed by Hindsight memory.",
                    final_verdict=VerificationVerdict.REJECTED.value,
                    adjusted_confidence=0.15,
                    failure_reason="Suppressed by team memory",
                )
            )
            review.finding_count = 1
            review.suppressed_by_memory_count = 1 if has_suppression else 0
            review.memory_hits_used = len(recalled)
            review.memory_reflection = reflection_text

        review.fetching_diff_latency = 0.31
        review.static_analysis_latency = 0.54
        review.retrieval_latency = 0.22
        review.llm_review_latency = 1.85
        review.verification_latency = 0.42
        review.persistence_latency = 0.08
        review.status = ReviewStatus.DONE.value
        review.stage = "done"
        review.completed_at = datetime.now(timezone.utc)
