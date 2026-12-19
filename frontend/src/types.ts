export type IndexingStatus = "not_started" | "indexing" | "indexed" | "failed";
export type ReviewStatus = "queued" | "running" | "done" | "failed";
export type MemoryMode = "hindsight" | "stateless";
export type Severity = "info" | "low" | "medium" | "high" | "critical";
export type FeedbackVerdict = "helpful" | "not_helpful" | "false_positive";
export type MemoryType = "world_fact" | "experience" | "convention" | "suppression";

export interface HealthStatus {
  status: string;
  service: string;
  database: {
    connected: boolean;
    dialect: string;
    supabase_configured: boolean;
  };
  github: {
    read_only: boolean;
    token_configured: boolean;
    api_base: string;
  };
  hindsight: {
    enabled: boolean;
    base_url: string;
    cloud_api_key_configured: boolean;
    fallback_engine: string;
  };
  llm: {
    active_provider: string;
    configured_provider: string;
    gemini_configured: boolean;
    groq_configured: boolean;
    confidence_threshold: number;
    retrieval_top_k: number;
  };
}

export interface Repository {
  id: number;
  owner: string;
  name: string;
  full_name: string;
  url: string;
  default_branch: string | null;
  language: string;
  indexing_status: IndexingStatus;
  indexed_at: string | null;
  last_indexed_sha: string | null;
  indexing_error: string | null;
  hindsight_bank_id: string;
  is_demo: boolean;
  created_at: string;
}

export interface CodeChunk {
  id: number;
  file_path: string;
  symbol_name: string | null;
  chunk_type: string;
  start_line: int;
  end_line: int;
  is_test: boolean;
  commit_sha: string | null;
  content: string;
}

export interface PullRequest {
  id: number;
  number: number;
  title: string;
  description: string | null;
  author: string | null;
  state: string;
  html_url: string;
  head_sha: string;
  base_sha: string | null;
  updated_at: string | null;
  additions: number;
  deletions: number;
  changed_files: number;
  last_reviewed_sha: string | null;
  up_to_date: boolean;
  latest_review_id: number | null;
  latest_review_status: ReviewStatus | null;
}

export interface ReviewListItem {
  id: number;
  pull_request_id: number;
  pr_number: number;
  pr_title: string;
  repository_id: number;
  repository_full_name: string;
  head_sha: string;
  status: ReviewStatus;
  stage: string | null;
  memory_mode: MemoryMode;
  llm_provider: string;
  finding_count: number;
  suppressed_by_memory_count: number;
  memory_hits_used: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface VerificationResult {
  passed_deterministic: boolean;
  deterministic_checks: Record<string, unknown> | null;
  escalated: boolean;
  llm_verified: boolean | null;
  llm_reasoning: string | null;
  final_verdict: string;
  adjusted_confidence: number | null;
  failure_reason: string | null;
}

export interface Feedback {
  id: number;
  review_finding_id: number;
  verdict: FeedbackVerdict;
  comment: string | null;
  rule_extracted: string | null;
  reviewer: string | null;
  retained_in_hindsight: boolean;
  created_at: string;
}

export interface ReviewFinding {
  id: number;
  file: string;
  start_line: number;
  end_line: number;
  severity: Severity;
  category: string;
  title: string;
  description: string;
  changed_identifier: string | null;
  changed_code: string | null;
  what_changed: string | null;
  why_it_matters: string | null;
  evidence: string | null;
  suggested_fix: string | null;
  confidence: number | null;
  verdict: string;
  adjusted_confidence: number | null;
  surfaced: boolean;
  suppressed_by_memory: boolean;
  memory_citation: string | null;
  github_url: string | null;
  surface_reason: string | null;
  verification: VerificationResult | null;
  feedback: Feedback[];
}

export interface ChangedFile {
  filename: string;
  status: string;
  language: string | null;
  additions: number;
  deletions: number;
  patch: string | null;
}

export interface RetrievedChunk {
  rank: number;
  file_path: string;
  symbol_name: string | null;
  chunk_type: string;
  start_line: number;
  end_line: number;
  content: string;
  is_test: boolean;
  is_validation: boolean;
  distance: number;
  commit_sha: string | null;
  retrieval_reasons: string[];
}

export interface MemoryEvent {
  id: number;
  bank_id: string;
  review_id: number | null;
  operation: string;
  provider: string;
  query_or_payload: string;
  result_summary: string | null;
  hits_count: number;
  latency_ms: number;
  created_at: string;
}

export interface ReviewHistoryItem {
  id: number;
  head_sha: string;
  status: ReviewStatus;
  memory_mode: MemoryMode;
  finding_count: number;
  suppressed_by_memory_count: number;
  created_at: string;
  completed_at: string | null;
}

export interface ReviewStatusOut {
  id: number;
  status: ReviewStatus;
  stage: string | null;
  memory_mode: MemoryMode;
  head_sha: string;
  finding_count: number;
  suppressed_by_memory_count: number;
  memory_hits_used: number;
  started_at: string | null;
  completed_at: string | null;
  fetching_diff_latency: number;
  static_analysis_latency: number;
  retrieval_latency: number;
  memory_recall_latency: number;
  llm_review_latency: number;
  verification_latency: number;
  persistence_latency: number;
  error: string | null;
}

export interface ReviewDetail extends ReviewStatusOut {
  pull_request_id: number;
  repository_id: number;
  repository_full_name: string;
  pr_number: number;
  pr_title: string;
  pr_html_url: string;
  llm_provider: string;
  summary: string | null;
  memory_reflection: string | null;
  created_at: string;
  findings: ReviewFinding[];
  changed_files: ChangedFile[];
  retrieved_chunks: RetrievedChunk[] | null;
  memory_events: MemoryEvent[];
  history: ReviewHistoryItem[];
}

export interface MemoryBank {
  id: number;
  bank_id: string;
  repository_id: number | null;
  name: string;
  mission: string;
  skepticism: number;
  literalism: number;
  empathy: number;
  mental_model_summary: string | null;
  last_reflected_at: string | null;
  created_at: string;
}

export interface MemoryItem {
  id: number;
  bank_id: string;
  memory_type: MemoryType;
  title: string;
  content: string;
  context: string | null;
  source_type: string;
  source_pr_number: number | null;
  file_pattern: string | null;
  symbol_name: string | null;
  tags: string[];
  confidence: number;
  recall_count: number;
  last_recalled_at: string | null;
  created_at: string;
}

export interface RecalledMemory {
  id: number;
  bank_id: string;
  memory_type: MemoryType;
  title: string;
  content: string;
  file_pattern: string | null;
  symbol_name: string | null;
  tags: string[];
  confidence: number;
  score: number;
  match_reasons: string[];
  source_pr_number: number | null;
}

export interface AnalyticsOverview {
  kpis: {
    repositories: number;
    reviews_completed: number;
    surfaced_findings: number;
    memory_suppressed_findings: number;
    memories_retained: number;
    memory_banks: number;
    precision_rate: number;
    avg_review_latency_s: number;
  };
  feedback_breakdown: {
    helpful: number;
    false_positive: number;
    not_helpful: number;
  };
  verification_breakdown: {
    total_checked: number;
    deterministic_rejected: number;
    memory_suppressed: number;
    llm_escalated: number;
  };
  learning_curve: Array<{
    step: number;
    review_id: number;
    label: string;
    memory_mode: MemoryMode;
    memory_hits: number;
    surfaced_findings: number;
    suppressed_noise: number;
    precision_score: number;
  }>;
}

type int = number;
