import { useEffect } from "react";
import { motion, useMotionTemplate, useMotionValue, useSpring } from "framer-motion";
import { useTheme } from "../context/ThemeContext";

const FLOATING_NODES = [
  { x: "12%", y: "18%", size: 10, color: "bg-indigo-400/50 dark:bg-indigo-400/60", dur: 7, delay: 0 },
  { x: "82%", y: "14%", size: 12, color: "bg-cyan-400/55 dark:bg-cyan-400/60", dur: 8.5, delay: 0.6 },
  { x: "24%", y: "72%", size: 9, color: "bg-emerald-400/55 dark:bg-emerald-400/55", dur: 9, delay: 1.2 },
  { x: "76%", y: "66%", size: 11, color: "bg-fuchsia-400/50 dark:bg-fuchsia-400/55", dur: 7.5, delay: 0.4 },
  { x: "52%", y: "34%", size: 8, color: "bg-amber-400/55 dark:bg-amber-400/50", dur: 10, delay: 1.8 },
  { x: "90%", y: "44%", size: 9, color: "bg-violet-400/55 dark:bg-violet-400/55", dur: 8, delay: 0.9 },
];

export default function AnimatedWallpaper({
  intensity = "rich",
}: {
  intensity?: "rich" | "subtle";
}) {
  const { theme } = useTheme();
  const pointerX = useMotionValue(50);
  const pointerY = useMotionValue(35);
  const smoothX = useSpring(pointerX, { stiffness: 60, damping: 24 });
  const smoothY = useSpring(pointerY, { stiffness: 60, damping: 24 });

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!window.innerWidth || !window.innerHeight) return;
      pointerX.set((e.clientX / window.innerWidth) * 100);
      pointerY.set((e.clientY / window.innerHeight) * 100);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [pointerX, pointerY]);

  const cursorGlow = useMotionTemplate`radial-gradient(640px circle at ${smoothX}% ${smoothY}%, ${
    theme === "dark"
      ? "rgba(99, 102, 241, 0.14), rgba(6, 182, 212, 0.06) 45%, transparent 72%"
      : "rgba(99, 102, 241, 0.13), rgba(236, 72, 153, 0.07) 42%, transparent 72%"
  })`;

  const isRich = intensity === "rich";

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {/* Base Ambient Canvas Gradient */}
      <div
        className={`absolute inset-0 transition-colors duration-500 ${
          theme === "dark"
            ? "bg-[radial-gradient(ellipse_at_top,_#0b1126_0%,_#030712_65%)]"
            : "bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f1f5ff_48%,_#eefbf7_100%)]"
        }`}
      />

      {/* Animated Architectural Grid + Dot Matrix */}
      <motion.div
        animate={{ backgroundPosition: ["0px 0px", "42px 42px"] }}
        transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
        className={`absolute inset-0 bg-grid-pattern ${
          isRich ? "opacity-85 dark:opacity-65" : "opacity-55 dark:opacity-40"
        }`}
      />
      <div
        className={`absolute inset-0 bg-dot-matrix ${
          isRich ? "opacity-45 dark:opacity-35" : "opacity-25 dark:opacity-20"
        }`}
      />

      {/* Colorful Drifting Aurora Mesh Ribbons */}
      <motion.div
        animate={{
          x: [0, 75, -45, 0],
          y: [0, -45, 35, 0],
          scale: [1, 1.12, 0.94, 1],
          rotate: [0, 8, -6, 0],
        }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        className={`absolute -top-40 -left-24 w-[620px] h-[620px] rounded-full blur-[110px] ${
          isRich
            ? "bg-gradient-to-br from-indigo-400/35 via-violet-400/25 to-cyan-300/30 dark:from-indigo-600/28 dark:via-violet-600/20 dark:to-cyan-500/20"
            : "bg-gradient-to-br from-indigo-400/22 via-violet-400/15 to-cyan-300/18 dark:from-indigo-600/18 dark:via-violet-600/12 dark:to-cyan-500/12"
        }`}
      />

      <motion.div
        animate={{
          x: [0, -70, 50, 0],
          y: [0, 55, -35, 0],
          scale: [1.05, 0.92, 1.1, 1.05],
          rotate: [0, -10, 6, 0],
        }}
        transition={{ duration: 21, repeat: Infinity, ease: "easeInOut" }}
        className={`absolute top-1/4 -right-32 w-[600px] h-[600px] rounded-full blur-[120px] ${
          isRich
            ? "bg-gradient-to-tr from-fuchsia-400/30 via-pink-300/25 to-amber-300/25 dark:from-fuchsia-600/22 dark:via-rose-500/15 dark:to-amber-500/15"
            : "bg-gradient-to-tr from-fuchsia-400/18 via-pink-300/14 to-amber-300/15 dark:from-fuchsia-600/14 dark:via-rose-500/10 dark:to-amber-500/10"
        }`}
      />

      <motion.div
        animate={{
          x: [0, 60, -55, 0],
          y: [0, -50, 30, 0],
          scale: [0.95, 1.1, 1, 0.95],
        }}
        transition={{ duration: 23, repeat: Infinity, ease: "easeInOut" }}
        className={`absolute -bottom-36 left-1/3 w-[560px] h-[560px] rounded-full blur-[120px] ${
          isRich
            ? "bg-gradient-to-tr from-emerald-400/30 via-teal-300/25 to-sky-400/25 dark:from-emerald-500/22 dark:via-teal-500/15 dark:to-sky-500/18"
            : "bg-gradient-to-tr from-emerald-400/18 via-teal-300/15 to-sky-400/15 dark:from-emerald-500/14 dark:via-teal-500/10 dark:to-sky-500/12"
        }`}
      />

      {/* Flowing Conic / Diagonal Prismatic Ribbon */}
      <motion.div
        animate={{
          rotate: [0, 360],
        }}
        transition={{ duration: 48, repeat: Infinity, ease: "linear" }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1100px] h-[1100px] rounded-full opacity-35 dark:opacity-20 blur-[90px]"
        style={{
          background:
            "conic-gradient(from 0deg, rgba(99,102,241,0.22), rgba(6,182,212,0.18), rgba(16,185,129,0.20), rgba(244,114,182,0.20), rgba(245,158,11,0.16), rgba(99,102,241,0.22))",
        }}
      />

      {/* Animated SVG Neural Streams */}
      <svg
        className="absolute inset-0 w-full h-full opacity-40 dark:opacity-30"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="cs-wave-1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0" />
            <stop offset="35%" stopColor="#06b6d4" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#ec4899" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cs-wave-2" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0" />
            <stop offset="45%" stopColor="#10b981" stopOpacity="0.4" />
            <stop offset="75%" stopColor="#f59e0b" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>

        <motion.path
          d="M -80 260 C 320 140, 620 420, 1020 230 C 1240 120, 1380 280, 1540 200"
          fill="none"
          stroke="url(#cs-wave-1)"
          strokeWidth="2"
          strokeDasharray="14 14"
          animate={{ strokeDashoffset: [0, -280] }}
          transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
        />
        <motion.path
          d="M -80 650 C 280 520, 640 760, 1000 580 C 1220 470, 1360 660, 1540 560"
          fill="none"
          stroke="url(#cs-wave-2)"
          strokeWidth="2"
          strokeDasharray="10 18"
          animate={{ strokeDashoffset: [0, 280] }}
          transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
        />
      </svg>

      {/* Floating Luminous Particles */}
      {isRich &&
        FLOATING_NODES.map((node, idx) => (
          <motion.div
            key={idx}
            style={{ left: node.x, top: node.y, width: node.size, height: node.size }}
            animate={{
              y: [0, -22, 10, 0],
              x: [0, 12, -10, 0],
              scale: [1, 1.35, 0.9, 1],
              opacity: [0.45, 0.9, 0.5, 0.45],
            }}
            transition={{
              duration: node.dur,
              delay: node.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className={`absolute rounded-full ${node.color} blur-[1px] shadow-[0_0_20px_currentColor]`}
          />
        ))}

      {/* Interactive Pointer Halo */}
      <motion.div className="absolute inset-0" style={{ background: cursorGlow }} />
    </div>
  );
}
