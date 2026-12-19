import type { MemoryType, Severity } from "../types";

export function shortSha(sha?: string | null): string {
  return sha ? sha.slice(0, 7) : "—";
}

export function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function fmtDuration(start?: string | null, end?: string | null): string {
  if (!start || !end) return "—";
  const s = (new Date(end).getTime() - new Date(start).getTime()) / 1000;
  if (!Number.isFinite(s) || s < 0) return "—";
  return `${s.toFixed(1)}s`;
}

const SEV_STYLES: Record<Severity, string> = {
  critical:
    "bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/35 shadow-[0_0_16px_-6px_rgba(244,63,94,0.45)]",
  high: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35",
  medium:
    "bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-500/15 dark:text-yellow-200 dark:border-yellow-500/30",
  low: "bg-sky-100 text-sky-700 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
  info: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-700/40 dark:text-slate-300 dark:border-slate-600/50",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase tracking-wider border ${
        SEV_STYLES[severity] || SEV_STYLES.info
      }`}
    >
      {severity}
    </span>
  );
}

const MEM_STYLES: Record<MemoryType, string> = {
  convention:
    "bg-indigo-100 text-indigo-700 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/35",
  suppression:
    "bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35",
  world_fact:
    "bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/35",
  experience:
    "bg-violet-100 text-violet-700 border-violet-300 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/35",
};

export function MemoryTypeBadge({ type }: { type: MemoryType }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono uppercase tracking-wide border ${
        MEM_STYLES[type] || MEM_STYLES.experience
      }`}
    >
      {type.replace("_", " ")}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const isOk = status === "done" || status === "indexed";
  const isActive = status === "running" || status === "indexing" || status === "queued";
  const isFail = status === "failed";

  const styles = isOk
    ? "bg-emerald-100/90 text-emerald-700 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
    : isActive
    ? "bg-amber-100/90 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
    : isFail
    ? "bg-rose-100/90 text-rose-700 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30"
    : "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-300 dark:border-white/10";

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium border ${styles}`}
    >
      <span className="relative flex h-1.5 w-1.5">
        {isActive && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 dark:bg-amber-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex rounded-full h-1.5 w-1.5 ${
            isOk
              ? "bg-emerald-500 dark:bg-emerald-400"
              : isFail
              ? "bg-rose-500 dark:bg-rose-400"
              : isActive
              ? "bg-amber-500 dark:bg-amber-400"
              : "bg-slate-500 dark:bg-slate-400"
          }`}
        />
      </span>
      {status.replace("_", " ")}
    </span>
  );
}
