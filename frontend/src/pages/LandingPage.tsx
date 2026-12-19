import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import {
  ArrowRight,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  FolderGit2,
  GitCompare,
  GitPullRequest,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { api } from "../services/api";
import type { AnalyticsOverview, HealthStatus } from "../types";
import AnimatedWallpaper from "../components/AnimatedWallpaper";
import LearningCurveChart from "../components/LearningCurveChart";
import ThemeToggle from "../components/ThemeToggle";
import {
  AnimatedNumber,
  BrandLogo,
  EASE_OUT_EXPO,
  LiveBeacon,
  ShimmerButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from "../components/MotionPrimitives";
import HeroAblationSimulator from "../components/landing/HeroAblationSimulator";
import PipelineVisualizer from "../components/landing/PipelineVisualizer";

const STACK_TICKER = [
  { label: "Hindsight Agent Memory", dot: "bg-indigo-500" },
  { label: "Commit-Pinned Hybrid RAG", dot: "bg-cyan-500" },
  { label: "pgvector HNSW (384d)", dot: "bg-emerald-500" },
  { label: "Tree-sitter Multi-Language AST", dot: "bg-violet-500" },
  { label: "Deterministic Citation Gate", dot: "bg-amber-500" },
  { label: "Semgrep Corroboration Only", dot: "bg-pink-500" },
  { label: "Read-Only GitHub PAT", dot: "bg-teal-500" },
  { label: "Isolated Memory Banks", dot: "bg-sky-500" },
  { label: "Google Gemini 2.5 Pro", dot: "bg-indigo-500" },
  { label: "Groq GPT-OSS 120B", dot: "bg-rose-500" },
  { label: "Supabase RLS + Security Invoker", dot: "bg-emerald-500" },
];

const MILESTONE_CURVE: AnalyticsOverview["learning_curve"] = [
  {
    step: 1,
    review_id: 101,
    label: "PR #101",
    memory_mode: "stateless",
    memory_hits: 0,
    surfaced_findings: 2,
    suppressed_noise: 0,
    precision_score: 54,
  },
  {
    step: 2,
    review_id: 108,
    label: "PR #108",
    memory_mode: "hindsight",
    memory_hits: 2,
    surfaced_findings: 1,
    suppressed_noise: 1,
    precision_score: 82,
  },
  {
    step: 3,
    review_id: 114,
    label: "PR #114",
    memory_mode: "hindsight",
    memory_hits: 3,
    surfaced_findings: 2,
    suppressed_noise: 1,
    precision_score: 91,
  },
  {
    step: 4,
    review_id: 124,
    label: "PR #124",
    memory_mode: "hindsight",
    memory_hits: 3,
    surfaced_findings: 1,
    suppressed_noise: 1,
    precision_score: 96,
  },
];

const MILESTONE_NOTES = [
  {
    label: "PR #101",
    tag: "PR #101 · Baseline",
    title: "False positive triggers memory training",
    body: "Stateless review flags ctx.service_tenant as missing user_jwt. Engineer marks 'False Positive' -> Hindsight retains an isolated suppression rule.",
    op: "SUPPRESSION LEARNED",
    badgeClass:
      "bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300",
  },
  {
    label: "PR #108",
    tag: "PR #108 · Adaptation",
    title: "Team conventions enforced, noise suppressed",
    body: "Hindsight recalls Treasury ROUND_HALF_EVEN Decimal rules, catches binary float drift in calculate_clearing_fee, and silences mTLS worker noise.",
    op: "82% PRECISION",
    badgeClass:
      "bg-cyan-100 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/30 dark:text-cyan-300",
  },
  {
    label: "PR #124",
    tag: "PR #124 · Maturity",
    title: "Institutional memory catches subtle regressions",
    body: "Automatically blocks raw payout_id idempotency collision learned from PR #114 while keeping false-positive noise at zero.",
    op: "96% PRECISION",
    badgeClass:
      "bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300",
  },
];

const DEPLOY_MODES = [
  {
    id: "single",
    label: "Single-Command Dev",
    badge: "Fastest local boot",
    cmd: "python start.py",
    desc: "Launches FastAPI (:8000) + Vite React UI (:5173) with SQLite, offline embeddings, and seeded acme-fintech/ledger-core telemetry.",
  },
  {
    id: "docker",
    label: "Docker Compose",
    badge: "pgvector/pg16 stack",
    cmd: "docker compose up --build",
    desc: "Provisions PostgreSQL 16 + pgvector HNSW schema, Alembic migrations, FastAPI worker, and Vite dashboard in isolated containers.",
  },
  {
    id: "supabase",
    label: "Supabase Enterprise",
    badge: "Production Postgres + RLS",
    cmd: "supabase db push",
    desc: "Deploys all 14 RLS-protected tables, HNSW cosine indexes, and SECURITY INVOKER views/RPCs directly to managed Supabase Postgres.",
  },
] as const;

export default function LandingPage() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [deployTab, setDeployTab] = useState<(typeof DEPLOY_MODES)[number]["id"]>("single");
  const [activeMilestone, setActiveMilestone] = useState(2);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
    api.analyticsOverview().then(setAnalytics).catch(() => setAnalytics(null));
  }, []);

  const currentDeploy = DEPLOY_MODES.find((d) => d.id === deployTab) ?? DEPLOY_MODES[0];

  const copyCommand = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  const curvePoints =
    analytics?.learning_curve && analytics.learning_curve.length >= 2
      ? analytics.learning_curve
      : MILESTONE_CURVE;

  const kpis = analytics?.kpis;

  return (
    <div className="min-h-screen text-slate-900 dark:text-slate-100 relative overflow-x-clip">
      <AnimatedWallpaper intensity="rich" />

      {/* Top Rainbow Scroll Progress Beam */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] origin-left bg-gradient-to-r from-indigo-500 via-fuchsia-500 via-cyan-400 to-emerald-400 z-50"
      />

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-indigo-200/70 dark:border-white/[0.08] bg-white/75 dark:bg-[#030712]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <BrandLogo animated />
            <div>
              <div className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                CodeSight
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-gradient-to-r from-indigo-500/15 via-violet-500/15 to-cyan-500/15 border border-indigo-300 dark:border-indigo-500/30 text-[10px] font-mono text-indigo-700 dark:text-indigo-300">
                  ENTERPRISE
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                Read-Only PR Intelligence
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <a href="#pipeline" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              7-Stage Pipeline
            </a>
            <a href="#memory-loop" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Hindsight Memory
            </a>
            <a href="#architecture" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Architecture & Guardrails
            </a>
            <a href="#deploy" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Deploy
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-full bg-white/85 dark:bg-slate-900/90 border border-indigo-200/80 dark:border-white/[0.08] flex items-center gap-2 shadow-sm">
              <LiveBeacon
                color={health?.status === "ok" ? "emerald" : "indigo"}
                label={health?.status === "ok" ? "API Connected" : "Enterprise Engine"}
              />
            </div>

            <ThemeToggle />

            <Link
              to="/memory"
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white hover:bg-indigo-50/70 dark:hover:bg-white/[0.05] border border-transparent hover:border-indigo-200 dark:hover:border-white/10 transition-colors"
            >
              Memory Studio
            </Link>
            <Link to="/overview">
              <ShimmerButton className="px-4 py-2 text-xs">
                Open Command Center <ArrowRight className="w-3.5 h-3.5" />
              </ShimmerButton>
            </Link>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              className="p-2 rounded-xl border border-indigo-200 dark:border-white/10 bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200"
              aria-label="Toggle navigation menu"
            >
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenu && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="md:hidden overflow-hidden border-t border-indigo-100 dark:border-white/[0.07] bg-white/95 dark:bg-[#030712]/95 px-5 py-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2 text-xs font-medium">
                <a
                  href="#pipeline"
                  onClick={() => setMobileMenu(false)}
                  className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200"
                >
                  7-Stage Pipeline
                </a>
                <a
                  href="#memory-loop"
                  onClick={() => setMobileMenu(false)}
                  className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200"
                >
                  Hindsight Memory
                </a>
                <a
                  href="#architecture"
                  onClick={() => setMobileMenu(false)}
                  className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200"
                >
                  Guardrails
                </a>
                <a
                  href="#deploy"
                  onClick={() => setMobileMenu(false)}
                  className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200"
                >
                  Deploy
                </a>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Link
                  to="/overview"
                  className="flex-1 text-center py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-xs font-semibold text-white"
                >
                  Open Command Center
                </Link>
                <Link
                  to="/memory"
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                >
                  Memory Studio
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="relative z-10">
        {/* HERO SECTION */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              className="lg:col-span-6 space-y-6"
            >
              <motion.div
                whileHover={{ scale: 1.02 }}
                className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-indigo-500/15 via-fuchsia-500/12 to-cyan-500/15 border border-indigo-300/80 dark:border-indigo-400/35 text-xs font-medium text-indigo-800 dark:text-indigo-200 shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 text-fuchsia-600 dark:text-cyan-400 animate-pulse" />
                <span>Hindsight Agent Memory × Commit-Pinned Hybrid RAG</span>
              </motion.div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.06]">
                <span className="text-gradient-hero">PR reviews that </span>
                <span className="text-gradient-accent">learn your team</span>
                <span className="text-gradient-hero"> and silence noise.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-700 dark:text-slate-300 leading-relaxed max-w-xl">
                CodeSight is an enterprise, read-only pull request intelligence engine. It remembers your team's architectural invariants across reviews, verifies every line deterministically, and eliminates repetitive comment noise.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link to="/overview">
                  <ShimmerButton className="px-6 py-3 text-sm">
                    Launch Control Plane <ArrowRight className="w-4 h-4" />
                  </ShimmerButton>
                </Link>
                <a
                  href="#pipeline"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/85 hover:bg-white dark:bg-slate-900/80 dark:hover:bg-slate-800/90 border border-indigo-200/80 dark:border-white/10 text-sm font-semibold text-slate-800 dark:text-slate-200 shadow-sm transition-all hover:-translate-y-0.5"
                >
                  Inspect 7-Stage Pipeline
                </a>
              </div>

              {/* Quick Copy CLI Pill */}
              <div className="pt-1">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => copyCommand("python start.py")}
                  className="group inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-[#050a18] border border-indigo-300/60 dark:border-white/10 hover:border-indigo-400 text-xs font-mono transition-colors shadow-md"
                >
                  <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-slate-400">$</span>
                  <span className="text-slate-100">python start.py</span>
                  <span className="text-slate-400 pl-2 border-l border-white/15 inline-flex items-center gap-1 group-hover:text-cyan-300">
                    {copiedCmd ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </span>
                </motion.button>
              </div>

              {/* Guardrail Trust Badges */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> GET-Only GitHub PAT
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> Deterministic Verification
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" /> Supabase pgvector
                </span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 26, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.12, ease: EASE_OUT_EXPO }}
              className="lg:col-span-6"
            >
              <HeroAblationSimulator />
            </motion.div>
          </div>
        </section>

        {/* INFINITE COLORFUL STACK TICKER */}
        <section className="border-y border-indigo-200/70 dark:border-white/[0.06] bg-white/65 dark:bg-slate-950/65 backdrop-blur-md py-3.5 overflow-hidden">
          <div className="flex w-max animate-marquee">
            {[...STACK_TICKER, ...STACK_TICKER].map((item, i) => (
              <div
                key={`${item.label}-${i}`}
                className="flex items-center gap-3 px-6 text-xs font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                <span className={`w-2 h-2 rounded-full ${item.dot} shadow-[0_0_8px_currentColor]`} />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* LIVE TELEMETRY STRIP */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-14">
          <StaggerGrid inView className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <StaggerItem>
              <SpotlightCard accent="emerald" stripe hoverLift className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>Precision Trajectory</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-300/70 dark:border-emerald-500/30 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                </div>
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  <AnimatedNumber value={kpis?.precision_rate ?? 96} suffix="%" />
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Measured from stateless baseline to active Hindsight
                </div>
              </SpotlightCard>
            </StaggerItem>

            <StaggerItem>
              <SpotlightCard accent="indigo" stripe hoverLift className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>External GitHub Writes</span>
                  <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-500/15 border border-indigo-300/70 dark:border-indigo-500/30 flex items-center justify-center">
                    <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  </div>
                </div>
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  <AnimatedNumber value={0} />
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enforced at GitHubClient GET-only boundary
                </div>
              </SpotlightCard>
            </StaggerItem>

            <StaggerItem>
              <SpotlightCard accent="cyan" stripe hoverLift className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>Verification Stages</span>
                  <div className="w-8 h-8 rounded-xl bg-cyan-100 dark:bg-cyan-500/15 border border-cyan-300/70 dark:border-cyan-500/30 flex items-center justify-center">
                    <Layers className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  </div>
                </div>
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  <AnimatedNumber value={7} />
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Deterministic citation check before skeptic LLM
                </div>
              </SpotlightCard>
            </StaggerItem>

            <StaggerItem>
              <SpotlightCard accent="pink" stripe hoverLift className="p-5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>{kpis ? "Retained Bank Memories" : "Hybrid Vector Dimensions"}</span>
                  <div className="w-8 h-8 rounded-xl bg-pink-100 dark:bg-pink-500/15 border border-pink-300/70 dark:border-pink-500/30 flex items-center justify-center">
                    <Brain className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                  </div>
                </div>
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  <AnimatedNumber value={kpis?.memories_retained ?? 384} suffix={kpis ? "" : "d"} />
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {kpis
                    ? `Active across ${kpis.memory_banks} isolated repository bank(s)`
                    : "Local MiniLM embeddings + HNSW cosine index"}
                </div>
              </SpotlightCard>
            </StaggerItem>
          </StaggerGrid>
        </section>

        {/* 7-STAGE SCROLL-DRIVEN PIPELINE */}
        <PipelineVisualizer />

        {/* HINDSIGHT CONTINUOUS MEMORY LOOP */}
        <section id="memory-loop" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                <Brain className="w-3.5 h-3.5" /> Continuous Engineering Memory
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                Feedback permanently compounds review precision.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Each repository owns an isolated memory bank with reviewer dispositions. Marking a finding as helpful or a false positive immediately updates future reviews.
              </p>
            </div>
            <Link
              to="/memory"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/85 hover:bg-white dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200 dark:border-white/10 text-xs font-semibold text-indigo-700 dark:text-indigo-300 shadow-sm transition-colors self-start"
            >
              Open Interactive Memory Studio <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 space-y-3">
              {MILESTONE_NOTES.map((m, idx) => {
                const active = activeMilestone === idx;
                return (
                  <motion.button
                    key={m.tag}
                    type="button"
                    onClick={() => setActiveMilestone(idx)}
                    whileHover={{ x: 4 }}
                    whileTap={{ scale: 0.99 }}
                    className={`w-full text-left rounded-2xl p-4 border transition-all ${
                      active
                        ? "glass-surface-elevated border-indigo-400 dark:border-indigo-400/55 shadow-md"
                        : "bg-white/70 dark:bg-slate-950/65 border-indigo-100 dark:border-white/[0.07] hover:border-indigo-300 dark:hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                        {m.tag}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${m.badgeClass}`}
                      >
                        {m.op}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {m.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {m.body}
                    </p>
                  </motion.button>
                );
              })}
            </div>

            <SpotlightCard
              accent="indigo"
              stripe
              className="lg:col-span-7 p-6 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Hindsight Precision Learning Curve
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Stateless baseline vs. memory-grounded reviews across acme-fintech/ledger-core
                  </p>
                </div>
                <Link
                  to="/analytics"
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 inline-flex items-center gap-1"
                >
                  Analytics <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <LearningCurveChart
                points={curvePoints}
                heightClass="h-64"
                highlightLabel={MILESTONE_NOTES[activeMilestone]?.label}
              />
            </SpotlightCard>
          </div>
        </section>

        {/* BENTO ARCHITECTURE & GUARDRAILS */}
        <section id="architecture" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-8">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-cyan-700 dark:text-cyan-300 uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" /> Non-Negotiable Architecture
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              Engineered for strict security boundaries & zero hallucinations.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
            {/* Card 1: 4-Tier Hybrid RAG */}
            <SpotlightCard accent="cyan" stripe hoverLift className="md:col-span-3 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-lg bg-cyan-100 border border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/30 font-mono text-[11px] font-semibold dark:text-cyan-300">
                  Commit-Pinned Hybrid RAG
                </span>
                <FolderGit2 className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              </div>
              <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                4-Tier AST & Vector Context Retrieval
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Stale commits are rejected (<code className="font-mono">commit_sha == head_sha</code>). Unchanged files reuse cached embeddings via content hashing.
              </p>
              <div className="space-y-2.5 pt-1">
                {[
                  { tier: "Tier 1 · Tree-sitter Direct & 2-Hop Callees", pct: 95, color: "from-cyan-500 to-sky-500" },
                  { tier: "Tier 2 · IDF-Ranked Callers & Consumers", pct: 84, color: "from-indigo-500 to-violet-500" },
                  { tier: "Tier 3 · Same-Package & Test Files", pct: 72, color: "from-fuchsia-500 to-pink-500" },
                  { tier: "Tier 4 · RRF (pgvector HNSW + BM25)", pct: 88, color: "from-emerald-500 to-teal-500" },
                ].map((row) => (
                  <div key={row.tier} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono text-slate-700 dark:text-slate-300">
                      <span>{row.tier}</span>
                      <span className="text-slate-500 dark:text-slate-400">active</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        whileInView={{ width: `${row.pct}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.9, ease: EASE_OUT_EXPO }}
                        className={`h-full rounded-full bg-gradient-to-r ${row.color}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </SpotlightCard>

            {/* Card 2: Read-Only GitHub Client */}
            <SpotlightCard accent="emerald" stripe hoverLift className="md:col-span-3 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/30 font-mono text-[11px] font-semibold dark:text-emerald-300">
                  Read-Only GitHub Integration
                </span>
                <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                Strictly Read-Only Client Boundary
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <code className="font-mono">GitHubClient</code> accepts only <code className="font-mono">Contents: Read</code>, <code className="font-mono">Pull requests: Read</code>, and <code className="font-mono">Metadata: Read</code>. All findings live safely inside CodeSight & Supabase.
              </p>
              <div className="rounded-xl bg-slate-900 dark:bg-[#03060f] border border-emerald-200 dark:border-white/[0.08] p-3.5 space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between text-emerald-300">
                  <span>GET /repos/&#123;owner&#125;/&#123;repo&#125;/pulls</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-[10px]">ALLOWED</span>
                </div>
                <div className="flex items-center justify-between text-emerald-300">
                  <span>GET /repos/&#123;owner&#125;/&#123;repo&#125;/tarball/&#123;sha&#125;</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-[10px]">ALLOWED</span>
                </div>
                <div className="flex items-center justify-between text-rose-400/90 line-through">
                  <span>POST /issues/&#123;n&#125;/comments · check-runs</span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 no-underline text-[10px]">
                    BLOCKED
                  </span>
                </div>
              </div>
            </SpotlightCard>

            {/* Card 3: Deterministic-First Verification */}
            <SpotlightCard accent="amber" stripe hoverLift className="md:col-span-3 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/30 font-mono text-[11px] font-semibold dark:text-amber-300">
                  Deterministic-First Verification
                </span>
                <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                3-Gate Verification Funnel
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Eliminates phantom line citations before spending tokens on skeptic verification.
              </p>
              <div className="grid grid-cols-3 gap-2.5 pt-1 text-center">
                {[
                  { label: "1. Citation Gate", sub: "file + line + diff", tint: "border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-slate-950/80" },
                  { label: "2. Hindsight Gate", sub: "suppression match", tint: "border-emerald-300/80 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-slate-950/80" },
                  { label: "3. Skeptic LLM", sub: "flash / qwen3-32b", tint: "border-indigo-300/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-slate-950/80" },
                ].map((g) => (
                  <div key={g.label} className={`rounded-xl border p-3 ${g.tint}`}>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{g.label}</div>
                    <div className="text-[10px] font-mono text-slate-600 dark:text-slate-400 mt-1">
                      {g.sub}
                    </div>
                  </div>
                ))}
              </div>
            </SpotlightCard>

            {/* Card 4: Supabase + Multi-Provider LLM */}
            <SpotlightCard accent="indigo" stripe hoverLift className="md:col-span-3 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-100 border border-indigo-300 text-indigo-800 dark:bg-indigo-500/15 dark:border-indigo-500/30 font-mono text-[11px] font-semibold dark:text-indigo-300">
                  Multi-Provider & Supabase Ready
                </span>
                <Cpu className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                Enterprise Postgres, Local Embeddings, Dual LLM
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                14 RLS-enabled Supabase tables, <code className="font-mono">SECURITY INVOKER</code> RPCs, local CPU <code className="font-mono">all-MiniLM-L6-v2</code> embeddings, and native Gemini 2.5 or Groq inference.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                {[
                  { name: "Gemini 2.5 Pro / Flash", cls: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-slate-950/80 dark:text-indigo-300 dark:border-white/10" },
                  { name: "Groq gpt-oss-120b", cls: "bg-pink-100 text-pink-800 border-pink-200 dark:bg-slate-950/80 dark:text-pink-300 dark:border-white/10" },
                  { name: "Qwen3-32B Verifier", cls: "bg-violet-100 text-violet-800 border-violet-200 dark:bg-slate-950/80 dark:text-violet-300 dark:border-white/10" },
                  { name: "Supabase RLS", cls: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-slate-950/80 dark:text-emerald-300 dark:border-white/10" },
                  { name: "HNSW Cosine", cls: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-slate-950/80 dark:text-cyan-300 dark:border-white/10" },
                ].map((chip) => (
                  <span key={chip.name} className={`px-2.5 py-1 rounded-lg border font-medium ${chip.cls}`}>
                    {chip.name}
                  </span>
                ))}
              </div>
            </SpotlightCard>
          </div>
        </section>

        {/* DEPLOYMENT & WORKSPACE LAUNCH */}
        <section id="deploy" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-8">
          <div className="relative rounded-3xl glass-surface-elevated border border-indigo-200/80 dark:border-white/[0.1] p-6 sm:p-10 space-y-8 overflow-hidden">
            <div
              aria-hidden
              className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-emerald-400 via-cyan-400 via-indigo-500 to-fuchsia-500"
            />
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <div className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Ready to Deploy Enterprise Stack
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  Boot locally in one command or deploy with Docker & Supabase.
                </h2>
              </div>

              <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-950/90 border border-indigo-200/75 dark:border-white/10">
                {DEPLOY_MODES.map((tab) => {
                  const active = deployTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDeployTab(tab.id)}
                      className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? "text-white"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="deploy-mode-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={currentDeploy.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="rounded-2xl bg-slate-900 dark:bg-[#03060f] border border-indigo-200/60 dark:border-white/[0.08] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono text-[10px]">
                      {currentDeploy.badge}
                    </span>
                  </div>
                  <div className="font-mono text-sm sm:text-base text-emerald-300">
                    $ {currentDeploy.cmd}
                  </div>
                  <p className="text-xs text-slate-300 max-w-2xl">{currentDeploy.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCommand(currentDeploy.cmd)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-mono text-slate-100 shrink-0 transition-colors"
                >
                  {copiedCmd ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Command
                    </>
                  )}
                </button>
              </motion.div>
            </AnimatePresence>

            {/* Quick Route Portal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  to: "/overview",
                  title: "Command Center",
                  sub: "KPIs, Learning Curve & 1-click ablation",
                  icon: GitCompare,
                  iconCls: "text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-500/15",
                },
                {
                  to: "/repositories",
                  title: "Repositories & AST",
                  sub: "Register PAT repos & browse AST chunks",
                  icon: FolderGit2,
                  iconCls: "text-cyan-600 dark:text-cyan-400 bg-cyan-100 dark:bg-cyan-500/15",
                },
                {
                  to: "/reviews",
                  title: "PR Reviews Explorer",
                  sub: "7-stage pipeline & feedback training",
                  icon: GitPullRequest,
                  iconCls: "text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-500/15",
                },
                {
                  to: "/memory",
                  title: "Memory Studio",
                  sub: "Manage team conventions & semantic search",
                  icon: Brain,
                  iconCls: "text-pink-600 dark:text-pink-400 bg-pink-100 dark:bg-pink-500/15",
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.to}
                    to={card.to}
                    className="group rounded-2xl bg-white/85 hover:bg-white dark:bg-slate-950/75 dark:hover:bg-slate-900/90 border border-indigo-200/75 dark:border-white/[0.07] hover:border-indigo-400 p-4 transition-all hover:-translate-y-1 shadow-sm flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-200 transition-colors">
                        <span className={`p-1.5 rounded-lg ${card.iconCls}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        {card.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
                        {card.sub}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-indigo-200/70 dark:border-white/[0.07] bg-white/75 dark:bg-slate-950/80 backdrop-blur-xl py-10 relative z-10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <div className="font-bold text-slate-900 dark:text-slate-200">
                CodeSight Enterprise PR Reviewer
              </div>
              <div className="text-slate-500">
                Adaptive Engineering Memory · Commit-Pinned Hybrid RAG · Enterprise PR Intelligence
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono">
            <Link to="/overview" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Command Center
            </Link>
            <Link to="/repositories" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Repositories
            </Link>
            <Link to="/reviews" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Reviews
            </Link>
            <Link to="/memory" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Memory Studio
            </Link>
            <Link to="/analytics" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Analytics
            </Link>
            <Link to="/settings" className="hover:text-indigo-600 dark:hover:text-white transition-colors">
              Guardrails
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
