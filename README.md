# CodeSight — Memory-Driven Read-Only Engineering PR Reviewer

CodeSight is an enterprise-grade, read-only pull request review platform powered by **Hindsight Agent Memory** (`retain`, `recall`, `reflect`), **commit-pinned hybrid RAG**, and **deterministic-first verification**.

Instead of repeating generic false positives on every PR, CodeSight learns your team's architectural conventions, domain invariants, and intentional code patterns across reviews.

---

## Core Architecture & Non-Negotiable Guardrails

| Guardrail | Enforcement |
| --- | --- |
| **Read-Only GitHub Access** | `GitHubClient` issues `GET` requests exclusively (`Contents: Read`, `Pull requests: Read`, `Metadata: Read`). |
| **Zero-Write External Policy** | Never writes PR comments, check runs, or commits to GitHub. All findings live in Supabase/PostgreSQL + the CodeSight dashboard. |
| **Hindsight Memory Loop** | Every repository gets an isolated Hindsight bank (`create_bank`). Reviews `recall` & `reflect` past team knowledge; developer feedback (`helpful` / `false_positive`) automatically `retain`s new rules. |
| **Deterministic-First Verification** | Exact diff-line attribution (`file_matches`, `line_in_diff`, `citation_text_in_diff`) + Hindsight suppression matching filter bad findings before any skeptic LLM call. |
| **Multi-Provider LLM** | Supports **Google Gemini** (`gemini-2.5-pro` / `gemini-2.5-flash`) and **Groq** (`openai/gpt-oss-120b` / `qwen/qwen3-32b`). |
| **Supabase Postgres + pgvector** | Full SQL schema, HNSW vector indexes, `SECURITY INVOKER` views/functions, and RLS policies in `supabase/migrations/`. |

---

## 7-Stage Review Pipeline

1. `fetching diff` — Fetch PR diff + head-commit sources (`unidiff` + multi-language Tree-sitter symbols)
2. `static analysis` — Run Semgrep as corroborating signal only
3. `retrieving context` — Commit-pinned hybrid RAG (pgvector cosine + BM25 + AST caller/callee/IDF tiers)
4. `recalling memory` — Hindsight `recall` + `reflect` over the repository's memory bank
5. `llm review` — Single structured LLM review pass (Gemini or Groq)
6. `verifying` — Deterministic citation checks → Hindsight suppression check → selective skeptic LLM
7. `consolidating memory` — Confidence threshold gating + `retain` PR experience into Hindsight

---

## Enterprise Routes & Pages

- `/` — **Executive Overview & Hindsight Learning Curve** (precision trajectory + 1-click Before/After ablation)
- `/repositories` — **Repositories & Knowledge Indexing**
- `/repositories/:repoId` — **Repository Workspace** (Open PRs, AST Chunks, Repo Memory Bank)
- `/reviews` — **Reviews Explorer**
- `/reviews/:reviewId` — **Deep Review Inspector** (live 7-stage progress, memory reflection, surfaced vs suppressed findings, feedback-to-memory training)
- `/reviews/compare/:statelessId/:hindsightId` — **Before / After Memory Ablation View**
- `/memory` — **Hindsight Memory Studio** (`retain`, `recall`, `reflect`, and audit event stream)
- `/analytics` — **Precision & Verification Funnel Analytics**
- `/settings` — **Enterprise Guardrails & Integrations**

---

## Quick Start

### Single Command (Frontend + Backend together)

From the `CodeSight` root directory, run **one command** to launch both the FastAPI backend (`http://localhost:8000`) and the React/Vite dashboard (`http://localhost:5173`):

```bash
python start.py
```

- **Dashboard:** http://localhost:5173
- **API Docs (Swagger):** http://localhost:8000/docs
- **Health Check:** http://localhost:8000/api/v1/health

On first startup (with `DEMO_SEED_ON_STARTUP=true`), CodeSight seeds a realistic enterprise FinTech repository (`acme-fintech/ledger-core`) with progressive Hindsight memories so you can immediately explore the learning curve and run a live Before/After Memory Comparison.

### First-Time Backend Environment Setup (if `.venv` is not created yet)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cd ..
python start.py
```

### Supabase / Docker Compose (Single Command with Postgres + pgvector)

Copy `.env.example` to `.env`, configure `DATABASE_URL` (your Supabase Postgres connection string or local Docker `pgvector`), `GITHUB_TOKEN`, `HINDSIGHT_API_KEY`, and `GEMINI_API_KEY` or `GROQ_API_KEY`.

Apply Supabase migration:
```bash
supabase db push
```
Or launch the full local stack with Docker Compose:
```bash
docker compose up --build
```
