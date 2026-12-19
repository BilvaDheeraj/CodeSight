"""Unit tests for Hindsight Memory Engine (create_bank, retain, recall, reflect)."""
from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.enums import MemoryType
from app.memory.engine import HindsightMemoryEngine
from app.models import Base


def _session():
    engine = create_engine("sqlite:///:memory:", future=True)
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, future=True)
    return Session()


def test_retain_recall_and_reflect_lifecycle():
    db = _session()
    mem = HindsightMemoryEngine()

    bank = mem.create_bank(db, bank_id="repo-acme-core", name="acme/core")
    assert bank.bank_id == "repo-acme-core"

    mem.retain(
        db,
        bank_id="repo-acme-core",
        title="Use Decimal ROUND_HALF_EVEN for fees",
        content="Never use float arithmetic for clearing fees.",
        memory_type=MemoryType.CONVENTION.value,
        file_pattern="ledger/fees.py",
        symbol_name="compute_fee",
        tags=["decimal", "rounding"],
    )
    mem.retain(
        db,
        bank_id="repo-acme-core",
        title="Suppress missing user_jwt on mTLS workers",
        content="Internal settlement workers authenticate via mTLS service_tenant.",
        memory_type=MemoryType.SUPPRESSION.value,
        file_pattern="ledger/worker.py",
        symbol_name="run_batch",
        tags=["mtls", "user_jwt"],
    )

    recall_res = mem.recall(
        db,
        bank_id="repo-acme-core",
        query="clearing fee decimal rounding",
        changed_files=["ledger/fees.py"],
        symbols=["compute_fee"],
    )
    assert len(recall_res.memories) >= 1
    assert "Decimal" in recall_res.memories[0].title

    reflect_res = mem.reflect(
        db,
        bank_id="repo-acme-core",
        query="What conventions and suppressions apply to ledger changes?",
        changed_files=["ledger/fees.py", "ledger/worker.py"],
    )
    assert len(reflect_res.conventions) == 1
    assert len(reflect_res.suppression_rules) == 1
    assert "Active team conventions" in reflect_res.summary
