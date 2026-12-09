import React from 'react';
import {
  Activity,
  ArrowRight,
  Bug,
  CheckCircle2,
  CircleDashed,
  Clock,
  Cpu,
  Eye,
  Play,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { DashboardMetrics, HealthResponse, NavTab } from '../types';
import { EmptyState, GlassCard, SectionHeader, StatTile, StatusBadge } from '../components/ui/Primitives';

export function OverviewPage({
  metrics,
  health,
  onNavigate,
}: {
  metrics: DashboardMetrics | null;
  health: HealthResponse | null;
  onNavigate: (tab: NavTab) => void;
}) {
  const k = metrics?.kpis;
  const hasCases = (k?.totalTestCases ?? 0) > 0;
  const hasCompiled = (k?.testCaseGenerationAccuracy ?? 0) > 0;
  const hasRuns = (k?.totalRuns ?? 0) > 0;
  const hasHealing = (k?.healingAttempts ?? 0) > 0;
  const hasVisual = (k?.visualChecksCount ?? 0) > 0;
  const hasRca = (metrics?.recentRcaSummaries?.length ?? 0) > 0;

  const workflowSteps: Array<{
    step: number;
    title: string;
    detail: string;
    done: boolean;
    tab: NavTab;
  }> = [
    {
      step: 1,
      title: 'Design Booking Scenario & Generate AI Test Cases',
      detail: 'Enter a plain-English movie booking workflow and generate structured test cases.',
      done: hasCases,
      tab: 'generator',
    },
    {
      step: 2,
      title: 'Compile & Validate Playwright TypeScript Specs',
      detail: 'Generate Page Object specs and verify via tsc --noEmit & Playwright --list.',
      done: hasCompiled,
      tab: 'generator',
    },
    {
      step: 3,
      title: 'Execute Real Playwright Browser Tests',
      detail: 'Run smoke/regression suites in parallel against the React + SQLite Movie SUT.',
      done: hasRuns,
      tab: 'execution',
    },
    {
      step: 4,
      title: 'Trigger Locator Change & Watch ML Self-Healing',
      detail: 'Enable v2 locator mutation and repair broken selectors via FastAPI TF-IDF + Cosine.',
      done: hasHealing,
      tab: 'healing',
    },
    {
      step: 5,
      title: 'Validate 10x10 Seat Map Visually & via DOM Assertions',
      detail: 'Compare baseline vs live screenshot pixels and verify booked/price invariants.',
      done: hasVisual,
      tab: 'visual',
    },
    {
      step: 6,
      title: 'Trigger Failures & Run AI Root-Cause Analysis',
      detail: 'Analyze failure telemetry into 5 root-cause categories with remediation fixes.',
      done: hasRca,
      tab: 'rca',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Testing Intelligence Overview"
        subtitle="AI-Powered Hybrid Testing Platform for Movie Ticket Booking Applications (LLM + scikit-learn ML + Playwright)"
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={() => onNavigate('generator')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              Generate Tests
            </button>
            <button
              onClick={() => onNavigate('execution')}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-violet-500"
            >
              <Play className="h-3.5 w-3.5" />
              Run Playwright Suite
            </button>
          </div>
        }
      />

      {/* Live Infrastructure Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <GlassCard className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">CineBook Pro SUT (React + SQLite)</span>
            <StatusBadge status={health?.sut?.online ? 'Online' : 'Offline'} />
          </div>
          <div className="mt-2 font-mono text-xs text-zinc-300">{health?.sut?.url || 'http://127.0.0.1:3100'}</div>
          <div className="mt-1.5 flex gap-2 text-[11px] text-zinc-500">
            <span>Locators: {health?.sut?.locatorChange ? 'v2 Mutated' : 'Normal'}</span>
            <span>•</span>
            <span>Bugs: {health?.sut?.bugInjection ? '8 Active' : 'Clean'}</span>
          </div>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Python ML Engine (FastAPI)</span>
            <StatusBadge status={health?.aiService?.online ? 'Online' : 'Offline'} />
          </div>
          <div className="mt-2 font-mono text-xs text-zinc-300">
            {health?.aiService?.url || 'http://127.0.0.1:8100'}
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500">
            TF-IDF + Cosine + Agglomerative/KMeans
          </div>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">LLM Intelligence Provider</span>
            <StatusBadge status={health?.llm?.effectiveProvider === 'fallback' ? 'Fallback' : 'Valid'} />
          </div>
          <div className="mt-2 text-xs font-medium text-white">{health?.llm?.sourceLabel || 'Rule-Based Fallback'}</div>
          <div className="mt-1.5 text-[11px] text-zinc-500">
            Configure Gemini or OpenAI keys in Settings
          </div>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Playwright Execution Engine</span>
            <StatusBadge status={health?.activeRunId ? 'Running' : 'Online'} />
          </div>
          <div className="mt-2 text-xs font-medium text-white">Chromium + Page Object Model</div>
          <div className="mt-1.5 text-[11px] text-zinc-500">Parallel workers, traces & visual pixelmatch</div>
        </GlassCard>
      </div>

      {/* Real SQLite Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatTile label="Test Cases" value={k?.totalTestCases ?? 0} icon={Sparkles} accent="indigo" />
        <StatTile label="Execution Runs" value={k?.totalRuns ?? 0} icon={Play} accent="cyan" />
        <StatTile
          label="Gen. Accuracy"
          value={k && k.totalTestCases > 0 ? `${k.testCaseGenerationAccuracy}%` : '—'}
          icon={ShieldCheck}
          accent="emerald"
        />
        <StatTile
          label="Healing Rate"
          value={k && k.healingAttempts > 0 ? `${k.locatorHealingSuccessRate}%` : '—'}
          hint={k ? `${k.healingSuccesses}/${k.healingAttempts} healed` : undefined}
          icon={Wrench}
          accent="violet"
        />
        <StatTile label="Defects Detected" value={k?.defectsDetected ?? 0} icon={Bug} accent="rose" />
        <StatTile
          label="Total Duration"
          value={k && k.totalExecutionDurationMs > 0 ? `${(k.totalExecutionDurationMs / 1000).toFixed(1)}s` : '—'}
          icon={Clock}
          accent="amber"
        />
      </div>

      {/* Interactive End-to-End Pipeline Checklist */}
      <GlassCard className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">End-to-End Hybrid Testing Workflow</h2>
            <p className="text-xs text-zinc-400">
              Live progress tracked from persisted SQLite test cases, Playwright runs, ML healing, visual diffs & RCA.
            </p>
          </div>
          <button
            onClick={() => onNavigate('analytics')}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            View Analytics <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {workflowSteps.map((ws) => (
            <div
              key={ws.step}
              className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                ws.done
                  ? 'border-emerald-500/25 bg-emerald-500/[0.04]'
                  : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-medium text-zinc-400">STEP 0{ws.step}</span>
                  {ws.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-zinc-500" />
                  )}
                </div>
                <div className="mt-2 text-sm font-medium text-white">{ws.title}</div>
                <p className="mt-1 text-xs text-zinc-400">{ws.detail}</p>
              </div>
              <button
                onClick={() => onNavigate(ws.tab)}
                className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                Open Workspace <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Activity Feed or Empty State */}
      {!metrics?.hasData ? (
        <EmptyState
          icon={Activity}
          title="No Test Executions Recorded Yet"
          description="This workspace displays real metrics stored in SQLite. Start by generating test cases from a movie booking scenario or executing the Playwright suite."
          action={
            <div className="flex gap-3">
              <button
                onClick={() => onNavigate('generator')}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Open Test Case Generator
              </button>
              <button
                onClick={() => onNavigate('execution')}
                className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
              >
                Launch Playwright Runner
              </button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GlassCard className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Recent Execution Runs</h3>
              <button onClick={() => onNavigate('execution')} className="text-xs text-indigo-400 hover:text-indigo-300">
                All runs
              </button>
            </div>
            {metrics.recentRuns.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-500">No completed runs yet.</div>
            ) : (
              <div className="space-y-2">
                {metrics.recentRuns.slice(0, 5).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-white">{r.run_code}</span>
                      <span className="ml-2 text-zinc-400">{r.suite_mode}</span>
                      <span className="ml-2 text-[11px] text-zinc-500">
                        {r.locator_change ? 'v2-Locators' : 'Normal'}
                        {r.bug_injection ? ' + Bugs' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-zinc-300">
                        {r.passed_tests}/{r.total_tests} passed
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Recent Self-Healing & Visual Checks</h3>
              <div className="flex gap-3 text-xs">
                <button onClick={() => onNavigate('healing')} className="text-cyan-400 hover:text-cyan-300">
                  Healing
                </button>
                <button onClick={() => onNavigate('visual')} className="text-indigo-400 hover:text-indigo-300">
                  Visual
                </button>
              </div>
            </div>
            <div className="space-y-2">
              {metrics.recentHealingEvents.slice(0, 3).map((h) => (
                <div
                  key={`h-${h.id}`}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <div className="truncate pr-2">
                    <span className="font-mono text-rose-300">{h.original_locator}</span>
                    <span className="mx-1.5 text-zinc-500">→</span>
                    <span className="font-mono text-emerald-300">{h.replacement_locator || 'Not healed'}</span>
                  </div>
                  <span className="shrink-0 font-mono text-cyan-300">{(h.similarity_score * 100).toFixed(0)}%</span>
                </div>
              ))}
              {metrics.recentVisualChecks.slice(0, 2).map((v) => (
                <div
                  key={`v-${v.id}`}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <Eye className="h-3.5 w-3.5 text-indigo-400" />
                    <span className="text-zinc-200">{v.scenario_name}</span>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))}
              {metrics.recentHealingEvents.length === 0 && metrics.recentVisualChecks.length === 0 && (
                <div className="py-6 text-center text-xs text-zinc-500">
                  Run Locator-Change mode or Visual Seat Validation to view ML & visual telemetry.
                </div>
              )}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
