"""Multi-language repository indexing into pgvector + Hindsight bank initialization."""
from __future__ import annotations

import io
import logging
import tarfile
from datetime import datetime, timezone

from app.analysis.tree_sitter import detect_language
from app.database import session_scope
from app.enums import IndexingStatus
from app.github.client import GitHubClient
from app.memory import memory_engine
from app.models import IdentifierDocumentFrequency, Repository
from app.rag.chunker import ChunkData, chunk_file
from app.rag.identifier_index import document_frequencies
from app.rag.vector_store import upsert_repository_chunks

logger = logging.getLogger(__name__)

_MAX_FILE_BYTES = 500_000
_SKIP_DIR_PARTS = {
    ".git", "node_modules", "venv", ".venv", "site-packages",
    "dist", "build", "__pycache__", ".tox", ".mypy_cache",
}


def _iter_supported_files(tar_bytes: bytes, repo_language: str):
    with tarfile.open(fileobj=io.BytesIO(tar_bytes), mode="r:gz") as tar:
        for member in tar.getmembers():
            if not member.isfile() or member.size > _MAX_FILE_BYTES:
                continue
            parts = member.name.split("/", 1)
            rel = parts[1] if len(parts) == 2 else member.name
            if any(part in _SKIP_DIR_PARTS for part in rel.split("/")):
                continue
            lang = detect_language(rel)
            if lang is None:
                continue
            if repo_language not in ("multi", "auto") and lang != repo_language and not (
                repo_language == "typescript" and lang == "javascript"
            ):
                continue
            fh = tar.extractfile(member)
            if fh is None:
                continue
            try:
                source = fh.read().decode("utf-8", "replace")
            except Exception:
                continue
            yield rel, source


def run_indexing(repository_id: int, target_sha: str | None = None) -> None:
    try:
        with session_scope() as db:
            repo = db.get(Repository, repository_id)
            if repo is None:
                return
            repo.indexing_status = IndexingStatus.INDEXING.value
            repo.indexing_error = None
            owner = repo.owner
            name = repo.name
            branch = repo.default_branch
            repo_language = repo.language
            bank_id = repo.hindsight_bank_id

        with GitHubClient() as gh:
            ref = target_sha or branch or gh.get_repo(owner, name).get("default_branch")
            head_sha = target_sha or (gh.get_commit_sha(owner, name, ref) if ref else None)
            if not head_sha:
                raise RuntimeError("Could not resolve an indexing commit SHA")
            tar_bytes = gh.download_tarball(owner, name, head_sha)

        chunks: list[ChunkData] = []
        for rel_path, source in _iter_supported_files(tar_bytes, repo_language):
            chunks.extend(chunk_file(rel_path, source))

        with session_scope() as db:
            stats = upsert_repository_chunks(db, repository_id, chunks, commit_sha=head_sha)
            db.query(IdentifierDocumentFrequency).filter(
                IdentifierDocumentFrequency.repository_id == repository_id,
                IdentifierDocumentFrequency.commit_sha == head_sha,
            ).delete(synchronize_session=False)
            freqs = document_frequencies([c.content for c in chunks])
            db.add_all(
                IdentifierDocumentFrequency(
                    repository_id=repository_id,
                    commit_sha=head_sha,
                    identifier=ident,
                    document_frequency=freq,
                )
                for ident, freq in freqs.items()
            )
            memory_engine.create_bank(
                db, bank_id=bank_id, name=f"{owner}/{name}", repository_id=repository_id
            )
            repo = db.get(Repository, repository_id)
            if repo is not None:
                repo.indexing_status = IndexingStatus.INDEXED.value
                repo.last_indexed_sha = head_sha
                repo.indexed_at = datetime.now(timezone.utc)
                repo.indexing_error = None

        logger.info("indexing complete for %s/%s: %s", owner, name, stats)
    except Exception as exc:
        logger.exception("indexing failed for repo %s", repository_id)
        with session_scope() as db:
            repo = db.get(Repository, repository_id)
            if repo is not None:
                repo.indexing_status = IndexingStatus.FAILED.value
                repo.indexing_error = str(exc)[:1000]
