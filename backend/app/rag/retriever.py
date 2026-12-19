"""Hybrid commit-pinned retriever combining structural AST tiers, BM25, and pgvector."""
from __future__ import annotations

import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analysis.tree_sitter import called_names_in_symbol, detect_language, parse_symbols
from app.config import settings
from app.models import CodeChunk, IdentifierDocumentFrequency
from app.rag.embeddings import embed_texts
from app.rag.identifier_index import (
    document_frequencies as build_document_frequencies,
    filtered_changed_identifiers,
    identifier_tokens,
    idf,
)
from app.rag.vector_store import search

_VALIDATION_RE = re.compile(
    r"valid|verif|check|ensure|assert|constraint|rule|permission|authori[sz]|"
    r"guard|require|allow|forbid|limit|policy|invariant|sanitiz",
    re.IGNORECASE,
)

_BM25_K1 = 1.5
_BM25_B = 0.75
_TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+")
_RRF_K = 60


@dataclass
class RetrievedChunk:
    file_path: str
    symbol_name: str | None
    chunk_type: str
    start_line: int
    end_line: int
    content: str
    is_test: bool
    is_validation: bool
    distance: float
    retrieval_reasons: tuple[str, ...] = ()
    commit_sha: str | None = None


def _is_validation(symbol_name: str | None) -> bool:
    return bool(symbol_name and _VALIDATION_RE.search(symbol_name))


def _tokenize(text: str) -> list[str]:
    tokens: list[str] = []
    for token in _TOKEN_RE.findall(text):
        norm = token.lower()
        tokens.append(norm)
        if "_" in norm:
            tokens.extend(p for p in norm.split("_") if p)
    return tokens


def _bm25_scores(chunks: list[CodeChunk], query: str) -> list[tuple[CodeChunk, float]]:
    query_terms = set(_tokenize(query))
    if not query_terms or not chunks:
        return []
    documents = [_tokenize(chunk.content) for chunk in chunks]
    doc_freq: dict[str, int] = {}
    for doc in documents:
        for term in set(doc):
            doc_freq[term] = doc_freq.get(term, 0) + 1
    avg_len = sum(len(d) for d in documents) / len(documents)
    total_docs = len(documents)
    scored: list[tuple[CodeChunk, float]] = []
    for chunk, doc in zip(chunks, documents):
        if not doc:
            continue
        length_ratio = len(doc) / avg_len if avg_len else 1.0
        score = 0.0
        for term in query_terms:
            freq = doc.count(term)
            if not freq:
                continue
            df = doc_freq.get(term, 0)
            term_idf = max(0.0, (total_docs - df + 0.5) / (df + 0.5))
            num = freq * (_BM25_K1 + 1)
            den = freq + _BM25_K1 * (1 - _BM25_B + _BM25_B * length_ratio)
            score += term_idf * num / den
        if score > 0:
            scored.append((chunk, score))
    scored.sort(key=lambda item: item[1], reverse=True)
    return scored


def _path_stem(path: str) -> str:
    name = path.replace("\\", "/").rsplit("/", 1)[-1].lower()
    if "." in name:
        name = name.rsplit(".", 1)[0]
    for prefix in ("test_",):
        if name.startswith(prefix):
            name = name[len(prefix) :]
    for suffix in ("_test", ".test", ".spec"):
        if name.endswith(suffix):
            name = name[: -len(suffix)]
    return name


def _related_file_score(path: str, changed_files: set[str]) -> tuple[float, str | None]:
    norm = path.replace("\\", "/").lower()
    stem = _path_stem(path)
    best = 0.0
    for changed in changed_files:
        c_norm = changed.replace("\\", "/").lower()
        c_stem = _path_stem(changed)
        c_parent = c_norm.rsplit("/", 1)[0] if "/" in c_norm else ""
        parent = norm.rsplit("/", 1)[0] if "/" in norm else ""
        if stem == c_stem:
            best = max(best, 2.0)
        elif parent == c_parent:
            best = max(best, 1.0)
    if best == 2.0:
        return best, "related_file"
    if best > 0:
        return best, "same_package"
    return 0.0, None


def _rrf(rank: int) -> float:
    return 1.0 / (_RRF_K + rank)


def retrieve_context(
    db: Session,
    repository_id: int,
    query_texts: list[str],
    *,
    k: int | None = None,
    exclude_files: set[str] | None = None,
    commit_sha: str | None = None,
    structural_symbols: list[str] | None = None,
    structural_callees: list[str] | None = None,
    structural_state_links: list[str] | None = None,
    changed_identifiers: list[str] | None = None,
    related_files: set[str] | None = None,
    seed_chunks: list[RetrievedChunk] | None = None,
) -> list[RetrievedChunk]:
    k = k or settings.retrieval_top_k
    queries = [q for q in query_texts if q.strip()]
    if not queries:
        return (seed_chunks or [])[:k]
    if not commit_sha:
        raise ValueError("commit_sha is required for freshness-safe retrieval")

    per_query = max(k, 5)
    query_vecs = embed_texts(queries)
    semantic_best: dict[int, tuple[CodeChunk, float]] = {}
    for vec in query_vecs:
        for chunk, dist in search(db, repository_id, vec, per_query, commit_sha, exclude_files):
            if exclude_files and chunk.file_path in exclude_files:
                continue
            prev = semantic_best.get(chunk.id)
            if prev is None or dist < prev[1]:
                semantic_best[chunk.id] = (chunk, dist)

    stmt = select(CodeChunk).where(
        CodeChunk.repository_id == repository_id,
        CodeChunk.commit_sha == commit_sha,
    )
    if exclude_files:
        stmt = stmt.where(CodeChunk.file_path.notin_(exclude_files))
    corpus = list(db.scalars(stmt))
    total_documents = len(corpus)

    df_rows = db.scalars(
        select(IdentifierDocumentFrequency).where(
            IdentifierDocumentFrequency.repository_id == repository_id,
            IdentifierDocumentFrequency.commit_sha == commit_sha,
        )
    )
    document_frequencies = {row.identifier: row.document_frequency for row in df_rows}
    if not document_frequencies:
        document_frequencies = build_document_frequencies([c.content for c in corpus])

    important_identifiers = filtered_changed_identifiers(
        {*(changed_identifiers or []), *(structural_state_links or [])},
        total_documents=total_documents,
        frequencies=document_frequencies,
    )

    bm25_best: dict[int, tuple[CodeChunk, float]] = {}
    for query in queries:
        for chunk, score in _bm25_scores(corpus, query)[:per_query]:
            prev = bm25_best.get(chunk.id)
            if prev is None or score > prev[1]:
                bm25_best[chunk.id] = (chunk, score)

    structural_best: dict[int, tuple[CodeChunk, set[str]]] = {}
    changed_names = {s.split(".")[-1].lower() for s in (structural_symbols or []) if s}
    direct_callee_names = {s.split(".")[-1].lower() for s in (structural_callees or []) if s}

    for chunk in corpus:
        reasons: set[str] = set()
        if any(
            re.search(rf"(?<![A-Za-z0-9_]){re.escape(sym)}(?![A-Za-z0-9_])", chunk.content)
            for sym in changed_names
        ):
            reasons.add("caller")
        if chunk.symbol_name and chunk.symbol_name.split(".")[-1].lower() in direct_callee_names:
            reasons.update(("callee", "callee_1"))
        if important_identifiers & identifier_tokens(chunk.content):
            reasons.add("consumer")
        if reasons:
            structural_best[chunk.id] = (chunk, reasons)

    def to_result(chunk: CodeChunk, reasons: set[str], rank: int) -> RetrievedChunk:
        return RetrievedChunk(
            file_path=chunk.file_path,
            symbol_name=chunk.symbol_name,
            chunk_type=chunk.chunk_type,
            start_line=chunk.start_line,
            end_line=chunk.end_line,
            content=chunk.content,
            is_test=chunk.is_test,
            is_validation=_is_validation(chunk.symbol_name),
            distance=float(rank),
            retrieval_reasons=tuple(sorted(reasons)),
            commit_sha=chunk.commit_sha,
        )

    symbol_by_name = {
        chunk.symbol_name.split(".")[-1].lower(): chunk
        for chunk in corpus
        if chunk.symbol_name
    }
    second_hop: set[str] = set()
    for name in direct_callee_names:
        callee = symbol_by_name.get(name)
        if callee:
            lang = detect_language(callee.file_path) or "python"
            syms = parse_symbols(callee.content, language=lang)
            if syms:
                second_hop.update(called_names_in_symbol(callee.content, syms[0], language=lang))
    second_hop -= direct_callee_names

    direct_callees = [
        to_result(symbol_by_name[n], {"callee", "callee_1"}, r)
        for r, n in enumerate((n for n in direct_callee_names if n in symbol_by_name), start=1)
    ]
    second_callees = [
        to_result(symbol_by_name[n.lower()], {"callee_2"}, r)
        for r, n in enumerate((n for n in second_hop if n.lower() in symbol_by_name), start=1)
    ]
    callers = [
        to_result(
            chunk,
            reasons | ({"idf_overlap"} if important_identifiers & identifier_tokens(chunk.content) else set()),
            r,
        )
        for r, (chunk, reasons) in enumerate(
            ((c, rs) for c, rs in structural_best.values() if "caller" in rs or "consumer" in rs),
            start=1,
        )
    ]
    callers.sort(
        key=lambda res: sum(
            idf(total_documents, document_frequencies[name])
            for name in important_identifiers & identifier_tokens(res.content)
            if name in document_frequencies
        ),
        reverse=True,
    )

    peers = []
    for chunk in corpus:
        score, reason = _related_file_score(chunk.file_path, related_files or set())
        if reason:
            rs = {reason}
            if chunk.is_test:
                rs.add("test")
            peers.append((score, to_result(chunk, rs, 0)))
    peers.sort(key=lambda item: item[0], reverse=True)
    peer_results = [item[1] for item in peers]

    semantic_ranked = sorted(semantic_best.values(), key=lambda item: item[1])
    bm25_ranked = sorted(bm25_best.values(), key=lambda item: item[1], reverse=True)
    fused: dict[int, tuple[CodeChunk, float, set[str]]] = {}
    for rank, (chunk, _) in enumerate(semantic_ranked, start=1):
        fused[chunk.id] = (chunk, _rrf(rank), {"semantic"})
    for rank, (chunk, _) in enumerate(bm25_ranked, start=1):
        prev = fused.get(chunk.id)
        if prev is None:
            fused[chunk.id] = (chunk, 0.3 * _rrf(rank), {"bm25"})
        else:
            fused[chunk.id] = (chunk, prev[1] + 0.3 * _rrf(rank), prev[2] | {"bm25"})
    semantic_fallback = [
        to_result(chunk, reasons, rank)
        for rank, (chunk, _, reasons) in enumerate(
            sorted(fused.values(), key=lambda item: item[1], reverse=True), start=1
        )
    ]

    selected: list[RetrievedChunk] = []
    seen: set[tuple[str, str | None, int, int]] = set()

    def overlaps(a: RetrievedChunk, b: RetrievedChunk) -> bool:
        return a.file_path == b.file_path and a.start_line <= b.end_line and b.start_line <= a.end_line

    def add(items: list[RetrievedChunk], limit: int) -> None:
        for item in items:
            if len(selected) >= limit:
                break
            key = (item.file_path, item.symbol_name, item.start_line, item.end_line)
            if key in seen or any(overlaps(item, s) for s in selected):
                continue
            seen.add(key)
            selected.append(item)

    tiers = [direct_callees + second_callees, callers, peer_results]
    budgets = [max(1, min(2, round(k * 0.25))), max(1, min(2, round(k * 0.20))), max(1, min(2, round(k * 0.15)))]
    for tier, budget in zip(tiers, budgets):
        if len(selected) >= k:
            break
        add(tier, min(len(selected) + budget, k))
    if len(selected) < k:
        add(semantic_fallback, k)
    return selected[:k]
