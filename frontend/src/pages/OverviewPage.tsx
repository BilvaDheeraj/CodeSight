import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  GitCompare,
  GitPullRequest,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api, ApiError } from "../services/api";
import type { AnalyticsOverview, Repository, ReviewListItem } from "../types";
import { shortSha, StatusPill } from "../components/Badges";
import LearningCurveChart from "../components/LearningCurveChart";
import {
  AnimatedNumber,
  PageShell,
  ShimmerButton,
  SkeletonCard,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from "../components/MotionPrimitives";

export default function OverviewPage() {
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, r, rs] = await Promise.all([
        api.analyticsOverview(),
        api.listReviews(),
        api.listRepositories(),
      ]);
      setAnalytics(a);
      setReviews(r.slice(0, 6));
      setRepos(rs);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runBeforeAfterDemo = async () => {
    const demoRepo = repos.find((r) => r.is_demo) || repos[0];
    if (!demoRepo) return;
    setComparing(true);
    setErr(null);
    try {
      const pulls = await api.listPulls(demoRepo.id);
      const targetPr = pulls[0];
      if (!targetPr) throw new Error("No open PR found on repository");
      const res = await api.compareReviews(demoRepo.id, targetPr.number);
      navigate(`/reviews/compare/${res.stateless_review_id}/${res.hindsight_review_id}`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setComparing(false);
    }
  };

  const kpis = analytics?.kpis;

  return (
    <PageShell className="space-y-6">
      {/* Executive Header */}
      <SpotlightCard
        accent="indigo"
        stripe
        className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider mb-1">
            <Sparkles className="w-3.5 h-3.5" /> Enterprise Control Plane
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Engineering Review Intelligence
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Read-only PR review engine learning team conventions, domain invariants, and false-positive suppressions via Hindsight memory.
          </p>
        </div>

        <ShimmerButton
          disabled={comparing || !repos.length}
          onClick={runBeforeAfterDemo}
          className="self-start lg:self-auto shrink-0"
        >
          <GitCompare className="w-4 h-4" />
          {comparing ? "Running Ablation…" : "Run Before / After Memory Comparison"}
        </ShimmerButton>
      </SpotlightCard>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      {/* KPI Grid */}
      {loading && !kpis ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonCard key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StaggerItem>
            <SpotlightCard accent="emerald" stripe hoverLift className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Precision Rate</span>
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300/70 dark:border-emerald-500/30 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
              </div>
              <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis ? <AnimatedNumber value={kpis.precision_rate} decimals={1} suffix="%" /> : "—"}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Helpful vs. false-positive feedback
              </div>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard accent="indigo" stripe hoverLift className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Noise Suppressed by Memory</span>
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 border border-indigo-300/70 dark:border-indigo-500/30 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                </div>
              </div>
              <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis ? <AnimatedNumber value={kpis.memory_suppressed_findings} /> : "—"}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Prevented before reaching engineers
              </div>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard accent="pink" stripe hoverLift className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Retained Hindsight Memories</span>
                <div className="w-8 h-8 rounded-xl bg-pink-100 dark:bg-pink-500/15 border border-pink-300/70 dark:border-pink-500/30 flex items-center justify-center">
                  <Brain className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                </div>
              </div>
              <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis ? <AnimatedNumber value={kpis.memories_retained} /> : "—"}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Across {kpis?.memory_banks ?? 0} isolated repository banks
              </div>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard accent="cyan" stripe hoverLift className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Completed PR Reviews</span>
                <div className="w-8 h-8 rounded-xl bg-cyan-100 dark:bg-cyan-500/15 border border-cyan-300/70 dark:border-cyan-500/30 flex items-center justify-center">
                  <GitPullRequest className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                </div>
              </div>
              <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                {kpis ? <AnimatedNumber value={kpis.reviews_completed} /> : "—"}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Avg pipeline latency: {kpis ? `${kpis.avg_review_latency_s}s` : "—"}
              </div>
            </SpotlightCard>
          </StaggerItem>
        </StaggerGrid>
      )}

      {/* Learning Curve & Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SpotlightCard accent="indigo" className="lg:col-span-2 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Hindsight Learning Curve
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                How precision climbs from stateless baseline runs to memory-grounded reviews
              </p>
            </div>
            <Link
              to="/analytics"
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 inline-flex items-center gap-1 font-semibold"
            >
              Deep analytics <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <LearningCurveChart points={analytics?.learning_curve ?? []} />
        </SpotlightCard>

        <SpotlightCard accent="cyan" className="p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Active Workspaces
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
              Registered GitHub repositories & isolated memory banks
            </p>
            <div className="space-y-3">
              {repos.map((repo) => (
                <Link
                  key={repo.id}
                  to={`/repositories/${repo.id}`}
                  className="block rounded-xl bg-white/80 dark:bg-slate-950/75 border border-indigo-200/80 dark:border-white/[0.07] hover:border-indigo-400 p-3.5 transition-all hover:-translate-y-0.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-900 dark:text-white font-semibold truncate">
                      {repo.full_name}
                    </span>
                    <StatusPill status={repo.indexing_status} />
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    <span className="truncate">Bank: {repo.hindsight_bank_id}</span>
                    <span>{repo.language}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
          <Link
            to="/repositories"
            className="mt-4 inline-flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200 dark:border-white/10 text-xs font-semibold text-indigo-800 dark:text-slate-200 transition-colors"
          >
            Manage Repositories <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </SpotlightCard>
      </div>

      {/* Recent PR Reviews */}
      <SpotlightCard accent="indigo" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-indigo-100 dark:border-white/[0.07] flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Recent PR Reviews
          </h2>
          <Link
            to="/reviews"
            className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 inline-flex items-center gap-1 font-semibold"
          >
            View all <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="divide-y divide-indigo-100/80 dark:divide-white/[0.06]">
          {reviews.map((r) => (
            <Link
              key={r.id}
              to={`/reviews/${r.id}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-indigo-50/55 dark:hover:bg-white/[0.025] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {r.repository_full_name} #{r.pr_number}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase border ${
                      r.memory_mode === "hindsight"
                        ? "bg-indigo-100 text-indigo-700 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30"
                        : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                    }`}
                  >
                    {r.memory_mode}
                  </span>
                </div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate mt-0.5">
                  {r.pr_title}
                </div>
              </div>
              <div className="flex items-center gap-4 shrink-0 text-xs">
                <span className="font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
                  {shortSha(r.head_sha)}
                </span>
                <span className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                  <strong className="text-slate-900 dark:text-white">{r.finding_count}</strong> surfaced ·{" "}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {r.suppressed_by_memory_count}
                  </strong>{" "}
                  suppressed
                </span>
                <StatusPill status={r.status} />
              </div>
            </Link>
          ))}
        </div>
      </SpotlightCard>
    </PageShell>
  );
}
