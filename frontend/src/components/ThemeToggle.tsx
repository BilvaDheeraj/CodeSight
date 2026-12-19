import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { EASE_OUT_EXPO } from "./MotionPrimitives";

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <motion.button
      type="button"
      onClick={toggleTheme}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.95 }}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
      className="group relative inline-flex items-center gap-2 rounded-xl border border-indigo-200/80 dark:border-white/10 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-sm hover:border-indigo-400/70 dark:hover:border-indigo-400/50 transition-colors overflow-hidden"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-r from-amber-500/10 via-indigo-500/10 to-cyan-500/10"
      />
      <div className="relative flex h-5 w-5 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400/25 via-indigo-500/20 to-cyan-400/25">
        <AnimatePresence mode="wait" initial={false}>
          {isDark ? (
            <motion.span
              key="moon"
              initial={{ rotate: -45, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 45, scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="text-indigo-300"
            >
              <Moon className="w-3.5 h-3.5" />
            </motion.span>
          ) : (
            <motion.span
              key="sun"
              initial={{ rotate: 45, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: -45, scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="text-amber-500"
            >
              <Sun className="w-3.5 h-3.5" />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {!compact && (
        <span className="relative z-10 font-mono text-[11px] hidden sm:inline">
          {isDark ? "Dark" : "Light"}
        </span>
      )}
    </motion.button>
  );
}
