import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  type HTMLMotionProps,
} from "framer-motion";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useTheme } from "../context/ThemeContext";

export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export type AccentColor = "indigo" | "emerald" | "amber" | "rose" | "cyan" | "violet" | "pink";

const ACCENT_GLOW_DARK: Record<AccentColor, string> = {
  indigo: "rgba(99, 102, 241, 0.22)",
  emerald: "rgba(16, 185, 129, 0.22)",
  amber: "rgba(245, 158, 11, 0.20)",
  rose: "rgba(244, 63, 94, 0.20)",
  cyan: "rgba(6, 182, 212, 0.22)",
  violet: "rgba(139, 92, 246, 0.22)",
  pink: "rgba(236, 72, 153, 0.22)",
};

const ACCENT_GLOW_LIGHT: Record<AccentColor, string> = {
  indigo: "rgba(99, 102, 241, 0.14)",
  emerald: "rgba(16, 185, 129, 0.14)",
  amber: "rgba(245, 158, 11, 0.14)",
  rose: "rgba(244, 63, 94, 0.14)",
  cyan: "rgba(6, 182, 212, 0.14)",
  violet: "rgba(139, 92, 246, 0.14)",
  pink: "rgba(236, 72, 153, 0.14)",
};

const ACCENT_STRIPE: Record<AccentColor, string> = {
  indigo: "from-indigo-500 via-violet-500 to-cyan-400",
  emerald: "from-emerald-400 via-teal-400 to-cyan-500",
  amber: "from-amber-400 via-orange-400 to-pink-500",
  rose: "from-rose-500 via-pink-500 to-amber-400",
  cyan: "from-cyan-400 via-sky-500 to-indigo-500",
  violet: "from-violet-500 via-fuchsia-500 to-indigo-500",
  pink: "from-pink-500 via-fuchsia-500 to-violet-500",
};

export function BrandLogo({
  size = "md",
  animated = false,
}: {
  size?: "sm" | "md" | "lg";
  animated?: boolean;
}) {
  const dims =
    size === "sm"
      ? "w-7 h-7 rounded-lg"
      : size === "lg"
      ? "w-10 h-10 rounded-xl"
      : "w-8 h-8 rounded-lg";

  return (
    <div
      className={`relative ${dims} bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 flex items-center justify-center shadow-[0_8px_24px_-6px_rgba(99,102,241,0.65)] shrink-0 overflow-hidden`}
    >
      {animated && (
        <motion.div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent"
          animate={{ x: ["-120%", "140%"] }}
          transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.6 }}
        />
      )}
      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 relative z-10" aria-hidden>
        <path
          d="M12 2.5L19.5 5.8V11.6C19.5 16.5 16.3 20.6 12 22C7.7 20.6 4.5 16.5 4.5 11.6V5.8L12 2.5Z"
          stroke="#ffffff"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M8.8 12.2L11 14.4L15.4 9.8"
          stroke="#a7f3d0"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function LiveBeacon({
  color = "emerald",
  label,
}: {
  color?: "emerald" | "amber" | "indigo" | "rose";
  label?: string;
}) {
  const dotColor =
    color === "emerald"
      ? "bg-emerald-500 dark:bg-emerald-400"
      : color === "amber"
      ? "bg-amber-500 dark:bg-amber-400"
      : color === "rose"
      ? "bg-rose-500 dark:bg-rose-400"
      : "bg-indigo-500 dark:bg-indigo-400";

  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative flex h-2.5 w-2.5">
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-70 ${dotColor}`}
        />
        <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${dotColor}`} />
      </span>
      {label && (
        <span className="text-xs font-mono text-slate-700 dark:text-slate-300">{label}</span>
      )}
    </span>
  );
}

export function SpotlightCard({
  children,
  className = "",
  accent = "indigo",
  hoverLift = false,
  stripe = false,
  ...rest
}: HTMLMotionProps<"div"> & {
  children: ReactNode;
  className?: string;
  accent?: AccentColor;
  hoverLift?: boolean;
  stripe?: boolean;
}) {
  const { theme } = useTheme();
  const mouseX = useMotionValue(-320);
  const mouseY = useMotionValue(-320);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const glowColor = theme === "dark" ? ACCENT_GLOW_DARK[accent] : ACCENT_GLOW_LIGHT[accent];
  const spotlight = useMotionTemplate`radial-gradient(400px circle at ${mouseX}px ${mouseY}px, ${glowColor}, transparent 72%)`;

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      whileHover={
        hoverLift
          ? { y: -3, scale: 1.005, transition: { duration: 0.22, ease: EASE_OUT_EXPO } }
          : undefined
      }
      className={`group relative rounded-2xl glass-surface border border-indigo-200/75 dark:border-white/[0.09] hover:border-indigo-400/70 dark:hover:border-indigo-400/35 transition-colors overflow-hidden ${className}`}
      {...rest}
    >
      {stripe && (
        <div
          aria-hidden
          className={`absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r ${ACCENT_STRIPE[accent]} opacity-90`}
        />
      )}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: spotlight }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  duration = 0.85,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const controls = animate(prevRef.current, value, {
      duration,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => setDisplay(latest),
      onComplete: () => {
        prevRef.current = value;
      },
    });
    return () => controls.stop();
  }, [value, duration]);

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function StaggerGrid({
  children,
  className = "",
  stagger = 0.06,
  inView = false,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  inView?: boolean;
}) {
  const variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: stagger,
      },
    },
  };

  if (inView) {
    return (
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.12 }}
        variants={variants}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div initial="hidden" animate="visible" variants={variants} className={className}>
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.44, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function PageShell({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ShimmerButton({
  children,
  className = "",
  disabled,
  onClick,
  type = "button",
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { scale: 1.02, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 bg-[length:200%_200%] animate-gradient-flow px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(99,102,241,0.75)] hover:shadow-[0_16px_38px_-8px_rgba(79,70,229,0.9)] disabled:opacity-50 disabled:cursor-not-allowed transition-shadow ${className}`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent group-hover:animate-[shimmer_1.2s_ease-in-out]"
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
}

export function SkeletonCard({ className = "h-28" }: { className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-indigo-200/70 dark:border-white/[0.06] bg-white/70 dark:bg-slate-900/50 ${className}`}
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-indigo-400/15 dark:via-white/[0.05] to-transparent" />
    </div>
  );
}
