import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Brain, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { api, ApiError } from "../services/api";
import type {
  MemoryBank,
  MemoryEvent,
  MemoryItem,
  MemoryType,
  RecalledMemory,
} from "../types";
import { fmtTime, MemoryTypeBadge } from "../components/Badges";
import { PageShell, ShimmerButton, SpotlightCard } from "../components/MotionPrimitives";

const SAMPLE_QUERIES = [
  "settlement worker user_jwt and Decimal rounding",
  "idempotency_key tenant isolation on JournalWriter",
  "calculate_clearing_fee ROUND_HALF_EVEN float",
];

export default function MemoryStudioPage() {
  const [banks, setBanks] = useState<MemoryBank[]>([]);
  const [selectedBank, setSelectedBank] = useState<string>("");
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [events, setEvents] = useState<MemoryEvent[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Retain form
  const [memType, setMemType] = useState<MemoryType>("convention");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [filePattern, setFilePattern] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [retaining, setRetaining] = useState(false);

  // Recall / Reflect console
  const [query, setQuery] = useState(SAMPLE_QUERIES[0]);
  const [recalled, setRecalled] = useState<RecalledMemory[] | null>(null);
  const [reflection, setReflection] = useState<string | null>(null);
  const [querying, setQuerying] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadBankData = useCallback(async (bankId: string) => {
    try {
      const [its, evs] = await Promise.all([
        api.listMemoryItems(bankId),
        api.listMemoryEvents(bankId),
      ]);
      setItems(its);
      setEvents(evs);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  }, []);

  useEffect(() => {
    api
      .listMemoryBanks()
      .then((b) => {
        setBanks(b);
        if (b.length) {
          setSelectedBank(b[0].bank_id);
          loadBankData(b[0].bank_id);
        }
      })
      .catch((e) => setErr(e instanceof ApiError ? e.detail : String(e)));
  }, [loadBankData]);

  const activeBank = banks.find((b) => b.bank_id === selectedBank);

  const handleRetain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBank || !title.trim() || !content.trim()) return;
    setRetaining(true);
    setErr(null);
    try {
      await api.retainMemory({
        bank_id: selectedBank,
        memory_type: memType,
        title: title.trim(),
        content: content.trim(),
        file_pattern: filePattern.trim() || undefined,
        tags: tagsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setTitle("");
      setContent("");
      setFilePattern("");
      setTagsText("");
      await loadBankData(selectedBank);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.detail : String(e2));
    } finally {
      setRetaining(false);
    }
  };

  const runRecall = async () => {
    if (!selectedBank || !query.trim()) return;
    setQuerying(true);
    setErr(null);
    try {
      const res = await api.recallMemory({ bank_id: selectedBank, query: query.trim() });
      setRecalled(res.memories);
      await loadBankData(selectedBank);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setQuerying(false);
    }
  };

  const runReflect = async () => {
    if (!selectedBank || !query.trim()) return;
    setQuerying(true);
    setErr(null);
    try {
      const res = await api.reflectMemory({ bank_id: selectedBank, query: query.trim() });
      setReflection(res.summary);
      await loadBankData(selectedBank);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setQuerying(false);
    }
  };

  const removeItem = async (id: number) => {
    setErr(null);
    try {
      await api.deleteMemoryItem(id);
      if (selectedBank) await loadBankData(selectedBank);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    }
  };

  const visibleItems =
    typeFilter === "all" ? items : items.filter((i) => i.memory_type === typeFilter);

  return (
    <PageShell className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Brain className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            Hindsight Memory Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Inspect repository memory banks, teach conventions with{" "}
            <code className="font-mono text-indigo-700 dark:text-indigo-300">retain</code>, test{" "}
            <code className="font-mono text-indigo-700 dark:text-indigo-300">recall</code>, and synthesize models with{" "}
            <code className="font-mono text-indigo-700 dark:text-indigo-300">reflect</code>.
          </p>
        </div>

        <select
          value={selectedBank}
          onChange={(e) => {
            setSelectedBank(e.target.value);
            loadBankData(e.target.value);
          }}
          className="bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 focus:outline-none focus:border-indigo-500"
        >
          {banks.map((b) => (
            <option key={b.bank_id} value={b.bank_id}>
              {b.bank_id} ({b.name})
            </option>
          ))}
        </select>
      </div>

      {activeBank && (
        <SpotlightCard
          accent="violet"
          stripe
          className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300">
              Bank Mission · {activeBank.bank_id}
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeBank.mission}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 shrink-0">
            {[
              ["Skepticism", activeBank.skepticism],
              ["Literalism", activeBank.literalism],
              ["Empathy", activeBank.empathy],
            ].map(([lbl, val]) => (
              <div
                key={lbl as string}
                className="rounded-xl bg-white/85 dark:bg-slate-950/80 border border-indigo-100 dark:border-white/[0.07] px-3 py-2 text-center min-w-[82px]"
              >
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  {lbl as string}
                </div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {Number(val).toFixed(1)}
                </div>
              </div>
            ))}
          </div>
        </SpotlightCard>
      )}

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recall & Reflect Playground */}
        <SpotlightCard accent="indigo" stripe className="p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Live Recall & Reflect Playground
          </h2>

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUERIES.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => setQuery(sq)}
                className="px-2.5 py-1 rounded-lg bg-white/85 hover:bg-indigo-50 dark:bg-slate-950/80 dark:hover:bg-slate-900 border border-indigo-200/80 dark:border-white/[0.08] text-[11px] font-mono text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
              >
                {sq.slice(0, 34)}…
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          />

          <div className="flex items-center gap-2.5">
            <ShimmerButton disabled={querying} onClick={runRecall} className="px-3.5 py-2 text-xs">
              <Search className="w-3.5 h-3.5" /> Run Recall
            </ShimmerButton>
            <button
              type="button"
              disabled={querying}
              onClick={runReflect}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-300 dark:border-white/10 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" /> Run Reflect
            </button>
          </div>

          {reflection && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl bg-indigo-50/90 dark:bg-indigo-950/35 border border-indigo-300 dark:border-indigo-400/35 p-3.5 text-xs text-indigo-950 dark:text-indigo-100"
            >
              <div className="font-mono font-bold text-indigo-700 dark:text-indigo-300 mb-1">
                Synthesized Mental Model
              </div>
              {reflection}
            </motion.div>
          )}

          {recalled && (
            <div className="space-y-2.5">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Top {recalled.length} TEMPR memories retrieved:
              </div>
              {recalled.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl bg-white/85 dark:bg-slate-950/85 border border-indigo-100 dark:border-white/[0.08] p-3.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{m.title}</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      score {m.score.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-500"
                      style={{ width: `${Math.min(100, Math.round(m.score * 100))}%` }}
                    />
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{m.content}</p>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <MemoryTypeBadge type={m.memory_type} />
                    {m.match_reasons.map((r) => (
                      <span
                        key={r}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/[0.07] text-slate-700 dark:text-slate-300"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </SpotlightCard>

        {/* Retain Form */}
        <SpotlightCard accent="emerald" stripe className="p-5">
          <form onSubmit={handleRetain} className="space-y-3.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Retain New Engineering Memory
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={memType}
                onChange={(e) => setMemType(e.target.value as MemoryType)}
                className="bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="convention">Team Convention</option>
                <option value="suppression">False-Positive Suppression</option>
                <option value="world_fact">Architecture World Fact</option>
                <option value="experience">PR Experience</option>
              </select>
              <input
                type="text"
                value={filePattern}
                onChange={(e) => setFilePattern(e.target.value)}
                placeholder="File pattern (e.g. ledger/)"
                className="bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise rule title..."
              className="w-full bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Describe the team convention, invariant, or intentional pattern..."
              className="w-full bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Comma-separated tags (e.g. decimal, idempotency, mtls)"
              className="w-full bg-white/90 dark:bg-slate-950/90 border border-indigo-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <motion.button
              type="submit"
              disabled={retaining}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-xs font-semibold text-white shadow-[0_8px_24px_-8px_rgba(16,185,129,0.7)] transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              {retaining ? "Retaining…" : "Retain into Hindsight"}
            </motion.button>
          </form>
        </SpotlightCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Stored Memories ({visibleItems.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {["all", "convention", "suppression", "world_fact", "experience"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium border transition-colors ${
                    typeFilter === t
                      ? "bg-indigo-600 border-indigo-600 text-white dark:bg-indigo-500/25 dark:border-indigo-400/40 dark:text-indigo-200"
                      : "bg-white/85 border-indigo-200/80 text-slate-600 hover:text-slate-900 dark:bg-slate-950/70 dark:border-white/[0.07] dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {t.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {visibleItems.map((m) => (
              <SpotlightCard
                key={m.id}
                accent="indigo"
                className="p-4 flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <MemoryTypeBadge type={m.memory_type} />
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {m.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {m.content}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>source: {m.source_type}</span>
                    {m.source_pr_number && <span>· PR #{m.source_pr_number}</span>}
                    <span>· recalled {m.recall_count}×</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(m.id)}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/10 transition-colors"
                  title="Delete memory item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </SpotlightCard>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Operation Audit Stream
          </h2>
          <SpotlightCard
            accent="cyan"
            className="divide-y divide-indigo-100/80 dark:divide-white/[0.06] max-h-[34rem] overflow-y-auto"
          >
            {events.map((ev) => (
              <div key={ev.id} className="p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between font-mono">
                  <span className="uppercase text-indigo-700 dark:text-indigo-300 font-bold">
                    {ev.operation}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {ev.latency_ms.toFixed(1)}ms
                  </span>
                </div>
                <div className="text-slate-700 dark:text-slate-300 truncate">
                  {ev.query_or_payload}
                </div>
                <div className="text-slate-500 text-[11px]">
                  {ev.provider} · {fmtTime(ev.created_at)}
                </div>
              </div>
            ))}
          </SpotlightCard>
        </div>
      </div>
    </PageShell>
  );
}
