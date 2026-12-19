import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Brain,
  Code2,
  GitCompare,
  GitPullRequest,
  Play,
  RefreshCw,
} from "lucide-react";
import { api, ApiError } from "../services/api";
import type { CodeChunk, MemoryItem, PullRequest, Repository } from "../types";
import { fmtTime, MemoryTypeBadge, shortSha, StatusPill } from "../components/Badges";
import {
  EASE_OUT_EXPO,
  PageShell,
  ShimmerButton,
  SpotlightCard,
} from "../components/MotionPrimitives";

export default function RepositoryDetailPage() {
  const { repoId } = useParams();
  const id = Number(repoId);
  const navigate = useNavigate();

  const [repo, setRepo] = useState<Repository | null>(null);
  const [pulls, setPulls] = useState<PullRequest[]>([]);
  const [chunks, setChunks] = useState<CodeChunk[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [tab, setTab] = useState<"pulls" | "chunks" | "memory">("pulls");
  const [busyPr, setBusyPr] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.getRepository(id);
      setRepo(r);
      const [p, c, m] = await Promise.all([
        api.listPulls(id),
        api.listChunks(id),
        api.listMemoryItems(r.hindsight_bank_id),
      ]);
      setPulls(p);
      setChunks(c);
      setMemories(m);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  }, [id]);

  useEffect(() => {
    if (Number.isFinite(id)) load();
  }, [id, load]);

  const refreshPulls = async () => {
    setRefreshing(true);
    setErr(null);
    try {
      setPulls(await api.refreshPulls(id));
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setRefreshing(false);
    }
  };

  const runReview = async (pr: PullRequest, force: boolean) => {
    setBusyPr(pr.number);
    setErr(null);
    try {
      const res = await api.triggerReview(id, pr.number, {
        force,
        memory_mode: "hindsight",
      });
      navigate(`/reviews/${res.review_id}`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setBusyPr(null);
    }
  };

  const runCompare = async (pr: PullRequest) => {
    setBusyPr(pr.number);
    setErr(null);
    try {
      const res = await api.compareReviews(id, pr.number);
      navigate(`/reviews/compare/${res.stateless_review_id}/${res.hindsight_review_id}`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setBusyPr(null);
    }
  };

  return (
    <PageShell className="space-y-6">
      <Link
        to="/repositories"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-white transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to repositories
      </Link>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      {repo && (
        <SpotlightCard
          accent="indigo"
          stripe
          className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white">
                {repo.full_name}
              </h1>
              <StatusPill status={repo.indexing_status} />
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 font-mono">
              Hindsight Bank:{" "}
              <span className="text-indigo-600 dark:text-indigo-300 font-semibold">
                {repo.hindsight_bank_id}
              </span>{" "}
              · Head SHA:{" "}
              <span className="text-slate-800 dark:text-slate-200">
                {shortSha(repo.last_indexed_sha)}
              </span>
            </div>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/90 border border-indigo-200/80 dark:border-white/10">
            {(["pulls", "chunks", "memory"] as const).map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="repo-detail-tab"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">
                    {t === "pulls"
                      ? `Open PRs (${pulls.length})`
                      : t === "chunks"
                      ? `AST Chunks (${chunks.length})`
                      : `Memory Bank (${memories.length})`}
                  </span>
                </button>
              );
            })}
          </div>
        </SpotlightCard>
      )}

      <AnimatePresence mode="wait">
        {tab === "pulls" && (
          <motion.div
            key="pulls"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
          >
            <SpotlightCard accent="indigo" className="overflow-hidden">
              <div className="px-5 py-4 border-b border-indigo-100 dark:border-white/[0.07] flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <GitPullRequest className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Open Pull Requests
                </div>
                <button
                  type="button"
                  onClick={refreshPulls}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                  Refresh from GitHub
                </button>
              </div>
              <div className="divide-y divide-indigo-100/80 dark:divide-white/[0.06]">
                {pulls.map((pr) => (
                  <div
                    key={pr.number}
                    className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-indigo-50/50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={pr.html_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          #{pr.number}
                        </a>
                        <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {pr.title}
                        </span>
                        {pr.up_to_date && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                            up to date
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono flex flex-wrap items-center gap-2">
                        <span>@{pr.author || "unknown"}</span>
                        <span>·</span>
                        <span>{shortSha(pr.head_sha)}</span>
                        <span>·</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          +{pr.additions}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                          -{pr.deletions}
                        </span>
                        <span>·</span>
                        <span>{pr.changed_files} files</span>
                        <span>·</span>
                        <span>{fmtTime(pr.updated_at)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {pr.latest_review_id && (
                        <Link
                          to={`/reviews/${pr.latest_review_id}`}
                          className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          View Review
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={busyPr === pr.number}
                        onClick={() => runCompare(pr)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-300 dark:border-indigo-400/30 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
                      >
                        <GitCompare className="w-3.5 h-3.5" /> Compare Memory vs Stateless
                      </button>
                      <ShimmerButton
                        disabled={busyPr === pr.number}
                        onClick={() => runReview(pr, pr.up_to_date)}
                        className="px-3.5 py-2 text-xs"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {pr.up_to_date ? "Re-review" : "Review PR"}
                      </ShimmerButton>
                    </div>
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </motion.div>
        )}

        {tab === "chunks" && (
          <motion.div
            key="chunks"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="space-y-3"
          >
            {chunks.map((c) => (
              <SpotlightCard key={c.id} accent="cyan" className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2.5">
                  <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                    <Code2 className="w-4 h-4" />
                    {c.file_path}::{c.symbol_name || "module"} ({c.start_line}-{c.end_line})
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 dark:bg-slate-950 dark:border-white/10 dark:text-slate-300 font-mono">
                    {c.chunk_type} {c.is_test ? "· test" : ""}
                  </span>
                </div>
                <pre className="bg-slate-900 dark:bg-[#03060f] border border-indigo-200/70 dark:border-white/[0.07] rounded-xl p-3.5 text-xs font-mono text-emerald-300 overflow-x-auto">
                  {c.content}
                </pre>
              </SpotlightCard>
            ))}
          </motion.div>
        )}

        {tab === "memory" && (
          <motion.div
            key="memory"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="space-y-3"
          >
            {memories.map((m) => (
              <SpotlightCard key={m.id} accent="violet" className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {m.title}
                    </span>
                  </div>
                  <MemoryTypeBadge type={m.memory_type} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                  {m.content}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {m.file_pattern && <span>file: {m.file_pattern}</span>}
                  <span>recalled {m.recall_count}×</span>
                  {m.tags.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 dark:bg-slate-950 dark:border-white/10 dark:text-slate-300"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              </SpotlightCard>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
