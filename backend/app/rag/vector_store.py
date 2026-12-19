"""Vector store read/write (pgvector native on Postgres/Supabase + Python cosine fallback)."""
from __future__ import annotations

import logging
import math
from dataclasses import dataclass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import CodeChunk
from app.rag.chunker import ChunkData
from app.rag.embeddings import embed_texts

logger = logging.getLogger(__name__)


@dataclass
class IndexStats:
    total: int = 0
    reused: int = 0
    embedded: int = 0


def _cosine_distance(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return max(0.0, 1.0 - (dot / (na * nb)))


def upsert_repository_chunks(
    db: Session, repository_id: int, chunks: list[ChunkData], *, commit_sha: str
) -> IndexStats:
    stats = IndexStats(total=len(chunks))

    existing: dict[str, list[float]] = {}
    for row in db.scalars(
        select(CodeChunk).where(CodeChunk.repository_id == repository_id)
    ):
        existing.setdefault(row.content_hash, row.embedding)

    to_embed_idx = [i for i, c in enumerate(chunks) if c.content_hash not in existing]
    stats.reused = len(chunks) - len(to_embed_idx)

    fresh: list[list[float]] = []
    if to_embed_idx:
        fresh = embed_texts([chunks[i].content for i in to_embed_idx])
        stats.embedded = len(fresh)
    fresh_by_idx = dict(zip(to_embed_idx, fresh))

    db.execute(delete(CodeChunk).where(CodeChunk.repository_id == repository_id))
    db.flush()

    for i, c in enumerate(chunks):
        embedding = fresh_by_idx.get(i) or existing.get(c.content_hash)
        db.add(
            CodeChunk(
                repository_id=repository_id,
                commit_sha=commit_sha,
                file_path=c.file_path,
                symbol_name=c.symbol_name,
                chunk_type=c.chunk_type,
                start_line=c.start_line,
                end_line=c.end_line,
                content=c.content,
                content_hash=c.content_hash,
                is_test=c.is_test,
                embedding=embedding,
            )
        )
    db.flush()
    return stats


def search(
    db: Session,
    repository_id: int,
    embedding: list[float],
    k: int,
    commit_sha: str,
    exclude_files: set[str] | None = None,
) -> list[tuple[CodeChunk, float]]:
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"
    if dialect == "postgresql":
        distance = CodeChunk.embedding.cosine_distance(embedding).label("distance")
        stmt = select(CodeChunk, distance).where(
            CodeChunk.repository_id == repository_id,
            CodeChunk.commit_sha == commit_sha,
        )
        if exclude_files:
            stmt = stmt.where(CodeChunk.file_path.notin_(exclude_files))
        stmt = stmt.order_by(distance).limit(k)
        return [(row[0], float(row[1])) for row in db.execute(stmt).all()]

    stmt = select(CodeChunk).where(
        CodeChunk.repository_id == repository_id,
        CodeChunk.commit_sha == commit_sha,
    )
    if exclude_files:
        stmt = stmt.where(CodeChunk.file_path.notin_(exclude_files))
    rows = list(db.scalars(stmt))
    scored = [(chunk, _cosine_distance(embedding, chunk.embedding)) for chunk in rows]
    scored.sort(key=lambda item: item[1])
    return scored[:k]
