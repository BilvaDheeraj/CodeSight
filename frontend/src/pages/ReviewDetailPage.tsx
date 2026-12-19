import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  FileCode2,
  Loader2,
} from "lucide-react";
import { api, ApiError } from "../services/api";
import type { ReviewDetail, ReviewStatusOut } from "../types";
import { fmtDuration, shortSha, StatusPill } from "../components/Badges";
import FindingCard from "../components/FindingCard";
import { EASE_OUT_EXPO, PageShell, SpotlightCard } from "../components/MotionPrimitives";

const STAGES = [
  "fetching diff",
  "static analysis",
  "retrieving context",
  "recalling memory",
  "llm review",
  "verifying",
  "consolidating memory",
];

export default function ReviewDetailPage() {
  const { reviewId } = useParams();
  const id = Number(reviewId);
  const [status, setStatus] = useState<ReviewStatusOut | null>(null);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [findingTab, setFindingTab] = useState<"surfaced" | "filtered">("surfaced");
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current != null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const refreshDetail = useCallback(async () => {
    setDetail(await api.reviewDetail(id));
  }, [id]);

  const tick = useCallback(async () => {
    try {
      const s = await api.reviewStatus(id);
      setStatus(s);
      if (s.status === "done") {
        stopPolling();
        await refreshDetail();
      } else if (s.status === "failed") {
        stopPolling();
      }
    } catch (e) {
      stopPolling();
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  }, [id, refreshDetail]);

  useEffect(() => {
    if (!Number.isFinite(id)) {
      setErr("Invalid review id");
      return;
    }
    tick();
    pollRef.current = window.setInterval(tick, 1200);
    return stopPolling;
  }, [id, tick]);

  const running = status && (status.status === "queued" || status.status === "running");
  const currentStageIdx = status?.stage ? STAGES.indexOf(status.stage) : -1;

  const surfacedFindings = detail?.findings.filter((f) => f.surfaced) ?? [];
  const filteredFindings = detail?.findings.filter((f) => !f.surfaced) ?? [];
  const visibleFindings = findingTab === "surfaced" ? surfacedFindings : filteredFindings;

  return (
    <PageShell className="space-y-6">
      <Link
        to="/reviews"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-white transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to reviews
      </Link>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      {running && status && (
        <SpotlightCard accent="indigo" stripe className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
              <Loader2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 animate-spin" />
              Executing 7-Stage Pipeline · Review #{id} ({status.memory_mode})
            </h1>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {shortSha(status.head_sha)}
            </span>
          </div>

          <div className="h-2 rounded-full bg-indigo-100 dark:bg-slate-900 overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500"
              initial={{ width: "8%" }}
              animate={{
                width: `${Math.max(12, ((Math.max(currentStageIdx, 0) + 1) / STAGES.length) * 100)}%`,
              }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {STAGES.map((stage, idx) => {
              const done = currentStageIdx > idx;
              const active = currentStageIdx === idx;
              return (
                <div
                  key={stage}
                  className={`px-3 py-2.5 rounded-xl border text-xs flex items-center gap-2 transition-colors ${
                    done
                      ? "bg-emerald-100/90 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300"
                      : active
                      ? "bg-indigo-100 border-indigo-400 text-indigo-900 dark:bg-indigo-500/20 dark:border-indigo-400/50 dark:text-indigo-200 shadow-sm"
                      : "bg-white/75 border-slate-200 text-slate-500 dark:bg-slate-950/70 dark:border-white/[0.06]"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : active ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                  )}
                  <span className="capitalize truncate font-medium">{stage}</span>
                </div>
              );
            })}
          </div>
        </SpotlightCard>
      )}

      {status?.status === "failed" && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 p-5">
          <h2 className="text-base font-bold text-rose-800 dark:text-rose-300">
            Review #{id} Failed
          </h2>
          <p className="text-sm text-rose-700 dark:text-rose-200 mt-1">{status.error}</p>
        </div>
      )}

      {detail && detail.status === "done" && (
        <>
          <SpotlightCard accent="indigo" stripe className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-indigo-600 dark:text-indigo-400">
                  <span>{detail.repository_full_name}</span>
                  <span>#{detail.pr_number}</span>
                  <span>·</span>
                  <span>{shortSha(detail.head_sha)}</span>
                  <StatusPill status={detail.status} />
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
                  {detail.pr_title}
                </h1>
              </div>
              <a
                href={detail.pr_html_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 self-start transition-colors"
              >
                Open PR on GitHub <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {detail.summary || "No summary generated."}
            </p>

            {detail.memory_reflection && (
              <div className="rounded-xl bg-indigo-50/90 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-400/30 p-4">
                <div className="text-xs font-mono font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-2 mb-1.5">
                  <Brain className="w-4 h-4" />
                  Hindsight Memory Reflection ({detail.memory_hits_used} memories recalled)
                </div>
                <p className="text-xs text-indigo-950 dark:text-indigo-100 leading-relaxed">
                  {detail.memory_reflection}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-1">
              {[
                ["Diff", detail.fetching_diff_latency],
                ["Semgrep", detail.static_analysis_latency],
                ["RAG", detail.retrieval_latency],
                ["Hindsight", detail.memory_recall_latency],
                ["LLM", detail.llm_review_latency],
                ["Verify", detail.verification_latency],
                ["Total", Number.parseFloat(fmtDuration(detail.started_at, detail.completed_at)) || 0],
              ].map(([label, secs]) => (
                <div
                  key={label as string}
                  className="rounded-xl bg-white/85 dark:bg-slate-950/75 border border-indigo-100 dark:border-white/[0.07] px-3 py-2.5 text-xs"
                >
                  <div className="text-slate-500 flex items-center gap-1 text-[11px]">
                    <Clock className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />{" "}
                    {label as string}
                  </div>
                  <div className="font-mono text-slate-900 dark:text-slate-100 font-bold mt-0.5 tabular-nums">
                    {Number(secs).toFixed(2)}s
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>

          <div className="space-y-4">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-950/90 border border-indigo-200/80 dark:border-white/10">
              {(
                [
                  { id: "surfaced", label: `Surfaced Findings (${surfacedFindings.length})` },
                  { id: "filtered", label: `Suppressed / Filtered (${filteredFindings.length})` },
                ] as const
              ).map((tabItem) => {
                const active = findingTab === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setFindingTab(tabItem.id)}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? "text-white"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="review-findings-tab"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className={`absolute inset-0 rounded-lg shadow-sm ${
                          tabItem.id === "filtered"
                            ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                            : "bg-gradient-to-r from-indigo-600 to-cyan-500"
                        }`}
                      />
                    )}
                    <span className="relative z-10">{tabItem.label}</span>
                  </button>
                );
              })}
            </div>

            {visibleFindings.length === 0 ? (
              <div className="rounded-2xl bg-white/75 dark:bg-slate-900/50 border border-indigo-100 dark:border-white/[0.07] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No findings in this view.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleFindings.map((f) => (
                  <FindingCard key={f.id} finding={f} onFeedbackSaved={refreshDetail} />
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SpotlightCard accent="cyan" className="p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <FileCode2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                Changed Files ({detail.changed_files.length})
              </h2>
              <div className="space-y-2.5">
                {detail.changed_files.map((cf) => {
                  const isOpen = openFile === cf.filename;
                  return (
                    <div
                      key={cf.filename}
                      className="bg-white/85 dark:bg-slate-950/75 border border-indigo-100 dark:border-white/[0.07] rounded-xl overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFile(isOpen ? null : cf.filename)}
                        className="w-full flex items-center justify-between text-xs px-3.5 py-2.5 font-mono hover:bg-indigo-50/50 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                          {cf.filename}
                        </span>
                        <span className="shrink-0 ml-2 flex items-center gap-2">
                          <span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              +{cf.additions}
                            </span>{" "}
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              -{cf.deletions}
                            </span>
                          </span>
                          {cf.patch && (
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          )}
                        </span>
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && cf.patch && (
                          <motion.pre
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="border-t border-indigo-100 dark:border-white/[0.06] bg-slate-900 dark:bg-[#03060f] p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto"
                          >
                            {cf.patch}
                          </motion.pre>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </SpotlightCard>

            <SpotlightCard accent="indigo" className="p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <Brain className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Hindsight Memory Operations ({detail.memory_events.length})
              </h2>
              {detail.memory_events.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No memory operations recorded (stateless baseline run).
                </p>
              ) : (
                <div className="space-y-2.5">
                  {detail.memory_events.map((ev) => (
                    <div
                      key={ev.id}
                      className="text-xs bg-white/85 dark:bg-slate-950/75 border border-indigo-100 dark:border-white/[0.07] rounded-xl p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 uppercase">
                          {ev.operation}
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {ev.hits_count} hits · {ev.latency_ms.toFixed(1)}ms
                        </span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300 mt-1">
                        {ev.result_summary}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SpotlightCard>
          </div>
        </>
      )}
    </PageShell>
  );
}
