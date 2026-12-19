import { useState } from "react";
import { motion } from "framer-motion";
import type { AnalyticsOverview } from "../types";
import { useTheme } from "../context/ThemeContext";
import { EASE_OUT_EXPO } from "./MotionPrimitives";

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export default function LearningCurveChart({
  points,
  heightClass = "h-60",
  highlightLabel,
}: {
  points: AnalyticsOverview["learning_curve"];
  heightClass?: string;
  highlightLabel?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { theme } = useTheme();
  const isDark = theme === "dark";

  if (!points.length) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-indigo-200 dark:border-white/10 rounded-xl bg-white/60 dark:bg-slate-950/40">
        Run reviews to populate the Hindsight precision learning curve.
      </div>
    );
  }

  const w = 680;
  const h = 230;
  const padX = 48;
  const padY = 30;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padX + innerW / 2
        : padX + (idx / (points.length - 1)) * innerW;
    const y = padY + ((100 - pt.precision_score) / 100) * innerH;
    return { x, y, pt };
  });

  const linePath = buildSmoothPath(coords);
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x} ${padY + innerH} L ${coords[0].x} ${
          padY + innerH
        } Z`
      : "";

  const highlightedIdx = highlightLabel
    ? coords.findIndex((c) => c.pt.label === highlightLabel)
    : -1;
  const resolvedIdx = hoveredIdx !== null ? hoveredIdx : highlightedIdx >= 0 ? highlightedIdx : null;
  const activePoint = resolvedIdx !== null ? coords[resolvedIdx] : null;

  return (
    <div className="w-full relative">
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className={`w-full ${heightClass} select-none`}>
          <defs>
            <linearGradient id="cs-curve-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={isDark ? 0.38 : 0.25} />
              <stop offset="55%" stopColor="#06b6d4" stopOpacity={isDark ? 0.14 : 0.12} />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="cs-curve-stroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="35%" stopColor="#ec4899" />
              <stop offset="65%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <filter id="cs-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {[25, 50, 75, 100].map((val) => {
            const y = padY + ((100 - val) / 100) * innerH;
            return (
              <g key={val}>
                <line
                  x1={padX}
                  y1={y}
                  x2={w - padX}
                  y2={y}
                  stroke={isDark ? "#1e293b" : "#cbd5e1"}
                  strokeOpacity={isDark ? 0.8 : 0.75}
                  strokeDasharray="3 4"
                />
                <text
                  x={padX - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {coords.length > 1 && (
            <motion.path
              d={areaPath}
              fill="url(#cs-curve-area)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
            />
          )}

          {coords.length > 1 && (
            <motion.path
              d={linePath}
              fill="none"
              stroke="url(#cs-curve-stroke)"
              strokeWidth="3.2"
              strokeLinecap="round"
              filter="url(#cs-glow)"
              pathLength={1}
              strokeDasharray="1"
              initial={{ strokeDashoffset: 1 }}
              animate={{ strokeDashoffset: 0 }}
              transition={{ duration: 1.05, ease: EASE_OUT_EXPO }}
            />
          )}

          {activePoint && (
            <line
              x1={activePoint.x}
              y1={padY}
              x2={activePoint.x}
              y2={padY + innerH}
              stroke="#6366f1"
              strokeOpacity={0.45}
              strokeDasharray="3 3"
            />
          )}

          {coords.map(({ x, y, pt }, idx) => {
            const isHindsight = pt.memory_mode === "hindsight";
            const isHovered = resolvedIdx === idx;
            const nodeColor = isHindsight
              ? isDark
                ? "#34d399"
                : "#059669"
              : isDark
              ? "#fbbf24"
              : "#d97706";

            return (
              <g
                key={`${pt.review_id}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 14 : 9.5}
                  fill={nodeColor}
                  fillOpacity={isHovered ? 0.25 : 0.12}
                  className="transition-all duration-200"
                />
                <motion.circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 7 : 5.5}
                  fill={nodeColor}
                  stroke={isDark ? "#030712" : "#ffffff"}
                  strokeWidth="2.5"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2 + idx * 0.09, duration: 0.35, ease: EASE_OUT_EXPO }}
                />
                <text
                  x={x}
                  y={y - 14}
                  textAnchor="middle"
                  className="fill-slate-900 dark:fill-slate-100 text-[10px] font-mono font-bold"
                >
                  {pt.precision_score}%
                </text>
                <text
                  x={x}
                  y={h - 6}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {activePoint && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-2 rounded-xl border border-indigo-200 dark:border-white/10 bg-white/90 dark:bg-slate-950/90 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                activePoint.pt.memory_mode === "hindsight"
                  ? "bg-emerald-500 dark:bg-emerald-400"
                  : "bg-amber-500 dark:bg-amber-400"
              }`}
            />
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {activePoint.pt.label}
            </span>
            <span className="text-slate-500 dark:text-slate-400 uppercase font-mono text-[10px]">
              ({activePoint.pt.memory_mode})
            </span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
            <span>
              Precision:{" "}
              <strong className="text-slate-900 dark:text-white">
                {activePoint.pt.precision_score}%
              </strong>
            </span>
            <span>
              Memory Hits:{" "}
              <strong className="text-indigo-600 dark:text-indigo-300">
                {activePoint.pt.memory_hits}
              </strong>
            </span>
            <span>
              Noise Suppressed:{" "}
              <strong className="text-emerald-600 dark:text-emerald-300">
                {activePoint.pt.suppressed_noise}
              </strong>
            </span>
          </div>
        </motion.div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400 mt-2">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Hover any milestone node to inspect recalled memories & noise suppression telemetry
        </span>
        <div className="flex items-center gap-5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
            Stateless Baseline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
            Hindsight Memory Active
          </span>
        </div>
      </div>
    </div>
  );
}
