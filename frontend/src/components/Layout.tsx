import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Brain,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Menu,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../services/api";
import type { HealthStatus } from "../types";
import AnimatedWallpaper from "./AnimatedWallpaper";
import { BrandLogo, EASE_OUT_EXPO, LiveBeacon } from "./MotionPrimitives";
import ThemeToggle from "./ThemeToggle";

const NAV_ITEMS = [
  { to: "/overview", label: "Command Center", icon: LayoutDashboard, end: true, color: "text-indigo-600 dark:text-indigo-300" },
  { to: "/repositories", label: "Repositories", icon: FolderGit2, color: "text-cyan-600 dark:text-cyan-300" },
  { to: "/reviews", label: "PR Reviews", icon: GitPullRequest, color: "text-emerald-600 dark:text-emerald-300" },
  { to: "/memory", label: "Hindsight Memory", icon: Brain, color: "text-fuchsia-600 dark:text-fuchsia-300" },
  { to: "/analytics", label: "Precision Analytics", icon: Activity, color: "text-amber-600 dark:text-amber-300" },
  { to: "/settings", label: "Guardrails & Config", icon: Settings, color: "text-violet-600 dark:text-violet-300" },
];

export default function Layout({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const currentSection = (() => {
    const p = location.pathname;
    if (p.startsWith("/overview")) return "Command Center";
    if (p.startsWith("/repositories/")) return "Repository Workspace";
    if (p.startsWith("/repositories")) return "Repositories";
    if (p.startsWith("/reviews/compare")) return "Memory Ablation";
    if (p.startsWith("/reviews/")) return "Review Inspector";
    if (p.startsWith("/reviews")) return "PR Reviews";
    if (p.startsWith("/memory")) return "Hindsight Memory";
    if (p.startsWith("/analytics")) return "Precision Analytics";
    if (p.startsWith("/settings")) return "Guardrails & Config";
    return "Workspace";
  })();

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-indigo-200/70 dark:border-white/[0.07]">
        <Link to="/" className="flex items-center gap-2.5 group">
          <BrandLogo animated />
          <div>
            <div className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-200 transition-colors">
              CodeSight
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Hindsight PR Engine
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1.5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end, color }) => (
          <NavLink key={to} to={to} end={end} className="block relative">
            {({ isActive }) => (
              <div
                className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${
                  isActive
                    ? "text-indigo-950 dark:text-white"
                    : "text-slate-600 hover:text-slate-950 hover:bg-indigo-50/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/[0.04]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500/18 via-violet-500/14 to-cyan-500/15 dark:from-indigo-500/25 dark:via-violet-500/18 dark:to-cyan-500/15 border border-indigo-300 dark:border-indigo-400/40 shadow-[0_8px_20px_-10px_rgba(99,102,241,0.45)]"
                  />
                )}
                <Icon
                  className={`w-4 h-4 relative z-10 transition-colors ${
                    isActive ? color : "text-slate-500 dark:text-slate-400"
                  }`}
                />
                <span className="relative z-10">{label}</span>
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-indigo-200/70 dark:border-white/[0.07]">
        <Link
          to="/"
          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-50 via-white to-cyan-50 hover:from-indigo-100 hover:to-cyan-100 dark:from-slate-900/80 dark:via-slate-900/70 dark:to-slate-900/80 dark:hover:bg-slate-800/80 border border-indigo-200/80 dark:border-white/[0.08] text-xs font-semibold text-indigo-800 dark:text-slate-200 transition-all shadow-sm"
        >
          <span className="inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Product Landing
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-indigo-500 dark:text-slate-400" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex text-slate-900 dark:text-slate-100 relative">
      <AnimatedWallpaper intensity="subtle" />

      {/* Desktop Sidebar */}
      <aside className="w-64 shrink-0 border-r border-indigo-200/70 dark:border-white/[0.08] bg-white/75 dark:bg-[#040815]/85 backdrop-blur-xl hidden md:flex flex-col sticky top-0 h-screen z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-sm z-40 md:hidden"
            />
            <motion.aside
              initial={{ x: -272 }}
              animate={{ x: 0 }}
              exit={{ x: -272 }}
              transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
              className="fixed inset-y-0 left-0 w-64 bg-white/95 dark:bg-[#050a18]/95 backdrop-blur-xl border-r border-indigo-200 dark:border-white/10 z-50 md:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="h-16 border-b border-indigo-200/70 dark:border-white/[0.08] bg-white/75 dark:bg-[#030712]/75 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 md:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-xl border border-indigo-200 dark:border-white/10 bg-white/90 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <Link to="/" className="flex items-center gap-2">
              <BrandLogo size="sm" />
              <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                CodeSight
              </span>
            </Link>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span className="text-indigo-600 dark:text-indigo-400 font-mono">CodeSight</span>
            <span className="text-slate-400 dark:text-slate-600">/</span>
            <span className="text-slate-900 dark:text-white">{currentSection}</span>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <ThemeToggle />
            <div className="px-2.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/85 border border-indigo-200/80 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 shadow-sm">
              LLM:{" "}
              <span className="font-mono font-semibold text-indigo-700 dark:text-slate-100">
                {health?.llm.active_provider || "demo-sim"}
              </span>
            </div>
            <LiveBeacon color={health?.status === "ok" ? "emerald" : "amber"} />
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
