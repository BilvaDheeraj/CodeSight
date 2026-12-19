import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  XOctagon,
} from "lucide-react";
import { api, ApiError } from "../services/api";
import type { FeedbackVerdict, ReviewFinding } from "../types";
import { SeverityBadge } from "./Badges";
import { EASE_OUT_EXPO } from "./MotionPrimitives";

export default function FindingCard({
  finding,
  onFeedbackSaved,
}: {
  finding: ReviewFinding;
  onFeedbackSaved?: () => void;
}) {
  const [open, setOpen] = useState(finding.surfaced);
  const [showJson, setShowJson] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [ruleInput, setRuleInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedVerdict, setSavedVerdict] = useState<FeedbackVerdict | null>(
    finding.feedback?.[0]?.verdict ?? null
  );
  const [err, setErr] = useState<string | null>(null);

  const conf = finding.adjusted_confidence ?? finding.confidence ?? 0;
  const confPct = Math.round(conf * 100);
  const v = finding.verification;

  const copyCode = () => {
    if (!finding.changed_code) return;
    navigator.clipboard.writeText(finding.changed_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const submitFeedback = async (verdict: FeedbackVerdict) => {
    setSaving(true);
    setErr(null);
    try {
      await api.submitFeedback(
        finding.id,
        verdict,
        ruleInput.trim() || undefined,
        ruleInput.trim() || undefined
      );
      setSavedVerdict(verdict);
      onFeedbackSaved?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
      className={`rounded-2xl border backdrop-blur-xl transition-colors overflow-hidden ${
        finding.suppressed_by_memory
          ? "bg-emerald-50/85 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-500/30"
          : finding.surfaced
          ? "glass-surface border-indigo-200/75 dark:border-white/[0.08] hover:border-indigo-400/70 dark:hover:border-white/[0.15]"
          : "bg-white/60 dark:bg-slate-900/45 border-slate-200 dark:border-white/[0.05] opacity-90"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full text-left px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-indigo-50/50 dark:hover:bg-white/[0.025] transition-colors"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <SeverityBadge severity={finding.severity} />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
              {finding.title}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {finding.file}:{finding.start_line}
              {finding.end_line !== finding.start_line ? `-${finding.end_line}` : ""}
              {finding.changed_identifier ? ` · ${finding.changed_identifier}` : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {finding.memory_citation && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${
                finding.suppressed_by_memory
                  ? "bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                  : "bg-indigo-100 text-indigo-700 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30"
              }`}
            >
              <Brain className="w-3 h-3" />
              {finding.suppressed_by_memory ? "Suppressed by Memory" : "Memory Grounded"}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-white/10">
            {finding.category}
          </span>
          <div className="hidden sm:flex items-center gap-1.5 w-20">
            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  finding.suppressed_by_memory
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : confPct >= 80
                    ? "bg-indigo-500 dark:bg-indigo-400"
                    : "bg-amber-500 dark:bg-amber-400"
                }`}
                style={{ width: `${confPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-slate-700 dark:text-slate-300 tabular-nums">
              {confPct}%
            </span>
          </div>
          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="text-slate-500 dark:text-slate-400"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 pt-3 border-t border-indigo-100 dark:border-white/[0.06] space-y-4 text-sm">
              {!finding.surfaced && (
                <div className="rounded-xl bg-emerald-100/85 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <span className="font-semibold">Filtered out before surfacing: </span>
                    {finding.surface_reason || finding.memory_citation}
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Reviewer Assessment
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed text-[13px]">
                  {finding.description}
                </p>
              </div>

              {finding.changed_code && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Cited Added Diff Code
                    </span>
                    <button
                      type="button"
                      onClick={copyCode}
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-white transition-colors"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500 dark:text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy snippet
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="bg-slate-900 dark:bg-[#03060f] border border-indigo-200/70 dark:border-white/[0.08] rounded-xl p-3.5 text-xs font-mono text-emerald-300 overflow-x-auto">
                    {finding.changed_code}
                  </pre>
                </div>
              )}

              {(finding.what_changed || finding.why_it_matters) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {finding.what_changed && (
                    <div className="bg-white/80 dark:bg-slate-950/65 border border-slate-200/90 dark:border-white/[0.07] rounded-xl p-3.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        What Changed
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {finding.what_changed}
                      </p>
                    </div>
                  )}
                  {finding.why_it_matters && (
                    <div className="bg-white/80 dark:bg-slate-950/65 border border-slate-200/90 dark:border-white/[0.07] rounded-xl p-3.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Why It Matters
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {finding.why_it_matters}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {finding.evidence && (
                <div className="text-xs text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-950/65 border border-slate-200/90 dark:border-white/[0.07] rounded-xl px-3.5 py-2.5 font-mono">
                  <span className="text-slate-500">Evidence: </span>
                  {finding.evidence}
                </div>
              )}

              {finding.suggested_fix && (
                <div className="bg-indigo-50/90 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-500/25 rounded-xl p-3.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-700 dark:text-indigo-300 mb-1">
                    Suggested Fix
                  </div>
                  <pre className="text-xs font-mono text-indigo-900 dark:text-indigo-100 whitespace-pre-wrap">
                    {finding.suggested_fix}
                  </pre>
                </div>
              )}

              {v && (
                <div className="bg-white/85 dark:bg-slate-950/80 border border-slate-200/90 dark:border-white/[0.07] rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Verdict:{" "}
                      <strong className="font-mono text-slate-900 dark:text-slate-100 uppercase">
                        {v.final_verdict}
                      </strong>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Deterministic:{" "}
                      <strong
                        className={`font-mono ${
                          v.passed_deterministic
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {v.passed_deterministic ? "PASSED" : "FAILED"}
                      </strong>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Skeptic Escalated:{" "}
                      <strong className="font-mono text-slate-800 dark:text-slate-200">
                        {v.escalated ? "Yes" : "Skipped (high-confidence)"}
                      </strong>
                    </span>
                  </div>
                  {v.llm_reasoning && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {v.llm_reasoning}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-indigo-100 dark:border-white/[0.06]">
                <div className="flex flex-wrap items-center gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={saving}
                    onClick={() => submitFeedback("helpful")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      savedVerdict === "helpful"
                        ? "bg-emerald-100 border-emerald-400 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-500/50 dark:text-emerald-300"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900/90 dark:border-white/10 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> Helpful
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={saving}
                    onClick={() => submitFeedback("not_helpful")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      savedVerdict === "not_helpful"
                        ? "bg-amber-100 border-amber-400 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-300"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900/90 dark:border-white/10 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" /> Not helpful
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={saving}
                    onClick={() => submitFeedback("false_positive")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      savedVerdict === "false_positive"
                        ? "bg-rose-100 border-rose-400 text-rose-800 dark:bg-rose-500/20 dark:border-rose-500/50 dark:text-rose-300"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900/90 dark:border-white/10 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <XOctagon className="w-3.5 h-3.5" /> False positive (Teach Hindsight)
                  </motion.button>

                  {savedVerdict && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Retained in Hindsight
                    </motion.span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowJson((j) => !j)}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-mono"
                  >
                    {showJson ? "Hide JSON" : "Raw JSON"}
                  </button>
                  {finding.github_url && (
                    <a
                      href={finding.github_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 font-medium"
                    >
                      GitHub Lines <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {!savedVerdict && (
                <input
                  type="text"
                  value={ruleInput}
                  onChange={(e) => setRuleInput(e.target.value)}
                  placeholder="Optional team rule to retain in Hindsight (e.g. 'Internal mTLS workers skip user_jwt')..."
                  className="w-full bg-white/90 dark:bg-slate-950/90 border border-slate-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              )}

              {err && <div className="text-xs text-rose-600 dark:text-rose-400">{err}</div>}
              {showJson && (
                <pre className="bg-slate-900 dark:bg-[#03060f] border border-slate-200 dark:border-white/[0.08] rounded-xl p-3.5 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64">
                  {JSON.stringify(finding, null, 2)}
                </pre>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
