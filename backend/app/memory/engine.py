"""Hindsight Agent Memory Engine for CodeSight.

Provides a unified `create_bank`, `retain`, `recall`, and `reflect` interface:
1. When HINDSIGHT_ENABLED=true and HINDSIGHT_API_KEY (or local Hindsight URL)
   is configured, calls the official `hindsight_client.Hindsight` SDK.
2. Always mirrors structured memory items & operation audit logs into
   Supabase/PostgreSQL (`memory_banks`, `memory_items`, `memory_events`) and
   executes TEMPR-inspired multi-strategy retrieval (vector cosine + BM25 +
   file/symbol/tag matching + temporal recency) locally when external Hindsight
   is unavailable or unconfigured.
"""
from __future__ import annotations

import logging
import math
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.enums import MemoryType
from app.models.memory import MemoryBank, MemoryEvent, MemoryItem
from app.rag.embeddings import embed_text

logger = logging.getLogger(__name__)

_TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+")


@dataclass
class RecalledMemory:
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
    match_reasons: tuple[str, ...] = ()
    source_pr_number: int | None = None


@dataclass
class RecallResult:
    bank_id: str
    provider: str
    memories: list[RecalledMemory] = field(default_factory=list)
    latency_ms: float = 0.0


@dataclass
class ReflectResult:
    bank_id: str
    provider: str
    summary: str
    conventions: list[str] = field(default_factory=list)
    suppression_rules: list[str] = field(default_factory=list)
    latency_ms: float = 0.0


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return max(0.0, dot / (na * nb))


def _tokenize(text: str) -> set[str]:
    return {t.lower() for t in _TOKEN_RE.findall(text) if len(t) > 1}


def _external_hindsight_client():
    if not settings.hindsight_enabled or not settings.hindsight_api_key:
        return None
    try:
        from hindsight_client import Hindsight

        return Hindsight(
            base_url=settings.hindsight_base_url,
            api_key=settings.hindsight_api_key,
        )
    except Exception as exc:
        logger.debug("Hindsight external client unavailable: %s", exc)
        return None


class HindsightMemoryEngine:
    """Orchestrates persistent engineering memory per repository bank."""

    def create_bank(
        self,
        db: Session,
        *,
        bank_id: str,
        name: str,
        repository_id: int | None = None,
        mission: str | None = None,
        skepticism: float = 0.75,
        literalism: float = 0.80,
        empathy: float = 0.60,
    ) -> MemoryBank:
        started = time.perf_counter()
        existing = db.scalar(select(MemoryBank).where(MemoryBank.bank_id == bank_id))
        if existing is not None:
            return existing

        bank_mission = mission or (
            f"Senior engineering reviewer memory for {name}. Remember team coding "
            "standards, architectural invariants, intentional patterns (to suppress "
            "false positives), and past bug post-mortems."
        )
        provider = "local_pgvector"
        ext = _external_hindsight_client()
        if ext is not None:
            try:
                ext.create_bank(bank_id=bank_id, name=name, background=bank_mission)
                provider = "hindsight_cloud"
            except Exception as exc:
                logger.warning("Hindsight create_bank fallback to local: %s", exc)

        bank = MemoryBank(
            bank_id=bank_id,
            repository_id=repository_id,
            name=name,
            mission=bank_mission,
            skepticism=skepticism,
            literalism=literalism,
            empathy=empathy,
            mental_model_summary=(
                "Memory bank initialized. Retain developer feedback, PR outcomes, and "
                "architectural rules to sharpen review precision over time."
            ),
        )
        db.add(bank)
        db.flush()

        latency_ms = (time.perf_counter() - started) * 1000.0
        db.add(
            MemoryEvent(
                bank_id=bank_id,
                operation="create_bank",
                provider=provider,
                query_or_payload=f"name={name}",
                result_summary="Initialized repository memory bank",
                hits_count=1,
                latency_ms=round(latency_ms, 2),
            )
        )
        db.flush()
        return bank

    def retain(
        self,
        db: Session,
        *,
        bank_id: str,
        title: str,
        content: str,
        memory_type: str = MemoryType.EXPERIENCE.value,
        context: str | None = None,
        source_type: str = "feedback",
        source_pr_number: int | None = None,
        file_pattern: str | None = None,
        symbol_name: str | None = None,
        tags: list[str] | None = None,
        entities: list[str] | None = None,
        confidence: float = 0.9,
        review_id: int | None = None,
    ) -> MemoryItem:
        started = time.perf_counter()
        self.create_bank(db, bank_id=bank_id, name=bank_id)

        provider = "local_pgvector"
        external_id: str | None = None
        ext = _external_hindsight_client()
        if ext is not None:
            try:
                resp = ext.retain(
                    bank_id=bank_id,
                    content=f"[{memory_type}] {title}: {content}",
                    context=context or source_type,
                    tags=tags or [],
                )
                external_id = getattr(resp, "id", None) or str(resp)[:120]
                provider = "hindsight_cloud"
            except Exception as exc:
                logger.warning("Hindsight retain fallback to local: %s", exc)

        combined_text = " ".join(
            part for part in (title, content, file_pattern or "", symbol_name or "", " ".join(tags or [])) if part
        )
        vec = embed_text(combined_text)

        item = MemoryItem(
            bank_id=bank_id,
            memory_type=memory_type,
            title=title[:500],
            content=content,
            context=context,
            source_type=source_type,
            source_pr_number=source_pr_number,
            file_pattern=file_pattern,
            symbol_name=symbol_name,
            tags=list(dict.fromkeys(tags or [])),
            entities=list(dict.fromkeys(entities or [])),
            confidence=min(1.0, max(0.1, confidence)),
            embedding=vec,
            hindsight_external_id=external_id,
        )
        db.add(item)
        db.flush()

        latency_ms = (time.perf_counter() - started) * 1000.0
        db.add(
            MemoryEvent(
                bank_id=bank_id,
                review_id=review_id,
                operation="retain",
                provider=provider,
                query_or_payload=f"[{memory_type}] {title}",
                result_summary=content[:240],
                hits_count=1,
                latency_ms=round(latency_ms, 2),
            )
        )
        db.flush()
        return item

    def recall(
        self,
        db: Session,
        *,
        bank_id: str,
        query: str,
        changed_files: list[str] | None = None,
        symbols: list[str] | None = None,
        top_k: int | None = None,
        review_id: int | None = None,
    ) -> RecallResult:
        started = time.perf_counter()
        k = top_k or settings.memory_top_k
        provider = "local_pgvector"

        ext = _external_hindsight_client()
        external_memories: list[str] = []
        if ext is not None:
            try:
                res = ext.recall(bank_id=bank_id, query=query)
                for m in getattr(res, "results", []) or []:
                    external_memories.append(getattr(m, "text", str(m)))
                provider = "hindsight_cloud"
            except Exception as exc:
                logger.warning("Hindsight recall fallback to local: %s", exc)

        items = list(db.scalars(select(MemoryItem).where(MemoryItem.bank_id == bank_id)))
        if not items:
            latency_ms = (time.perf_counter() - started) * 1000.0
            db.add(
                MemoryEvent(
                    bank_id=bank_id,
                    review_id=review_id,
                    operation="recall",
                    provider=provider,
                    query_or_payload=query[:400],
                    result_summary="No memories stored in bank yet",
                    hits_count=0,
                    latency_ms=round(latency_ms, 2),
                )
            )
            db.flush()
            return RecallResult(bank_id=bank_id, provider=provider, memories=[], latency_ms=latency_ms)

        q_vec = embed_text(query)
        q_tokens = _tokenize(query)
        file_tokens = {f.lower() for f in (changed_files or [])}
        sym_tokens = {s.split(".")[-1].lower() for s in (symbols or []) if s}
        now = _utcnow()

        scored: list[tuple[float, MemoryItem, tuple[str, ...]]] = []
        for item in items:
            reasons: list[str] = []
            sem = _cosine_similarity(q_vec, item.embedding) if item.embedding else 0.0
            if sem >= 0.25:
                reasons.append("semantic")

            item_tokens = _tokenize(f"{item.title} {item.content} {' '.join(item.tags)}")
            overlap = len(q_tokens & item_tokens)
            lex = overlap / max(1, len(q_tokens)) if q_tokens else 0.0
            if overlap > 0:
                reasons.append("lexical")

            graph_boost = 0.0
            if item.file_pattern:
                fp = item.file_pattern.lower()
                if any(fp in cf or cf.endswith(fp) or fp.split("/")[0] in cf for cf in file_tokens):
                    graph_boost += 0.35
                    reasons.append("file_graph")
            if item.symbol_name and item.symbol_name.split(".")[-1].lower() in sym_tokens:
                graph_boost += 0.35
                reasons.append("symbol_graph")
            if item.memory_type == MemoryType.SUPPRESSION.value:
                graph_boost += 0.10
                reasons.append("suppression_rule")
            elif item.memory_type == MemoryType.CONVENTION.value:
                graph_boost += 0.08
                reasons.append("team_convention")

            created = item.created_at
            if created and created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            age_days = max(0.0, (now - created).total_seconds() / 86400.0) if created else 0.0
            recency = 1.0 / (1.0 + 0.02 * age_days)

            total = (0.45 * sem) + (0.25 * lex) + graph_boost + (0.10 * recency) + (0.10 * item.confidence)
            if total > 0.12 or external_memories:
                scored.append((total, item, tuple(reasons or ["bank_prior"])))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        selected = scored[:k]

        recalled: list[RecalledMemory] = []
        for score, item, reasons in selected:
            item.recall_count += 1
            item.last_recalled_at = now
            recalled.append(
                RecalledMemory(
                    id=item.id,
                    bank_id=item.bank_id,
                    memory_type=item.memory_type,
                    title=item.title,
                    content=item.content,
                    file_pattern=item.file_pattern,
                    symbol_name=item.symbol_name,
                    tags=list(item.tags or []),
                    confidence=item.confidence,
                    score=round(score, 4),
                    match_reasons=reasons,
                    source_pr_number=item.source_pr_number,
                )
            )

        latency_ms = (time.perf_counter() - started) * 1000.0
        db.add(
            MemoryEvent(
                bank_id=bank_id,
                review_id=review_id,
                operation="recall",
                provider=provider,
                query_or_payload=query[:400],
                result_summary=f"Recalled {len(recalled)} memories ({', '.join(m.memory_type for m in recalled[:3])})",
                hits_count=len(recalled),
                latency_ms=round(latency_ms, 2),
            )
        )
        db.flush()
        return RecallResult(
            bank_id=bank_id,
            provider=provider,
            memories=recalled,
            latency_ms=round(latency_ms, 2),
        )

    def reflect(
        self,
        db: Session,
        *,
        bank_id: str,
        query: str,
        changed_files: list[str] | None = None,
        symbols: list[str] | None = None,
        review_id: int | None = None,
    ) -> ReflectResult:
        started = time.perf_counter()
        provider = "local_pgvector"
        ext = _external_hindsight_client()

        recall_res = self.recall(
            db,
            bank_id=bank_id,
            query=query,
            changed_files=changed_files,
            symbols=symbols,
            top_k=8,
            review_id=review_id,
        )

        conventions = [
            f"{m.title}: {m.content}"
            for m in recall_res.memories
            if m.memory_type in (MemoryType.CONVENTION.value, MemoryType.WORLD_FACT.value)
        ]
        suppressions = [
            f"{m.title}: {m.content}"
            for m in recall_res.memories
            if m.memory_type == MemoryType.SUPPRESSION.value
        ]
        experiences = [
            f"{m.title}: {m.content}"
            for m in recall_res.memories
            if m.memory_type == MemoryType.EXPERIENCE.value
        ]

        summary_text = ""
        if ext is not None:
            try:
                ans = ext.reflect(bank_id=bank_id, query=query)
                summary_text = getattr(ans, "text", str(ans))
                provider = "hindsight_cloud"
            except Exception as exc:
                logger.warning("Hindsight reflect fallback to local synthesis: %s", exc)

        if not summary_text:
            parts: list[str] = []
            if conventions:
                parts.append(
                    f"Active team conventions ({len(conventions)}): "
                    + "; ".join(c.split(":", 1)[0] for c in conventions[:3])
                    + "."
                )
            if suppressions:
                parts.append(
                    f"Learned false-positive suppressions ({len(suppressions)}): "
                    + "; ".join(s.split(":", 1)[0] for s in suppressions[:3])
                    + "."
                )
            if experiences:
                parts.append(
                    f"Relevant past PR experiences ({len(experiences)}): "
                    + "; ".join(e.split(":", 1)[0] for e in experiences[:3])
                    + "."
                )
            summary_text = (
                " ".join(parts)
                if parts
                else "No repository-specific conventions or past suppressions matched yet."
            )

        bank = db.scalar(select(MemoryBank).where(MemoryBank.bank_id == bank_id))
        if bank is not None:
            bank.mental_model_summary = summary_text
            bank.last_reflected_at = _utcnow()

        latency_ms = (time.perf_counter() - started) * 1000.0
        db.add(
            MemoryEvent(
                bank_id=bank_id,
                review_id=review_id,
                operation="reflect",
                provider=provider,
                query_or_payload=query[:400],
                result_summary=summary_text[:300],
                hits_count=len(recall_res.memories),
                latency_ms=round(latency_ms, 2),
            )
        )
        db.flush()
        return ReflectResult(
            bank_id=bank_id,
            provider=provider,
            summary=summary_text,
            conventions=conventions,
            suppression_rules=suppressions,
            latency_ms=round(latency_ms, 2),
        )


memory_engine = HindsightMemoryEngine()
