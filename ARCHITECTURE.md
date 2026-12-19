# CodeSight — System Architecture & Engineering Guide

CodeSight is a **read-only, memory-driven pull request review platform** built to surface judgment-heavy engineering issues—intent gaps, domain invariant violations, context-dependent security bugs, and cross-file regressions—while learning your team's conventions and suppressing repeated false positives over time using **Hindsight Agent Memory**.

---

## 1. Non-Negotiable Architectural Constraints

These invariants are enforced at the code and schema boundaries rather than optional toggles:

1. **Strictly Read-Only GitHub Integration (`backend/app/github/client.py`)**
   - `GitHubClient` exclusively executes HTTP `GET` requests (`_get`, `_paginate`) using a fine-grained PAT scoped to `Contents: Read`, `Pull requests: Read`, and `Metadata: Read`.
   - There are zero write paths (`POST`/`PUT`/`PATCH`/`DELETE`) against the GitHub API.
2. **Zero-Write External Policy**
   - CodeSight never posts PR review comments, check runs, commit statuses, or commits back to GitHub. All findings, verification trails, and memory updates reside strictly in CodeSight's database and UI.
3. **On-Demand Execution & Commit Deduplication (`backend/app/api/reviews.py`)**
   - Reviews execute only when explicitly triggered via `POST /api/v1/reviews/trigger` or `POST /api/v1/reviews/compare`.
   - If `pr.last_reviewed_sha == pr.head_sha` (in `hindsight` mode) and `force=false`, the API returns HTTP `409 Conflict` to prevent duplicate LLM spend.
4. **Semgrep as Corroboration Only (`backend/app/analysis/semgrep.py`)**
   - Static analysis findings (`StaticAnalysisFinding`) are passed into the LLM prompt and verifier as corroborating evidence and are never surfaced directly as standalone alerts.
5. **Deterministic-First Verification (`backend/app/verification/`)**
   - Every candidate finding must pass mechanical diff attribution (`file_matches`, `line_in_diff`, `citation_text_in_diff`) and Hindsight suppression matching before any skeptic LLM call is invoked.

---

## 2. High-Level System Topology

```mermaid
flowchart TB
    subgraph Client["Frontend (React 18 + TypeScript + Tailwind + Vite :5173)"]
        UI["9 Enterprise Routes (Overview, Repos, PRs, Reviews, Compare, Memory Studio, Analytics, Settings)"]
        SB_JS["Optional Supabase Auth Client (@supabase/supabase-js)"]
    end

    subgraph API["Backend (FastAPI + SQLAlchemy 2.0 + BackgroundTasks :8000)"]
        Routers["API Routers (/api/v1/health, repositories, reviews, findings, memory, analytics)"]
        Pipeline["7-Stage Review Pipeline (app/pipeline.py)"]
        Indexer["Multi-Language AST Indexer (app/indexing.py)"]
        RAG["Commit-Pinned Hybrid RAG (app/rag/)"]
        Memory["Hindsight Memory Engine (app/memory/engine.py)"]
        LLM["Multi-Provider LLM Client (Gemini / Groq)"]
        Verifier["Deterministic + Memory + Skeptic Verifier (app/verification/)"]
    end

    subgraph External["External Services (Read-Only / Optional)"]
        GH["GitHub REST API (GET only)"]
        HS["Hindsight Cloud / Self-Hosted Server"]
        Models["Google Gemini / Groq API"]
    end

    subgraph Data["Database Layer (Supabase Postgres + pgvector / Local SQLite Fallback)"]
        DB_Core["repositories, pull_requests, reviews, changed_files, review_findings, verification_results, developer_feedback"]
        DB_RAG["code_chunks (vector 384 HNSW), identifier_document_frequency, review_retrieved_chunks"]
        DB_Mem["memory_banks, memory_items (vector 384 HNSW), memory_events"]
    end

    UI -->|REST JSON| Routers
    Routers --> Pipeline
    Routers --> Indexer
    Routers --> Memory
    Pipeline --> GH
    Indexer --> GH
    Pipeline --> RAG
    Pipeline --> Memory
    Pipeline --> LLM
    Pipeline --> Verifier
    Memory -->|hindsight-client SDK| HS
    Memory -->|TEMPR pgvector fallback & audit| DB_Mem
    LLM --> Models
    Verifier --> Models
    RAG --> DB_RAG
    Pipeline --> DB_Core
```

---

## 3. Repository Directory Structure

```text
CodeSight/
├── start.py                         # Single-command launcher (uvicorn + vite dev server)
├── docker-compose.yml               # pgvector/pg16 + FastAPI API + Vite Web stack
├── .env.example                     # Environment template (GitHub, Hindsight, Gemini, Groq, Supabase)
├── README.md                        # Quick start & operational guide
├── ARCHITECTURE.md                  # This architecture document
├── supabase/
│   ├── config.toml                  # Supabase project configuration
│   └── migrations/
│       └── 20261217000001_initial_schema.sql  # Full pgvector schema, HNSW indexes, RPCs, RLS policies
├── backend/
│   ├── requirements.txt             # Python dependencies
│   ├── alembic.ini & alembic/       # SQLAlchemy Alembic migration setup
│   ├── conftest.py                  # Pytest harness (offline embeddings + SQLite test config)
│   ├── tests/                       # Unit + end-to-end FastAPI test suite
│   └── app/
│       ├── main.py                  # FastAPI app factory, lifespan DB bootstrap & demo seeding
│       ├── config.py                # Pydantic Settings configuration
│       ├── database.py              # SQLAlchemy engine, SessionLocal, session_scope
│       ├── enums.py                 # Canonical status, severity, category, verdict, memory enums
│       ├── indexing.py              # Tarball download + multi-language AST chunking + embedding
│       ├── pipeline.py              # 7-stage on-demand review orchestration
│       ├── demo_seeder.py           # Enterprise FinTech demo workspace & learning-curve simulator
│       ├── api/                     # FastAPI routers (health, repositories, reviews, findings, memory, analytics)
│       ├── models/                  # SQLAlchemy 2.0 ORM models + EmbeddingVector TypeDecorator
│       ├── schemas/                 # Pydantic request/response contracts
│       ├── github/                  # Strictly GET-only GitHub REST client & PR normalizers
│       ├── analysis/                # unidiff patch parser, Python/TS/JS Tree-sitter, Semgrep runner
│       ├── rag/                     # Local embeddings, AST chunker, IDF index, pgvector store, hybrid retriever
│       ├── memory/                  # HindsightMemoryEngine (create_bank, retain, recall, reflect)
│       ├── llm/                     # Gemini & Groq structured JSON generation + prompts
│       └── verification/            # Deterministic citation checks, memory suppression, skeptic LLM
└── frontend/
    ├── package.json                 # React 18, TypeScript, Vite, Tailwind CSS, Lucide, @supabase/supabase-js
    └── src/
        ├── App.tsx                  # BrowserRouter + 9 enterprise routes
        ├── types.ts                 # TypeScript domain contracts
        ├── services/                # REST API client (api.ts) & optional Supabase client (supabase.ts)
        ├── components/              # Layout, Badges, LearningCurveChart, FindingCard
        └── pages/                   # 9 full pages (Overview, Repositories, RepoDetail, Reviews, ReviewDetail, Compare, MemoryStudio, Analytics, Settings)
```

---

## 4. How the 7-Stage Review Pipeline Works

Triggered via `POST /api/v1/reviews/trigger` (or paired via `POST /api/v1/reviews/compare`), `run_review_pipeline(review_id)` executes asynchronously in FastAPI `BackgroundTasks`. Each stage updates `reviews.stage` and persists its individual latency metric in short transactions so heavy LLM/embedding work never holds a database lock.

```mermaid
sequenceDiagram
    participant UI as Dashboard
    participant API as FastAPI (/reviews/trigger)
    participant Pipe as Pipeline Worker
    participant GH as GitHub (GET only)
    participant RAG as Hybrid RAG (pgvector)
    participant HS as Hindsight Memory
    participant LLM as Gemini / Groq
    participant Ver as Verifier

    UI->>API: POST /api/v1/reviews/trigger
    API-->>UI: 202 Accepted (review_id)
    API->>Pipe: BackgroundTasks(run_review_pipeline)
    Pipe->>GH: 1. Fetch PR diff + head-commit file contents
    Pipe->>Pipe: 2. Parse unidiff + Tree-sitter symbols + Semgrep
    Pipe->>RAG: 3. Retrieve commit-pinned context (vector + BM25 + AST tiers)
    Pipe->>HS: 4. recall() + reflect() on repo bank (skipped if stateless)
    Pipe->>LLM: 5. Single structured review call with diff + RAG + memory
    LLM-->>Pipe: Candidate findings + summary
    Pipe->>Ver: 6. Deterministic checks -> Memory suppression -> Skeptic LLM
    Pipe->>HS: 7. retain() review experience & persist findings to DB
    UI->>API: Poll GET /api/v1/reviews/{id}/status -> "done"
    UI->>API: GET /api/v1/reviews/{id}
```

### Stage-by-Stage Breakdown

1. **`fetching diff`**
   - Fetches PR metadata, changed files, unified patches, and full head-commit file contents from GitHub (`GET` only).
   - `parse_file_patch` (`backend/app/analysis/diff_parser.py`) uses `unidiff` to map added lines to exact 1-indexed head-commit line ranges (`added_line_ranges`).
   - `enclosing_symbols` (`backend/app/analysis/tree_sitter.py`) identifies Python, TypeScript, and JavaScript functions/classes/methods intersecting the changed ranges.
2. **`static analysis`**
   - Materializes scannable changed files to a temporary directory and runs Semgrep (`run_semgrep`). Results are stored in `static_analysis_findings` and passed as corroborating signal only.
3. **`retrieving context`**
   - `_ensure_indexed` checks `repository.last_indexed_sha == head_sha`. If out of date, `run_indexing` downloads the commit tarball, splits code into AST-level chunks (`chunk_file`), reuses embeddings for unchanged `content_hash` values, and computes `IdentifierDocumentFrequency`.
   - `retrieve_context` (`backend/app/rag/retriever.py`) combines:
     - **Tier 1:** Direct (`callee_1`) and second-hop (`callee_2`) callees via Tree-sitter call inspection.
     - **Tier 2:** Callers & consumers ranked by IDF overlap on changed identifiers.
     - **Tier 3:** Related files & test files (`related_file`, `same_package`, `test`).
     - **Tier 4:** Reciprocal Rank Fusion (RRF) of pgvector cosine similarity + lexical BM25.
   - Changed files are excluded from external RAG retrieval (`exclude_files`) and stale commits are rejected (`commit_sha == head_sha`).
4. **`recalling memory`**
   - Executed when `memory_mode == "hindsight"` (skipped when `memory_mode == "stateless"` for ablation comparisons).
   - `memory_engine.recall()` retrieves relevant team conventions, world facts, past PR experiences, and false-positive suppression rules from `repo-{owner}-{name}`.
   - `memory_engine.reflect()` synthesizes an active mental model (`memory_reflection`) summarizing conventions and suppressions applicable to the PR's files and symbols.
5. **`llm review`**
   - `run_llm_review()` (`backend/app/llm/reviewer.py`) makes **one** structured JSON call to either **Google Gemini** (`gemini-2.5-pro`) or **Groq** (`openai/gpt-oss-120b`), returning `LLMReviewOutput` (`summary` + `findings[]`).
   - Retries once on structured parse failure and normalizes severity/category bounds.
6. **`verifying`**
   - `resolve_finding_lines()` locates the quoted `changed_code` inside the PR's `added_lines` using whitespace-insensitive line matching so line links are exact.
   - `verify_finding()` runs three gates in order:
     1. **Deterministic Gate (`run_deterministic`)**: Checks `file_matches`, `line_in_diff`, and `citation_text_in_diff`. Unattributable hallucinations are rejected immediately (`adjusted_confidence <= 0.2`) without calling any second LLM.
     2. **Hindsight Suppression Gate (`_matches_suppression_memory`)**: Matches `file_pattern` + `symbol_name`/tags against recalled `suppression` memories. Matching findings are rejected (`suppressed_by_memory=True`) with the memory citation recorded.
     3. **Selective Skeptic LLM Gate (`_semantic_verify`)**: Only semantic categories (`business_logic`, `security`, `cross_file`) with confidence `< 0.9` escalate to the cheaper verification model (`gemini-2.5-flash` or `qwen/qwen3-32b`).
   - `should_surface()` gates surfacing on `final_verdict == "verified"` and `adjusted_confidence >= CONFIDENCE_THRESHOLD` (`0.55`).
7. **`consolidating memory`**
   - Persists `ChangedFile`, `ReviewRetrievedChunk`, `StaticAnalysisFinding`, `ReviewFinding`, and `VerificationResult`.
   - Calls `memory_engine.retain()` to record the PR review outcome as an `experience` memory item and updates `pull_requests.last_reviewed_sha`.

---

## 5. Hindsight Memory Engine (`backend/app/memory/engine.py`)

CodeSight treats memory as a first-class subsystem with four operations mirrored across Hindsight Cloud (via `hindsight-client`) and CodeSight's local Supabase/PostgreSQL `pgvector` engine:

| Operation | Triggered By | Purpose |
| --- | --- | --- |
| **`create_bank`** | Repo registration / indexing / demo seed | Creates an isolated memory bank (`repo-{owner}-{name}`) with engineering reviewer dispositions (`skepticism`, `literalism`, `empathy`). |
| **`retain`** | 1. Developer feedback (`POST /api/v1/findings/{id}/feedback`)<br>2. Completed PR review (`pipeline.py`)<br>3. Manual entry (`POST /api/v1/memory/retain`) | Stores typed memories: `suppression` (from `false_positive` feedback), `convention` (from `helpful` feedback or manual standards), `world_fact`, and `experience`. |
| **`recall`** | Stage 4 of review pipeline & Memory Studio (`POST /api/v1/memory/recall`) | Multi-signal **TEMPR-style retrieval**: `0.45 * semantic_cosine + 0.25 * lexical_overlap + file_graph (+0.35) + symbol_graph (+0.35) + type_priority + recency_decay + confidence`. |
| **`reflect`** | Stage 4 of review pipeline & Memory Studio (`POST /api/v1/memory/reflect`) | Synthesizes active conventions, suppressions, and past PR experiences into an updated `mental_model_summary` on `memory_banks`. |

Every operation appends an audit row to `memory_events` (`operation`, `provider`, `query_or_payload`, `result_summary`, `hits_count`, `latency_ms`) so engineers can trace exactly what memory shaped each review.

### Continuous Learning Loop

```mermaid
flowchart LR
    PR["PR #101 Reviewed (Stateless / Early)"] -->|Flags intentional mTLS pattern| FP["Engineer clicks 'False Positive' + optional rule"]
    FP -->|POST /api/v1/findings/:id/feedback| Retain["Hindsight retain(type='suppression')"]
    Retain --> Bank["Repository Memory Bank"]
    Bank -->|recall() + reflect() on PR #124| Verifier["Verifier Suppresses Noise & Catches Learned Invariants"]
```

---

## 6. Database & Supabase Architecture

The schema in [20261217000001_initial_schema.sql](file:///c:/Users/Bilva%20Dheeraj/Downloads/CodeSight/supabase/migrations/20261217000001_initial_schema.sql) and ORM models in `backend/app/models/` share an identical relational + vector design:

- **Cross-Dialect Vector Column (`EmbeddingVector` in `backend/app/models/base.py`)**: Automatically compiles to `pgvector` `vector(384)` (with `HNSW` cosine index `vector_cosine_ops`) on Supabase/PostgreSQL, and `JSON` text with pure-Python cosine scoring on SQLite for zero-dependency local dev and unit tests.
- **Core Tables**:
  - `repositories`, `pull_requests`, `reviews`, `changed_files`
  - `code_chunks`, `identifier_document_frequency`, `review_retrieved_chunks`, `static_analysis_findings`
  - `review_findings`, `verification_results`, `developer_feedback`
  - `memory_banks`, `memory_items`, `memory_events`
- **Supabase Security & Views**:
  - Row-Level Security (`ENABLE ROW LEVEL SECURITY`) is enabled on all 14 `public` tables, using `TO authenticated` and `(SELECT auth.uid()) = owner_user_id` (plus `is_demo = TRUE` read access).
  - `v_repository_precision_stats` uses `WITH (security_invoker = true)`.
  - `match_memory_items` uses `SECURITY INVOKER` with `SET search_path = public, extensions`.

---

## 7. Backend API Surface (`/api/v1`)

| Domain | Endpoints | Description |
| --- | --- | --- |
| **Health** | `GET /api/v1/health` | DB dialect, Supabase readiness, Read-only GitHub PAT, Hindsight & active LLM provider status |
| **Repositories** | `POST /api/v1/repositories`, `GET /api/v1/repositories`, `GET /api/v1/repositories/{id}`, `GET /api/v1/repositories/{id}/chunks`, `GET /api/v1/repositories/{id}/pulls`, `POST /api/v1/repositories/{id}/pulls/refresh`, `POST /api/v1/repositories/{id}/index` | PAT-validated repo registration, AST chunk inspection, PR caching/refresh, background indexing |
| **Reviews** | `GET /api/v1/reviews`, `POST /api/v1/reviews/trigger`, `POST /api/v1/reviews/compare`, `GET /api/v1/reviews/{id}/status`, `GET /api/v1/reviews/{id}` | Filterable review listing, single review trigger (`hindsight` or `stateless`), paired Before/After comparison, live polling, full review detail |
| **Findings** | `GET /api/v1/findings/{id}`, `POST /api/v1/findings/{id}/feedback` | Finding inspection & developer feedback that automatically retains rules into Hindsight |
| **Memory** | `GET /api/v1/memory/banks`, `GET /api/v1/memory/items`, `POST /api/v1/memory/retain`, `POST /api/v1/memory/recall`, `POST /api/v1/memory/reflect`, `DELETE /api/v1/memory/items/{id}`, `GET /api/v1/memory/events` | Full Hindsight bank management, manual convention training, live recall/reflect testing, audit log |
| **Analytics** | `GET /api/v1/analytics/overview` | Precision KPIs, verification funnel counts, feedback breakdown, and learning curve series |

---

## 8. Frontend Architecture & Routing (`frontend/src/`)

Built with React 18, TypeScript, React Router v6, Tailwind CSS, and Lucide icons inside a unified sidebar shell (`Layout.tsx`).

| Route | Page Component | Responsibility |
| --- | --- | --- |
| `/` | `OverviewPage` | Executive KPIs, SVG Hindsight Learning Curve chart, active workspaces, 1-click Before/After ablation demo |
| `/repositories` | `RepositoriesPage` | Register GitHub repos (PAT check), select language, monitor live indexing status |
| `/repositories/:repoId` | `RepositoryDetailPage` | Tabbed workspace: Open PRs (SHA-guarded Review / Compare), AST Chunks browser, Repo Memory Bank |
| `/reviews` | `ReviewsPage` | Searchable & mode-filterable table of all PR reviews |
| `/reviews/:reviewId` | `ReviewDetailPage` | Live 7-stage progress tracker, Hindsight reflection panel, stage latencies, surfaced vs. suppressed findings, feedback-to-memory controls |
| `/reviews/compare/:statelessId/:hindsightId` | `ComparePage` | Side-by-side Stateless Baseline vs. Hindsight Memory ablation view |
| `/memory` | `MemoryStudioPage` | Interactive `retain`, `recall`, and `reflect` console + stored memories + live operation audit stream |
| `/analytics` | `AnalyticsPage` | Learning curve trajectory, verification funnel, and feedback distribution |
| `/settings` | `SettingsPage` | Non-negotiable guardrails checklist + live health status for GitHub, Hindsight, Gemini, Groq, and Supabase |

---

## 9. Multi-Provider LLM & Embedding Strategy

- **LLM Providers (`backend/app/llm/client.py`)**:
  - **Gemini**: Uses `google-genai` with native `response_schema` Pydantic structured output (`gemini-2.5-pro` for review, `gemini-2.5-flash` for verification).
  - **Groq**: Uses OpenAI-compatible `/chat/completions` with JSON schema enforcement (`openai/gpt-oss-120b` for review, `qwen/qwen3-32b` for verification).
- **Local Embeddings (`backend/app/rag/embeddings.py`)**:
  - Defaults to local CPU `sentence-transformers/all-MiniLM-L6-v2` (384 dimensions) so source code never leaves the host for indexing.
  - When `CODESIGHT_OFFLINE_EMBEDDINGS=1` (used by `start.py` and `pytest` for sub-second startup) or if the model is unavailable offline, falls back cleanly to a deterministic L2-normalized 384-dim feature-hashing embedder.

---

## 10. Runtime Execution Modes

1. **Single-Command Local Mode (`python start.py`)**
   - Uses `backend/.venv` + SQLite (`codesight_dev.db`) + offline embeddings for instant startup, seeding `acme-fintech/ledger-core` (with PRs #101, #108, #124 and progressive Hindsight memories) on first boot.
2. **Docker Compose (`docker compose up --build`)**
   - Spins up `pgvector/pgvector:pg16` (initialized with `supabase/migrations/20261217000001_initial_schema.sql`), FastAPI + Alembic migrations, and the Vite web server.
3. **Enterprise Supabase Cloud**
   - Apply `supabase/migrations/20261217000001_initial_schema.sql` via `supabase db push` and point `DATABASE_URL` in `.env` to your Supabase Postgres pooler + configure optional `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env`.
