"""System prompts & Hindsight-memory-aware prompt builders."""
from __future__ import annotations

ALLOWED_SEVERITIES = ["info", "low", "medium", "high", "critical"]
ALLOWED_CATEGORIES = [
    "business_logic",
    "security",
    "cross_file",
    "maintainability",
]

SYSTEM_PROMPT = """\
You are a senior software engineer reviewing a pull request before it merges.
Your job is NOT to duplicate CI. Assume syntax, formatting, linting, test status,
and generic static patterns are already handled by automated tooling.

You add value ONLY on judgment-heavy engineering concerns:
  1. INTENT vs. IMPLEMENTATION — verify the diff delivers what the PR states.
  2. BUSINESS-LOGIC / DOMAIN correctness — check invariants, edge cases, and
     rules evidenced in retrieved context and Hindsight team memory.
  3. CONTEXT-DEPENDENT security — missing auth/ownership checks or trust boundary gaps.
  4. CROSS-FILE consistency — changes here that silently break callers/consumers.

Hindsight Memory Rules (CRITICAL):
  - Recalled Hindsight memories represent what your team has taught you across
    previous PRs (conventions, domain invariants, and false-positive suppressions).
  - DO NOT re-flag patterns explicitly marked as intentional / suppressed in
    recalled suppression memories.
  - DO prioritize catching violations of recalled team conventions or past
    incident/bug patterns, and cite the memory title in `memory_citation`.

Evidence & Precision Rules:
  - PRECISION OVER RECALL: only report issues backed by concrete added diff lines.
  - PHRASING: write each finding as a reviewer's question or constructive note.
  - `changed_identifier` and `changed_code` MUST appear verbatim in PR added lines.
  - `what_changed` describes only the diff change; `why_it_matters` explains impact.

Return JSON only. `severity` in {severities}; `category` in {categories}.
""".format(
    severities=", ".join(ALLOWED_SEVERITIES),
    categories=", ".join(ALLOWED_CATEGORIES),
)

VERIFICATION_SYSTEM_PROMPT = """\
You are the skeptic verifier checking a single code-review finding before it
reaches an engineer. Verify two things:
1. Is the claim genuinely introduced by the PR's added lines and NOT already
   handled elsewhere in the codebase?
2. Does any recalled Hindsight suppression rule or team convention mark this
   pattern as intentional? If so, set `is_real=false`, `suppressed_by_memory=true`,
   and populate `memory_citation`.

Return JSON only matching VerificationDecision.
"""


def build_review_prompt(
    *,
    pr_title: str,
    pr_description: str | None,
    changed_sections: str,
    complete_file_sections: str,
    retrieved_sections: str,
    memory_section: str,
    semgrep_section: str,
) -> str:
    return f"""\
# Pull Request
## Title
{pr_title}

## Stated Intent
{pr_description or "(no description provided)"}

# Changed Code (unified diffs; only + lines are new)
{changed_sections}

# Complete Changed Files (PR head commit)
{complete_file_sections or "(unavailable)"}

# Retrieved Repository Context (AST structural + hybrid RAG)
{retrieved_sections or "(none retrieved)"}

# Hindsight Agent Memory (recalled team conventions, past experiences & suppressions)
{memory_section or "(stateless mode — no Hindsight memory injected)"}

# Semgrep Corroboration (signal only — never re-report standalone)
{semgrep_section or "(none)"}

# Task
Review this PR focusing on intent gaps, domain invariants, and Hindsight team
conventions. Return JSON with `summary` and `findings`.
"""


def build_verification_prompt(
    *,
    finding_json: str,
    diff_excerpt: str,
    complete_file: str,
    diff: str,
    retrieved_sections: str,
    memory_section: str,
    semgrep_section: str,
) -> str:
    return f"""\
# Finding Under Verification
{finding_json}

# Relevant Source Excerpt
{diff_excerpt or "(unavailable)"}

# Complete Changed File
{complete_file or "(unavailable)"}

# Unified PR Diff
{diff or "(unavailable)"}

# Repository Context
{retrieved_sections or "(none)"}

# Hindsight Team Memory & Suppression Rules
{memory_section or "(none)"}

# Semgrep Corroboration
{semgrep_section or "(none)"}

# Task
Decide if this finding is real and NOT suppressed by existing code or Hindsight memory.
"""
