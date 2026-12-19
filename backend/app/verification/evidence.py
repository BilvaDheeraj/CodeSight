"""Deterministic evidence checks — the cheap first line of verification."""
from __future__ import annotations

from dataclasses import dataclass

from app.analysis.diff_parser import FileDiff
from app.llm.schemas import LLMFinding


@dataclass
class DeterministicResult:
    passed: bool
    checks: dict


def _normalise_whitespace(text: str) -> str:
    return "".join(text.split())


def _matching_span(
    source: str | None, quoted_text: str, added_lines: set[int]
) -> tuple[int, int] | None:
    if not source or not quoted_text.strip():
        return None
    source_lines = source.splitlines()
    quoted_lines = quoted_text.splitlines()
    if not quoted_lines:
        return None

    for start in range(len(source_lines) - len(quoted_lines) + 1):
        if not all(
            (start + offset + 1) in added_lines
            and _normalise_whitespace(quoted_line)
            in _normalise_whitespace(source_lines[start + offset])
            for offset, quoted_line in enumerate(quoted_lines)
        ):
            continue
        return start + 1, start + len(quoted_lines)
    return None


def resolve_finding_lines(
    finding: LLMFinding,
    *,
    file_diffs: dict[str, FileDiff],
    head_sources: dict[str, str],
) -> LLMFinding:
    file_diff = file_diffs.get(finding.file)
    span = (
        _matching_span(
            head_sources.get(finding.file),
            finding.changed_code.strip(),
            set(file_diff.added_lines),
        )
        if file_diff is not None
        else None
    )
    if span is None:
        return finding
    return finding.model_copy(update={"start_line": span[0], "end_line": span[1]})


def citation_checks(
    finding: LLMFinding,
    *,
    file_diffs: dict[str, FileDiff],
    head_sources: dict[str, str],
) -> dict[str, bool | str]:
    file_diff = file_diffs.get(finding.file)
    if file_diff is None:
        return {
            "citation_text_in_diff": False,
            "citation_error": "finding file is not changed",
        }
    text_ok = (
        _matching_span(
            head_sources.get(finding.file),
            finding.changed_code.strip(),
            set(file_diff.added_lines),
        )
        is not None
    )
    checks: dict[str, bool | str] = {"citation_text_in_diff": text_ok}
    if not text_ok:
        checks["citation_error"] = "changed code text is absent from the PR-added code"
    return checks


def file_matches(finding_file: str, changed_files: set[str]) -> bool:
    return finding_file in changed_files


def line_in_diff(finding: LLMFinding, file_diffs: dict[str, FileDiff]) -> bool:
    fd = file_diffs.get(finding.file)
    if fd is None:
        return False
    return fd.touches(finding.start_line, finding.end_line)


def run_deterministic(
    finding: LLMFinding,
    *,
    file_diffs: dict[str, FileDiff],
    head_sources: dict[str, str],
) -> DeterministicResult:
    changed = set(file_diffs.keys())
    resolved = resolve_finding_lines(
        finding, file_diffs=file_diffs, head_sources=head_sources
    )
    checks = {
        "file_matches": file_matches(resolved.file, changed),
        "line_in_diff": line_in_diff(resolved, file_diffs),
    }
    checks.update(
        citation_checks(finding, file_diffs=file_diffs, head_sources=head_sources)
    )
    passed = bool(
        checks["file_matches"]
        and checks["line_in_diff"]
        and checks["citation_text_in_diff"]
    )
    return DeterministicResult(passed=passed, checks=checks)
