import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Brain, FolderGit2, Plus, RefreshCw } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { Repository } from "../types";
import { fmtTime, shortSha, StatusPill } from "../components/Badges";
import {
  PageShell,
  ShimmerButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from "../components/MotionPrimitives";

export default function RepositoriesPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [url, setUrl] = useState("");
  const [language, setLanguage] = useState("python");
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      setRepos(await api.listRepositories());
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const anyIndexing = repos.some((r) => r.indexing_status === "indexing");
    if (anyIndexing && pollRef.current == null) {
      pollRef.current = window.setInterval(load, 3000);
    } else if (!anyIndexing && pollRef.current != null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current != null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [repos, load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setAdding(true);
    setErr(null);
    try {
      await api.addRepository(url.trim(), language);
      setUrl("");
      await load();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.detail : String(e2));
    } finally {
      setAdding(false);
    }
  };

  const triggerIndex = async (id: number) => {
    setErr(null);
    try {
      await api.indexRepository(id);
      await load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  };

  return (
    <PageShell className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Repositories & Knowledge Indexing
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
          Register GitHub repositories via read-only fine-grained PAT. Each repository receives an isolated Hindsight memory bank and commit-pinned AST vector index.
        </p>
      </div>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      <SpotlightCard accent="indigo" stripe className="p-4 sm:p-5">
        <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="owner/repo or https://github.com/owner/repo"
            className="flex-1 bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="python">Python</option>
            <option value="typescript">TypeScript / JS</option>
            <option value="multi">Multi-language</option>
          </select>
          <ShimmerButton type="submit" disabled={adding}>
            <Plus className="w-4 h-4" />
            {adding ? "Validating PAT…" : "Register Repository"}
          </ShimmerButton>
        </form>
      </SpotlightCard>

      <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {repos.map((repo) => (
          <StaggerItem key={repo.id}>
            <SpotlightCard
              accent="cyan"
              stripe
              hoverLift
              className="p-5 flex flex-col justify-between gap-4 h-full"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/15 to-cyan-500/20 border border-indigo-300/80 dark:border-indigo-400/30 flex items-center justify-center shrink-0">
                      <FolderGit2 className="w-5 h-5 text-indigo-600 dark:text-indigo-300" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/repositories/${repo.id}`}
                        className="font-mono text-sm font-bold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-300 truncate block transition-colors"
                      >
                        {repo.full_name}
                      </Link>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>{repo.language}</span>
                        <span>·</span>
                        <span className="font-mono">{repo.default_branch || "main"}</span>
                        {repo.is_demo && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/30 dark:text-indigo-300 text-[10px] font-mono">
                            DEMO WORKSPACE
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <StatusPill status={repo.indexing_status} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs bg-white/80 dark:bg-slate-950/75 border border-indigo-100 dark:border-white/[0.06] rounded-xl p-3.5">
                  <div>
                    <div className="text-slate-500 text-[11px]">Indexed Commit</div>
                    <div className="font-mono font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {shortSha(repo.last_indexed_sha)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Last Indexed</div>
                    <div className="text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                      {fmtTime(repo.indexed_at)}
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 pt-2 border-t border-indigo-100 dark:border-white/[0.06]">
                    <Brain className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono truncate">Bank: {repo.hindsight_bank_id}</span>
                  </div>
                </div>

                {repo.indexing_error && (
                  <div className="mt-2.5 text-xs text-rose-600 dark:text-rose-400">
                    {repo.indexing_error}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-indigo-100 dark:border-white/[0.06]">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => triggerIndex(repo.id)}
                  disabled={repo.indexing_status === "indexing" || repo.is_demo}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 disabled:opacity-50 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      repo.indexing_status === "indexing" ? "animate-spin" : ""
                    }`}
                  />
                  {repo.indexing_status === "indexed" ? "Re-index Head" : "Index Repo"}
                </motion.button>
                <Link
                  to={`/repositories/${repo.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-100 hover:bg-indigo-200/80 dark:bg-indigo-500/20 dark:hover:bg-indigo-500/30 border border-indigo-300 dark:border-indigo-400/35 text-xs font-semibold text-indigo-800 dark:text-indigo-200 transition-colors"
                >
                  Open PRs & Memory <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </StaggerGrid>
    </PageShell>
  );
}
