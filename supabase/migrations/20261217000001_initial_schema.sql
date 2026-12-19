-- =============================================================================
-- CodeSight Enterprise Schema — Supabase Postgres + pgvector
-- Compatible with both Supabase Cloud/CLI and standalone pgvector/pg16.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- ---------------------------------------------------------------------------
-- 1. Repositories (source-of-truth registry; read-only GitHub PAT)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.repositories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_user_id UUID NULL,
    owner VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    full_name VARCHAR(512) NOT NULL UNIQUE,
    url VARCHAR(1024) NOT NULL,
    default_branch VARCHAR(255) NULL,
    language VARCHAR(64) NOT NULL DEFAULT 'python',
    indexing_status VARCHAR(32) NOT NULL DEFAULT 'not_started',
    indexed_at TIMESTAMPTZ NULL,
    last_indexed_sha VARCHAR(64) NULL,
    indexing_error TEXT NULL,
    hindsight_bank_id VARCHAR(128) NOT NULL,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_repositories_full_name ON public.repositories (full_name);
CREATE INDEX IF NOT EXISTS ix_repositories_owner_user ON public.repositories (owner_user_id);

-- ---------------------------------------------------------------------------
-- 2. Pull Requests (cached PR state + commit deduplication guard)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pull_requests (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id BIGINT NOT NULL REFERENCES public.repositories(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    title VARCHAR(1024) NOT NULL,
    description TEXT NULL,
    author VARCHAR(255) NULL,
    state VARCHAR(32) NOT NULL DEFAULT 'open',
    html_url VARCHAR(1024) NOT NULL,
    head_sha VARCHAR(64) NOT NULL,
    base_sha VARCHAR(64) NULL,
    base_ref VARCHAR(255) NULL,
    github_updated_at TIMESTAMPTZ NULL,
    additions INTEGER NOT NULL DEFAULT 0,
    deletions INTEGER NOT NULL DEFAULT 0,
    changed_files INTEGER NOT NULL DEFAULT 0,
    last_reviewed_sha VARCHAR(64) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_pr_repo_number UNIQUE (repository_id, number)
);

CREATE INDEX IF NOT EXISTS ix_pull_requests_repo_state ON public.pull_requests (repository_id, state);

-- ---------------------------------------------------------------------------
-- 3. Reviews (on-demand execution runs with 7-stage latency telemetry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pull_request_id BIGINT NOT NULL REFERENCES public.pull_requests(id) ON DELETE CASCADE,
    head_sha VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    stage VARCHAR(128) NULL,
    memory_mode VARCHAR(32) NOT NULL DEFAULT 'hindsight',
    llm_provider VARCHAR(32) NOT NULL DEFAULT 'gemini',
    summary TEXT NULL,
    error TEXT NULL,
    finding_count INTEGER NOT NULL DEFAULT 0,
    suppressed_by_memory_count INTEGER NOT NULL DEFAULT 0,
    memory_hits_used INTEGER NOT NULL DEFAULT 0,
    memory_reflection TEXT NULL,
    started_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL,
    fetching_diff_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    static_analysis_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    retrieval_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    memory_recall_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    llm_review_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    verification_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    persistence_latency DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_reviews_pr_created ON public.reviews (pull_request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_reviews_status ON public.reviews (status);

-- ---------------------------------------------------------------------------
-- 4. Changed Files, Code Chunks, Identifier DF (commit-pinned RAG)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.changed_files (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    review_id BIGINT NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
    filename VARCHAR(1024) NOT NULL,
    previous_filename VARCHAR(1024) NULL,
    status VARCHAR(32) NOT NULL,
    language VARCHAR(64) NULL,
    additions INTEGER NOT NULL DEFAULT 0,
    deletions INTEGER NOT NULL DEFAULT 0,
    patch TEXT NULL,
    added_line_ranges JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS ix_changed_files_review ON public.changed_files (review_id);

CREATE TABLE IF NOT EXISTS public.code_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id BIGINT NOT NULL REFERENCES public.repositories(id) ON DELETE CASCADE,
    commit_sha VARCHAR(64) NULL,
    file_path VARCHAR(1024) NOT NULL,
    symbol_name VARCHAR(512) NULL,
    chunk_type VARCHAR(32) NOT NULL,
    start_line INTEGER NOT NULL,
    end_line INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    is_test BOOLEAN NOT NULL DEFAULT FALSE,
    embedding vector(384) NOT NULL,
    indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_code_chunks_repo_commit ON public.code_chunks (repository_id, commit_sha);
CREATE INDEX IF NOT EXISTS ix_code_chunks_repo_file ON public.code_chunks (repository_id, file_path);
CREATE INDEX IF NOT EXISTS ix_code_chunks_repo_hash ON public.code_chunks (repository_id, content_hash);
CREATE INDEX IF NOT EXISTS ix_code_chunks_embedding_hnsw ON public.code_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.identifier_document_frequency (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    repository_id BIGINT NOT NULL REFERENCES public.repositories(id) ON DELETE CASCADE,
    commit_sha VARCHAR(64) NOT NULL,
    identifier VARCHAR(255) NOT NULL,
    document_frequency INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_idf_repo_commit_ident
    ON public.identifier_document_frequency (repository_id, commit_sha, identifier);

CREATE TABLE IF NOT EXISTS public.review_retrieved_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    review_id BIGINT NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    file_path VARCHAR(1024) NOT NULL,
    symbol_name VARCHAR(512) NULL,
    chunk_type VARCHAR(32) NOT NULL,
    start_line INTEGER NOT NULL,
    end_line INTEGER NOT NULL,
    content TEXT NOT NULL,
    is_test BOOLEAN NOT NULL DEFAULT FALSE,
    is_validation BOOLEAN NOT NULL DEFAULT FALSE,
    distance DOUBLE PRECISION NOT NULL,
    commit_sha VARCHAR(64) NULL,
    retrieval_reasons JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS ix_review_retrieved_chunks_review ON public.review_retrieved_chunks (review_id);

CREATE TABLE IF NOT EXISTS public.static_analysis_findings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    review_id BIGINT NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
    tool VARCHAR(64) NOT NULL DEFAULT 'semgrep',
    rule_id VARCHAR(255) NOT NULL,
    file_path VARCHAR(1024) NOT NULL,
    start_line INTEGER NOT NULL,
    end_line INTEGER NOT NULL,
    severity VARCHAR(32) NULL,
    message TEXT NULL,
    raw JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS ix_static_findings_review ON public.static_analysis_findings (review_id);

-- ---------------------------------------------------------------------------
-- 5. Review Findings, Deterministic+Skeptic Verification, Feedback
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_findings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    review_id BIGINT NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
    file VARCHAR(1024) NOT NULL,
    start_line INTEGER NOT NULL,
    end_line INTEGER NOT NULL,
    severity VARCHAR(32) NOT NULL,
    category VARCHAR(64) NOT NULL,
    title VARCHAR(512) NOT NULL,
    description TEXT NOT NULL,
    changed_identifier VARCHAR(512) NULL,
    changed_code TEXT NULL,
    what_changed TEXT NULL,
    why_it_matters TEXT NULL,
    evidence TEXT NULL,
    suggested_fix TEXT NULL,
    confidence DOUBLE PRECISION NULL,
    verdict VARCHAR(32) NOT NULL DEFAULT 'uncertain',
    adjusted_confidence DOUBLE PRECISION NULL,
    surfaced BOOLEAN NOT NULL DEFAULT TRUE,
    suppressed_by_memory BOOLEAN NOT NULL DEFAULT FALSE,
    memory_citation TEXT NULL,
    github_url VARCHAR(2048) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_review_findings_review_surfaced ON public.review_findings (review_id, surfaced);

CREATE TABLE IF NOT EXISTS public.verification_results (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    review_finding_id BIGINT NOT NULL UNIQUE REFERENCES public.review_findings(id) ON DELETE CASCADE,
    passed_deterministic BOOLEAN NOT NULL,
    deterministic_checks JSONB NOT NULL DEFAULT '{}'::jsonb,
    escalated BOOLEAN NOT NULL DEFAULT FALSE,
    llm_verified BOOLEAN NULL,
    llm_reasoning TEXT NULL,
    final_verdict VARCHAR(32) NOT NULL,
    adjusted_confidence DOUBLE PRECISION NULL,
    failure_reason TEXT NULL
);

CREATE TABLE IF NOT EXISTS public.developer_feedback (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    review_finding_id BIGINT NOT NULL REFERENCES public.review_findings(id) ON DELETE CASCADE,
    verdict VARCHAR(32) NOT NULL,
    comment TEXT NULL,
    rule_extracted TEXT NULL,
    reviewer VARCHAR(255) NULL,
    retained_in_hindsight BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_dev_feedback_finding ON public.developer_feedback (review_finding_id);

-- ---------------------------------------------------------------------------
-- 6. Hindsight Memory Layer (Banks, Items, Audit Events)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.memory_banks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bank_id VARCHAR(128) NOT NULL UNIQUE,
    repository_id BIGINT NULL REFERENCES public.repositories(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    mission TEXT NOT NULL,
    skepticism DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    literalism DOUBLE PRECISION NOT NULL DEFAULT 0.80,
    empathy DOUBLE PRECISION NOT NULL DEFAULT 0.60,
    mental_model_summary TEXT NULL,
    last_reflected_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.memory_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bank_id VARCHAR(128) NOT NULL REFERENCES public.memory_banks(bank_id) ON DELETE CASCADE,
    memory_type VARCHAR(32) NOT NULL DEFAULT 'experience', -- world_fact | experience | convention | suppression
    title VARCHAR(512) NOT NULL,
    content TEXT NOT NULL,
    context VARCHAR(255) NULL,
    source_type VARCHAR(64) NOT NULL DEFAULT 'feedback', -- feedback | review | manual_convention | seed
    source_pr_number INTEGER NULL,
    file_pattern VARCHAR(512) NULL,
    symbol_name VARCHAR(255) NULL,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    entities JSONB NOT NULL DEFAULT '[]'::jsonb,
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.85,
    recall_count INTEGER NOT NULL DEFAULT 0,
    last_recalled_at TIMESTAMPTZ NULL,
    embedding vector(384) NULL,
    hindsight_external_id VARCHAR(255) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_memory_items_bank_type ON public.memory_items (bank_id, memory_type);
CREATE INDEX IF NOT EXISTS ix_memory_items_tags ON public.memory_items USING gin (tags);
CREATE INDEX IF NOT EXISTS ix_memory_items_embedding_hnsw ON public.memory_items USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.memory_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bank_id VARCHAR(128) NOT NULL,
    review_id BIGINT NULL REFERENCES public.reviews(id) ON DELETE SET NULL,
    operation VARCHAR(32) NOT NULL, -- create_bank | retain | recall | reflect
    provider VARCHAR(32) NOT NULL DEFAULT 'local_pgvector', -- hindsight_cloud | local_pgvector
    query_or_payload TEXT NOT NULL,
    result_summary TEXT NULL,
    hits_count INTEGER NOT NULL DEFAULT 0,
    latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_memory_events_bank_created ON public.memory_events (bank_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 7. Security-Invoker Views & Vector Search Functions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_repository_precision_stats
WITH (security_invoker = true) AS
SELECT
    r.id AS repository_id,
    r.full_name,
    COUNT(DISTINCT rev.id) AS total_reviews,
    COUNT(rf.id) FILTER (WHERE rf.surfaced) AS surfaced_findings,
    COUNT(rf.id) FILTER (WHERE rf.suppressed_by_memory) AS memory_suppressed_findings,
    COUNT(df.id) FILTER (WHERE df.verdict = 'helpful') AS helpful_count,
    COUNT(df.id) FILTER (WHERE df.verdict = 'false_positive') AS false_positive_count
FROM public.repositories r
LEFT JOIN public.pull_requests pr ON pr.repository_id = r.id
LEFT JOIN public.reviews rev ON rev.pull_request_id = pr.id
LEFT JOIN public.review_findings rf ON rf.review_id = rev.id
LEFT JOIN public.developer_feedback df ON df.review_finding_id = rf.id
GROUP BY r.id, r.full_name;

CREATE OR REPLACE FUNCTION public.match_memory_items(
    p_bank_id VARCHAR,
    p_query_embedding vector(384),
    p_match_count INTEGER DEFAULT 6
)
RETURNS TABLE (
    id BIGINT,
    bank_id VARCHAR,
    memory_type VARCHAR,
    title VARCHAR,
    content TEXT,
    file_pattern VARCHAR,
    symbol_name VARCHAR,
    tags JSONB,
    confidence DOUBLE PRECISION,
    distance DOUBLE PRECISION
)
LANGUAGE SQL
SECURITY INVOKER
SET search_path = public, extensions
AS $$
    SELECT
        m.id,
        m.bank_id,
        m.memory_type,
        m.title,
        m.content,
        m.file_pattern,
        m.symbol_name,
        m.tags,
        m.confidence,
        (m.embedding <=> p_query_embedding)::DOUBLE PRECISION AS distance
    FROM public.memory_items m
    WHERE m.bank_id = p_bank_id
      AND m.embedding IS NOT NULL
    ORDER BY m.embedding <=> p_query_embedding
    LIMIT p_match_count;
$$;

-- ---------------------------------------------------------------------------
-- 8. Row-Level Security (RLS) for Supabase Data API Exposure
--    Uses TO authenticated + owner_user_id checks (never deprecated auth.role()).
-- ---------------------------------------------------------------------------
ALTER TABLE public.repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pull_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.changed_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identifier_document_frequency ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_retrieved_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.static_analysis_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.developer_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repositories' AND policyname = 'repositories_select_owner_or_demo'
    ) THEN
        CREATE POLICY repositories_select_owner_or_demo ON public.repositories
            FOR SELECT TO authenticated
            USING (is_demo = TRUE OR owner_user_id = (SELECT auth.uid()) OR owner_user_id IS NULL);

        CREATE POLICY repositories_insert_owner ON public.repositories
            FOR INSERT TO authenticated
            WITH CHECK (owner_user_id = (SELECT auth.uid()) OR owner_user_id IS NULL);

        CREATE POLICY repositories_update_owner ON public.repositories
            FOR UPDATE TO authenticated
            USING (owner_user_id = (SELECT auth.uid()) OR owner_user_id IS NULL)
            WITH CHECK (owner_user_id = (SELECT auth.uid()) OR owner_user_id IS NULL);

        CREATE POLICY repositories_delete_owner ON public.repositories
            FOR DELETE TO authenticated
            USING (owner_user_id = (SELECT auth.uid()));
    END IF;
END $$;
