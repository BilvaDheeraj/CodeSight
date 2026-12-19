import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Filter, ShieldCheck, ThumbsUp } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { AnalyticsOverview } from "../types";
import LearningCurveChart from "../components/LearningCurveChart";
import {
  AnimatedNumber,
  EASE_OUT_EXPO,
  PageShell,
  SpotlightCard,
} from "../components/MotionPrimitives";

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .analyticsOverview()
      .then((d) => {
        setData(d);
        setErr(null);
      })
      .catch((e) => setErr(e instanceof ApiError ? e.detail : String(e)));
  }, []);

  const totalChecked = Math.max(1, data?.verification_breakdown.total_checked ?? 1);
  const totalFeedback = Math.max(
    1,
    (data?.feedback_breakdown.helpful ?? 0) +
      (data?.feedback_breakdown.false_positive ?? 0) +
      (data?.feedback_breakdown.not_helpful ?? 0)
  );

  return (
    <PageShell className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <Activity className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          Precision & Verification Analytics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Telemetry across deterministic citation checks, Hindsight memory suppression, and developer feedback loops.
        </p>
      </div>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      {data && (
        <>
          <SpotlightCard accent="indigo" stripe className="p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Precision Trajectory Across Reviews
            </h2>
            <LearningCurveChart points={data.learning_curve} />
          </SpotlightCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <SpotlightCard accent="emerald" stripe className="p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Verification Funnel
              </h2>
              <div className="space-y-3.5 text-sm">
                {[
                  {
                    label: "Candidate Findings Checked",
                    val: data.verification_breakdown.total_checked,
                    color: "from-slate-500 to-slate-400",
                    text: "text-slate-900 dark:text-white",
                  },
                  {
                    label: "Rejected Deterministically (Zero LLM Cost)",
                    val: data.verification_breakdown.deterministic_rejected,
                    color: "from-amber-500 to-orange-400",
                    text: "text-amber-700 dark:text-amber-300",
                  },
                  {
                    label: "Suppressed by Hindsight Memory",
                    val: data.verification_breakdown.memory_suppressed,
                    color: "from-emerald-500 to-teal-400",
                    text: "text-emerald-700 dark:text-emerald-300",
                  },
                  {
                    label: "Escalated to Skeptic LLM",
                    val: data.verification_breakdown.llm_escalated,
                    color: "from-indigo-500 to-cyan-400",
                    text: "text-indigo-700 dark:text-indigo-300",
                  },
                ].map((row) => {
                  const pct = Math.round((row.val / totalChecked) * 100);
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {row.label}
                        </span>
                        <span className={`font-mono font-bold ${row.text}`}>
                          <AnimatedNumber value={row.val} />
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-950 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(4, pct)}%` }}
                          transition={{ duration: 0.8, ease: EASE_OUT_EXPO }}
                          className={`h-full rounded-full bg-gradient-to-r ${row.color}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </SpotlightCard>

            <SpotlightCard accent="indigo" stripe className="p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ThumbsUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Developer Feedback Signal
              </h2>
              <div className="space-y-3.5 text-sm">
                {[
                  {
                    label: "Helpful (Retained as Convention)",
                    val: data.feedback_breakdown.helpful,
                    color: "from-emerald-500 to-teal-400",
                    text: "text-emerald-700 dark:text-emerald-400",
                  },
                  {
                    label: "False Positive (Retained as Suppression)",
                    val: data.feedback_breakdown.false_positive,
                    color: "from-rose-500 to-pink-500",
                    text: "text-rose-700 dark:text-rose-400",
                  },
                  {
                    label: "Not Helpful",
                    val: data.feedback_breakdown.not_helpful,
                    color: "from-amber-500 to-orange-400",
                    text: "text-amber-700 dark:text-amber-300",
                  },
                ].map((row) => {
                  const pct = Math.round((row.val / totalFeedback) * 100);
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {row.label}
                        </span>
                        <span className={`font-mono font-bold ${row.text}`}>
                          <AnimatedNumber value={row.val} />
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-950 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${row.val ? Math.max(6, pct) : 0}%` }}
                          transition={{ duration: 0.8, ease: EASE_OUT_EXPO }}
                          className={`h-full rounded-full bg-gradient-to-r ${row.color}`}
                        />
                      </div>
                    </div>
                  );
                })}

                <div className="pt-3 border-t border-indigo-100 dark:border-white/[0.07] flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Overall Precision
                  </span>
                  <span className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    <AnimatedNumber value={data.kpis.precision_rate} decimals={1} suffix="%" />
                  </span>
                </div>
              </div>
            </SpotlightCard>
          </div>
        </>
      )}
    </PageShell>
  );
}
