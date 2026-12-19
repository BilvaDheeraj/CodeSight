"""Unit tests for diff parsing, deterministic citation verification, and memory suppression."""
from __future__ import annotations

from app.analysis.diff_parser import parse_file_patch
from app.enums import MemoryType, VerificationVerdict
from app.llm.schemas import LLMFinding
from app.memory.engine import RecalledMemory
from app.verification.verifier import verify_finding


def _sample_finding(**overrides) -> LLMFinding:
    base = {
        "file": "ledger/worker.py",
        "start_line": 3,
        "end_line": 4,
        "severity": "high",
        "category": "security",
        "title": "Missing user_jwt check in run_batch",
        "changed_identifier": "run_batch",
        "changed_code": "def run_batch(ctx: ServiceContext):",
        "what_changed": "Added run_batch taking ServiceContext.",
        "why_it_matters": "No user_jwt check.",
        "description": "Should run_batch verify user_jwt?",
        "evidence": "ledger/worker.py:3",
        "confidence": 0.92,
    }
    base.update(overrides)
    return LLMFinding(**base)


def test_deterministic_rejects_unattributed_citation():
    patch = "@@ -1,1 +1,3 @@\n line1 = 1\n+def other_fn():\n+    return 42\n"
    fd = parse_file_patch("ledger/worker.py", patch, "modified")
    src = "line1 = 1\ndef other_fn():\n    return 42\n"

    outcome = verify_finding(
        _sample_finding(),
        file_diffs={"ledger/worker.py": fd},
        head_sources={"ledger/worker.py": src},
        retrieved=[],
        semgrep=[],
    )
    assert outcome.passed_deterministic is False
    assert outcome.final_verdict == VerificationVerdict.REJECTED.value


def test_hindsight_suppression_memory_blocks_known_false_positive():
    patch = "@@ -1,1 +1,3 @@\n line1 = 1\n+def run_batch(ctx: ServiceContext):\n+    return ctx.service_tenant\n"
    fd = parse_file_patch("ledger/worker.py", patch, "modified")
    src = "line1 = 1\ndef run_batch(ctx: ServiceContext):\n    return ctx.service_tenant\n"

    suppression = RecalledMemory(
        id=1,
        bank_id="repo-test",
        memory_type=MemoryType.SUPPRESSION.value,
        title="Intentional mTLS service_tenant worker",
        content="Internal batch workers skip user_jwt.",
        file_pattern="ledger/worker.py",
        symbol_name="run_batch",
        tags=["user_jwt", "service_tenant"],
        confidence=0.95,
        score=0.91,
    )

    outcome = verify_finding(
        _sample_finding(),
        file_diffs={"ledger/worker.py": fd},
        head_sources={"ledger/worker.py": src},
        retrieved=[],
        semgrep=[],
        memories=[suppression],
    )
    assert outcome.passed_deterministic is True
    assert outcome.suppressed_by_memory is True
    assert outcome.final_verdict == VerificationVerdict.REJECTED.value
    assert outcome.memory_citation == "Intentional mTLS service_tenant worker"
