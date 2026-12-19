"""Unified-diff parsing into exact PR head-commit line ranges."""
from __future__ import annotations

from dataclasses import dataclass, field

from unidiff import PatchSet


@dataclass
class FileDiff:
    filename: str
    status: str
    added_lines: set[int] = field(default_factory=set)
    added_ranges: list[tuple[int, int]] = field(default_factory=list)
    removed_lines: set[int] = field(default_factory=set)

    def touches(self, start_line: int, end_line: int) -> bool:
        if not self.added_lines:
            return False
        lo = min(start_line, end_line)
        hi = max(start_line, end_line)
        return any(lo <= ln <= hi for ln in self.added_lines)


def _collapse_ranges(lines: set[int]) -> list[tuple[int, int]]:
    if not lines:
        return []
    ordered = sorted(lines)
    ranges: list[tuple[int, int]] = []
    start = prev = ordered[0]
    for ln in ordered[1:]:
        if ln == prev + 1:
            prev = ln
        else:
            ranges.append((start, prev))
            start = prev = ln
    ranges.append((start, prev))
    return ranges


def parse_file_patch(filename: str, patch: str | None, status: str = "modified") -> FileDiff:
    if not patch:
        return FileDiff(filename=filename, status=status)

    wrapped = patch if patch.lstrip().startswith("--- ") else (
        f"--- a/{filename}\n+++ b/{filename}\n{patch}"
    )
    added: set[int] = set()
    removed: set[int] = set()
    try:
        ps = PatchSet(wrapped)
        for patched_file in ps:
            for hunk in patched_file:
                for line in hunk:
                    if line.is_added and line.target_line_no is not None:
                        added.add(int(line.target_line_no))
                    elif line.is_removed and line.source_line_no is not None:
                        removed.add(int(line.source_line_no))
    except Exception:
        return FileDiff(filename=filename, status=status)

    return FileDiff(
        filename=filename,
        status=status,
        added_lines=added,
        added_ranges=_collapse_ranges(added),
        removed_lines=removed,
    )
