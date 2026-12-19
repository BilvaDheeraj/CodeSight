import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Brain, CheckCircle2, GitCompare, Loader2, ShieldAlert } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { ReviewDetail } from "../types";
import { SeverityBadge, shortSha } from "../components/Badges";
import {
  AnimatedNumber,
  PageShell,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from "../components/MotionPrimitives";

export default function ComparePage() {
  const { statelessId, hindsightId } = useParams();
  const sId = Number(statelessId);
  const hId = Number(hindsightId);

  const [stateless, setStateless] = useState<ReviewDetail | null>(null);
  const [hindsight, setHindsight] = useState<ReviewDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  const poll = useCallback(async () => {
    try {
      const [sStat, hStat] = await Promise.all([
        api.reviewStatus(sId),
        api.reviewStatus(hId),
      ]);
      if (sStat.status === "done" && hStat.status === "done") {
        if (pollRef.current != null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        const [sDet, hDet] = await Promise.all([
          api.reviewDetail(sId),
          api.reviewDetail(hId),
        ]);
        setStateless(sDet);
        setHindsight(hDet);
      } else if (sStat.status === "failed" || hStat.status === "failed") {
        if (pollRef.current != null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        setErr(sStat.error || hStat.error || "Comparison review failed.");
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  }, [sId, hId]);

  useEffect(() => {
    poll();
    pollRef.current = window.setInterval(poll, 1200);
    return () => {
      if (pollRef.current != null) window.clearInterval(pollRef.current);
    };
  }, [poll]);

  const statelessCount = stateless?.findings.length ?? 0;
  const suppressedCount = hindsight?.suppressed_by_memory_count ?? 0;
  const verifiedDomainCount =
    hindsight?.findings.filter((f) => !f.suppressed_by_memory && f.surfaced).length ?? 0;

  return (
    <PageShell className="space-y-6">
      <Link
        to="/overview"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-white transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Command Center
      </Link>

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <GitCompare className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          Before / After Hindsight Memory Ablation
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Side-by-side comparison on the exact same PR commit: Stateless generic LLM vs. Hindsight memory-grounded CodeSight.
        </p>
      </div>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      {(!stateless || !hindsight) && !err && (
        <SpotlightCard
          accent="indigo"
          className="p-10 flex items-center justify-center gap-3 text-sm text-slate-700 dark:text-slate-300"
        >
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          Running paired Stateless vs. Hindsight review pipelines…
        </SpotlightCard>
      )}

      {stateless && hindsight && (
        <>
          <StaggerGrid className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StaggerItem>
              <SpotlightCard accent="amber" stripe className="p-4">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Stateless Baseline Alerts
                </div>
                <div className="font-display text-2xl font-bold text-amber-600 dark:text-amber-300 mt-1">
                  <AnimatedNumber value={statelessCount} />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Unaware of repo conventions & mTLS patterns
                </div>
              </SpotlightCard>
            </StaggerItem>

            <StaggerItem>
              <SpotlightCard accent="emerald" stripe className="p-4">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Noise Suppressed by Hindsight
                </div>
                <div className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-300 mt-1">
                  <AnimatedNumber value={suppressedCount} />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Silenced before interrupting engineers
                </div>
              </SpotlightCard>
            </StaggerItem>

            <StaggerItem>
              <SpotlightCard accent="indigo" stripe className="p-4">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Domain Invariants Surfaced
                </div>
                <div className="font-display text-2xl font-bold text-indigo-600 dark:text-indigo-300 mt-1">
                  <AnimatedNumber value={verifiedDomainCount} />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Grounded across {hindsight.memory_hits_used} recalled memories
                </div>
              </SpotlightCard>
            </StaggerItem>
          </StaggerGrid>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* BEFORE: Stateless */}
            <SpotlightCard
              accent="amber"
              stripe
              className="border-amber-300 dark:border-amber-500/30 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono uppercase bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                    BEFORE · Stateless Baseline
                  </span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white mt-2">
                    Without Hindsight Memory
                  </h2>
                </div>
                <Link
                  to={`/reviews/${stateless.id}`}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-mono"
                >
                  #{stateless.id} · {shortSha(stateless.head_sha)} →
                </Link>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white/80 dark:bg-slate-950/75 border border-amber-200 dark:border-white/[0.07] rounded-xl p-3.5">
                {stateless.summary}
              </p>
              <div className="space-y-3">
                {stateless.findings.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl bg-white/90 dark:bg-slate-950/85 border border-amber-200/80 dark:border-white/[0.08] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-400">
                        False Positive / Generic Noise
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {f.title}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {f.file}:{f.start_line}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {f.why_it_matters}
                    </p>
                  </div>
                ))}
              </div>
            </SpotlightCard>

            {/* AFTER: Hindsight Memory */}
            <SpotlightCard
              accent="emerald"
              stripe
              className="border-emerald-300 dark:border-emerald-500/35 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 inline-flex items-center gap-1.5">
                    <Brain className="w-3 h-3" /> AFTER · Hindsight Memory Active
                  </span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white mt-2">
                    With Hindsight Memory ({hindsight.memory_hits_used} memories recalled)
                  </h2>
                </div>
                <Link
                  to={`/reviews/${hindsight.id}`}
                  className="text-xs text-indigo-600 dark:text-indigo-300 hover:text-indigo-500 font-mono font-semibold"
                >
                  #{hindsight.id} · {shortSha(hindsight.head_sha)} →
                </Link>
              </div>
              <p className="text-xs text-emerald-950 dark:text-emerald-100 leading-relaxed bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/25 rounded-xl p-3.5">
                {hindsight.summary}
              </p>
              <div className="space-y-3">
                {hindsight.findings.map((f) => (
                  <div
                    key={f.id}
                    className={`rounded-xl p-4 space-y-2 border ${
                      f.suppressed_by_memory
                        ? "bg-emerald-50/90 border-emerald-300 dark:bg-emerald-950/25 dark:border-emerald-500/30"
                        : "bg-white/90 border-indigo-300 dark:bg-slate-950/85 dark:border-indigo-400/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SeverityBadge severity={f.severity} />
                      {f.suppressed_by_memory ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                          <ShieldAlert className="w-3.5 h-3.5" /> Noise Suppressed by Memory
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Domain Invariant Caught
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {f.title}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {f.file}:{f.start_line}
                    </div>
                    {f.memory_citation && (
                      <div className="text-[11px] text-indigo-700 dark:text-indigo-300 font-mono">
                        Memory citation: {f.memory_citation}
                      </div>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {f.why_it_matters}
                    </p>
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </div>
        </>
      )}
    </PageShell>
  );
}
