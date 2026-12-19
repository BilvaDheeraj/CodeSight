import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Activity,
  ArrowDownUp,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  FileDiff,
  GitBranch,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { EASE_OUT_EXPO } from "../MotionPrimitives";

interface PipelineStage {
  id: string;
  step: string;
  label: string;
  latency: string;
  icon: typeof FileDiff;
  accent: string;
  barDot: string;
  headline: string;
  detail: string;
  artifacts: string[];
}

const STAGES: PipelineStage[] = [
  {
    id: "fetching",
    step: "01",
    label: "Fetching Diff",
    latency: "0.45s",
    icon: FileDiff,
    accent:
      "text-sky-700 border-sky-300 bg-sky-100 dark:text-sky-300 dark:border-sky-400/40 dark:bg-sky-500/15",
    barDot: "bg-sky-500",
    headline: "unidiff Patch Parsing & Tree-sitter Symbol Mapping",
    detail:
      "GitHubClient issues strictly GET-only REST requests. Each hunk is parsed into exact 1-indexed head-commit added line ranges and mapped to enclosing Python, TypeScript, and JavaScript AST symbols.",
    artifacts: ["GET /pulls/{n}/files", "added_line_ranges", "enclosing_symbols()"],
  },
  {
    id: "semgrep",
    step: "02",
    label: "Static Analysis",
    latency: "0.82s",
    icon: ScanSearch,
    accent:
      "text-amber-800 border-amber-300 bg-amber-100 dark:text-amber-300 dark:border-amber-400/40 dark:bg-amber-500/15",
    barDot: "bg-amber-500",
    headline: "Semgrep as Corroboration Signal Only",
    detail:
      "Changed scannable files materialize briefly in an isolated temp workspace. Semgrep findings never surface directly as noisy alerts—they serve strictly as corroborating evidence for reasoning and verification.",
    artifacts: ["StaticAnalysisFinding", "Zero standalone spam", "Corroboration map"],
  },
  {
    id: "rag",
    step: "03",
    label: "Hybrid RAG",
    latency: "0.33s",
    icon: GitBranch,
    accent:
      "text-cyan-800 border-cyan-300 bg-cyan-100 dark:text-cyan-300 dark:border-cyan-400/40 dark:bg-cyan-500/15",
    barDot: "bg-cyan-500",
    headline: "Commit-Pinned 4-Tier AST & Vector Retrieval",
    detail:
      "Fetches commit-matched context across Tier 1 direct callees, Tier 2 IDF-ranked callers, Tier 3 related & test files, and Tier 4 Reciprocal Rank Fusion over pgvector HNSW (384-dim) + BM25.",
    artifacts: ["commit_sha == head_sha", "callee_1 / callee_2", "pgvector HNSW + BM25"],
  },
  {
    id: "memory",
    step: "04",
    label: "Recalling Memory",
    latency: "0.09s",
    icon: Brain,
    accent:
      "text-indigo-700 border-indigo-300 bg-indigo-100 dark:text-indigo-300 dark:border-indigo-400/40 dark:bg-indigo-500/15",
    barDot: "bg-indigo-500",
    headline: "Hindsight recall() & reflect() Over Repository Bank",
    detail:
      "Queries isolated repo-{owner}-{name} memory bank using TEMPR multi-signal scoring (semantic cosine + lexical + file/symbol graph + confidence), then synthesizes an active mental model reflection.",
    artifacts: ["TEMPR scoring", "Active conventions", "Suppression patterns"],
  },
  {
    id: "llm",
    step: "05",
    label: "LLM Review",
    latency: "3.91s",
    icon: Cpu,
    accent:
      "text-violet-700 border-violet-300 bg-violet-100 dark:text-violet-300 dark:border-violet-400/40 dark:bg-violet-500/15",
    barDot: "bg-violet-500",
    headline: "Single Structured Reasoning Pass (Gemini / Groq)",
    detail:
      "Invokes one schema-enforced review call (Gemini 2.5 Pro or Groq gpt-oss-120b) combining diff hunks, commit-pinned RAG, Semgrep corroboration, and Hindsight's active reflection.",
    artifacts: ["Gemini 2.5 Pro", "Groq gpt-oss-120b", "Structured JSON output"],
  },
  {
    id: "verify",
    step: "06",
    label: "Verifying",
    latency: "0.74s",
    icon: ShieldCheck,
    accent:
      "text-emerald-700 border-emerald-300 bg-emerald-100 dark:text-emerald-300 dark:border-emerald-400/40 dark:bg-emerald-500/15",
    barDot: "bg-emerald-500",
    headline: "Deterministic-First Gate -> Memory Suppression -> Selective Skeptic",
    detail:
      "Mechanically verifies file_matches, line_in_diff, and citation_text_in_diff first. Rejects hallucinations with zero LLM cost, silences matched suppression memories, and escalates only uncertain semantic cases.",
    artifacts: ["resolve_finding_lines()", "Suppression match", "CONFIDENCE >= 0.55"],
  },
  {
    id: "consolidate",
    step: "07",
    label: "Consolidating",
    latency: "0.11s",
    icon: Database,
    accent:
      "text-pink-700 border-pink-300 bg-pink-100 dark:text-pink-300 dark:border-pink-400/40 dark:bg-pink-500/15",
    barDot: "bg-pink-500",
    headline: "Hindsight retain() & Commit SHA Deduplication",
    detail:
      "Persists surfaced & filtered findings, verification audit trails, and calls retain() to record the PR outcome as institutional experience while pinning last_reviewed_sha to prevent duplicate LLM spend.",
    artifacts: ["retain(experience)", "memory_events audit", "SHA deduplication"],
  },
];

export default function PipelineVisualizer() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.16", "end 0.9"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  const barScaleX = useTransform(smoothProgress, [0, 1], [0.06, 1]);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const clamped = Math.max(0, Math.min(0.9999, latest));
    const idx = Math.min(STAGES.length - 1, Math.floor(clamped * STAGES.length));
    setActiveIdx((prev) => (prev === idx ? prev : idx));
  });

  const jumpToStage = (idx: number) => {
    setActiveIdx(idx);
    const el = sectionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const vh = window.innerHeight;
    // Matches offset: ["start 0.16", "end 0.9"]
    const startY = docTop - 0.16 * vh;
    const endY = docTop + el.offsetHeight - 0.9 * vh;
    const span = Math.max(1, endY - startY);
    const targetProgress = (idx + 0.5) / STAGES.length;
    window.scrollTo({
      top: Math.max(0, startY + span * targetProgress),
      behavior: "smooth",
    });
  };

  const current = STAGES[activeIdx];
  const CurrentIcon = current.icon;

  return (
    <section
      id="pipeline"
      ref={sectionRef}
      className="relative scroll-mt-16 max-w-7xl mx-auto px-5 sm:px-8 pt-14 pb-16 lg:pt-10 lg:pb-20 lg:min-h-[260vh]"
    >
      <div className="lg:sticky lg:top-20 space-y-5">
        {/* Section Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
              <Activity className="w-3.5 h-3.5" /> Deterministic Execution Pipeline
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              Seven auditable stages from diff to institutional memory.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Scroll smoothly through the pipeline to step sequentially across all seven stages, or click any stage to jump directly.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/85 dark:bg-slate-900/85 border border-indigo-200/80 dark:border-white/10 text-xs font-mono text-indigo-700 dark:text-indigo-300 shadow-sm self-start lg:self-auto shrink-0">
            <ArrowDownUp className="w-3.5 h-3.5" />
            <span>
              Stage <strong className="text-slate-900 dark:text-white">{current.step}</strong> / 07 · Scroll-Synced
            </span>
          </div>
        </div>

        {/* Dedicated Scroll-Scrubbed Progress Bar (Cleanly above cards) */}
        <div className="space-y-2">
          <div className="h-2 rounded-full bg-indigo-100/90 dark:bg-slate-900 border border-indigo-200/70 dark:border-white/[0.07] overflow-hidden">
            <motion.div
              style={{ scaleX: barScaleX, transformOrigin: "left center" }}
              className="h-full w-full rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 via-fuchsia-500 to-emerald-500"
            />
          </div>
        </div>

        {/* 7-Node Stepper Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {STAGES.map((st, idx) => {
            const Icon = st.icon;
            const isActive = idx === activeIdx;
            const isPast = idx < activeIdx;
            return (
              <motion.button
                key={st.id}
                type="button"
                onClick={() => jumpToStage(idx)}
                whileHover={{ y: -3, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                animate={{
                  scale: isActive ? 1.025 : 1,
                }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className={`text-left rounded-2xl p-3.5 border transition-colors ${
                  isActive
                    ? "glass-surface-elevated border-indigo-500 dark:border-indigo-400/75 shadow-[0_14px_34px_-12px_rgba(99,102,241,0.45)]"
                    : isPast
                    ? "bg-emerald-50/85 dark:bg-slate-900/70 border-emerald-300 dark:border-emerald-500/35 hover:border-emerald-400"
                    : "bg-white/75 dark:bg-slate-950/75 border-indigo-100 dark:border-white/[0.07] hover:border-indigo-300 dark:hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors ${
                      isActive
                        ? st.accent
                        : isPast
                        ? "bg-emerald-100 border-emerald-300 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-400"
                        : "bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-900 dark:border-white/10 dark:text-slate-400"
                    }`}
                  >
                    {isPast ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </div>
                  <span
                    className={`font-mono text-[10px] font-semibold ${
                      isActive
                        ? "text-indigo-600 dark:text-indigo-300"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {st.step}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {st.label}
                </div>
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {st.latency}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Stage Details Panel */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="rounded-2xl glass-surface-elevated border border-indigo-200/80 dark:border-white/[0.1] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-center"
          >
            <div className="lg:col-span-2 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border ${current.accent}`}
                >
                  <CurrentIcon className="w-3.5 h-3.5" />
                  Stage {current.step} · {current.label}
                </span>
                <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                  Typical latency:{" "}
                  <strong className="text-slate-900 dark:text-slate-200">{current.latency}</strong>
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white">
                {current.headline}
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {current.detail}
              </p>
            </div>

            <div className="rounded-xl bg-slate-900 dark:bg-[#03060f] border border-indigo-200/70 dark:border-white/[0.08] p-4 space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Stage Outputs & Contracts
              </div>
              <div className="space-y-1.5">
                {current.artifacts.map((art) => (
                  <div
                    key={art}
                    className="flex items-center gap-2 text-xs font-mono text-slate-100 bg-slate-800/80 dark:bg-slate-900/75 border border-white/[0.08] rounded-lg px-3 py-1.5"
                  >
                    <span className={`w-2 h-2 rounded-full ${current.barDot}`} />
                    {art}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
