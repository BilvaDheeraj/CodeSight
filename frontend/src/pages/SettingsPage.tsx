import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Database, Lock, Settings, Shield } from "lucide-react";
import { api, ApiError } from "../services/api";
import { isSupabaseClientConfigured } from "../services/supabase";
import type { HealthStatus } from "../types";
import {
  LiveBeacon,
  PageShell,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from "../components/MotionPrimitives";

const GUARDRAILS = [
  {
    name: "Strictly Read-Only GitHub Access",
    detail:
      "GitHubClient issues GET requests exclusively; fine-grained PAT requires only Contents/PRs/Metadata Read.",
  },
  {
    name: "Dashboard-Only Review Output",
    detail:
      "CodeSight never posts PR comments, check runs, or commits to GitHub. All results stay inside your database.",
  },
  {
    name: "On-Demand Commit Deduplication",
    detail:
      "Reviews execute only when triggered; unchanged head_sha commits are guarded unless force=true.",
  },
  {
    name: "Semgrep Corroboration Only",
    detail:
      "Static analysis hits corroborate LLM findings rather than flooding engineers with standalone linter alerts.",
  },
  {
    name: "Deterministic-First + Memory Suppression",
    detail:
      "Exact diff-line & citation attribution plus Hindsight suppression rules filter bad findings before skeptic LLM calls.",
  },
];

export default function SettingsPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch((e) => setErr(e instanceof ApiError ? e.detail : String(e)));
  }, []);

  return (
    <PageShell className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          Enterprise Guardrails & Integrations
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Non-negotiable architectural invariants and live connector status for GitHub, Hindsight, LLM providers, and Supabase.
        </p>
      </div>

      {err && (
        <div className="rounded-2xl bg-rose-100/90 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          {err}
        </div>
      )}

      {health && (
        <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StaggerItem>
            <SpotlightCard accent="emerald" stripe hoverLift className="p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Database & Supabase
                </div>
                <LiveBeacon color={health.database.connected ? "emerald" : "rose"} />
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Engine:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.database.dialect}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Supabase Backend:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.database.supabase_configured ? "configured" : "local mode"}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Supabase JS Auth:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {isSupabaseClientConfigured ? "enabled" : "optional/off"}
                </span>
              </div>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard accent="indigo" stripe hoverLift className="p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> LLM & Verification
                </div>
                <LiveBeacon color="indigo" />
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Active Provider:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.llm.active_provider}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Gemini / Groq Ready:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {String(health.llm.gemini_configured)} / {String(health.llm.groq_configured)}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Confidence Threshold:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.llm.confidence_threshold}
                </span>
              </div>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard accent="violet" stripe hoverLift className="p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <Lock className="w-4 h-4 text-violet-600 dark:text-violet-400" /> Hindsight & GitHub
                </div>
                <LiveBeacon color="emerald" />
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                GitHub PAT:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.github.token_configured ? "configured (read-only)" : "demo-only"}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Hindsight Cloud:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.hindsight.cloud_api_key_configured ? "connected" : "pgvector TEMPR engine"}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Retrieval Top-K:{" "}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {health.llm.retrieval_top_k}
                </span>
              </div>
            </SpotlightCard>
          </StaggerItem>
        </StaggerGrid>
      )}

      <SpotlightCard accent="emerald" stripe className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Architectural Non-Negotiable Guardrails
        </h2>
        <div className="divide-y divide-indigo-100 dark:divide-white/[0.06]">
          {GUARDRAILS.map((g) => (
            <div key={g.name} className="py-3.5 flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {g.detail}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SpotlightCard>
    </PageShell>
  );
}
