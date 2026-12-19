"""Identifier extraction and IDF filtering for structural retrieval."""
from __future__ import annotations

import math
import re

_IDENT_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_STOP_IDENTIFIERS = {
    "self", "cls", "none", "true", "false", "return", "import", "from", "class",
    "def", "async", "await", "const", "let", "var", "function", "export", "default",
    "if", "else", "elif", "for", "while", "try", "except", "finally", "with", "as",
    "str", "int", "float", "bool", "dict", "list", "set", "tuple", "any", "object",
}


def identifier_tokens(text: str) -> set[str]:
    return {
        tok.lower()
        for tok in _IDENT_RE.findall(text)
        if len(tok) > 2 and tok.lower() not in _STOP_IDENTIFIERS
    }


def document_frequencies(contents: list[str]) -> dict[str, int]:
    freqs: dict[str, int] = {}
    for content in contents:
        for token in identifier_tokens(content):
            freqs[token] = freqs.get(token, 0) + 1
    return freqs


def idf(total_documents: int, doc_freq: int) -> float:
    return math.log((total_documents + 1.0) / (doc_freq + 1.0)) + 1.0


def filtered_changed_identifiers(
    candidates: set[str], *, total_documents: int, frequencies: dict[str, int]
) -> set[str]:
    out: set[str] = set()
    max_df = max(2, int(total_documents * 0.45)) if total_documents else 2
    for raw in candidates:
        low = raw.lower()
        if len(low) <= 2 or low in _STOP_IDENTIFIERS:
            continue
        df = frequencies.get(low, 0)
        if 0 < df <= max_df or total_documents < 5:
            out.add(low)
    return out
