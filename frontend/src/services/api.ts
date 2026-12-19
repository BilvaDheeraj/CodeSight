import type {
  AnalyticsOverview,
  CodeChunk,
  Feedback,
  FeedbackVerdict,
  HealthStatus,
  MemoryBank,
  MemoryEvent,
  MemoryItem,
  MemoryMode,
  MemoryType,
  PullRequest,
  RecalledMemory,
  Repository,
  ReviewDetail,
  ReviewListItem,
  ReviewStatusOut,
} from "../types";

const API_BASE: string =
  (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  detail: string;
  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...init,
    });
  } catch {
    throw new ApiError(
      0,
      `Cannot reach CodeSight API at ${API_BASE}. Make sure the FastAPI backend is running.`
    );
  }

  if (!resp.ok) {
    let detail = `${resp.status} ${resp.statusText}`;
    try {
      const body = await resp.json();
      if (body && typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body?.detail)) detail = JSON.stringify(body.detail);
    } catch {
      /* ignore non-json error */
    }
    throw new ApiError(resp.status, detail);
  }

  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}

export const api = {
  apiBase: API_BASE,

  health: () => request<HealthStatus>("/api/v1/health"),

  // Repositories
  listRepositories: () => request<Repository[]>("/api/v1/repositories"),
  getRepository: (id: number) => request<Repository>(`/api/v1/repositories/${id}`),
  addRepository: (url: string, language = "python") =>
    request<Repository>("/api/v1/repositories", {
      method: "POST",
      body: JSON.stringify({ url, language }),
    }),
  indexRepository: (id: number) =>
    request<{ repository_id: number; status: string }>(
      `/api/v1/repositories/${id}/index`,
      { method: "POST" }
    ),
  listChunks: (id: number) => request<CodeChunk[]>(`/api/v1/repositories/${id}/chunks`),
  listPulls: (id: number) => request<PullRequest[]>(`/api/v1/repositories/${id}/pulls`),
  refreshPulls: (id: number) =>
    request<PullRequest[]>(`/api/v1/repositories/${id}/pulls/refresh`, { method: "POST" }),

  // Reviews
  listReviews: (params?: { repository_id?: number; status?: string; memory_mode?: string }) => {
    const qs = new URLSearchParams();
    if (params?.repository_id) qs.set("repository_id", String(params.repository_id));
    if (params?.status) qs.set("status", params.status);
    if (params?.memory_mode) qs.set("memory_mode", params.memory_mode);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<ReviewListItem[]>(`/api/v1/reviews${suffix}`);
  },
  triggerReview: (
    repository_id: number,
    pr_number: number,
    opts?: { force?: boolean; memory_mode?: MemoryMode; llm_provider?: string }
  ) =>
    request<{ review_id: number; status: string; memory_mode: MemoryMode; message: string }>(
      "/api/v1/reviews/trigger",
      {
        method: "POST",
        body: JSON.stringify({
          repository_id,
          pr_number,
          force: opts?.force ?? false,
          memory_mode: opts?.memory_mode ?? "hindsight",
          llm_provider: opts?.llm_provider ?? "gemini",
        }),
      }
    ),
  compareReviews: (repository_id: number, pr_number: number) =>
    request<{ hindsight_review_id: number; stateless_review_id: number; message: string }>(
      "/api/v1/reviews/compare",
      {
        method: "POST",
        body: JSON.stringify({ repository_id, pr_number }),
      }
    ),
  reviewStatus: (reviewId: number) =>
    request<ReviewStatusOut>(`/api/v1/reviews/${reviewId}/status`),
  reviewDetail: (reviewId: number) =>
    request<ReviewDetail>(`/api/v1/reviews/${reviewId}`),

  // Findings & Feedback -> Retain
  submitFeedback: (
    findingId: number,
    verdict: FeedbackVerdict,
    comment?: string,
    rule_extracted?: string
  ) =>
    request<Feedback>(`/api/v1/findings/${findingId}/feedback`, {
      method: "POST",
      body: JSON.stringify({
        verdict,
        comment: comment ?? null,
        rule_extracted: rule_extracted ?? null,
      }),
    }),

  // Hindsight Memory Studio
  listMemoryBanks: () => request<MemoryBank[]>("/api/v1/memory/banks"),
  listMemoryItems: (bank_id?: string, memory_type?: string) => {
    const qs = new URLSearchParams();
    if (bank_id) qs.set("bank_id", bank_id);
    if (memory_type) qs.set("memory_type", memory_type);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<MemoryItem[]>(`/api/v1/memory/items${suffix}`);
  },
  retainMemory: (payload: {
    bank_id: string;
    memory_type: MemoryType;
    title: string;
    content: string;
    file_pattern?: string;
    symbol_name?: string;
    tags?: string[];
  }) =>
    request<MemoryItem>("/api/v1/memory/retain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  recallMemory: (payload: { bank_id: string; query: string; changed_files?: string[] }) =>
    request<{ bank_id: string; provider: string; latency_ms: number; memories: RecalledMemory[] }>(
      "/api/v1/memory/recall",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  reflectMemory: (payload: { bank_id: string; query: string; changed_files?: string[] }) =>
    request<{
      bank_id: string;
      provider: string;
      latency_ms: number;
      summary: string;
      conventions: string[];
      suppression_rules: string[];
    }>("/api/v1/memory/reflect", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteMemoryItem: (id: number) =>
    request<void>(`/api/v1/memory/items/${id}`, { method: "DELETE" }),
  listMemoryEvents: (bank_id?: string) =>
    request<MemoryEvent[]>(
      `/api/v1/memory/events${bank_id ? `?bank_id=${encodeURIComponent(bank_id)}` : ""}`
    ),

  // Analytics
  analyticsOverview: () => request<AnalyticsOverview>("/api/v1/analytics/overview"),
};
