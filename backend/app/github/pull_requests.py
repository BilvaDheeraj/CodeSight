"""Pull request metadata & diff normalization (read-only)."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.github.client import GitHubClient


@dataclass
class PullRequestSummary:
    number: int
    title: str
    author: str | None
    state: str
    html_url: str
    head_sha: str
    base_sha: str | None
    base_ref: str | None
    updated_at: str | None
    additions: int
    deletions: int
    changed_files: int
    description: str | None = None


@dataclass
class ChangedFileDiff:
    filename: str
    previous_filename: str | None
    status: str
    additions: int
    deletions: int
    patch: str | None


@dataclass
class PullRequestDetail:
    summary: PullRequestSummary
    files: list[ChangedFileDiff] = field(default_factory=list)


def _to_summary(raw: dict[str, Any]) -> PullRequestSummary:
    head = raw.get("head") or {}
    base = raw.get("base") or {}
    user = raw.get("user") or {}
    return PullRequestSummary(
        number=int(raw["number"]),
        title=raw.get("title") or "",
        author=user.get("login"),
        state=raw.get("state") or "open",
        html_url=raw.get("html_url") or "",
        head_sha=head.get("sha") or "",
        base_sha=base.get("sha"),
        base_ref=base.get("ref"),
        updated_at=raw.get("updated_at"),
        additions=int(raw.get("additions") or 0),
        deletions=int(raw.get("deletions") or 0),
        changed_files=int(raw.get("changed_files") or 0),
        description=raw.get("body"),
    )


def list_open_pull_requests(
    gh: GitHubClient, owner: str, repo: str
) -> list[PullRequestSummary]:
    return [_to_summary(item) for item in gh.list_open_pull_requests(owner, repo)]


def get_pull_request_detail(
    gh: GitHubClient, owner: str, repo: str, number: int
) -> PullRequestDetail:
    pr_raw = gh.get_pull_request(owner, repo, number)
    files_raw = gh.get_pull_request_files(owner, repo, number)
    files = [
        ChangedFileDiff(
            filename=f["filename"],
            previous_filename=f.get("previous_filename"),
            status=f.get("status") or "modified",
            additions=int(f.get("additions") or 0),
            deletions=int(f.get("deletions") or 0),
            patch=f.get("patch"),
        )
        for f in files_raw
    ]
    return PullRequestDetail(summary=_to_summary(pr_raw), files=files)
