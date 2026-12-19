import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { GitPullRequest, Search } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { ReviewListItem } from "../types";
import { fmtTime, shortSha, StatusPill } from "../components/Badges";
import { PageShell, SpotlightCard } from "../components/MotionPrimitives";

const MODE_OPTIONS = [
  { id: "all", label: "All Modes" },
  { id: "hindsight", label: "Hindsight" },
  { id: "stateless", label: "Stateless" },
] as const;

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .listReviews(modeFilter === "all" ? undefined : { memory_mode: modeFilter })
      .then((data) => {
        setReviews(data);
        setErr(null);
      })
      .catch((e) => setErr(e instanceof ApiError ? e.detail : String(e)));
  }, [modeFilter]);

  const filtered = reviews.filter(
    (r) =>
      r.pr_title.toLowerCase().includes(search.toLowerCase()) ||
      r.repository_full_name.toLowerCase().includes(search.toLowerCase()) ||
      String(r.pr_number).includes(search)
  );

  return (
    <PageShell className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <GitPullRequest className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            PR Reviews
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Audit trail of every on-demand PR review across repositories and memory modes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter PR or repo…"
              className="pl-9 pr-3.5 py-2 bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-950/90 border border-indigo-200/80 dark:border-white/10">
            {MODE_OPTIONS.map((opt) => {
              const active = modeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeFilter(opt.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="reviews-mode-filter"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      <SpotlightCard accent="indigo" stripe className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-indigo-100 dark:border-white/[0.07] text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-indigo-50/70 dark:bg-slate-950/70 font-mono text-[11px]">
            <tr>
              <th className="px-5 py-3.5">Pull Request</th>
              <th className="px-5 py-3.5">Commit</th>
              <th className="px-5 py-3.5">Memory Mode</th>
              <th className="px-5 py-3.5">Surfaced / Suppressed</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-indigo-100/80 dark:divide-white/[0.06]">
            {filtered.map((r) => (
              <tr
                key={r.id}
                className="hover:bg-indigo-50/55 dark:hover:bg-white/[0.025] transition-colors"
              >
                <td className="px-5 py-4">
                  <Link
                    to={`/reviews/${r.id}`}
                    className="font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-300 block transition-colors"
                  >
                    <span className="font-mono text-indigo-600 dark:text-indigo-400">
                      {r.repository_full_name} #{r.pr_number}
                    </span>{" "}
                    <span className="text-slate-400 dark:text-slate-500">·</span> {r.pr_title}
                  </Link>
                </td>
                <td className="px-5 py-4 font-mono text-slate-500 dark:text-slate-400">
                  {shortSha(r.head_sha)}
                </td>
                <td className="px-5 py-4">
                  <span
                    className={`px-2.5 py-0.5 rounded-md font-mono uppercase text-[10px] border ${
                      r.memory_mode === "hindsight"
                        ? "bg-indigo-100 text-indigo-700 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30"
                        : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                    }`}
                  >
                    {r.memory_mode}
                  </span>
                </td>
                <td className="px-5 py-4 text-slate-600 dark:text-slate-300 font-mono">
                  <strong className="text-slate-900 dark:text-white">{r.finding_count}</strong>{" "}
                  surfaced ·{" "}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {r.suppressed_by_memory_count}
                  </strong>{" "}
                  suppressed
                </td>
                <td className="px-5 py-4">
                  <StatusPill status={r.status} />
                </td>
                <td className="px-5 py-4 text-slate-500 dark:text-slate-400">
                  {fmtTime(r.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SpotlightCard>
    </PageShell>
  );
}
