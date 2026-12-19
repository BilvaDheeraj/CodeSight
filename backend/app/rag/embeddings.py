"""Local CPU embeddings with deterministic fallback for offline/test environments."""
from __future__ import annotations

import hashlib
import logging
import math
import os
import re
from functools import lru_cache

from app.config import settings

logger = logging.getLogger(__name__)
_TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+")


def _deterministic_embed(text: str, dim: int) -> list[float]:
    """Deterministic L2-normalized feature-hashing vector for offline/test fallback."""
    vec = [0.0] * dim
    tokens = _TOKEN_RE.findall(text.lower()) or [text.lower() or "empty"]
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


@lru_cache(maxsize=1)
def _load_model():
    if os.environ.get("CODESIGHT_OFFLINE_EMBEDDINGS") == "1":
        return None
    try:
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer(settings.embedding_model, device="cpu")
    except Exception as exc:  # pragma: no cover
        logger.warning("Falling back to deterministic local embeddings: %s", exc)
        return None


def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    model = _load_model()
    if model is None:
        return [_deterministic_embed(t, settings.embedding_dim) for t in texts]
    vectors = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
    return [v.tolist() for v in vectors]


def embed_text(text: str) -> list[float]:
    return embed_texts([text])[0]
