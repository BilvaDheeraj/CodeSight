import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  GitPullRequest,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { EASE_OUT_EXPO } from "../MotionPrimitives";

type Mode = "stateless" | "hindsight";

export default function HeroAblationSimulator() {
  const [mode, setMode] = useState<Mode>("hindsight");
  const [userInteracted, setUserInteracted] = useState(false);

  useEffect(() => {
    if (userInteracted) return;
    const id = window.setInterval(() => {
      setMode((prev) => (prev === "hindsight" ? "stateless" : "hindsight"));
    }, 5200);
    return () => window.clearInterval(id);
  }, [userInteracted]);

  const selectMode = (m: Mode) => {
    setUserInteracted(true);
    setMode(m);
  };

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
      className="relative rounded-2xl glass-surface-elevated border border-indigo-200/80 dark:border-white/[0.12] p-4 sm:p-5 shadow-[0_28px_80px_-28px_rgba(79,70,229,0.35)] dark:shadow-[0_30px_90px_-30px_rgba(79,70,229,0.55)] overflow-hidden"
    >
      {/* Animated top rainbow gradient bar */}
      <div
        aria-hidden
        className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-indigo-500 via-fuchsia-500 via-cyan-400 to-emerald-400 bg-[length:200%_200%] animate-gradient-flow"
      />

      {/* Ambient colorful glows */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-14 -right-14 w-52 h-52 rounded-full bg-indigo-400/20 dark:bg-indigo-500/25 blur-3xl animate-float-slow"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-14 -left-12 w-48 h-48 rounded-full bg-emerald-400/20 dark:bg-emerald-500/20 blur-3xl animate-float-reverse"
      />

      {/* Top Window Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-indigo-100 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          </span>
          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
            <GitPullRequest className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate font-semibold">acme-fintech/ledger-core · PR #124</span>
          </div>
        </div>

        {/* Mode Toggle */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-950/90 border border-indigo-200/80 dark:border-white/10">
          {(
            [
              { id: "stateless", label: "Stateless LLM" },
              { id: "hindsight", label: "Hindsight Memory" },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectMode(item.id)}
                className={`relative px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium transition-colors ${
                  active
                    ? "text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-ablation-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-lg shadow-sm ${
                      item.id === "hindsight"
                        ? "bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500"
                        : "bg-gradient-to-r from-amber-500 to-orange-500"
                    }`}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1">
                  {item.id === "hindsight" && <Brain className="w-3 h-3" />}
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* High-Contrast Code Snippet */}
      <div className="relative z-10 mt-3.5 rounded-xl bg-[#0b1120] dark:bg-[#03060f] border border-indigo-200/70 dark:border-white/[0.08] p-3.5 font-mono text-[11px] leading-relaxed overflow-x-auto shadow-inner">
        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-2">
          <span>ledger/journal_writer.py · ledger/settlement_worker.py</span>
          <span className="text-emerald-400">HEAD 9f8e7d6</span>
        </div>
        <div className="space-y-0.5">
          <div className="flex gap-3 text-slate-400">
            <span className="w-5 text-right select-none">19</span>
            <span className="text-emerald-300">
              + def post_split_payout(ctx: ServiceContext, payout_id: str, amount: Decimal):
            </span>
          </div>
          <div
            className={`flex gap-3 rounded px-1 -mx-1 transition-colors ${
              mode === "hindsight"
                ? "bg-indigo-500/25 text-indigo-200"
                : "text-emerald-300/90"
            }`}
          >
            <span className="w-5 text-right select-none text-slate-500">20</span>
            <span>+     idempotency_key = payout_id</span>
          </div>
          <div
            className={`flex gap-3 rounded px-1 -mx-1 transition-colors ${
              mode === "stateless"
                ? "bg-amber-500/25 text-amber-200"
                : "bg-emerald-500/15 text-emerald-200"
            }`}
          >
            <span className="w-5 text-right select-none text-slate-500">71</span>
            <span>+ def dispatch_split(ctx: ServiceContext, batch_id: str):</span>
          </div>
        </div>
      </div>

      {/* Dynamic Output Area */}
      <div className="relative z-10 mt-3.5 min-h-[192px]">
        <AnimatePresence mode="wait">
          {mode === "stateless" ? (
            <motion.div
              key="stateless-panel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-amber-700 dark:text-amber-300 px-1">
                <span>MEMORY: DISABLED · GENERIC LLM PASS</span>
                <span>0 RECALLED</span>
              </div>

              <div className="rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/25 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-950 dark:text-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Missing user_jwt check in dispatch_split
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-200/80 text-amber-900 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                    FALSE POSITIVE
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  Flags intentional internal mTLS{" "}
                  <code className="font-mono px-1 rounded bg-amber-200/60 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200">
                    ctx.service_tenant
                  </code>{" "}
                  pattern—repeating noise engineers already rejected in PR #101.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/[0.06] bg-white/80 dark:bg-slate-950/60 p-3 text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between">
                <span>Line 20: Raw payout_id idempotency collision</span>
                <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                  MISSED
                </span>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="hindsight-panel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-indigo-700 dark:text-indigo-300 px-1">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  TEMPR RECALL · 3 BANK MEMORIES APPLIED
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  94% CONFIDENCE
                </span>
              </div>

              <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-950/25 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs text-emerald-950 dark:text-emerald-200 truncate">
                    Suppressed <span className="font-mono font-semibold">service_tenant</span> noise via PR #101 memory
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-200/80 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 shrink-0">
                  AUTO-SILENCED
                </span>
              </div>

              <div className="rounded-xl border border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/90 dark:bg-indigo-950/30 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Idempotency key lacks tenant_id prefix
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30">
                    HIGH · VERIFIED
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  Grounded in PR #114 memory +{" "}
                  <code className="font-mono px-1 rounded bg-indigo-200/60 dark:bg-indigo-500/20 text-indigo-900 dark:text-indigo-200">
                    require_tenant_idempotency
                  </code>
                  . Suggested:{" "}
                  <code className="font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
                    {`f"{ctx.service_tenant}:{payout_id}"`}
                  </code>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
